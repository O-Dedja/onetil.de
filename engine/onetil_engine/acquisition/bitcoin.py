"""Coinbase Exchange BTC-USD closing trades in complete UTC daily candles.

Public market-data endpoint: no API key. A close is the final traded price in
that exchange's UTC candle, not a consolidated global fixing or a return.
"""
from __future__ import annotations

import itertools
import json
import math
import time
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE = "https://api.exchange.coinbase.com/products/BTC-USD/candles"


def parse_candles(rows, today):
    points = {}
    for row in rows:
        if len(row) != 6:
            raise ValueError("Coinbase candle must contain timestamp, low, high, open, close, volume")
        timestamp, low, high, opening, close, volume = row
        moment = datetime.fromtimestamp(timestamp, UTC)
        if moment.date() >= today:
            continue
        if moment.hour or moment.minute or moment.second:
            raise ValueError("Coinbase daily candles must start at UTC midnight")
        if not all(isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) for v in row):
            raise ValueError("Coinbase candle contains a nonfinite value")
        if not 0 < low <= min(opening,close) <= max(opening,close) <= high or volume < 0:
            raise ValueError("Coinbase candle has invalid prices or volume")
        points[moment.date().isoformat()] = {"date": moment.date().isoformat(), "value": float(close)}
    return sorted(points.values(), key=lambda p:p["date"])


def validate_history(points, today):
    if len(points) < 730:
        raise ValueError("Bitcoin needs at least two years of complete daily history")
    dates = [datetime.fromisoformat(p["date"]).date() for p in points]
    if any(b-a != timedelta(days=1) for a,b in itertools.pairwise(dates)):
        raise ValueError("Coinbase history has a gap; no missing candles are imputed")
    if (today-dates[-1]).days != 1:
        raise ValueError("Coinbase has not published yesterday's complete UTC candle")


def fetch_bitcoin_daily(now=None, previous=None):
    now = now or datetime.now(UTC)
    today = now.astimezone(UTC).date()
    first = today-timedelta(days=4*366)
    points = {p["date"]:p for p in previous or [] if first.isoformat() <= p["date"] < today.isoformat()}
    # Recheck the most recent week, while retaining verified older observations.
    start = max(first, datetime.fromisoformat(max(points)).date()-timedelta(days=7)) if len(points)>=730 else first
    if len(points)<730:
        points = {}
    while start < today:
        end = min(start+timedelta(days=200),today)
        query = urlencode({"granularity":86400,"start":start.isoformat()+"T00:00:00Z","end":end.isoformat()+"T00:00:00Z"})
        request = Request(BASE+"?"+query,headers={"User-Agent":"onetil.de public forecasting notebook","Accept":"application/json"})
        with urlopen(request,timeout=45) as response:
            rows = json.load(response)
        if not isinstance(rows,list):
            raise TypeError("Coinbase returned an unexpected candle response")
        for point in parse_candles(rows,today):
            if first.isoformat() <= point["date"] < today.isoformat():
                points[point["date"]] = point
        start = end
        if start < today:
            time.sleep(0.4)  # Respect the public endpoint's request-rate limit.
    observations = sorted(points.values(),key=lambda p:p["date"])
    validate_history(observations,today)
    return {"observations":observations,"provenance":{
        "source":"Coinbase Exchange", "datasetName":"BTC-USD daily closing trade price",
        "sourceUrl":"https://docs.cdp.coinbase.com/exchange/reference/exchangerestapi_getproductcandles",
        "apiUrl":BASE,"retrievedAt":now.isoformat(),"frequency":"daily","units":"USD",
        "geography":"Coinbase Exchange BTC-USD market", "lastObservation":observations[-1]["date"],
        "transformation":"Final traded price (close) in each complete 86400-second BTC-USD UTC candle; current UTC day excluded; one exchange, not a global fixing",
        "missingValueTreatment":"No imputation. Missing or delayed daily candles fail refresh and retain the previous complete comparison.",
    }}
