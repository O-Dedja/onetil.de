"""
Season length by frequency.

Used wherever a seasonal computation — seasonal-naive forecasting,
MASE scaling in evaluation/metrics.py — needs to know how many
periods make one cycle. Kept in exactly one place so a forecast and
the metric that scores it can never silently disagree about what
"a season" means.
"""

from __future__ import annotations

SEASON_LENGTH = {"monthly": 12, "quarterly": 4, "weekly": 52}


def season_length_for(frequency: str) -> int:
    try:
        return SEASON_LENGTH[frequency]
    except KeyError as exc:
        raise NotImplementedError(f"no season length defined for frequency={frequency!r}") from exc
