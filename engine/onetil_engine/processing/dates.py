"""
Calendar-month arithmetic on plain `date` objects.

Deliberately not a dependency on python-dateutil: adding N months to
a date is five lines once you lean on Python's floor-division
semantics for negative numbers, and a dependency that exists to hide
five correct lines is a bad trade against the code outliving its
author.
"""

from __future__ import annotations

from datetime import date


def add_months(d: date, n: int) -> date:
    month_index = d.month - 1 + n
    year = d.year + month_index // 12
    month = month_index % 12 + 1
    return date(year, month, 1)


def to_iso(d: date) -> str:
    return d.isoformat()
