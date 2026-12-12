"""
用天天基金 lsjz API + pingzhongdata 双数据源补全缺失字段。
原 fill_missing.py 逻辑搬迁，import core+sources。
Pass 1 API 调用使用 ThreadPoolExecutor 并行化（I/O 密集瓶颈）。
含申购状态刷新 + buy_status_history 数组追踪（原 refresh.py 逻辑已并入）。
"""
import re
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, timedelta

from core.constants import CATEGORIES, OTC_CATEGORIES, ETF_CATEGORIES, CONFIG_DIR, DATA_DIR, ETF_SKIP_FIELDS, ALWAYS_OVERWRITE_FIELDS, ETF_CODE_PREFIXES
from core.utils import read_json, write_json, bump_generated_at, normalize_share_keys, beijing_now_iso, calc_series_scale, category_aggregates
from sources.eastmoney_source import fetch_lsjz, fetch_pzd, fetch_f10, fetch_fee_rules
from sources.akshare_source import fetch_ytd, fetch_inception_return, fetch_etf_data, fetch_purchase_data, fetch_rank_data
from sources.ths_source import apply_ths_limit_fallback, merge_purchase_info


PURCHASE_OVERRIDE_FILE = "purchase-overrides.json"


def _next_trading_day(day: str) -> str:
    """把周末运行日归一到下一交易日；工作日原样返回。节假日日历不在本模块范围。"""
    parsed = date.fromisoformat(day)
    while parsed.weekday() >= 5:
        parsed += timedelta(days=1)
    return parsed.isoformat()


def _load_purchase_overrides() -> dict:
    path = CONFIG_DIR / PURCHASE_OVERRIDE_FILE
    if not path.exists():
        return {}
    try:
        payload = read_json(path)
    except Exception:  # noqa: BLE001
        return {}
    entries = payload.get("entries") if isinstance(payload, dict) else {}
    return entries if isinstance(entries, dict) else {}


def _apply_purchase_override(share: dict, override: dict) -> bool:
    if not isinstance(override, dict) or not override.get("buy_status"):
        return False
    share["buy_status"] = str(override["buy_status"])
    if "daily_limit" in override:
        share["daily_limit"] = override.get("daily_limit")
    share["buy_status_source"] = override.get("source") or "人工核验"
    share["buy_status_verified_at"] = override.get("verified_at")
    return True


def _update_history(share: dict, today: str):
    """申购变更追踪：状态和额度都没变 → 保持原有日期不写入；任一变化 → 追加新条目。

    跳过：
    - 场内 ETF（代码 159/513/510 开头）：ETF 的「申购状态」来自 fund_purchase_em，
      会与「场内交易」标记互相覆盖，追踪无意义（历史曾误写入「暂停申购」噪音）。

    「暂停申购/封闭期」的 daily_limit 无意义（数据源会返回 100/None/0.01 等噪音），
    统一归一到 None，避免「暂停→暂停」仅因额度噪音被重复记录。
    """
    code = share.get("code", "")
    status = share.get("buy_status", "")
    if not status or "场内" in status or code.startswith(ETF_CODE_PREFIXES):
        return
    _normalize_purchase_state(share)
    dlimit = share.get("daily_limit", None)
    history = share.get("buy_status_history")
    if not isinstance(history, list):
        history = []
        share["buy_status_history"] = history
    entry = {"date": _next_trading_day(today), "buy_status": status, "daily_limit": dlimit}
    if history and history[-1].get("buy_status") == status and history[-1].get("daily_limit") == dlimit:
        # 状态和额度都没变 → 保持原有日期，不写入
        pass
    else:
        history.append(entry)


def _normalize_purchase_state(share: dict):
    """把「暂停/封闭/开放」状态的 daily_limit 归一到 None（额度无意义或不限额）。"""
    status = share.get("buy_status", "")
    if "暂停" in status or "封闭" in status or "开放" in status:
        share["daily_limit"] = None
    hist = share.get("buy_status_history")
    if isinstance(hist, list):
        for h in hist:
            if ("暂停" in h.get("buy_status", "") or "封闭" in h.get("buy_status", "")
                    or "开放" in h.get("buy_status", "")):
                h["daily_limit"] = None


def _compact_history(share: dict):
    """压缩历史：连续两条状态+额度完全相同时，只保留最早一条（自愈历史遗留的重复行）。"""
    hist = share.get("buy_status_history")
    if not isinstance(hist, list) or len(hist) < 2:
        return
    compacted = []
    for h in hist:
        if (compacted
                and compacted[-1].get("buy_status") == h.get("buy_status")
                and compacted[-1].get("daily_limit") == h.get("daily_limit")):
            continue
        compacted.append(h)
    share["buy_status_history"] = compacted

# 并发数：4 线程平衡速度与反爬风险
MAX_WORKERS = 4
# 限速信号量：保证不会瞬间把 API 打爆
_sem = threading.BoundedSemaphore(MAX_WORKERS)
_print_lock = threading.Lock()


def merge_share_data(share: dict, pzd: dict, is_etf: bool = False):
    """
    合并 pzd 数据到 share。
    - nav/nav_date/daily_change：每天都会变 → 强制覆盖（ETF 跳过这三个字段）
    - 历史收益（chg_1m/3m/6m/1y）：pzd 是这些非排名份额的唯一新鲜来源，强制覆盖，
      避免早期「成立来≈近1年」的旧值被冻结（新份额首年 pzd 的近1年=成立来）
    防回退机制：nav_date 只允许前进。
    """
    updated = []

    skip_nav_fields = False
    if not is_etf:
        new_nav_date = pzd.get("nav_date")
        cur_nav_date = share.get("nav_date", "")
        if not new_nav_date:
            skip_nav_fields = True
        elif cur_nav_date and new_nav_date < cur_nav_date:
            for key in ("chg_1m", "chg_3m", "chg_6m", "chg_1y", "chg_ytd", "chg_since_inception"):
                new_val = pzd.get(key)
                if new_val is not None and share.get(key) in (None, "", 0):
                    share[key] = new_val
                    updated.append(key)
            return updated

    return_keys = {"chg_1m", "chg_3m", "chg_6m", "chg_1y", "chg_ytd", "chg_since_inception"}
    candidate_keys = [
        "nav", "nav_date", "daily_change",
        "chg_1m", "chg_3m", "chg_6m", "chg_1y", "chg_ytd", "chg_since_inception",
    ]
    for key in candidate_keys:
        if is_etf and key in ETF_SKIP_FIELDS:
            continue
        if skip_nav_fields and key in ALWAYS_OVERWRITE_FIELDS:
            continue
        new_val = pzd.get(key)
        if new_val is None:
            continue
        cur = share.get(key)
        if key in ALWAYS_OVERWRITE_FIELDS or key in return_keys:
            share[key] = new_val
            if cur != new_val:
                updated.append(key)
        else:
            if cur in (None, "", 0):
                share[key] = new_val
                updated.append(key)
    return updated


# ======================== 并行 Worker ========================

def _fetch_lsjz_pzd(code: str):
    """Worker: 单只基金的 lsjz + pzd API 调用（两次信号量，保证并发 ≤ MAX_WORKERS）"""
    with _sem:
        lsjz = fetch_lsjz(code)
    with _sem:
        pzd = fetch_pzd(code)
    return lsjz, pzd


def _fetch_f10_wrapped(code: str):
    with _sem:
        return fetch_f10(code)


def _fetch_fee_rules_wrapped(code: str):
    with _sem:
        return fetch_fee_rules(code)


def _safe_print(*args, **kwargs):
    with _print_lock:
        print(*args, **kwargs)


# ======================== Main ========================

def main():
    import argparse
    parser = argparse.ArgumentParser(description="补全缺失字段：净值/YTD/历史收益/费率")
    parser.add_argument("--codes", help="逗号分隔的基金代码，仅处理这些；不传=全量")
    parser.add_argument("--scope", choices=("all", "otc", "etf"), default="all",
                        help="场外(otc)/场内(etf)拆分，不传=全部")
    args = parser.parse_args()
    only_codes = set(args.codes.split(",")) if args.codes else None
    scope = args.scope

    data_dir = DATA_DIR
    data_dir.mkdir(parents=True, exist_ok=True)

    categories = {
        "all": CATEGORIES,
        "otc": list(OTC_CATEGORIES),
        "etf": list(ETF_CATEGORIES),
    }[scope]

    loaded_data = _load_categories(data_dir, categories)
    s1 = _fill_nav_and_returns(loaded_data, only_codes)
    flags = _missing_flags(loaded_data, only_codes)
    s2 = s2b = 0
    s3 = f3 = 0
    s4 = f4 = 0
    if any(flags.values()):
        if flags["basic"]:
            s2 = _fill_basic_info(loaded_data, only_codes)
        else:
            print("\n⏭  Pass 2 跳过（基础信息已完整）")
        if flags["rules"]:
            s2b = _fill_fee_rules(loaded_data, only_codes)
        else:
            print("⏭  Pass 2b 跳过（申赎规则已完整）")
        if flags["ytd"]:
            s3, f3 = _fill_ytd(loaded_data, only_codes)
        else:
            print("⏭  Pass 3 跳过（chg_ytd 已完整）")
        if flags["inception"]:
            s4, f4 = _fill_inception(loaded_data, only_codes)
        else:
            print("⏭  Pass 4 跳过（chg_since_inception 已完整）")
    else:
        print("\n✅ 第一批全部成功且无缺失字段，跳过第二批兜底")
    _write_back(data_dir, loaded_data)
    if scope in ("all", "etf"):
        _fill_etf_prices(data_dir, only_codes)
    _refresh_purchase_status(data_dir, only_codes, categories)

    print()
    print(f"📊 总结：Pass1(净值) {s1[0]} / {s1[1]} / {s1[2]} | Pass2(基础) {s2} | Pass2b(规则) {s2b} | Pass3(YTD) {s3}/{f3} | Pass4(成立来) {s4}/{f4}")


def _load_categories(data_dir, categories=None):
    categories = categories or CATEGORIES
    loaded = {}
    for cat in categories:
        fp = data_dir / f"{cat}.json"
        if fp.exists():
            loaded[cat] = read_json(fp)
        else:
            print(f"⚠️  {cat}.json 不存在，跳过（首次运行需先跑 scan + enrich）")
    return loaded


def _fill_nav_and_returns(loaded_data, only_codes):
    targets = []
    for cat, d in loaded_data.items():
        is_etf = (cat == "etf")
        for s in d["series"]:
            for sh in s["shares"]:
                if only_codes and sh["code"] not in only_codes:
                    continue
                probe_keys = ["chg_1m", "chg_1y"]
                missing = [k for k in probe_keys if sh.get(k) in (None, "", 0)]
                targets.append((cat, sh["code"], sh, missing or (["nav_date"] if is_etf else ["daily-refresh"]), is_etf))

    total = len(targets)
    print(f"🎯 Pass 1: {total} 只基金需处理（lsjz+pzd，{MAX_WORKERS} 线程并行）")
    success = fail = 0
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        future_map = {}
        for cat, code, sh, missing, is_etf in targets:
            future = executor.submit(_fetch_lsjz_pzd, code)
            future_map[future] = (cat, code, sh, is_etf)

        for i, future in enumerate(as_completed(future_map), 1):
            cat, code, sh, is_etf = future_map[future]
            try:
                lsjz, pzd = future.result()
            except Exception as e:
                _safe_print(f"  [{i}/{total}] ❌ {code} worker 异常: {e}")
                fail += 1
                continue

            merged = None
            if lsjz and pzd:
                for key in ("nav", "nav_date", "daily_change"):
                    if key in lsjz: pzd[key] = lsjz[key]
                merged = pzd
            elif lsjz: merged = lsjz
            elif pzd:  merged = pzd

            if merged:
                up = merge_share_data(sh, merged, is_etf=is_etf)
                if is_etf:
                    new_nd = lsjz.get("nav_date") if lsjz else None
                    cur_nd = sh.get("nav_date", "")
                    if new_nd and (not cur_nd or new_nd >= cur_nd):
                        sh["nav_date"] = new_nd
                        if "nav_date" not in up: up.append("nav_date")
                if up:
                    success += 1
                    _safe_print(f"  [{i}/{total}] ✅ {'[ETF]' if is_etf else '     '} {code} [{('lsjz' if lsjz else 'pzd')}] 补上 {up}")
                else:
                    _safe_print(f"  [{i}/{total}] ✓  {code} 数据已是最新")
            else:
                fail += 1
                _safe_print(f"  [{i}/{total}] ❌ {code} lsjz+pzd 均失败")
    return success, fail, total


def _basic_info_missing(sh: dict, is_etf: bool = False) -> list:
    """F10 可补的基础字段。场内 ETF 不适用申购费率字段，避免每晚空跑。"""
    missing = []
    if sh.get("scale") in (None, "", 0):
        missing.append("scale")
    if sh.get("established") in (None, ""):
        missing.append("established")
    if sh.get("manager") in (None, ""):
        missing.append("manager")
    if not is_etf:
        if sh.get("sale_service_fee") is None:
            missing.append("sale_service_fee")
        if sh.get("mgmt_fee") is None:
            missing.append("mgmt_fee")
        if sh.get("first_buy_rate") is None:
            missing.append("first_buy_rate")
    return missing


def _missing_flags(loaded_data, only_codes) -> dict:
    """扫描 Pass1 之后仍缺的字段，决定是否需要跑第二批兜底。"""
    flags = {"basic": False, "rules": False, "ytd": False, "inception": False}
    for cat, d in loaded_data.items():
        is_etf = cat == "etf"
        for s in d["series"]:
            for sh in s["shares"]:
                if only_codes and sh["code"] not in only_codes:
                    continue
                if _basic_info_missing(sh, is_etf=is_etf):
                    flags["basic"] = True
                if not is_etf and not sh.get("buy_rules") and not sh.get("sell_rules"):
                    flags["rules"] = True
                if sh.get("chg_ytd") in (None, "", 0):
                    flags["ytd"] = True
                if not is_etf and sh.get("chg_since_inception") is None:
                    flags["inception"] = True
    return flags


def _fill_basic_info(loaded_data, only_codes):
    print("\n" + "=" * 50 + "\nPass 2: F10 补充规模/成立日期/基金经理/费率\n" + "=" * 50)
    f10_targets = [(cat, sh["code"], sh) for cat, d in loaded_data.items()
                   for s in d["series"] for sh in s["shares"]
                   if (not only_codes or sh["code"] in only_codes)
                   and _basic_info_missing(sh, is_etf=(cat == "etf"))]
    total2 = len(f10_targets)
    print(f"🎯 目标：{total2} 只")
    success2 = 0
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        future_map = {executor.submit(_fetch_f10_wrapped, code): (cat, code, sh)
                      for cat, code, sh in f10_targets}
        for i, future in enumerate(as_completed(future_map), 1):
            cat, code, sh = future_map[future]
            try: info = future.result()
            except Exception as e: _safe_print(f"  [{i}/{total2}] ❌ {code} worker 异常: {e}"); continue
            if info:
                changed = []
                for key in ["scale","scale_raw","established","manager","sale_service_fee","mgmt_fee","custody_fee","first_buy_rate"]:
                    if info.get(key) is not None and sh.get(key) in (None, ""):
                        if key == "sale_service_fee" and sh.get("share_class") in ("A", "默认", "A(后端)") and info[key] > 0.05: continue
                        sh[key] = info[key]; changed.append(key)
                if changed: success2 += 1; _safe_print(f"  [{i}/{total2}] ✅ {code} 补上 {changed}")
            else: _safe_print(f"  [{i}/{total2}] ❌ {code} F10 失败")
    return success2


def _fill_fee_rules(loaded_data, only_codes):
    # Pass 2b
    print("\n" + "=" * 50 + "\nPass 2b: 补充 buy_rules / sell_rules\n" + "=" * 50)
    fee_targets = [(cat, sh["code"], sh) for cat, d in loaded_data.items()
                   for s in d["series"] for sh in s["shares"]
                   if (not only_codes or sh["code"] in only_codes)
                   and cat != "etf"
                   and not sh.get("buy_rules") and not sh.get("sell_rules")]
    total2b = len(fee_targets)
    if not total2b:
        print("  无缺失，跳过")
        return 0
    print(f"🎯 目标：{total2b} 只")
    success2b = 0
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        future_map = {executor.submit(_fetch_fee_rules_wrapped, code): (code, sh)
                      for cat, code, sh in fee_targets}
        for i, future in enumerate(as_completed(future_map), 1):
            code, sh = future_map[future]
            try:
                rules = future.result()
            except Exception as e:
                _safe_print(f"  [{i}/{total2b}] ❌ {code} worker 异常: {e}")
                continue
            if rules:
                sh["buy_rules"] = rules.get("buy_rules", [])
                sh["sell_rules"] = rules.get("sell_rules", [])
                for rule in sh["sell_rules"]:
                    if rule["rate"] == 0:
                        m = re.search(r"(\d+(?:\.\d+)?)\s*[天日]", rule["condition"])
                        if m:
                            sh["free_hold_days"] = int(float(m.group(1)))
                            break
                success2b += 1
            if (i) % 20 == 0:
                print(f"  进度: {i}/{total2b}")
    print(f"  ✅ 补上 {success2b}/{total2b} 只")
    return success2b


def _fill_ytd(loaded_data, only_codes):
    print("\n" + "=" * 50 + "\nPass 3: chg_ytd\n" + "=" * 50)
    ytd_targets = [(cat, sh["code"], sh) for cat, d in loaded_data.items()
                   for s in d["series"] for sh in s["shares"]
                   if (not only_codes or sh["code"] in only_codes)
                   and sh.get("chg_ytd") in (None, "", 0)]
    total3 = len(ytd_targets)
    print(f"🎯 目标：{total3} 只")
    s = f = 0
    # 逐只接口底层是 akshare 的 mini_racer（V8），并发调用会段错误；且 signal 超时
    # 只在主线程生效，故此处串行执行（目标数通常很小）。
    for i, (cat, code, sh) in enumerate(ytd_targets, 1):
        try:
            ytd = fetch_ytd(code)
        except Exception as e:  # noqa: BLE001
            _safe_print(f"  [{i}/{total3}] ❌ {code} 异常: {e}"); f += 1; continue
        if ytd is not None:
            sh["chg_ytd"] = ytd; s += 1; _safe_print(f"  [{i}/{total3}] ✅ {code} YTD = {ytd:+.2f}%")
        else:
            f += 1; _safe_print(f"  [{i}/{total3}] ❌ {code} 无数据")
    return s, f


def _fill_inception(loaded_data, only_codes):
    print("\n" + "=" * 50 + "\nPass 4: chg_since_inception\n" + "=" * 50)
    inception_targets = [(cat, sh["code"], sh) for cat, d in loaded_data.items() if cat != "etf"
                         for s in d["series"] for sh in s["shares"]
                         if (not only_codes or sh["code"] in only_codes)
                         and sh.get("chg_since_inception") is None]
    total4 = len(inception_targets)
    print(f"🎯 目标：{total4} 只")
    s = f = 0
    for i, (cat, code, sh) in enumerate(inception_targets, 1):
        try:
            val = fetch_inception_return(code)
        except Exception as e:  # noqa: BLE001
            _safe_print(f"  [{i}/{total4}] ❌ {code} 异常: {e}"); f += 1; continue
        if val is not None:
            sh["chg_since_inception"] = val; s += 1
        else:
            f += 1
        if i % 10 == 0:
            _safe_print(f"  进度: {i}/{total4}")
    return s, f


def _write_back(data_dir, loaded_data):
    print("\n💾 写回板块数据...")
    for cat, d in loaded_data.items():
        for s in d["series"]:
            a_rmb = [sh for sh in s["shares"] if sh.get("share_class") in ("A", "默认") and sh.get("currency", "人民币") == "人民币"]
            if a_rmb and a_rmb[0].get("scale"): s["series_scale"] = a_rmb[0]["scale"]
            elif not s.get("series_scale"): s["series_scale"] = next((sh.get("scale") for sh in s["shares"] if sh.get("scale")), 0)
        d["series_count"], d["total_scale"] = category_aggregates(d["series"])
        fp = data_dir / f"{cat}.json"
        normalize_share_keys(d)
        write_json(fp, d)
        print(f"  ✅ {cat}.json")
    bump_generated_at()


def _fill_etf_prices(data_dir, only_codes):
    etf_fp = data_dir / "etf.json"
    if not etf_fp.exists(): return
    etf_map = fetch_etf_data()
    if not etf_map: return
    etf_data = read_json(etf_fp)
    etf_updated = 0
    for series in etf_data.get("series", []):
        for share in series.get("shares", []):
            if only_codes and share["code"] not in only_codes: continue
            info = etf_map.get(share["code"])
            if info:
                share["etf_price"] = info.get("etf_price"); share["etf_change_pct"] = info.get("etf_change_pct")
                # 场内规模随申赎每天变动，跟随每日 fill 刷新（此前只在首次缺失时补一次）
                if info.get("etf_scale_yi"):
                    share["scale"] = info["etf_scale_yi"]
                    share["scale_raw"] = f"{info['etf_scale_yi']:.2f}亿"
                etf_updated += 1
        # 场内每系列单份额，series_scale 直接跟随份额规模；total_scale 同步重算
        series["series_scale"] = calc_series_scale(series.get("shares", []))
    etf_data["series_count"], etf_data["total_scale"] = category_aggregates(etf_data.get("series", []))
    normalize_share_keys(etf_data)
    write_json(etf_fp, etf_data)
    print(f"  💾 ETF 场内价/规模 {etf_updated} 只")


def _refresh_purchase_status(data_dir, only_codes, categories=None):
    categories = categories or CATEGORIES
    today = beijing_now_iso()[:10]
    purchase_map = fetch_purchase_data()
    rank_map = fetch_rank_data()
    purchase_overrides = _load_purchase_overrides()
    for cat in categories:
        fp = data_dir / f"{cat}.json"
        if not fp.exists(): continue
        data = read_json(fp)
        updated = 0
        for series in data.get("series", []):
            for share in series.get("shares", []):
                code = share["code"]
                if only_codes and code not in only_codes: continue
                # 场内 ETF 不从 fund_purchase_em 覆盖 buy_status/daily_limit：
                # 源接口对 ETF 会交替返回「暂停申购/场内交易」，覆盖后既污染展示又污染历史。
                if code in purchase_map and not code.startswith(ETF_CODE_PREFIXES):
                    merge_purchase_info(share, purchase_map[code]); updated += 1
                if not code.startswith(ETF_CODE_PREFIXES):
                    apply_ths_limit_fallback(share)
                if code in purchase_overrides:
                    _apply_purchase_override(share, purchase_overrides[code])
                if code in rank_map:
                    r = rank_map[code]
                    if r.get("nav_date", "") >= share.get("nav_date", ""):
                        for k, v in r.items():
                            if v is not None and k not in ("nav_date","nav","nav_cum","daily_change"):
                                share[k] = v
                # 暂停申购/封闭期的 daily_limit 无意义，须归一（含美元份额，否则 refresh/sync
                # 会把数据源的 0.0/0.01 噪音重新写回，触发 verify_purchase 门禁）。
                _normalize_purchase_state(share)
                _update_history(share, today)
                _compact_history(share)
        normalize_share_keys(data)
        write_json(fp, data)
        if updated: print(f"  💾 {cat}.json 申购 {updated} 只")


if __name__ == "__main__":
    main()
