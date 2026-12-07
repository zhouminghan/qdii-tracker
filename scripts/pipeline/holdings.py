"""抓取基金持仓（Top10 重仓股）。"""
import json
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed

from core.constants import DATA_DIR, HOLDINGS_DIR, HOLDINGS_CATEGORIES, HOLDINGS_RATE_LIMIT
from core.utils import fetch_and_save_holdings, RequestPacer
from core.config_loader import get_config
from sources.akshare_source import fetch_holdings


MAX_WORKERS = 6
_pacer = RequestPacer(HOLDINGS_RATE_LIMIT)
_print_lock = threading.Lock()


def _safe_print(*args, **kwargs):
    with _print_lock:
        print(*args, **kwargs)


def _fetch_one_holding(code: str, holdings_dir, prefix: str) -> tuple[str, bool]:
    _pacer.wait()
    return code, fetch_and_save_holdings(code, holdings_dir, fetch_holdings, prefix)


def main():
    import argparse
    parser = argparse.ArgumentParser(description="抓取基金持仓（Top10 重仓股）")
    parser.add_argument("--codes", help="逗号分隔的基金代码，仅处理这些；不传=全量")
    args = parser.parse_args()
    only_codes = set(args.codes.split(",")) if args.codes else None

    data_dir = DATA_DIR
    holdings_dir = HOLDINGS_DIR
    holdings_dir.mkdir(parents=True, exist_ok=True)

    # 抓主动基金 + 全球/其他 QDII
    target_codes = []
    for cat in HOLDINGS_CATEGORIES:
        fp = data_dir / f"{cat}.json"
        if not fp.exists():
            continue
        with open(fp, encoding="utf-8") as f:
            d = json.load(f)
        for series in d["series"]:
            default_code = series.get("default_share_code")
            if default_code:
                target_codes.append((default_code, series.get("display_name", "")))

    # 显式白名单
    cfg = get_config()
    EXTRA_HOLDINGS_CODES = [
        (code, info["name"])
        for code, info in cfg.get("passive_override", {}).items()
        if info.get("type") == "active"
    ]
    existing_codes = {c for c, _ in target_codes}
    for code, name in EXTRA_HOLDINGS_CODES:
        if code not in existing_codes:
            target_codes.append((code, name))

    total = len(target_codes)
    print(f"🎯 目标：{total} 只主动基金" + (f"（仅 {only_codes}）" if only_codes else ""))
    print(f"📁 输出：{holdings_dir}")
    print()

    selected = [
        (i, code) for i, (code, _name) in enumerate(target_codes, 1)
        if not only_codes or code in only_codes
    ]
    success = 0
    fail = 0
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        futures = {
            executor.submit(_fetch_one_holding, code, holdings_dir, f"[{i}/{total}] "): (i, code)
            for i, code in selected
        }
        for future in as_completed(futures):
            i, code = futures[future]
            try:
                _code, ok = future.result()
            except Exception as exc:  # noqa: BLE001
                _safe_print(f"  [{i}/{total}] ❌ {code} 持仓抓取异常: {exc}")
                fail += 1
                continue
            if ok:
                success += 1
            else:
                fail += 1

    print()
    print(f"✅ 完成：成功 {success} 失败 {fail}")


if __name__ == "__main__":
    main()
