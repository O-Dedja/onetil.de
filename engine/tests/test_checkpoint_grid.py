"""Checkpoint density and append stability without model inference."""
from datetime import date

from onetil_engine.contracts import ObservationPoint
from onetil_engine.precomputed import select_origins
from onetil_engine.processing.dates import add_months


def test_recent_five_years_have_monthly_checkpoints_and_older_history_is_sparse():
    points = [ObservationPoint(add_months(date(2000, 1, 1), i).isoformat(), float(i)) for i in range(321)]
    origins = select_origins(points, "monthly")
    assert {point.date for point in points[-61:]} <= set(origins)
    assert len([origin for origin in origins if origin < points[-61].date]) < 20
    extended = points + [ObservationPoint(add_months(date(2000, 1, 1), 321).isoformat(), 321.0)]
    assert {point.date for point in points[-60:]} <= set(select_origins(extended, "monthly"))


def test_annual_archive_keeps_only_actual_annual_dates():
    points = [ObservationPoint(f"{year:04d}-01-01", float(year)) for year in range(622, 1285)]
    origins = select_origins(points, "annual")
    assert set(origins) <= {point.date for point in points}
    assert {point.date for point in points[-10:]} <= set(origins)
    assert len(origins) < 30
