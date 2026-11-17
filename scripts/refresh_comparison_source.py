"""Fetch and validate the living comparison source; atomic write after validation."""
import argparse
import json
import os
from pathlib import Path

from onetil_engine.acquisition.bitcoin import fetch_bitcoin_daily
from onetil_engine.acquisition.smard import fetch_daily, fetch_wind_daily
from onetil_engine.comparison_series import SERIES

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--series",choices=list(SERIES),default="demand")
    args = parser.parse_args()
    target = ROOT / "data/comparison" / (SERIES[args.series]["sourceFile"]+".json")
    if args.series == "bitcoin":
        previous = json.loads(target.read_text())["observations"] if target.exists() else None
        source = fetch_bitcoin_daily(previous=previous)
    else:
        source = fetch_wind_daily() if args.series == "wind" else fetch_daily()
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(".tmp")
    temporary.write_text(json.dumps(source, indent=2, allow_nan=False) + "\n")
    os.replace(temporary, target)
    print(f"{SERIES[args.series]['name']}: {len(source['observations'])} complete days through {source['observations'][-1]['date']}")


if __name__ == "__main__":
    main()
