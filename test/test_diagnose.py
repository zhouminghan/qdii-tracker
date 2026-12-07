"""diagnose.py 分类名与净值停滞检测的单元测试。"""
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "scripts"))

from checks import diagnose


def test_cat_label_strips_extension():
    assert diagnose._cat_label("/data/sp500.json") == "sp500"


def test_nav_regression_flags_stale_category(monkeypatch):
    monkeypatch.setattr(diagnose, "_data_files", lambda: ["/data/sp500.json"])
    monkeypatch.setattr(diagnose, "_load_cat", lambda path: {
        "series": [{"shares": [{"nav_date": "2026-12-01"}]}],
    })
    monkeypatch.setattr(diagnose, "_today", lambda: date(2026, 12, 7))

    issues = diagnose._check_nav_regression()

    assert len(issues) == 1
    assert issues[0]["category"] == "nav_stale"
    assert issues[0]["cat"] == "sp500"


def test_nav_regression_ignores_fresh_category(monkeypatch):
    monkeypatch.setattr(diagnose, "_data_files", lambda: ["/data/sp500.json"])
    monkeypatch.setattr(diagnose, "_load_cat", lambda path: {
        "series": [{"shares": [{"nav_date": "2026-12-07"}]}],
    })
    monkeypatch.setattr(diagnose, "_today", lambda: date(2026, 12, 7))

    assert diagnose._check_nav_regression() == []
