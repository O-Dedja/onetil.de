import { getSeries } from "@/lib/data";

/** Published forecasts only: the same model, vintage, and scores shown on the site. */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || id.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    return Response.json({ error: "A valid dataset id is required" }, { status: 400 });
  }

  const series = await getSeries(id);
  if (!series) {
    return Response.json({ error: "Dataset not found" }, { status: 404 });
  }

  return Response.json({
    id: series.id,
    provenance: series.provenance,
    forecastMeta: series.forecastMeta ?? null,
    forecast: series.forecast ?? [],
    evaluation: series.evaluation ?? [],
  });
}

export async function POST() {
  return Response.json(
    { error: "On-demand forecasting is unavailable. Use GET /api/forecast?id=<dataset> for the published forecast and its evaluation." },
    { status: 405, headers: { Allow: "GET" } },
  );
}
