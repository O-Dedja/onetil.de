"""Record reproducible public-source access and hashes for the Rhine study.

Default: audit local records and pinned GitHub sources. Previously blocked
primary domains and unprobed candidates are recorded explicitly without retry.
Use --probe-blocked after a meaningful network-configuration change.
No credentials, secret files, application data, or billing settings are used.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import subprocess
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit

ROOT = Path(__file__).resolve().parents[1]
STUDY = ROOT / "docs/research/rhine-causality"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--probe-blocked", action="store_true")
    parser.add_argument("--cache-dir", type=Path, default=Path("/tmp/rhine-causal-evidence"))
    args = parser.parse_args()
    args.cache_dir.mkdir(parents=True, exist_ok=True)
    register = json.loads((STUDY / "source-register.json").read_text())
    records = []
    metrics = {}
    for source in register["sources"]:
        url = source["url"]
        record = {
            "sourceId": source["id"], "url": url,
            "recordedAt": datetime.now(UTC).isoformat(),
            "declaredStatus": source["status"], "sha256": None, "bytes": None,
        }
        body = None
        if url.startswith("local:"):
            path = (ROOT / url.removeprefix("local:")).resolve()
            if not path.is_relative_to(ROOT):
                raise ValueError("Local evidence must remain within the checkout")
            body = path.read_bytes()
            record.update(observedStatus="verified_local", attemptedAt=record["recordedAt"])
        elif source["status"] == "blocked" and not args.probe_blocked:
            record.update(
                observedStatus="previous_probe_blocked", attemptedAt=None,
                observedOnLocalDate=register["asOfLocalDate"],
                error="Earlier session probe returned curl exit 56 / proxy CONNECT denial; exact attempt timestamp not retained.",
            )
        elif not source.get("probe"):
            record.update(observedStatus="not_probed", attemptedAt=None)
        else:
            parts = urlsplit(url)
            if parts.scheme != "https" or parts.username or parts.password or any(
                any(word in key.lower() for word in ("token", "secret", "key"))
                for key, _ in parse_qsl(parts.query)
            ):
                raise ValueError("Source URLs must be public HTTPS URLs without credentials")
            target = args.cache_dir / source["id"]
            result = subprocess.run(
                ["curl", "--location", "--silent", "--show-error", "--max-time", "20",
                 "--write-out", "%{http_code}", url, "-o", str(target)],
                capture_output=True, text=True, check=False,
            )
            status = result.stdout.strip()
            record.update(attemptedAt=record["recordedAt"], httpStatus=status, curlExit=result.returncode)
            if result.returncode == 0 and status == "200":
                body = target.read_bytes()
                record["observedStatus"] = "retrieved"
            else:
                record.update(observedStatus="access_failed", error=result.stderr[:300])
        if body is not None:
            record.update(sha256=hashlib.sha256(body).hexdigest(), bytes=len(body))
            if source["id"] == "S04":
                data = json.loads(body)
                metrics["kaub_retained"] = {
                    "observations": len(data["observations"]),
                    "firstDate": data["observations"][0]["date"],
                    "lastDate": data["observations"][-1]["date"],
                    "units": data["provenance"]["units"],
                    "minDailyMean": min(point["value"] for point in data["observations"]),
                    "maxDailyMean": max(point["value"] for point in data["observations"]),
                    "retrievedAt": data["provenance"]["retrievedAt"],
                }
            if source["id"] == "S15":
                rows = list(csv.DictReader(body.decode().splitlines()))
                metrics["opsd_location_input"] = {
                    "rows": len(rows),
                    "nonemptyPlantEicCells": sum(bool(row["eic_code_plant"]) for row in rows),
                    "nonemptyBlockEicCells": sum(bool(row["eic_code_block"]) for row in rows),
                    "note": "Presence counts only; no validity, uniqueness, exposure or generation-coverage inference.",
                }
        records.append(record)
    with (STUDY / "access-log.jsonl").open("a") as log:
        log.write("".join(json.dumps(row) + "\n" for row in records))
    metrics["repositorySnapshot"] = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True
    ).strip()
    (STUDY / "evidence-metrics.json").write_text(json.dumps(metrics, indent=2) + "\n")
    with (STUDY / "evidence-history.jsonl").open("a") as history:
        history.write(json.dumps({"recordedAt": datetime.now(UTC).isoformat(), "metrics": metrics}) + "\n")
    counts = {}
    for record in records:
        key = record["observedStatus"]
        counts[key] = counts.get(key, 0) + 1
    print(json.dumps(counts, sort_keys=True))
    failures = [row["sourceId"] for row in records if row["observedStatus"] == "access_failed"]
    if failures:
        raise SystemExit("Source access failed: " + ", ".join(failures))


if __name__ == "__main__":
    main()
