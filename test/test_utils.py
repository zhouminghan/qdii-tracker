"""单元测试：core/utils.py 的纯函数"""
import json
import sys
import time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "scripts"))

import requests

from core.utils import (
    to_float, read_json, write_json, parse_scale, calc_series_scale, category_aggregates,
    call_ak, requests_get, normalize_share_keys, normalize_holdings_keys,
    bump_generated_at,
)


class _FakeResp:
    def __init__(self, status_code):
        self.status_code = status_code


def test_to_float_None():
    assert to_float(None) is None

def test_to_float_empty():
    assert to_float("") is None
    assert to_float("null") is None

def test_to_float_valid():
    assert to_float("1.5") == 1.5
    assert to_float("0") == 0.0
    assert to_float("-3.14") == -3.14
    assert to_float("1,234.5") == 1234.5
    assert to_float("12.5%") == 12.5

def test_to_float_invalid():
    assert to_float("---") is None
    assert to_float("abc") is None
    assert to_float("  ") is None
    assert to_float(True) is None
    assert to_float(float("nan")) is None

def test_parse_scale():
    assert parse_scale("31.11亿") == 31.11
    assert parse_scale("5000万") == 0.5
    assert parse_scale("--") is None
    assert parse_scale(None) is None
    assert parse_scale("31.11亿份") == 31.11
    assert parse_scale("") is None
    assert parse_scale("nan") is None


def test_category_aggregates_rounds_scale_and_counts_series():
    series = [
        {"series_scale": 1.5},
        {"series_scale": None},
        {"series_scale": 2.5},
    ]
    assert category_aggregates(series) == (3, 4.0)

def test_calc_series_scale():
    shares = [
        {"share_class": "A", "currency": "人民币", "scale": 10.5},
        {"share_class": "C", "currency": "人民币", "scale": 3.0},
    ]
    assert calc_series_scale(shares) == 10.5

def test_calc_series_scale_fallback_when_a_missing_scale():
    # A 类人民币份额存在但无规模时，应回退到其它有规模的份额，而不是返回 0
    shares = [
        {"share_class": "A", "currency": "人民币", "scale": None},
        {"share_class": "C", "currency": "人民币", "scale": 3.0},
    ]
    assert calc_series_scale(shares) == 3.0

def test_write_read_json(tmp_path):
    data = {"key": "value", "nested": {"a": 1}}
    fp = tmp_path / "test.json"
    write_json(fp, data)
    result = read_json(fp)
    assert result == data


def test_call_ak_returns_in_main_thread():
    # 主线程走 signal 超时路径，快速函数应正常返回
    assert call_ak(lambda: 7, timeout=5) == 7


def test_call_ak_returns_in_worker_thread():
    # fill 的 Pass 3/4 在子线程跑逐只接口，不能因 signal 不可用而静默失败
    import threading

    result = {}

    def target():
        result["v"] = call_ak(lambda: 42, timeout=5)

    t = threading.Thread(target=target)
    t.start()
    t.join()
    assert result["v"] == 42

def test_write_json_atomic(tmp_path):
    """写入后不应有 .tmp 残留文件。"""
    fp = tmp_path / "test.json"
    write_json(fp, {"x": 1})
    tmp_files = list(tmp_path.glob("*.tmp"))
    assert len(tmp_files) == 0


def test_write_json_compact_single_line(tmp_path):
    """compact 模式应输出无缩进的单行 JSON，且末尾换行。"""
    fp = tmp_path / "compact.json"
    write_json(fp, {"a": 1, "b": [1, 2]}, compact=True)
    text = fp.read_text(encoding="utf-8")
    assert "\n" not in text.rstrip("\n")
    assert text.endswith("\n")
    assert text.rstrip("\n") == '{"a":1,"b":[1,2]}'


def test_requests_get_returns_response_on_200(monkeypatch):
    calls = {"n": 0}

    def fake_get(url, headers=None, timeout=None):
        calls["n"] += 1
        return _FakeResp(200)

    monkeypatch.setattr(requests, "get", fake_get)
    monkeypatch.setattr(time, "sleep", lambda _: None)
    r = requests_get("http://example.test", backoff=0)
    assert r is not None and r.status_code == 200
    assert calls["n"] == 1


def test_requests_get_retries_transient_then_returns_none(monkeypatch):
    calls = {"n": 0}

    def fake_get(url, headers=None, timeout=None):
        calls["n"] += 1
        return _FakeResp(500)

    monkeypatch.setattr(requests, "get", fake_get)
    monkeypatch.setattr(time, "sleep", lambda _: None)
    assert requests_get("http://example.test", backoff=0) is None
    assert calls["n"] == 3  # retries=2 → 3 attempts


def test_requests_get_no_retry_on_permanent_4xx(monkeypatch):
    calls = {"n": 0}

    def fake_get(url, headers=None, timeout=None):
        calls["n"] += 1
        return _FakeResp(404)

    monkeypatch.setattr(requests, "get", fake_get)
    monkeypatch.setattr(time, "sleep", lambda _: None)
    assert requests_get("http://example.test", backoff=0) is None
    assert calls["n"] == 1


def test_requests_get_no_retry_on_dns_failure(monkeypatch):
    calls = {"n": 0}

    def fake_get(url, headers=None, timeout=None):
        calls["n"] += 1
        raise requests.exceptions.ConnectionError("nodename nor servname")

    monkeypatch.setattr(requests, "get", fake_get)
    monkeypatch.setattr(time, "sleep", lambda _: None)
    assert requests_get("http://example.test", backoff=0) is None
    assert calls["n"] == 1


def test_normalize_share_keys_orders_standard_first():
    data = {"series": [{"shares": [{"nav": 1.0, "code": "x", "name": "y", "custom": 9}]}]}
    normalize_share_keys(data)
    keys = list(data["series"][0]["shares"][0].keys())
    assert keys == ["code", "name", "nav", "custom"]


def test_normalize_holdings_keys_orders_top_and_items():
    data = {
        "all_quarters": {"Q1": [{"weight": 5, "rank": 1}]},
        "holdings": [{"stock_name": "A", "rank": 1, "weight": 5}],
        "code": "x",
        "latest_quarter": "Q1",
    }
    normalize_holdings_keys(data)
    assert list(data.keys()) == ["code", "latest_quarter", "holdings", "all_quarters"]
    assert list(data["holdings"][0].keys()) == ["rank", "stock_name", "weight"]
    assert list(data["all_quarters"]["Q1"][0].keys()) == ["rank", "weight"]


def test_bump_generated_at_updates_meta_only(tmp_path):
    meta = tmp_path / "meta.json"
    meta.write_text(json.dumps({"generated_at": "old", "schema_version": 1}), encoding="utf-8")
    bump_generated_at(meta_fp=meta, now_str="2026-11-28T00:00:00+08:00")
    updated = json.loads(meta.read_text(encoding="utf-8"))
    assert updated["generated_at"] == "2026-11-28T00:00:00+08:00"
    assert updated["schema_version"] == 1


if __name__ == "__main__":
    import pytest
    pytest.main([__file__, "-v"])
