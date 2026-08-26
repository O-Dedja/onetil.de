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
from onetil_engine.processing.dates import add_months, to_iso


def fill_calendar_gaps(
    observations: list[ObservationPoint], frequency: str = "monthly"
) -> tuple[list[ObservationPoint], str]:
    """Detect skipped months in a sorted monthly series and forward-fill them.

    Real open-data sources drop months; they rarely mark them with an
    explicit null. Assumes `observations` is sorted ascending by date.
    """
    if frequency != "monthly":
        raise NotImplementedError("fill_calendar_gaps only supports monthly frequency in v1")
    if not observations:
        return [], "no observations to check for gaps"

    filled: list[ObservationPoint] = [observations[0]]
    gaps_filled = 0
    for obs in observations[1:]:
        prev_date = date.fromisoformat(filled[-1].date)
        curr_date = date.fromisoformat(obs.date)
        cursor = add_months(prev_date, 1)
        while cursor < curr_date:
            filled.append(ObservationPoint(date=to_iso(cursor), value=filled[-1].value))
            gaps_filled += 1
            cursor = add_months(cursor, 1)
        filled.append(obs)

    description = (
        "no gaps found in the monthly calendar"
        if gaps_filled == 0
        else f"forward-filled {gaps_filled} missing month(s)"
    )
    return filled, description
