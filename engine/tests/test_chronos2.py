from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from onetil_engine.contracts import ObservationPoint
from onetil_engine.forecasting import chronos2


class Tensor:
    def __init__(self, values):
        self.values = values

    def __getitem__(self, index):
        return Tensor(self.values[index])

    def detach(self):
        return self

    def cpu(self):
        return self

    def tolist(self):
        return self.values


@pytest.fixture
def fake_torch(monkeypatch):
    module = SimpleNamespace(tensor=lambda values, dtype: Tensor(values), float32="float32",
                             inference_mode=nullcontext, set_num_threads=Mock())
    monkeypatch.setitem(__import__("sys").modules, "torch", module)
    return module


def test_tensor_api_uses_requested_quantiles_and_ancient_calendar(monkeypatch, fake_torch):
    pipeline = SimpleNamespace(predict_quantiles=Mock(return_value=([
        Tensor([[[10, 20, 30], [11, 21, 31]]]),
    ], [])))
    monkeypatch.setattr(chronos2, "load_pipeline", lambda: pipeline)
    observations = [ObservationPoint("0622-01-01", 1), ObservationPoint("0623-01-01", 2)]
    points = chronos2.Chronos2Forecaster(frequency="annual").forecast(observations, 2, [.1, .5, .9])
    assert [(p.date, p.lower, p.median, p.upper) for p in points] == [
        ("0624-01-01", 10, 20, 30), ("0625-01-01", 11, 21, 31),
    ]
    args = pipeline.predict_quantiles.call_args.kwargs
    assert args["inputs"][0].values == [1, 2]
    assert args["quantile_levels"] == [.1, .5, .9]
    assert args["prediction_length"] == 2


def test_chronos_refuses_crossed_quantiles(monkeypatch, fake_torch):
    pipeline = SimpleNamespace(predict_quantiles=Mock(return_value=([Tensor([[[30, 20, 10]]])], [])))
    monkeypatch.setattr(chronos2, "load_pipeline", lambda: pipeline)
    with pytest.raises(RuntimeError, match="crossed"):
        chronos2.Chronos2Forecaster(frequency="annual").forecast([ObservationPoint("0623-01-01", 2)], 1, [.1, .5, .9])


def test_model_cached_and_runtime_downloads_default_off(monkeypatch, fake_torch):
    constructor = Mock(return_value=object())
    monkeypatch.setitem(__import__("sys").modules, "chronos", SimpleNamespace(
        Chronos2Pipeline=SimpleNamespace(from_pretrained=constructor),
    ))
    for key in ("CHRONOS_MODEL_PATH", "CHRONOS_LOCAL_FILES_ONLY", "CHRONOS_DEVICE", "CHRONOS_CPU_THREADS"):
        monkeypatch.delenv(key, raising=False)
    chronos2.load_pipeline.cache_clear()
    try:
        assert chronos2.load_pipeline() is chronos2.load_pipeline()
        constructor.assert_called_once()
        assert constructor.call_args.args == ("amazon/chronos-2",)
        assert constructor.call_args.kwargs["local_files_only"] is True
        assert constructor.call_args.kwargs["device_map"] == "cpu"
    finally:
        chronos2.load_pipeline.cache_clear()


def test_frequency_inference_rejects_irregular_inputs():
    assert chronos2.infer_frequency([
        ObservationPoint("2020-11-01", 1), ObservationPoint("2020-12-01", 2),
    ]) == "monthly"
    with pytest.raises(ValueError, match="stated frequency"):
        chronos2.infer_frequency([
            ObservationPoint("2020-01-01", 1), ObservationPoint("2020-01-03", 2),
        ])
