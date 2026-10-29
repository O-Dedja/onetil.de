"""Extract the published eclipse comparison from an immutable source CSV.

Download the pinned mpi_roof.csv linked in docs/research/eclipse-causality.md,
then run: python scripts/build_eclipse_study.py --source /path/to/mpi_roof.csv
No source code from the original analysis is executed or copied.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import math
from datetime import datetime
from pathlib import Path

REVISION = "f88fc2e1e53018e903377427248854269995eefd"
SOURCE_HASH = "03cc10f00e25675370148b450f9bcc45e80f94f50924026b42c2515699889637"
SOURCE_URL = f"https://github.com/crlsierra/Eclipse2015/blob/{REVISION}/mpi_roof.csv"
DATES = ("2015-03-18", "2015-03-19", "2015-03-20")
ROOT = Path(__file__).resolve().parents[1]


def extract(raw: bytes) -> dict:
    if hashlib.sha256(raw).hexdigest() != SOURCE_HASH:
        raise ValueError("Source hash does not match the inspected, pinned CSV")
    days: dict[str, list[list[int | float]]] = {date: [] for date in DATES}
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8"), newline="")):
        timestamp = datetime.strptime(row["Date Time"], "%d.%m.%Y %H:%M:%S")
        date = timestamp.date().isoformat()
        if date not in days:
            continue
        if timestamp.second or timestamp.minute % 10:
            raise ValueError(f"Unexpected sampling time: {timestamp}")
        value = float(row["SWDR (W/m2)"])
        if not math.isfinite(value) or value == -9999:
            raise ValueError(f"Invalid shortwave observation at {timestamp}")
        days[date].append([timestamp.hour * 60 + timestamp.minute, value])
    for date, points in days.items():
        points.sort()
        if [p[0] for p in points] != list(range(0, 1440, 10)):
            raise ValueError(f"{date} must have exactly 144 unique ten-minute readings")
    return {
        "schemaVersion": 1,
        "title": "Incoming shortwave radiation at Jena",
        "station": "Max Planck Institute for Biogeochemistry, Beutenberg, Jena",
        "units": "W/m²",
        "sourceUrl": SOURCE_URL,
        "sourceRevision": REVISION,
        "sourceSha256": SOURCE_HASH,
        "sourceBytes": len(raw),
        "attribution": "Carlos A. Sierra / Max Planck Institute for Biogeochemistry",
        "timeBasis": "Source clock; time zone and interval convention unverified",
        "columns": ["minuteOfDay", "shortwaveWm2"],
        "analysisWindow": [540, 720],
        "analysisWindowBasis": "09:00–12:00 in the original published analysis; not eclipse contact times",
        "fitWindows": [[450, 530], [730, 810]],
        "days": days,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument(
        "--output", type=Path,
        default=ROOT / "web/content/studies/eclipse.json",
    )
    args = parser.parse_args()
    result = extract(args.source.read_bytes())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(f"Wrote {sum(map(len, result['days'].values()))} observations to {args.output}")


if __name__ == "__main__":
    main()
