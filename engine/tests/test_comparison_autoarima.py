import json
import math
from datetime import date, timedelta

import pytest

from onetil_engine import comparison_autoarima as reference
from onetil_engine.comparison import checkpoints, validate


def observations():
    return [{"date":(date(2023,1,1)+timedelta(days=i)).isoformat(),"value":100+i/100+math.sin(i*2*math.pi/7)} for i in range(800)]


def test_fit_is_cutoff_only_and_holdout_changes_rescore_without_refitting(monkeypatch,tmp_path):
    monkeypatch.setattr(reference,"version",lambda _:"test-version")
    calls=[]
    def fit(context,season):
        calls.append((context,season))
        return [[90.,100.,110.]]*28,{"order":[0,1,0],"seasonalOrder":[0,0,0,season],"aicc":123.0}
    monkeypatch.setattr(reference,"fit_prefix",fit)
    tasks=checkpoints(observations())
    target=tmp_path/'forecasts.json'
    result=reference.infer_autoarima(tasks,target,7)
    assert len(calls)==7
    for (context,season),task in zip(calls,tasks):
        assert len(context)==512 and season==7
        assert context[-1]['date']==task['origin']
        assert all(p['date']<=task['origin'] for p in context)
    assert result['kind']=='fitted' and result['settings']['approximation'] is False
    target.write_text(json.dumps({'models':[result]}))
    changed=[{**task,'actual':[{**p,'value':p['value']+1000} for p in task['actual']]} for task in tasks]
    calls.clear()
    rescored=reference.infer_autoarima(changed,target,7)
    assert calls==[]
    assert rescored['entries'][0]['scores']['mae']>result['entries'][0]['scores']['mae']
    assert rescored['entries'][-1]['scores'] is None
    changed[0]['context']=[{**p,'value':p['value']+1} for p in changed[0]['context']]
    reference.infer_autoarima(changed,target,7)
    assert len(calls)==1


def test_native_statsforecast_fit_outputs_intervals_and_order():
    pytest.importorskip('statsforecast')
    rows,fit=reference.fit_prefix(observations()[-128:],7)
    validate(rows)
    assert len(fit['order'])==3 and fit['seasonalOrder'][-1]==7
    assert all(row[0]<row[2] for row in rows)
    assert math.isfinite(fit['aicc'])
