"""Collect paired, pre-release economic forecasts. Uses only public read endpoints."""

import calendar
import csv
import io
import json
import re
import statistics
import sys
import time
from datetime import UTC, date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
RECORD = ROOT / "web/public/events/record.json"
API = "https://api.elections.kalshi.com/trade-api/v2"
TOPICS = {
    "claims": ("KXJOBLESSCLAIMS", "ICSA", "CCSA"),
    "inflation": ("KXCPI", "CUSR0000SA0", "CUSR0000SA0L1E"),
    "unemployment": ("KXU3", "LNS14000000", "LNS11300000"),
}
NEIGHBORS = 24
MARKET_WEIGHT = 0.75


def utc():
    return datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def fetch(url):
    for attempt in range(3):
        try:
            request = Request(
                url,
                headers={"User-Agent": "onetil.de source research (https://onetil.de)"},
            )
            with urlopen(request, timeout=25) as response:
                return response.read().decode()
        except (OSError, TimeoutError) as exc:
            if isinstance(exc, HTTPError) and exc.code not in (429, 500, 502, 503, 504):
                raise
            if attempt == 2:
                raise OSError(f"Failed to retrieve {url}: {exc}") from exc
            time.sleep(2**attempt)


def api(path):
    return json.loads(fetch(f"{API}/{path}"))


def shift(topic, day, steps):
    if topic == "claims":
        return day + timedelta(weeks=steps)
    index = day.year * 12 + day.month - 1 + steps
    return date(index // 12, index % 12 + 1, 1)


def round_release(value, topic):
    unit = Decimal(1) if topic == "claims" else Decimal("0.1")
    return float(Decimal(str(value)).quantize(unit, rounding=ROUND_HALF_UP))


def series(topic, code, today):
    url = f"https://api.bls.gov/publicAPI/v2/timeseries/data/{code}?startyear={today.year - 8}&endyear={today.year}"
    response = json.loads(fetch(url))
    if response["status"] != "REQUEST_SUCCEEDED":
        raise ValueError(f"BLS {code}: {response.get('message')}")
    item = response["Results"]["series"][0]
    if item["seriesID"] != code:
        raise ValueError("Unexpected BLS series")
    levels = {
        date(int(r["year"]), int(r["period"][1:]), 1): Decimal(r["value"])
        for r in item["data"]
        if re.fullmatch(r"M(0[1-9]|1[0-2])", r["period"])
        and re.fullmatch(r"-?\d+(\.\d+)?", r["value"])
    }
    if topic == "inflation":
        return {
            d: round_release(100 * (v / levels[shift(topic, d, -1)] - 1), topic)
            for d, v in levels.items()
            if shift(topic, d, -1) in levels
        }
    return {d: float(v) for d, v in levels.items()}


def evidence(topic, target, signal, period, strike):
    origin = shift(topic, period, -1)
    if max(target) != origin:
        raise ValueError(
            "Target history must end exactly one period before the question"
        )
    lag = 1 if topic == "claims" else 0  # Continuing claims arrive one week later.

    def features(d):
        s = shift(topic, d, -lag)
        if topic == "inflation":
            return target[d], signal[s]
        return target[d] - target[shift(topic, d, -1)], signal[s] - signal[
            shift(topic, s, -1)
        ]

    current = features(origin)
    candidates = []
    for d in sorted(target):
        following = shift(topic, d, 1)
        if following > origin or following not in target:
            continue
        try:
            coords = features(d)
        except KeyError:
            continue
        projected = (
            target[following]
            if topic == "inflation"
            else target[origin] + target[following] - target[d]
        )
        candidates.append((d, coords, round_release(projected, topic)))
    if len(candidates) < 2 * NEIGHBORS:
        raise ValueError("Too few complete pairs of historical releases")
    scales = []
    for axis in range(2):
        values = [v[1][axis] for v in candidates]
        median = statistics.median(values)
        scales.append(
            statistics.median(abs(v - median) for v in values)
            or statistics.pstdev(values)
            or 1
        )

    def distance(entry):
        return (
            sum(((x - y) / s) ** 2 for x, y, s in zip(entry[1], current, scales)),
            -entry[0].toordinal(),
        )

    analogs = sorted(candidates, key=distance)[:NEIGHBORS]
    yes = sum(v >= strike if topic == "claims" else v > strike for _, _, v in analogs)
    signal_date = shift(topic, origin, -lag)
    return {
        "probability": (yes + 0.5) / (NEIGHBORS + 1),
        "matches": yes,
        "count": NEIGHBORS,
        "available": len(candidates),
        "origin": origin.isoformat(),
        "signalDate": signal_date.isoformat(),
        "signalValue": signal[signal_date],
        "recent": [[d.isoformat(), target[d]] for d in sorted(target)[-12:]],
        "analogs": [[d.isoformat(), v] for d, _, v in analogs],
    }


def period_of(topic, market):
    if topic == "claims":
        match = re.search(
            r"week ending ([A-Za-z]+) (\d{1,2}), (\d{4})",
            market["rules_primary"],
            re.IGNORECASE,
        )
        if match:
            return date(
                int(match[3]),
                list(calendar.month_abbr).index(match[1][:3].title()),
                int(match[2]),
            )
    else:
        match = re.fullmatch(
            TOPICS[topic][0] + r"-(\d{2})([A-Z]{3})", market["event_ticker"]
        )
        if match:
            return date(
                2000 + int(match[1]),
                list(calendar.month_abbr).index(match[2].title()),
                1,
            )
    return None


def market_quotes(topic, markets, period, now):
    quotes = []
    for m in markets:
        if (
            m["market_type"] != "binary"
            or m["status"] != "active"
            or m.get("result")
            or m["close_time"] <= now
            or m["open_time"] > now
            or m["strike_type"]
            != ("greater_or_equal" if topic == "claims" else "greater")
            or period_of(topic, m) != period
        ):
            continue
        bid, ask = float(m["yes_bid_dollars"]), float(m["yes_ask_dollars"])
        if 0 < bid <= ask < 1 and round(ask - bid, 5) <= 0.10:
            quotes.append(
                (
                    m,
                    {
                        "strike": float(m["floor_strike"]),
                        "bid": bid,
                        "ask": ask,
                        "market": round((bid + ask) / 2, 6),
                        "ticker": m["ticker"],
                    },
                )
            )
    return sorted(quotes, key=lambda pair: pair[1]["strike"])


def refresh_topic(topic, questions, today):
    family, target_id, signal_id = TOPICS[topic]
    if topic == "claims":
        csv_text = fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?id=ICSA,CCSA")
        rows = list(csv.DictReader(io.StringIO(csv_text)))

        def weekly(code):
            return {
                date.fromisoformat(r["observation_date"]): float(r[code])
                for r in rows
                if r[code] not in ("", ".")
                and r["observation_date"] >= f"{today.year - 8}-01-01"
            }

        target, signal = weekly(target_id), weekly(signal_id)
    else:
        target = series(topic, target_id, today)
        signal = series(topic, signal_id, today)
    period = shift(topic, max(target), 1)
    response = api(f"markets?series_ticker={family}&status=open&limit=100")
    if response.get("cursor"):
        raise ValueError("Incomplete market listing")
    now = utc()
    quotes = market_quotes(topic, response["markets"], period, now)
    if not quotes:
        return "No eligible two-sided quote for the next release."
    event = quotes[0][0]["event_ticker"]
    existing = next((q for q in questions if q["event"] == event), None)
    if existing:
        eligible = [pair for pair in quotes if pair[0]["ticker"] == existing["ticker"]]
        if not eligible or existing.get("settlement"):
            return "The selected question has no eligible update."
        m, quote = eligible[0]
        if (
            m["rules_primary"] != existing["rule"]
            or m["floor_strike"] != existing["strike"]
        ):
            raise ValueError("Resolution rule changed; retaining published forecast")
    else:
        m, quote = min(
            quotes,
            key=lambda pair: (
                abs(pair[1]["market"] - 0.5),
                pair[1]["ask"] - pair[1]["bid"],
                pair[0]["ticker"],
            ),
        )
    history = evidence(topic, target, signal, period, quote["strike"])
    snap = {
        "at": now,
        "bid": quote["bid"],
        "ask": quote["ask"],
        "market": quote["market"],
        "combined": round(
            MARKET_WEIGHT * quote["market"]
            + (1 - MARKET_WEIGHT) * history["probability"],
            7,
        ),
        "evidence": history,
        "ladder": [q for _, q in quotes],
    }
    if not existing:
        existing = {
            "topic": topic,
            "event": event,
            "ticker": m["ticker"],
            "period": period.isoformat(),
            "strike": quote["strike"],
            "rule": m["rules_primary"],
            "additionalRules": m["rules_secondary"],
            "first": snap,
            "settlement": None,
        }
        questions.append(existing)
    existing.update(close=m["close_time"], latest=snap)
    return None


def settle(question):
    try:
        m = api(f"markets/{question['ticker']}")["market"]
    except HTTPError as exc:
        if exc.code != 404:
            raise
        m = api(f"historical/markets/{question['ticker']}")["market"]
    if m["ticker"] != question["ticker"]:
        raise ValueError("Settlement ticker mismatch")
    if m["status"] != "finalized":
        return
    result = m.get("result")
    if not result:
        raise ValueError("Final settlement is missing an outcome")
    if result not in ("yes", "no", "scalar", "void", "all_no"):
        raise ValueError(f"Unexpected settlement result {result!r}")
    question["settlement"] = {
        "result": result if result in ("yes", "no") else "void",
        "value": m.get("expiration_value"),
        "settledAt": m.get("settlement_ts"),
        "checked": utc(),
    }


def main():
    record = (
        json.loads(RECORD.read_text())
        if RECORD.exists()
        else {"version": 1, "questions": [], "checks": {}}
    )
    errors = []
    for q in record["questions"]:
        if q["settlement"] is None and q["close"] <= utc():
            try:
                settle(q)
            except (OSError, KeyError, ValueError) as exc:
                errors.append(f"{q['ticker']}: {exc}")
    for topic in TOPICS:
        try:
            reason = refresh_topic(topic, record["questions"], datetime.now(UTC).date())
        except (OSError, ArithmeticError, IndexError, KeyError, ValueError) as exc:
            errors.append(f"{topic}: {exc}")
            reason = "Source check incomplete. The last published forecast is retained."
        record["checks"][topic] = {"at": utc(), "issue": reason}
    record["marketWeight"] = MARKET_WEIGHT
    RECORD.parent.mkdir(parents=True, exist_ok=True)
    tmp = RECORD.with_suffix(".tmp")
    tmp.write_text(json.dumps(record, separators=(",", ":"), allow_nan=False) + "\n")
    tmp.replace(RECORD)
    for problem in errors:
        print(problem, file=sys.stderr)
    print(f"{len(record['questions'])} recorded questions")
    return int(bool(errors))


if __name__ == "__main__":
    raise SystemExit(main())
