from datetime import date, timedelta

import pytest

from onetil_engine.comparison import checkpoints, digest, score, validate


def observations():
    return [{"date": (date(2023, 1, 1)+timedelta(days=i)).isoformat(), "value": float(i+1)} for i in range(1000)]


def test_origins_never_include_holdout_and_use_same_context():
    points = observations()
    tasks = checkpoints(points)
    assert len(tasks) == 7
    for task in tasks:
        assert task['context'][-1]['date'] == task['origin']
        assert len(task['context']) == 512
        assert all(p['date'] > task['origin'] for p in task['actual'])
        assert len(task['actual']) in (0, 28)
    changed = [dict(p) for p in points]
    changed[-1]['value'] += 1000
    assert digest(checkpoints(changed)[0]['context']) == digest(tasks[0]['context'])
    assert tasks[-1]['actual'] == []


def test_gap_and_duplicate_rejected():
    points = observations()
    with pytest.raises(ValueError):
        checkpoints(points[:10] + points[11:])
    with pytest.raises(ValueError):
        checkpoints(points + [points[-1]])


def test_metrics_against_hand_calculation_and_no_live_score():
    context = [{'value': float(i)} for i in range(24)]
    actual = [{'value': 10.0} for _ in range(28)]
    rows = [[8., 9., 12.] for _ in range(28)]
    result = score(context, actual, rows)
    assert result['mae'] == 1
    assert result['mase'] == pytest.approx(1/7)
    assert result['pinball'] == pytest.approx((.2+.5+.2)/3)
    assert result['coverage'] == 1
    assert result['width'] == 4
    assert score(context, [], rows) is None
    assert score([{'value': 1.0}]*24, actual, rows)['mase'] is None


def test_invalid_quantiles_never_published():
    for rows in ([[[1, 0, 2]]*28, [[1, 2, float('nan')]]*28, [[1, 2, 3]]*27]):
        with pytest.raises(ValueError):
            validate(rows)
