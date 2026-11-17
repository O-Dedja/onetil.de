"""Shared catalogue of independently refreshed forecast labs."""
import json
from pathlib import Path

SERIES = json.loads((Path(__file__).resolve().parents[2]/"data/forecast-labs.json").read_text())
