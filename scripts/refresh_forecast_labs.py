"""Refresh labs independently; stage only source/forecast pairs that succeeded."""
import json
import os
import subprocess
import sys
from pathlib import Path

from onetil_engine.comparison_series import SERIES

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = Path('/tmp/onetil-comparison-successes.json')


def main():
    successes, failures = [], []
    cadence=os.environ.get('FORECAST_FREQUENCY','all')
    if cadence not in ('all','hourly','daily'): raise ValueError('Unknown refresh cadence')
    for series in SERIES:
        if cadence!='all' and SERIES[series].get('frequency','daily')!=cadence: continue
        source_ready=False
        try:
            subprocess.run([sys.executable,str(ROOT/'scripts/refresh_comparison_source.py'),'--series',series],check=True)
            source_ready=True
            subprocess.run([sys.executable,str(ROOT/'scripts/compare_foundation_models.py'),'--series',series],check=True)
            successes.append(series)
        except subprocess.CalledProcessError as error:
            if not source_ready and error.returncode == 75:
                continue
            if source_ready:
                status=ROOT/'web/public/studies'/(SERIES[series]['artifact']+'-status.json')
                report=json.loads(status.read_text());report.update(condition='model-failed',message='Model computation failed; the previous complete comparison is retained.')
                status.write_text(json.dumps(report,indent=2)+'\n')
            failures.append(series)
    MANIFEST.write_text(json.dumps(successes))
    print('Published-ready labs:', ', '.join(successes))
    if failures:
        raise SystemExit('Incomplete labs (previous forecasts retained): '+', '.join(failures))


if __name__ == '__main__':
    main()
