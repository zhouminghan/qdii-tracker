"""
共享常量：分类、路径、请求头、标签映射。
所有脚本统一从此模块导入，不再硬编码。
"""
from pathlib import Path

# ============================================================
# 项目路径
# ============================================================
ROOT_DIR = Path(__file__).parent.parent.parent  # qdii-tracker/
SCRIPTS_DIR = ROOT_DIR / "scripts"
DATA_DIR = ROOT_DIR / "web" / "data"
CONFIG_DIR = ROOT_DIR / "config"
HOLDINGS_DIR = DATA_DIR / "holdings"

# ============================================================
# 分类（唯一的定义处，其他地方全部 import）
# ============================================================
CATEGORIES = ["sp500", "nasdaq_passive", "active", "global_index", "global_other", "etf"]

# 场外/场内拆分：fill/enrich 支持按 scope 只跑其中一组，避免每次都全量。
OTC_CATEGORIES = ("sp500", "nasdaq_passive", "active", "global_index", "global_other")
ETF_CATEGORIES = ("etf",)

# web/data JSON 数据 schema 版本（字段演进时递增；fundctl.py check Layer 1 校验）
DATA_SCHEMA_VERSION = 1

# 需要抓取 holdings（Top10 重仓股）的分类。
# 收拢原先散落三处的重复硬编码（fundctl.py cmd_add / holdings.py / reclassify.py cmd_move），
# 改一处即全部生效。
HOLDINGS_CATEGORIES = ("active", "global_other")

# ============================================================
# 分类标签映射（原 scan_funds.py 的 label_map）
# ============================================================
CATEGORY_LABELS = {
    "sp500": "板块1 · 标普500 指数（场外）",
    "nasdaq_passive": "板块2 · 纳指100 指数（场外）",
    "active": "板块3 · 美股主动（场外·白名单精选）",
    "global_index": "板块4 · 全球非美指数（场外·白名单）",
    "global_other": "板块5 · 全球/其他 QDII（场外）",
    "etf": "板块6 · 场内 ETF",
    "exclude": "已排除",
}

# ============================================================
# 请求头（原各脚本中 LSJZ_HEADERS / HEADERS）
# ============================================================
HEADERS_EASTMONEY = {
    "User-Agent": "Mozilla/5.0",
    "Referer": "https://fundf10.eastmoney.com/",
}

HEADERS_FUND = {
    "User-Agent": "Mozilla/5.0",
    "Referer": "https://fund.eastmoney.com/",
}

# ============================================================
# fill_missing.py 的字段常量
# ============================================================
# ETF 的这些字段不应被 pingzhongdata 覆盖
ETF_SKIP_FIELDS = {"nav", "nav_date", "daily_change"}

# 这些字段每天都会变，必须强制覆盖
ALWAYS_OVERWRITE_FIELDS = {"nav", "nav_date", "daily_change"}

# ============================================================
# 份额排序优先级（原 enrich_data.py 的 share_sort_key）
# ============================================================
CURRENCY_RANK = {"人民币": 0, "美元": 1, "欧元": 2, "港币": 3}

SHARE_CLASS_RANK = {
    "A": 1, "A(美钞)": 1.5, "A(美汇)": 1.6,
    "B": 2,
    "C": 3,
    "D": 4, "E": 5, "F": 6, "T": 7,
    "H": 8, "I": 9, "Q": 10, "R": 11,
    "LOF": 20, "FOF": 21, "默认": 30,
    # 后端收费份额排末尾（坑，避免误买）
    "A(后端)": 50, "B(后端)": 51, "C(后端)": 52,
}

# ============================================================
# share dict key 标准顺序（以 270023 广发全球精选为模板）
# 所有写入 web/data/*.json 的 pipeline 脚本必须在写盘前调用
# normalize_share_keys() 确保 key 顺序一致，避免 diff 噪音。
# ============================================================
STANDARD_SHARE_KEY_ORDER = [
    "code", "name", "share_class", "currency", "fund_type",
    "nav", "nav_cum", "nav_date", "daily_change",
    "chg_1m", "chg_3m", "chg_6m", "chg_ytd", "chg_1y", "chg_2y", "chg_3y", "chg_since_inception",
    "scale", "scale_raw", "established", "manager",
    "fund_company", "fund_type_xq", "full_name",
    "buy_status", "daily_limit", "daily_purchase", "buy_status_history", "buy_rules", "sell_rules",
    "mgmt_fee", "custody_fee", "fee", "first_buy_rate", "sale_service_fee",
    "sell_status", "buy_min",
    "chg_1w", "free_hold_days", "max_sell_rate",
]

# ============================================================
# holdings/{code}.json key 标准顺序
# ============================================================
STANDARD_HOLDINGS_KEY_ORDER = [
    "code", "latest_quarter", "holdings_count", "total_weight", "heavy_count",
    "holdings", "all_quarters", "fetched_at",
]

STANDARD_HOLDING_ITEM_KEY_ORDER = [
    "rank", "stock_code", "stock_name", "weight", "shares", "market_value",
]

# ============================================================
# 网络与限速常量（收拢散落各处的硬编码）
# ============================================================
HTTP_TIMEOUT = 8          # eastmoney 请求超时（秒）
AKSHARE_TIMEOUT = 30      # akshare 数据源超时（秒）
XUEQIU_TIMEOUT = 15       # 雪球数据源超时（秒）

# 限速（秒）
RATE_LIMIT_DELAY = 0.2    # enrich / fill 逐只调用间隔
HOLDINGS_RATE_LIMIT = 0.3 # holdings 逐只调用间隔

# ETF 代码前缀（深交所/上交所）
ETF_CODE_PREFIXES = ("159", "513", "510")

# 业务阈值
HEAVY_WEIGHT_THRESHOLD = 5    # 重仓股占比阈值 %
SALES_FEE_THRESHOLD = 0.05    # 销售服务费阈值
NEW_FUND_DAYS = 3             # 新基金容忍天数
STALE_DATA_DAYS = 3           # 数据过期天数
ERROR_MSG_LENGTH = 200        # 错误信息截断长度

# ============================================================
# 物理换算常量
# ============================================================
OZ_TO_GRAM = 31.1034768       # 1 金衡盎司 = 31.1034768 克
