from datetime import date

from onetil_engine.processing.dates import add_months, to_iso


def test_add_months_forward_within_year():
    assert add_months(date(2024, 1, 1), 5) == date(2024, 6, 1)


def test_add_months_forward_across_year():
    assert add_months(date(2024, 10, 1), 4) == date(2025, 2, 1)


def test_add_months_backward_across_year():
    assert add_months(date(2024, 1, 1), -5) == date(2023, 8, 1)


def test_add_months_zero_is_identity():
    assert add_months(date(2024, 3, 1), 0) == date(2024, 3, 1)


def test_to_iso_format():
    assert to_iso(date(2024, 3, 5)) == "2024-03-05"
