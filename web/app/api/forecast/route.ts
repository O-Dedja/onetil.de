import { spawn } from "node:child_process";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

interface ForecastRequest {
  model: string;
  frequency: string;
  horizon: number;
  observations: { date: string; value: number }[];
}

function runForecast(request: ForecastRequest): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const script = path.join(process.cwd(), "..", "scripts", "forecast_request.py");
    const projectRoot = path.join(process.cwd(), "..");
    const pythonBin = process.env.PYTHON_BIN || path.join(projectRoot, ".venv", "bin", "python");
    const child = spawn(pythonBin, [script], {
      cwd: projectRoot,
      env: { ...process.env, PYTHONPATH: path.join(process.cwd(), "..", "engine") },
    });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || `Forecast process exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error("Forecast process returned invalid JSON"));
      }
    });
    child.stdin.end(JSON.stringify(request));
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as ForecastRequest;
    if (!body.model || !body.frequency || !Array.isArray(body.observations)) {
      return NextResponse.json({ error: "model, frequency, and observations are required" }, { status: 400 });
    }
    if (body.observations.length < 3 || body.horizon < 1 || body.horizon > 120) {
      return NextResponse.json({ error: "Need at least 3 observations and a horizon from 1 to 120" }, { status: 400 });
    }
    return NextResponse.json(await runForecast({ ...body, horizon: Math.floor(body.horizon) }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to generate forecast";
    const status = message.includes("requires the optional 'chronos' extra") ? 503 : 422;
    return NextResponse.json({ error: message }, { status });
  }
}
