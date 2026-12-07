"""
共享工具函数：安全转浮点、JSON 读写、北京时间、generated_at bump、规模解析、key 归一化。
所有脚本统一从此模块导入，消除重复实现。
"""
import json
import os
import re
import signal
import threading
import time
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo

from core.constants import CATEGORIES, DATA_DIR, HTTP_TIMEOUT, STANDARD_SHARE_KEY_ORDER, STANDARD_HOLDINGS_KEY_ORDER, STANDARD_HOLDING_ITEM_KEY_ORDER

# ==================== 北京时间 ====================
BEIJING_TZ = ZoneInfo("Asia/Shanghai")


def beijing_now() -> datetime:
    """获取当前北京时间"""
    return datetime.now(BEIJING_TZ)


def beijing_now_iso() -> str:
    """获取当前北京时间的 ISO 格式字符串"""
    return beijing_now().isoformat()


def beijing_year() -> int:
    """获取当前北京时间年份"""
    return beijing_now().year


def beijing_year_start() -> datetime:
    """
    获取今年1月1日北京时间 00:00:00。
    返回 naive datetime（无时区标记），与 pd.to_datetime 默认行为一致，
    避免 aware/naive 比较报错。
    """
    now = beijing_now()
    return now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0, tzinfo=None)


def to_float(v):
    """
    安全转浮点（合并 3 份略有不同的实现）。
    - enrich_data.py: 不检查 pd.isna
    - fill_missing.py: 检查 v == "null" 但不检查 pd.isna
    - refresh_purchase.py: 检查 pd.isna 但不检查 v == "null"
    合并版：同时检查 pd.isna + NaN + "null"，取最完整逻辑。
    """
    if v is None:
        return None
    # pandas NA/NaN 检查（pd.NA 不支持 == 比较，必须先 isinstance/pd.isna）
    try:
        import pandas as pd
        if isinstance(v, float) and pd.isna(v):
            return None
        if pd.api.types.is_scalar(v) and pd.isna(v):
            return None
    except (ImportError, TypeError, ValueError):
        pass
    if v == "" or v == "null":
        return None
    try:
        # 预处理：去掉 % 和千分位逗号
        s = str(v).replace("%", "").replace(",", "").strip()
        f = float(s)
        # NaN 是唯一不等于自身的值
        if f != f:
            return None
        return f
    except (ValueError, TypeError):
        return None


def safe_float(v):
    """不带清洗的最小安全转浮点：失败或 NaN 返回 None。

    与 to_float 的差别：不剥离 % / 千分位，也不处理 pandas NA。
    供解析 CSV/JSON 数字字段的模块共用，避免各自再写一遍 float()。
    """
    try:
        number = float(v)
        return number if number == number else None
    except (TypeError, ValueError):
        return None


def read_json(path: Path) -> dict:
    """统一 JSON 读取"""
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def iter_category_shares(data_dir=None, categories=None):
    """遍历各分类文件里的 (category, share)，跳过不存在或损坏的文件。"""
    for category, data in _load_categories(data_dir, categories):
        for series in data.get("series", []):
            for share in series.get("shares", []):
                if isinstance(share, dict):
                    yield category, share


def iter_category_series(data_dir=None, categories=None):
    """遍历各分类文件里的 (category, series)，跳过不存在或损坏的文件。"""
    for category, data in _load_categories(data_dir, categories):
        for series in data.get("series", []):
            if isinstance(series, dict):
                yield category, series


def _load_categories(data_dir=None, categories=None):
    data_dir = data_dir or DATA_DIR
    categories = categories or CATEGORIES
    for category in categories:
        path = data_dir / f"{category}.json"
        if not path.exists():
            continue
        try:
            yield category, read_json(path)
        except (OSError, ValueError):
            continue


def write_json(path: Path, data: dict, compact: bool = False):
    """原子写入：先写临时文件，fsync 后 rename，防止半写文件。

    compact=True 时输出紧凑单行 JSON（separators 无空格），供大体积目录文件使用；
    默认 indent=2，保持人类可读。两种模式都追加末尾换行。
    """
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        if compact:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
        f.flush()
        os.fsync(f.fileno())
    tmp.replace(path)  # 原子 rename (POSIX)


def write_snapshot(path: Path, payload: dict, label: str) -> dict:
    """写快照；payload 为 None 时打印失败并退出。"""
    if payload is None:
        print(f"❌ {label}：数据源失败且无历史快照，跳过写入")
        raise SystemExit(1)
    write_json(path, payload)
    return payload


def call_ak(func, timeout, *args, **kwargs):
    """给 akshare/雪球调用加超时。
    signal.alarm 仅在主线程可用；fill 的 Pass 3/4 在子线程里跑逐只接口，
    子线程直接调用（不加超时），避免静默失败导致 YTD/成立来永远补不上。
    """
    if threading.current_thread() is not threading.main_thread():
        return func(*args, **kwargs)

    def handler(signum, frame):
        raise TimeoutError(f"akshare.{func.__name__} 超时 ({timeout}s)")
    old = signal.signal(signal.SIGALRM, handler)
    signal.alarm(timeout)
    try:
        return func(*args, **kwargs)
    finally:
        signal.alarm(0)
        signal.signal(signal.SIGALRM, old)


def make_timeout_caller(timeout):
    """返回绑定了超时的调用器，消除 sources/ 里重复的 _call_ak 包装。"""
    return lambda func, *args, **kwargs: call_ak(func, timeout, *args, **kwargs)


class RequestPacer:
    """线程安全的全局请求起搏器，把并发请求展开成均匀的速率上限。"""

    def __init__(self, min_interval: float):
        self._min_interval = min_interval
        self._lock = threading.Lock()
        self._next = 0.0

    def wait(self):
        with self._lock:
            now = time.monotonic()
            delay = max(0.0, self._next - now)
            self._next = max(now, self._next) + self._min_interval
        if delay:
            time.sleep(delay)


def requests_get(url, headers=None, timeout=None, retries=2, backoff=0.5):
    """带重试的 GET，只对瞬时故障（超时 / 5xx / 429 / 连接重置）重试；
    DNS 解析失败与 4xx 视为永久性立即放弃。失败静默返回 None，由调用方处理。"""
    import time
    import requests

    timeout = timeout if timeout is not None else HTTP_TIMEOUT
    for attempt in range(retries + 1):
        try:
            r = requests.get(url, headers=headers, timeout=timeout)
            if r.status_code == 200:
                return r
            # 仅对 5xx / 429 重试，其余 4xx 永久失败
            if r.status_code not in (429, 500, 502, 503, 504):
                return None
        except requests.exceptions.Timeout:
            pass
        except requests.exceptions.ConnectionError as e:
            # DNS 解析失败（无网络）是永久性故障，不重试，避免离线 check 卡 30s
            if "nodename nor servname" in str(e) or "NameResolution" in str(e):
                return None
        except Exception:  # noqa: BLE001
            pass
        if attempt < retries:
            time.sleep(backoff * (attempt + 1))
    return None


def bump_generated_at(meta_fp: Path = None, data_dir: Path = None, now_str: str = None):
    """
    更新 meta.json 的 generated_at（各数据文件不再写 generated_at，避免 diff 噪音；
    前端只用 meta.generated_at 做版本戳 / 陈旧检测）。
    """
    if not now_str:
        now_str = beijing_now_iso()
    if not data_dir:
        data_dir = DATA_DIR
    if not meta_fp:
        meta_fp = data_dir / "meta.json"

    # 仅更新 meta.json（各数据文件不再写 generated_at，避免每次 diff 噪音；
    # 前端只用 meta.generated_at 做版本戳 / 陈旧检测）
    if meta_fp.exists():
        meta = read_json(meta_fp)
        meta["generated_at"] = now_str
        write_json(meta_fp, meta)


def calc_series_scale(shares: list) -> float:
    """
    计算一个系列（series）的规模：优先取 A/默认 类人民币份额的 scale，
    否则取任意有 scale 的份额。

    收拢原先散落两处的重复实现（enrich.py / reclassify.py 各自写一遍
    同一条业务规则），改一处即全部生效。注意 fill.py 的写回逻辑有额外的
    防回退保护（仅当新规模非空才覆盖），与这两处不完全等价，故未纳入收拢。
    """
    a_rmb = [s for s in shares
             if s.get("share_class") in ("A", "默认")
             and s.get("currency", "人民币") == "人民币"]
    if a_rmb:
        scale = a_rmb[0].get("scale")
        if scale:
            return scale
    return next((s.get("scale") for s in shares if s.get("scale")), 0)


def category_aggregates(series: list) -> tuple[int, float]:
    """返回分类的 (series_count, total_scale)，供写盘与门禁共用同一口径。"""
    total = round(sum(s.get("series_scale") or 0 for s in series), 2)
    return len(series), total


def parse_scale(scale_str: str) -> float:
    """
    解析规模字符串 '31.11亿' -> 31.11（亿元）。
    原逻辑来自 enrich_data.py。
    """
    if not scale_str or scale_str in ("--", "<NA>", "nan", "NaN"):
        return None
    s = str(scale_str).strip()
    m = re.match(r"([\d.]+)\s*(亿|万)", s)
    if not m:
        return None
    num = float(m.group(1))
    unit = m.group(2)
    if unit == "万":
        num = num / 10000
    return num


def normalize_share_keys(data: dict) -> dict:
    """
    按 STANDARD_SHARE_KEY_ORDER 重排所有 series→shares 的 key 顺序。
    不影响数据值，不增删 key。调用方应传入 data dict（顶层含 series 字段），
    原地修改 data 后返回。
    用于所有 pipeline 写盘前，确保各分类数据文件 key 顺序一致。
    """
    for series in data.get("series", []):
        for i, share in enumerate(series.get("shares", [])):
            ordered = {}
            # 先按标准顺序放已有 key
            for k in STANDARD_SHARE_KEY_ORDER:
                if k in share:
                    ordered[k] = share[k]
            # 再放标准顺序中没有的额外 key（如 error）
            for k in share:
                if k not in STANDARD_SHARE_KEY_ORDER:
                    ordered[k] = share[k]
            series["shares"][i] = ordered
    return data


def normalize_holdings_keys(data: dict) -> dict:
    """
    按 STANDARD_HOLDINGS_KEY_ORDER 重排 holdings/{code}.json 的顶层 key 顺序，
    并对 holdings / all_quarters 中各季度条目按 STANDARD_HOLDING_ITEM_KEY_ORDER 重排。
    不影响数据值，不增删 key。原地修改 data 后返回。
    """
    # 1. 重排顶层 key
    ordered = {}
    for k in STANDARD_HOLDINGS_KEY_ORDER:
        if k in data:
            ordered[k] = data[k]
    for k in data:
        if k not in STANDARD_HOLDINGS_KEY_ORDER:
            ordered[k] = data[k]
    # 写回 data（原地修改）
    data.clear()
    data.update(ordered)

    # 2. 重排 holdings 数组中每个条目
    for i, item in enumerate(data.get("holdings", [])):
        item_ordered = {}
        for k in STANDARD_HOLDING_ITEM_KEY_ORDER:
            if k in item:
                item_ordered[k] = item[k]
        for k in item:
            if k not in STANDARD_HOLDING_ITEM_KEY_ORDER:
                item_ordered[k] = item[k]
        data["holdings"][i] = item_ordered

    # 3. 重排 all_quarters 中每个季度的条目
    for quarter, items in data.get("all_quarters", {}).items():
        for i, item in enumerate(items):
            item_ordered = {}
            for k in STANDARD_HOLDING_ITEM_KEY_ORDER:
                if k in item:
                    item_ordered[k] = item[k]
            for k in item:
                if k not in STANDARD_HOLDING_ITEM_KEY_ORDER:
                    item_ordered[k] = item[k]
            data["all_quarters"][quarter][i] = item_ordered

    return data


def fetch_and_save_holdings(code: str, holdings_dir, fetch_fn, print_prefix: str = "") -> bool:
    """抓取单只基金的持仓并写盘。收拢 holdings.py / reclassify.py 两处重复的
    fetch→normalize→write→log 链条。返回 True=成功。"""
    result = fetch_fn(code)
    if result and "error" not in result:
        normalize_holdings_keys(result)
        write_json(holdings_dir / f"{code}.json", result)
        top3 = result["holdings"][:3] if result["holdings"] else []
        top_str = " | ".join(f"{h['stock_name']} {h['weight']}%" for h in top3)
        print(f"  {print_prefix}✅ holdings/{code}.json - {top_str}")
        return True
    else:
        err = (result or {}).get("error", "无数据") if result else "无数据"
        print(f"  {print_prefix}⚠️  holdings/{code}.json 抓取失败: {err[:80]}")
        return False
