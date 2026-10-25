import json
import threading
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest

from onetil_engine.contracts import ObservationPoint
from onetil_engine.service import (
    ForecastServer,
    RequestError,
    parse_request,
    prepare_context,
    run_forecast,
)


def request_body(**changes):
    return {"model": "naive-drift", "frequency": "monthly", "horizon": 2, "observations": [
        {"date": "2020-01-01", "value": 1}, {"date": "2020-02-01", "value": 2},
        {"date": "2020-03-01", "value": 3},
    ], **changes}


def test_service_uses_only_supplied_history_and_reports_context():
    result = run_forecast(request_body(origin="2020-03-01"))
    assert result["model"] == "naive-drift"
    assert result["origin"] == "2020-03-01"
    assert [(p["date"], p["median"]) for p in result["forecast"]] == [("2020-04-01", 4), ("2020-05-01", 5)]
    assert result["training"]["count"] == 3
    assert result["training"]["filledCount"] == 0
    with pytest.raises(RequestError, match="training data only"):
        run_forecast(request_body(origin="2020-02-01"))


@pytest.mark.parametrize("change", [
    {"horizon": True}, {"horizon": 121}, {"horizon": 0}, {"horizon": 1.5},
    {"frequency": "unbounded"}, {"model": "anything"}, {"observations": []},
    {"observations": [{"date": "2020-01-01", "value": float("nan")}] * 3},
    {"observations": [{"date": "2020-01-01", "value": 1}] * 3},
])
def test_invalid_and_unbounded_requests_rejected(change):
    with pytest.raises(RequestError):
        parse_request(request_body(**change))


def test_fill_uses_prior_values_and_reports_calendar_limit():
    observations = [ObservationPoint("2000-01-01", 99), ObservationPoint("2020-01-01", 1),
                    ObservationPoint("2020-03-01", 3)]
    context, metadata = prepare_context(observations, "monthly", 3)
    assert [(p.date, p.value) for p in context] == [
        ("2020-01-01", 1), ("2020-02-01", 1), ("2020-03-01", 3),
    ]
    assert metadata["filledCount"] == 1
    assert metadata["count"] == 2
    assert metadata["availableCount"] == 3
    assert metadata["contextLimit"] == 3


def test_no_model_substitution_when_chronos_unavailable(monkeypatch):
    def unavailable():
        raise OSError("weights unavailable")
    monkeypatch.setattr("onetil_engine.service.load_pipeline", unavailable)
    with pytest.raises(OSError, match="weights unavailable"):
        run_forecast(request_body(model="chronos-2"))


def test_http_auth_and_actual_baseline_request():
    server = ForecastServer(("127.0.0.1", 0), service_token="test-only-token")
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{server.server_port}"
    try:
        with urlopen(base + "/health", timeout=5) as response:
            assert json.load(response)["status"] == "ok"
        req = Request(base + "/forecast", data=json.dumps(request_body()).encode(),
                      headers={"Content-Type": "application/json"})
        with pytest.raises(HTTPError) as denied:
            urlopen(req, timeout=5)
        assert denied.value.code == 401
        req.add_header("Authorization", "Bearer test-only-token")
        with urlopen(req, timeout=5) as response:
            result = json.load(response)
        assert result["model"] == "naive-drift"
        assert result["forecast"][0]["median"] == 4
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
