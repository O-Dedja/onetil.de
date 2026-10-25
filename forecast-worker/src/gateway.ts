interface ContainerStub { fetch(request: Request): Promise<Response> }
export interface GatewayEnv {
  FORECAST_CONTAINER: { getByName(name: string): ContainerStub };
  FORECAST_SERVICE_TOKEN?: string;
}

const MAX_BODY = 8 * 1024 * 1024;
const json = (body: Record<string, unknown>, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

async function authorized(request: Request, expected: string): Promise<boolean> {
  // Compare fixed-length digests rather than leaking matching token prefixes.
  const encode = new TextEncoder();
  const [actual, wanted] = await Promise.all([
    crypto.subtle.digest("SHA-256", encode.encode(request.headers.get("Authorization") ?? "")),
    crypto.subtle.digest("SHA-256", encode.encode(`Bearer ${expected}`)),
  ]);
  const left = new Uint8Array(actual);
  const right = new Uint8Array(wanted);
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}

async function boundedBody(request: Request): Promise<Uint8Array | null> {
  if (Number(request.headers.get("Content-Length")) > MAX_BODY || !request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > MAX_BODY) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  if (!length) return null;
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}

/** Authenticated gateway only; model execution and validation stay in Python. */
export async function handle(request: Request, env: GatewayEnv): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (path === "/health" && request.method === "GET") {
    // This checks the gateway and deliberately does not wake or claim a ready model.
    return json({ status: "gateway-ok", service: "onetil-forecast", readiness: "Use authenticated GET /ready to check the model" });
  }
  if (path !== "/forecast" && path !== "/ready") return json({ error: "Not found" }, 404);
  const method = path === "/forecast" ? "POST" : "GET";
  if (request.method !== method) return json({ error: "Method not allowed" }, 405, { Allow: method });
  const token = env.FORECAST_SERVICE_TOKEN;
  if (!token || token.length < 32) return json({ error: "Forecast service authentication is not configured" }, 503);
  if (!await authorized(request, token)) return json({ error: "Authentication required" }, 401);

  let body: Uint8Array | null = null;
  if (method === "POST") {
    if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") return json({ error: "Use application/json" }, 415);
    body = await boundedBody(request);
    if (!body) return json({ error: "Request body is missing or too large" }, 413);
  }
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  if (body) {
    headers.set("Content-Type", "application/json");
    // The stdlib Python server requires a known body length, not chunked input.
    headers.set("Content-Length", String(body.length));
  }
  try {
    const container = env.FORECAST_CONTAINER.getByName("chronos-2");
    return await container.fetch(new Request(`http://container.local${path}`, {
      method, headers, ...(body ? { body } : {}), signal: request.signal,
    }));
  } catch {
    return json({ error: "The model container is starting or unavailable. Please retry shortly." }, 503);
  }
}
