#!/usr/bin/env python3
"""Compute reusable model checkpoints without an always-on inference service.

Run on GitHub's scheduled runner. The official Chronos weights must be installed
in the standard cache first; no API credentials or paid model endpoint is used.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "engine"))

from onetil_engine.precomputed import MODELS, generate_caches


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--registry-dir", type=Path, default=ROOT / "data/registry")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "data/forecasts")
    parser.add_argument("--models", choices=MODELS, nargs="+", default=list(MODELS))
    parser.add_argument("--dataset", action="append", dest="datasets")
    parser.add_argument("--horizon", type=int, default=120)
    parser.add_argument("--max-chronos-runs", type=int, default=32,
                        help="bound new neural-model runs; 0 skips new Chronos computation")
    parser.add_argument("--max-seconds", type=float, default=1800,
                        help="stop starting new inference after this budget; 0 removes the time cap")
    args = parser.parse_args()
    report = generate_caches(
        args.registry_dir, args.output_dir, models=tuple(args.models), horizon=args.horizon,
        max_chronos_runs=args.max_chronos_runs, max_seconds=args.max_seconds,
        dataset_ids=set(args.datasets) if args.datasets else None, progress=print,
    )
    print(f"Forecast checkpoints: {report.computed} computed, {report.reused} reused, "
          f"{report.deferred} deferred, {report.pruned} stale entries removed; "
          f"{report.chronos_runs} Chronos runs, {report.written} files changed.")
    for failure in report.failures:
        print(f"FAILED {failure}", file=sys.stderr)
    if report.failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
