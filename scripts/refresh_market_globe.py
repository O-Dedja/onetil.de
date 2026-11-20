"""Publish completed local benchmark sessions and optional market-specific RSS headlines."""
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "web/public/studies/market-closes.json"
# Natural Earth numeric ID, market, benchmark, provider symbol, exchange clock, news query.
MARKETS = [
    ("840", "United States", "S&P 500", "^GSPC", "America/New_York", '"S&P 500" stocks'),
    ("124", "Canada", "S&P/TSX Composite", "^GSPTSE", "America/Toronto", '"TSX Composite" stocks'),
    ("076", "Brazil", "Ibovespa", "^BVSP", "America/Sao_Paulo", 'Ibovespa stocks'),
    ("484", "Mexico", "S&P/BMV IPC", "^MXX", "America/Mexico_City", '"S&P/BMV IPC"'),
    ("826", "United Kingdom", "FTSE 100", "^FTSE", "Europe/London", '"FTSE 100" shares'),
    ("276", "Germany", "DAX", "^GDAXI", "Europe/Berlin", 'DAX German stocks'),
    ("250", "France", "CAC 40", "^FCHI", "Europe/Paris", '"CAC 40" stocks'),
    ("710", "South Africa", "FTSE/JSE Top 40", "^J200.JO", "Africa/Johannesburg", '"JSE Top 40" shares'),
    ("356", "India", "BSE SENSEX", "^BSESN", "Asia/Kolkata", 'Sensex stocks'),
    ("156", "China", "Shanghai Composite", "000001.SS", "Asia/Shanghai", '"Shanghai Composite" stocks'),
    ("392", "Japan", "Nikkei 225", "^N225", "Asia/Tokyo", '"Nikkei 225" stocks'),
    ("410", "South Korea", "KOSPI", "^KS11", "Asia/Seoul", 'KOSPI stocks'),
    ("036", "Australia", "S&P/ASX 200", "^AXJO", "Australia/Sydney", '"ASX 200" shares'),
]


def fetch(url):
    request = Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; onetil/1.0; +https://onetil.de)"})
    with urlopen(request, timeout=14) as response:
        return response.read(2_000_000)


def closes(chart, symbol, zone, now):
    result = chart["chart"]["result"][0]
    meta = result["meta"]
    if meta["symbol"].upper() != symbol.upper():
        raise ValueError("unexpected benchmark")
    tz = ZoneInfo(zone)
    today = now.astimezone(tz).date()
    session_end = meta.get("currentTradingPeriod", {}).get("regular", {}).get("end")
    confirmed_today = False
    if session_end:
        end = datetime.fromtimestamp(session_end, tz)
        confirmed_today = end.date() == today and now >= end + timedelta(hours=1)
    history = {}
    for ts, value in zip(result["timestamp"], result["indicators"]["quote"][0]["close"], strict=True):
        day = datetime.fromtimestamp(ts, tz).date()
        if day > today or (day == today and not confirmed_today):
            continue
        if value is None:
            continue
        if type(value) not in (float, int) or not math.isfinite(value) or value <= 0:
            raise ValueError("invalid index close")
        history[day.isoformat()] = value
    if len(history) < 2:
        raise ValueError("fewer than two completed sessions")
    return [{"date": d, "value": history[d]} for d in sorted(history)[-22:]]


def headlines(rss, now):
    items = []
    seen = set()
    for item in ET.fromstring(rss).findall("./channel/item"):
        title = (item.findtext("title") or "").strip()
        publisher = (item.findtext("source") or "").strip()
        link = (item.findtext("link") or "").strip()
        try:
            published = parsedate_to_datetime(item.findtext("pubDate") or "").astimezone(timezone.utc)
        except (ValueError, TypeError, OverflowError):
            continue
        if not now - timedelta(days=5) <= published <= now or not publisher:
            continue
        url = urlsplit(link)
        if url.scheme != "https" or url.netloc != "news.google.com":
            continue
        title = re.sub(r"<[^>]+>", "", title.removesuffix(" - " + publisher)).strip()
        if not title or title.casefold() in seen:
            continue
        seen.add(title.casefold())
        items.append({"title": title, "publisher": publisher, "url": link, "date": published.isoformat()})
    return sorted(items, key=lambda h: h["date"], reverse=True)[:2]


def main():
    now = datetime.now(timezone.utc)
    previous = json.loads(OUTPUT.read_text()) if OUTPUT.exists() else {"markets": []}
    old = {m["id"]: m for m in previous["markets"]}
    markets = []
    failures = 0
    for id_, name, benchmark, symbol, zone, query in MARKETS:
        archived = old.get(id_, {})
        row = {"id": id_, "name": name, "benchmark": benchmark, "zone": zone,
               "source": "https://finance.yahoo.com/quote/" + quote(symbol, safe="") + "/history/",
               "history": archived.get("history", []), "retrieved": archived.get("retrieved"), "news": []}
        try:
            url = "https://query1.finance.yahoo.com/v8/finance/chart/" + quote(symbol, safe="")
            history = closes(json.loads(fetch(url + "?range=3mo&interval=1d")), symbol, zone, now)
            if row["history"] and history[-1]["date"] < row["history"][-1]["date"]:
                raise ValueError("provider returned an older snapshot")
            row.update(history=history, retrieved=now.isoformat(), status="ok")
        except Exception as exc:
            failures += 1
            row["status"] = "retained" if row["history"] else "unavailable"
            print(f"::warning::{name} price: {exc}", flush=True)
        try:
            params = urlencode({"q": query + " when:5d", "hl": "en-US", "gl": "US", "ceid": "US:en"})
            row["news"] = headlines(fetch("https://news.google.com/rss/search?" + params), now)
        except Exception as exc:
            print(f"::warning::{name} news: {exc}", flush=True)
            row["news"] = [h for h in archived.get("news", []) if datetime.fromisoformat(h["date"]) >= now - timedelta(days=5)]
        markets.append(row)
        print(f"{name}: {row['status']}, {len(row['history'])} closes, {len(row['news'])} headlines", flush=True)
    if not any(m["history"] for m in markets):
        raise SystemExit("No genuine observations to publish")
    OUTPUT.write_text(json.dumps({"checked": now.isoformat(), "markets": markets}, indent=2, ensure_ascii=False) + "\n")
    return int(failures > 0)


if __name__ == "__main__":
    sys.exit(main())
