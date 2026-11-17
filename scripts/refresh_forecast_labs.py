"""Refresh labs independently; stage only source/forecast pairs that succeeded."""
import json
import subprocess
import sys
from pathlib import Path

from onetil_engine.comparison_series import SERIES

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = Path('/tmp/onetil-comparison-successes.json')


def main():
    successes, failures = [], []
    for series in SERIES:
        try:
            subprocess.run([sys.executable,str(ROOT/'scripts/refresh_comparison_source.py'),'--series',series],check=True)
            subprocess.run([sys.executable,str(ROOT/'scripts/compare_foundation_models.py'),'--series',series],check=True)
            successes.append(series)
        except subprocess.CalledProcessError:
            failures.append(series)
    MANIFEST.write_text(json.dumps(successes))
    print('Published-ready labs:', ', '.join(successes))
    if failures:
        raise SystemExit('Incomplete labs (previous forecasts retained): '+', '.join(failures))


if __name__ == '__main__':
    main()
