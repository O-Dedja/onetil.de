import { Container } from "@cloudflare/containers";
import { handle, type GatewayEnv } from "./gateway";

interface Env extends GatewayEnv {}

export class ForecastContainer extends Container<Env> {
  defaultPort = 8000;
  sleepAfter = "10m";
  // The image contains the official model. Runtime inference needs no egress.
  enableInternet = false;
  envVars = {
    FORECAST_SERVICE_TOKEN: this.env.FORECAST_SERVICE_TOKEN ?? "",
    PORT: "8000",
    CHRONOS_CPU_THREADS: "1",
  };

  override async fetch(request: Request): Promise<Response> {
    // Preloading the model happens before Python opens its listening port.
    await this.startAndWaitForPorts(8000, { portReadyTimeoutMS: 90_000 });
    return super.fetch(request);
  }
}

export default { fetch: handle } satisfies ExportedHandler<Env>;
