"""
The data contract between the engine and the website.

This module is the Python half of a contract whose TypeScript half
lives in ``web/lib/types.ts``. A pipeline run ends by serializing a
``SeriesArtifact`` to ``data/registry/<id>.json``; the website only
ever reads that directory. Keep the two definitions in sync by hand —
see docs/architecture.md for why a generated schema is deliberately
not in v1.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field


@dataclass(frozen=True)
class ProvenanceMeta:
    source: str
    dataset_name: str
    retrieved_at: str  # ISO 8601 timestamp
    frequency: str  # "monthly" | "quarterly" | "weekly" | "daily"
    units: str
    geography: str
    source_url: str | None = None
    transformation: str | None = None
    missing_value_treatment: str | None = None


@dataclass(frozen=True)
class ForecastMeta:
    model: str
    model_version: str
    forecast_horizon: int
    quantile_levels: list[float]
    evaluation_methodology: str | None = None


@dataclass(frozen=True)
class ObservationPoint:
    date: str  # ISO 8601 date
    value: float


@dataclass(frozen=True)
class ForecastPoint:
    date: str
    median: float
    lower: float
    upper: float


@dataclass(frozen=True)
class EvaluationMetric:
    metric: str
    value: float
    description: str | None = None


@dataclass
class SeriesArtifact:
    id: str
    title: str
    summary: str
    provenance: ProvenanceMeta
    observations: list[ObservationPoint]
    illustrative: bool = False
    forecast_meta: ForecastMeta | None = None
    forecast: list[ForecastPoint] = field(default_factory=list)
    evaluation: list[EvaluationMetric] = field(default_factory=list)

    def to_json_dict(self) -> dict:
        """Serialize with camelCase keys — the website reads this verbatim."""
        return _to_camel(asdict(self))


def _to_camel(obj):
    if isinstance(obj, dict):
        return {_snake_to_camel(k): _to_camel(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_camel(v) for v in obj]
    return obj


def _snake_to_camel(key: str) -> str:
    head, *rest = key.split("_")
    return head + "".join(word.capitalize() for word in rest)
