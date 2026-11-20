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


# Google News may match a term only in the article body. Require a visible
# market reference in the headline before placing it next to a benchmark.
NEWS_TERMS = {
    "840": r"S&P.{0,2}500|Wall Street|U\.S\. stocks",
    "124": r"TSX|Canadian (?:shares|stocks|market)",
    "076": r"Ibovespa|Bovespa|Brazil(?:ian)? (?:shares|stocks|market)",
    "484": r"BMV|Mexic(?:o|an) (?:shares|stocks|market)",
    "826": r"FTSE|UK stocks|UK shares",
    "276": r"\bDAX\b|German (?:shares|stocks|market)",
    "250": r"CAC.{0,2}40|French (?:shares|stocks|market)",
    "710": r"\bJSE\b|South African (?:shares|stocks|market)",
    "356": r"Sensex|Nifty|Indian (?:shares|stocks|market)",
    "156": r"Shanghai|SSE Composite|China(?:'s)? (?:shares|stocks|market)",
    "392": r"Nikkei|Japanese (?:shares|stocks|market)",
    "410": r"KOSPI|Korea.{0,8}(?:stock|share|market)",
    "036": r"\bASX\b|Australian (?:shares|stocks|market)",
}


def headlines(rss, now, market_id):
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
        if not re.search(NEWS_TERMS[market_id], title, re.I) or title.casefold() in seen:
            continue
        seen.add(title.casefold())
        items.append({"title": title, "publisher": publisher, "url": link, "date": published.isoformat()})
    result = []
    publishers = set()
    for item in sorted(items, key=lambda h: h["date"], reverse=True):
        publisher = item["publisher"].casefold()
        if publisher not in publishers:
            result.append(item)
            publishers.add(publisher)
        if len(result) == 2:
            break
    return result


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
            row["news"] = headlines(fetch("https://news.google.com/rss/search?" + params), now, id_)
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
