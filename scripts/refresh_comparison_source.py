"""Fetch and validate the living comparison source; atomic write after validation."""
import json
import os
from pathlib import Path

from onetil_engine.acquisition.smard import fetch_daily

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "data/comparison/germany-daily-demand.json"


def main():
    source = fetch_daily()
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    temporary = TARGET.with_suffix(".tmp")
    temporary.write_text(json.dumps(source, indent=2, allow_nan=False) + "\n")
    os.replace(temporary, TARGET)
    print(f"SMARD: {len(source['observations'])} complete days through {source['observations'][-1]['date']}")


if __name__ == "__main__":
    main()
