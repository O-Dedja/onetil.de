"""Market color must never be based on a still-open session."""
import importlib.util
from datetime import datetime, timezone
from pathlib import Path

import pytest

script = Path(__file__).resolve().parents[2] / "scripts/refresh_market_globe.py"
spec = importlib.util.spec_from_file_location("market_refresh", script)
globe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(globe)


def utc(day, hour):
    return datetime(2026, 11, day, hour, tzinfo=timezone.utc)


def test_completed_sessions_and_exchange_clock():
    # Tokyo trade-day bars may be timestamped on the preceding UTC date.
    times = [utc(day, 23).timestamp() for day in [16, 17, 18, 19]]
    result = {
        "meta": {"symbol": "A", "currentTradingPeriod": {"regular": {"end": utc(20, 6).timestamp()}}},
        "timestamp": times,
        "indicators": {"quote": [{"close": [10, None, 12, 13]}]},
    }
    chart = {"chart": {"result": [result]}}
    before = globe.closes(chart, "A", "Asia/Tokyo", utc(20, 6))
    assert before == [{"date": "2026-11-17", "value": 10}, {"date": "2026-11-19", "value": 12}]
    after = globe.closes(chart, "A", "Asia/Tokyo", utc(20, 8))
    assert after[-1] == {"date": "2026-11-20", "value": 13}
    with pytest.raises(ValueError, match="unexpected benchmark"):
        globe.closes(chart, "B", "Asia/Tokyo", utc(20, 8))


def test_news_requires_a_matching_title_recent_date_and_https_source():
    def item(title, outlet, day, url):
        return (f"<item><title>{title}</title><source>{outlet}</source><link>{url}</link>"
                f"<pubDate>{day} Nov 2026 08:00:00 GMT</pubDate></item>")
    link = "https://news.google.com/rss/articles/test"
    items = [
        item("DAX rises", "One", 20, link),
        item("DAX outlook", "One", 19, link),
        item("German shares climb", "Two", 19, link),
        item("Other market", "Three", 20, link),
        item("DAX declines", "Four", 10, link),
        item("DAX stocks", "Five", 20, "http://example.org/"),
    ]
    feed = "<rss><channel>" + "".join(items) + "</channel></rss>"
    assert [h["publisher"] for h in globe.headlines(feed, utc(20, 12), "276")] == ["One", "Two"]
