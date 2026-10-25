"""Bounded forecasting HTTP service for models that need a Python runtime.

The Cloudflare API sends only the selected training prefix. This service never
reads the published registry or future observations, and never substitutes a
baseline when the requested model cannot run. Run behind an HTTPS ingress.
"""

from __future__ import annotations

import argparse
import hmac
import json
import logging
import math
import os
import threading
from dataclasses import asdict
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from onetil_engine.contracts import ObservationPoint
from onetil_engine.forecasting.auto_arima import AutoARIMAForecaster
from onetil_engine.forecasting.auto_ets import AutoETSForecaster
from onetil_engine.forecasting.chronos2 import (
    MAX_CONTEXT,
    Chronos2Forecaster,
    load_pipeline,
)
from onetil_engine.forecasting.naive_drift import NaiveDriftForecaster
from onetil_engine.forecasting.seasonal_naive import SeasonalNaiveForecaster
from onetil_engine.processing.dates import add_periods

LOG = logging.getLogger(__name__)
QUANTILES = (0.1, 0.5, 0.9)
MODELS = ("chronos-2", "autoets", "autoarima", "seasonal-naive", "naive-drift")
FREQUENCIES = ("daily", "weekly", "monthly", "quarterly", "annual")
MAX_REQUEST_BYTES = 8 * 1024 * 1024
MAX_OBSERVATIONS = 100_000
AUTO_CONTEXT = 2048
INFERENCE_LOCK = threading.Lock()


class RequestError(ValueError):
    def __init__(self, message: str, code: str = "invalid_request", status: int = 400):
        super().__init__(message)
        self.code = code
        self.status = status


def parse_request(body: Any) -> tuple[str, str, int, list[ObservationPoint]]:
    if not isinstance(body, dict):
        raise RequestError("Expected a JSON object")
    model, frequency, horizon = body.get("model"), body.get("frequency"), body.get("horizon")
    if model not in MODELS:
        raise RequestError("Unknown forecasting model")
    if frequency not in FREQUENCIES:
        raise RequestError("Unsupported observation frequency")
    if isinstance(horizon, bool) or not isinstance(horizon, int) or not 1 <= horizon <= 120:
        raise RequestError("horizon must be an integer from 1 to 120")
    points = body.get("observations")
    if not isinstance(points, list) or not 3 <= len(points) <= MAX_OBSERVATIONS:
        raise RequestError(f"observations must contain from 3 to {MAX_OBSERVATIONS} points")
    observations = []
    previous = ""
    for point in points:
        if not isinstance(point, dict) or not isinstance(point.get("date"), str):
            raise RequestError("Every observation needs an ISO date and a finite value")
        value, iso = point.get("value"), point["date"]
        try:
            parsed = date.fromisoformat(iso)
        except ValueError as exc:
            raise RequestError("Observation dates must use YYYY-MM-DD") from exc
        if parsed.isoformat() != iso or iso <= previous:
            raise RequestError("Observation dates must be canonical, unique, and ordered")
        try:
            if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value):
                raise ValueError("not a finite number")
            numeric = float(value)
        except (ValueError, OverflowError) as exc:
            raise RequestError("Observation values must be finite numbers") from exc
        observations.append(ObservationPoint(iso, numeric))
        previous = iso
    if body.get("origin", previous) != previous:
        raise RequestError("The origin must equal the last supplied observation; send training data only")
    return model, frequency, horizon, observations


def prepare_context(
    observations: list[ObservationPoint], frequency: str, limit: int,
) -> tuple[list[ObservationPoint], dict[str, Any]]:
    """Bound calendar work before filling gaps, using past values only."""
    last = date.fromisoformat(observations[-1].date)
    try:
        earliest = add_periods(last, frequency, 1 - limit).isoformat()
    except (ValueError, OverflowError):
        earliest = observations[0].date
    retained = [point for point in observations if point.date >= earliest][-limit:]
    raw_by_date = {point.date: point.value for point in retained}
    cursor = date.fromisoformat(retained[0].date)
    context = []
    value = retained[0].value
    while cursor <= last:
        if len(context) >= limit:
            raise RequestError("Observation dates do not align with the stated cadence")
        iso = cursor.isoformat()
        value = raw_by_date.get(iso, value)
        context.append(ObservationPoint(iso, value))
        cursor = add_periods(cursor, frequency, 1)
    context_dates = {point.date for point in context}
    if context[-1].date != observations[-1].date or any(point.date not in context_dates for point in retained):
        raise RequestError("Observation dates do not align with the stated cadence")
    return context, {
        "start": context[0].date, "end": context[-1].date,
        "count": len(retained), "modelInputCount": len(context),
        "filledCount": len(context) - len(retained), "contextLimit": limit,
        "availableCount": len(observations),
        "missingValueTreatment": "Forward-filled model input only; no future observations are used.",
    }


def run_forecast(body: Any) -> dict[str, Any]:
    model, frequency, horizon, observations = parse_request(body)
    if model == "chronos-2":
        pipeline = load_pipeline()
        limit = min(MAX_CONTEXT, pipeline.model_context_length)
        forecaster = Chronos2Forecaster(frequency=frequency)
    else:
        limit = AUTO_CONTEXT
        forecasters = {
            "autoets": AutoETSForecaster(frequency=frequency),
            "autoarima": AutoARIMAForecaster(frequency=frequency),
            "seasonal-naive": SeasonalNaiveForecaster(frequency=frequency),
            "naive-drift": NaiveDriftForecaster(frequency=frequency),
        }
        forecaster = forecasters[model]
    context, training = prepare_context(observations, frequency, limit)
    forecast = forecaster.forecast(context, horizon, QUANTILES)
    if len(forecast) != horizon or any(
        not all(math.isfinite(value) for value in (point.lower, point.median, point.upper))
        or not point.lower <= point.median <= point.upper
        for point in forecast
    ):
        raise RuntimeError("The requested model produced invalid quantiles")
    return {
        "model": model, "modelVersion": forecaster.version,
        "origin": observations[-1].date, "forecast": [asdict(point) for point in forecast],
        "training": training, "quantileLevels": list(QUANTILES),
        "methodology": (
            "Pretrained Amazon Chronos-2 zero-shot quantile inference; no fitting on held-out observations."
            if model == "chronos-2" else
            "Experimental small-grid ARIMA-style model; approximate Gaussian intervals."
            if model == "autoarima" else
            "Small-grid ETS selection; approximate Gaussian intervals."
            if model == "autoets" else
            "Statistical baseline; model-derived prediction intervals."
        ),
    }


class ForecastHandler(BaseHTTPRequestHandler):
    server_version = "OnetilForecast/1"

    def _respond(self, status: int, body: dict[str, Any]) -> None:
        payload = json.dumps(body, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def _authenticated(self) -> bool:
        token = self.server.service_token
        supplied = self.headers.get("Authorization", "")
        return not token or hmac.compare_digest(supplied.encode(), f"Bearer {token}".encode())

    def do_GET(self) -> None:
        if self.path == "/health":
            self._respond(200, {"status": "ok", "service": "onetil-forecast", "models": list(MODELS)})
            return
        if self.path == "/ready":
            if not self._authenticated():
                self._respond(401, {"error": "Authentication required", "code": "unauthorized"})
                return
            try:
                load_pipeline()
            except Exception:
                LOG.exception("Chronos-2 model readiness failed")
                self._respond(503, {"error": "Chronos-2 model weights or dependencies are unavailable", "code": "model_unavailable"})
            else:
                self._respond(200, {"status": "ready", "model": "amazon/chronos-2"})
            return
        self._respond(404, {"error": "Not found", "code": "not_found"})

    def do_POST(self) -> None:
        if self.path != "/forecast":
            self._respond(404, {"error": "Not found", "code": "not_found"})
            return
        if not self._authenticated():
            self._respond(401, {"error": "Authentication required", "code": "unauthorized"})
            return
        if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
            self._respond(415, {"error": "Use application/json", "code": "content_type"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if not 0 < length <= MAX_REQUEST_BYTES:
            self._respond(413, {"error": "Request body is missing or too large", "code": "body_size"})
            return
        self.connection.settimeout(15)
        try:
            body = json.loads(self.rfile.read(length))
            parse_request(body)
        except (ValueError, OSError):
            self._respond(400, {"error": "Invalid forecasting request", "code": "invalid_request"})
            return
        if not INFERENCE_LOCK.acquire(blocking=False):
            self._respond(429, {"error": "Forecast service is busy; retry shortly", "code": "busy"})
            return
        try:
            result = run_forecast(body)
        except RequestError as exc:
            self._respond(exc.status, {"error": str(exc), "code": exc.code})
        except (ImportError, OSError):
            LOG.exception("Requested model is unavailable")
            self._respond(503, {"error": "The requested model is unavailable; verify installed dependencies and model weights", "code": "model_unavailable"})
        except ValueError as exc:
            self._respond(422, {"error": str(exc), "code": "model_input"})
        except Exception:
            LOG.exception("Forecast inference failed")
            self._respond(500, {"error": "The requested model could not complete this forecast", "code": "inference_failed"})
        else:
            self._respond(200, result)
        finally:
            INFERENCE_LOCK.release()


class ForecastServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address: tuple[str, int], service_token: str = ""):
        self.service_token = service_token
        self.connections = threading.BoundedSemaphore(16)
        super().__init__(address, ForecastHandler)

    def get_request(self):
        connection, address = super().get_request()
        connection.settimeout(15)
        return connection, address

    def process_request(self, request, client_address):
        if not self.connections.acquire(blocking=False):
            try:
                request.sendall(b"HTTP/1.0 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
            finally:
                self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self.connections.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.connections.release()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8000")))
    parser.add_argument("--preload", action="store_true", help="load Chronos-2 before accepting requests")
    args = parser.parse_args()
    token = os.environ.get("FORECAST_SERVICE_TOKEN", "")
    if args.host not in ("127.0.0.1", "localhost", "::1") and not token:
        parser.error("FORECAST_SERVICE_TOKEN is required when listening beyond loopback")
    logging.basicConfig(level=logging.INFO)
    if args.preload:
        load_pipeline()
    with ForecastServer((args.host, args.port), token) as server:
        LOG.info("Forecast service listening on %s:%s", args.host, args.port)
        server.serve_forever()


if __name__ == "__main__":
    main()
