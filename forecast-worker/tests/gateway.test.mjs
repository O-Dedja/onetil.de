import assert from "node:assert/strict";
import test from "node:test";
import { handle } from "../src/gateway.ts";

const token = "a-secure-test-token-that-is-not-a-real-credential";
function environment(fetch = async () => Response.json({ model: "chronos-2", forecast: [] })) {
  const seen = [];
  return {
    seen,
    env: {
      FORECAST_SERVICE_TOKEN: token,
      FORECAST_CONTAINER: {
        getByName(name) {
          seen.push(name);
          return { fetch: async request => { seen.push(request); return fetch(request); } };
        },
      },
    },
  };
}
const request = (path, options = {}) => new Request(`https://forecast.example${path}`, options);
const options = (body = "{}") => ({ method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body });

test("public health is gateway liveness and never starts model inference", async () => {
  const { env, seen } = environment();
  const response = await handle(request("/health"), env);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "gateway-ok");
  assert.deepEqual(seen, []);
});

test("requires a configured strong shared token before starting the container", async () => {
  const { env, seen } = environment();
  assert.equal((await handle(request("/forecast", options()), { ...env, FORECAST_SERVICE_TOKEN: "" })).status, 503);
  assert.equal((await handle(request("/forecast", { ...options(), headers: { "Content-Type": "application/json" } }), env)).status, 401);
  assert.deepEqual(seen, []);
});

test("forwards the exact authenticated payload with its known byte length to one model instance", async () => {
  const body = JSON.stringify({ model: "chronos-2", observations: [{ date: "2026-01-01", value: 1 }] });
  const { env, seen } = environment(async incoming => {
    assert.equal(incoming.url, "http://container.local/forecast");
    assert.equal(incoming.headers.get("Authorization"), `Bearer ${token}`);
    assert.equal(incoming.headers.get("Content-Length"), String(new TextEncoder().encode(body).length));
    assert.equal(await incoming.text(), body);
    return Response.json({ model: "chronos-2" });
  });
  assert.equal((await handle(request("/forecast", options(body)), env)).status, 200);
  assert.equal(seen[0], "chronos-2");
});

test("rejects unsupported routes, methods, body type, and oversized body before inference", async () => {
  const { env, seen } = environment();
  assert.equal((await handle(request("/other"), env)).status, 404);
  assert.equal((await handle(request("/forecast"), env)).status, 405);
  assert.equal((await handle(request("/forecast", { ...options(), headers: { Authorization: `Bearer ${token}`, "Content-Type": "text/plain" } }), env)).status, 415);
  assert.equal((await handle(request("/forecast", options("x".repeat(8 * 1024 * 1024 + 1))), env)).status, 413);
  assert.deepEqual(seen, []);
});

test("readiness checks go to the real model and container failures are explicit", async () => {
  const { env, seen } = environment(async () => { throw new Error("container unavailable"); });
  const response = await handle(request("/ready", { headers: { Authorization: `Bearer ${token}` } }), env);
  assert.equal(response.status, 503);
  assert.equal(seen[1].url, "http://container.local/ready");
});
