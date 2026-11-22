import unittest
from copy import deepcopy
from datetime import date, timedelta
from unittest.mock import patch

import refresh_event_forecasts as events


class EventForecastTests(unittest.TestCase):
    def test_next_release_and_reporting_precision(self):
        self.assertEqual(
            events.shift("inflation", date(2026, 12, 1), 1), date(2027, 1, 1)
        )
        self.assertEqual(events.round_release(-0.05, "inflation"), -0.1)
        self.assertEqual(
            events.period_of(
                "claims", {"rules_primary": "for the week ending Nov 21, 2026,"}
            ),
            date(2026, 11, 21),
        )

    def test_ties_matching_missing_weeks_and_lookahead(self):
        today = date(2026, 11, 21)
        target = {today - timedelta(weeks=i): 200000 for i in range(1, 90)}
        # Continuing claims arrive later than initial claims.
        signal = {today - timedelta(weeks=i): 1500000 for i in range(2, 90)}
        missing = today - timedelta(weeks=15)
        del target[missing]
        e = events.evidence("claims", target, signal, today, 200000)
        self.assertEqual(e["matches"], 24)
        self.assertEqual(e["signalDate"], (today - timedelta(weeks=2)).isoformat())
        self.assertFalse(
            {
                missing.isoformat(),
                (missing - timedelta(weeks=1)).isoformat(),
                (missing + timedelta(weeks=1)).isoformat(),
            }
            & {d for d, _ in e["analogs"]}
        )
        with self.assertRaises(ValueError):
            events.evidence("claims", {**target, today: 201000}, signal, today, 200000)
        dates = [
            events.shift("unemployment", date(2026, 11, 1), -i) for i in range(1, 90)
        ]
        u = events.evidence(
            "unemployment",
            dict.fromkeys(dates, 4.0),
            dict.fromkeys(dates, 60.0),
            date(2026, 11, 1),
            4.0,
        )
        self.assertEqual(u["matches"], 0)  # Above, not at least.

    def test_wide_missing_and_closed_quotes_and_frozen_first(self):
        period = date(2026, 11, 1)
        days = [events.shift("unemployment", period, -i) for i in range(1, 90)]
        q = {
            "market_type": "binary",
            "status": "active",
            "result": "",
            "close_time": "2026-12-04T13:29:00Z",
            "open_time": "2026-11-01T10:00:00Z",
            "strike_type": "greater",
            "event_ticker": "KXU3-26NOV",
            "ticker": "KXU3-26NOV-T4.1",
            "floor_strike": 4.1,
            "yes_bid_dollars": "0.45",
            "yes_ask_dollars": "0.50",
            "rules_primary": "Above 4.1%",
            "rules_secondary": "",
        }
        now = "2026-11-22T10:00:00Z"
        with (
            patch.object(events, "utc", return_value=now),
            patch.object(events, "series", return_value=dict.fromkeys(days, 4.0)),
            patch.object(events, "api", return_value={"markets": [q]}) as source,
        ):
            questions = []
            events.refresh_topic("unemployment", questions, period)
            original = deepcopy(questions[0]["first"])
            q["yes_bid_dollars"], q["yes_ask_dollars"] = ".2", ".21"
            competing = {
                **q,
                "ticker": "other",
                "floor_strike": 4.0,
                "yes_bid_dollars": ".45",
                "yes_ask_dollars": ".51",
            }
            source.return_value = {"markets": [competing, q]}
            events.refresh_topic("unemployment", questions, period)
            self.assertEqual(len(questions), 1)
            self.assertEqual(questions[0]["first"], original)
            self.assertEqual(questions[0]["latest"]["market"], 0.205)
            q["yes_ask_dollars"] = ".80"
            self.assertIsNotNone(
                events.refresh_topic("unemployment", questions, period)
            )
            self.assertEqual(questions[0]["latest"]["market"], 0.205)
            self.assertFalse(
                events.market_quotes(
                    "unemployment", [competing], period, q["close_time"]
                )
            )
            self.assertFalse(
                events.market_quotes(
                    "unemployment", [{**q, "yes_bid_dollars": "0"}], period, now
                )
            )

    def test_settlement_waits_for_final_and_excludes_void(self):
        q = {"ticker": "TEST", "settlement": None}
        m = {"ticker": "TEST", "status": "determined", "result": "no"}
        with patch.object(events, "api", return_value={"market": m}):
            events.settle(q)
            self.assertIsNone(q["settlement"])
            m["status"] = "finalized"
            events.settle(q)
            self.assertEqual(q["settlement"]["result"], "no")
            m["result"] = "scalar"
            events.settle(q)
            self.assertEqual(q["settlement"]["result"], "void")
