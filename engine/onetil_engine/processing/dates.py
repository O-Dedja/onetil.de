"""
Calendar-month arithmetic on plain `date` objects.

Deliberately not a dependency on python-dateutil: adding N months to
a date is five lines once you lean on Python's floor-division
semantics for negative numbers, and a dependency that exists to hide
five correct lines is a bad trade against the code outliving its
author.
"""

from __future__ import annotations

from datetime import date, timedelta


def add_months(d: date, n: int) -> date:
    month_index = d.month - 1 + n
    year = d.year + month_index // 12
    month = month_index % 12 + 1
    return date(year, month, 1)


def add_years(d: date, n: int) -> date:
    return date(d.year + n, d.month, d.day)


def to_iso(d: date) -> str:
    return d.isoformat()


_MONTHLY_STEP = {"monthly": 1, "quarterly": 3}


def add_periods(d: date, frequency: str, n: int) -> date:
    """Step a date forward (or back) by `n` periods of `frequency`.

    One dispatcher for every date-stepping need in the engine —
    forecasters, calendar-gap filling, anything with a frequency
    string — instead of each module growing its own copy of "what is
    a period."
    """
    if frequency == "daily":
        return d + timedelta(days=n)
    if frequency == "weekly":
        return d + timedelta(weeks=n)
    if frequency in _MONTHLY_STEP:
        return add_months(d, _MONTHLY_STEP[frequency] * n)
    if frequency == "annual":
        return add_years(d, n)
    raise NotImplementedError(f"add_periods does not yet support frequency={frequency!r}")
