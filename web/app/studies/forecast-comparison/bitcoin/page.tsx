import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { Comparison } from "@/components/studies/ForecastComparison";
import comparison from "@/public/studies/forecast-bitcoin.json";

export const metadata: Metadata = {
  title:"A market that never sleeps · Forecast comparison",
  description:"Compare genuine Chronos-2, TimesFM and Timestral forecasts with daily observations, historical checkpoints and uncertainty scores.",
  alternates:{canonical:"/studies/forecast-comparison/bitcoin"},
};
export default function Page() { return <ForecastLabPage series="bitcoin" comparison={comparison as Comparison}/>; }
