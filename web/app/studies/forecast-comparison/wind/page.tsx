import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { Comparison } from "@/components/studies/ForecastComparison";
import comparison from "@/public/studies/forecast-wind.json";

export const metadata: Metadata = {
  title:"When the wind turns · Forecast comparison",
  description:"Compare genuine Chronos-2, TimesFM and Timestral forecasts with daily observations, historical checkpoints and uncertainty scores.",
  alternates:{canonical:"/studies/forecast-comparison/wind"},
};
export default function Page() { return <ForecastLabPage series="wind" comparison={comparison as Comparison}/>; }
