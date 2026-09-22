"""
Deterministic, inspectable transforms.

Each function returns both the transformed series and a plain-English
description of what it did, because "missing-value treatment" is
required provenance (see contracts.ProvenanceMeta) and a metadata
field nobody can read in practice is worse than no metadata at all.
"""

from __future__ import annotations

from datetime import date

from onetil_engine.contracts import ObservationPoint
from onetil_engine.processing.dates import add_periods, to_iso

_SUPPORTED = {"daily", "weekly", "monthly", "quarterly", "annual"}


def fill_calendar_gaps(
    observations: list[ObservationPoint], frequency: str = "monthly"
) -> tuple[list[ObservationPoint], str]:
    """Detect skipped periods in a sorted series and forward-fill them.

    Real open-data sources drop periods; they rarely mark them with
    an explicit null. Assumes `observations` is sorted ascending by
    date.
    """
    if frequency not in _SUPPORTED:
        raise NotImplementedError(f"fill_calendar_gaps does not support frequency={frequency!r}")
    if not observations:
        return [], "no observations to check for gaps"

    filled: list[ObservationPoint] = [observations[0]]
    gaps_filled = 0
    for obs in observations[1:]:
        prev_date = date.fromisoformat(filled[-1].date)
        curr_date = date.fromisoformat(obs.date)
        cursor = add_periods(prev_date, frequency, 1)
        while cursor < curr_date:
            filled.append(ObservationPoint(date=to_iso(cursor), value=filled[-1].value))
            gaps_filled += 1
            cursor = add_periods(cursor, frequency, 1)
        filled.append(obs)

    description = (
        f"no gaps found in the {frequency} calendar"
        if gaps_filled == 0
        else f"forward-filled {gaps_filled} missing {frequency} point(s)"
    )
    return filled, description
