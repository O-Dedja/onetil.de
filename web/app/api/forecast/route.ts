import { getSeries } from "@/lib/data";
import { getSavedForecastStore } from "@/lib/precomputed-data";
import { ForecastError, assertSameOrigin, interactiveForecast, parseForecastRequest, forecastCatalog } from "@/lib/forecasting";

/** The published forecast remains available alongside separate interactive experiments. */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || id.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    return Response.json({ error: "A valid dataset id is required" }, { status: 400 });
  }

  const series = await getSeries(id);
  if (!series) {
    return Response.json({ error: "Dataset not found" }, { status: 404 });
  }

  if (new URL(request.url).searchParams.get("catalog") === "1") {
    return Response.json(forecastCatalog(series, getSavedForecastStore(series.id)), { headers: { "Cache-Control": "no-store" } });
  }

  return Response.json({
    id: series.id,
    provenance: series.provenance,
    forecastMeta: series.forecastMeta ?? null,
    forecast: series.forecast ?? [],
    evaluation: series.evaluation ?? [],
  });
}

/** Read a tiny request envelope; observations are never accepted from visitors. */
async function readRequest(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.includes("application/json")) throw new ForecastError("Use an application/json request body", 415);
  const reader = request.body?.getReader();
  if (!reader) throw new ForecastError("A forecast request is required");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > 16_384) {
        await reader.cancel();
        throw new ForecastError("Forecast request is too large", 413);
      }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    if (error instanceof ForecastError) throw error;
    throw new ForecastError("A valid JSON forecast request is required");
  } finally { reader.releaseLock(); }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = parseForecastRequest(await readRequest(request));
    const series = await getSeries(input.id);
    if (!series) throw new ForecastError("Dataset not found", 404);
    const result = await interactiveForecast(series, input, getSavedForecastStore(series.id));
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json(
      { error: error instanceof ForecastError ? error.message : "Unable to generate this forecast" },
      { status: error instanceof ForecastError ? error.status : 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
