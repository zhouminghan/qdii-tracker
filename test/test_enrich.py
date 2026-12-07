"""enrich.py 并行抓取与结果归并的单元测试。"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "scripts"))

from pipeline import enrich


def test_fetch_all_xueqiu_details_returns_every_code(monkeypatch):
    monkeypatch.setattr(
        enrich, "fetch_basic_info",
        lambda code: {"scale_raw": f"{code}亿", "manager": f"经理{code}"},
    )
    monkeypatch.setattr(
        enrich, "fetch_fee_detail",
        lambda code: {"first_buy_rate": 1.5, "free_hold_days": 7},
    )

    basic, fee = enrich._fetch_all_xueqiu_details(["000001", "000002", "000003"])

    assert set(basic) == {"000001", "000002", "000003"}
    assert set(fee) == {"000001", "000002", "000003"}
    assert basic["000002"]["scale_raw"] == "000002亿"
    assert fee["000001"]["free_hold_days"] == 7


def test_fetch_all_xueqiu_details_tolerates_failures(monkeypatch):
    def flaky_basic(code):
        if code == "000002":
            raise RuntimeError("雪球超时")
        return {"scale_raw": f"{code}亿"}

    monkeypatch.setattr(enrich, "fetch_basic_info", flaky_basic)
    monkeypatch.setattr(enrich, "fetch_fee_detail", lambda code: {"first_buy_rate": None})

    basic, fee = enrich._fetch_all_xueqiu_details(["000001", "000002"])

    assert set(basic) == {"000001", "000002"}
    assert basic["000002"].get("error")
    assert fee["000002"] == {"first_buy_rate": None}
