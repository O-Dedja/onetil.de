"""
Aggregate irregular events into a fixed-frequency count series.

Earthquakes (and any future event-based source — volcanic seismicity,
CME arrivals) show up as irregular timestamps, not a value at every
period. Forecasting "when is the next event" or "how big will it be"
is a different, harder problem than forecasting "how many events per
day" — this project does the second, honestly, rather than quietly
substituting it for the first.
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta

from onetil_engine.contracts import ObservationPoint


def daily_event_counts(event_timestamps: list[datetime]) -> list[ObservationPoint]:
    """One point per calendar day from the earliest to the latest
    event, inclusive — days with zero events get an explicit 0, not
    a gap, since "nothing happened" is itself an observation here."""
    if not event_timestamps:
        return []

    counts = Counter(ts.date() for ts in event_timestamps)
    start, end = min(counts), max(counts)

    observations: list[ObservationPoint] = []
    day = start
    while day <= end:
        observations.append(ObservationPoint(date=day.isoformat(), value=float(counts.get(day, 0))))
        day += timedelta(days=1)
    return observations
