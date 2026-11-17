"""A broken source must not prevent the other labs from publishing."""
import importlib.util
import json
import subprocess
from pathlib import Path

import pytest


def test_failed_source_is_excluded_while_other_labs_continue(monkeypatch, tmp_path):
    path = Path(__file__).resolve().parents[2]/'scripts/refresh_forecast_labs.py'
    spec = importlib.util.spec_from_file_location('refresh_labs_test',path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    manifest=tmp_path/'successes.json'
    monkeypatch.setattr(module,'MANIFEST',manifest)
    monkeypatch.setattr(module,'SERIES',{k:v for k,v in module.SERIES.items() if k in ['demand','wind','bitcoin']})
    calls=[]

    def run(command,check):
        calls.append(command)
        if command[-1]=='wind':
            raise subprocess.CalledProcessError(1,command)
    monkeypatch.setattr(module.subprocess,'run',run)
    with pytest.raises(SystemExit,match='wind'):
        module.main()
    assert json.loads(manifest.read_text())==['demand','bitcoin']
    assert any(c[-1]=='bitcoin' and 'compare_foundation_models.py' in c[1] for c in calls)
    assert not any(c[-1]=='wind' and 'compare_foundation_models.py' in c[1] for c in calls)
