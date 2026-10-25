"""Run the same validated forecasting request used by the HTTP service on stdin."""

from __future__ import annotations

import json
import sys

from onetil_engine.service import run_forecast


def main() -> None:
    print(json.dumps(run_forecast(json.load(sys.stdin)), allow_nan=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1) from error
