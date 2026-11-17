import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { LabSummary } from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";

export const metadata: Metadata = {
  title:"An economy in the meter · Forecast comparison",
  description:"Genuine Chronos-2, TimesFM and Timestral forecasts of live daily German electricity demand.",
  alternates:{canonical:"/studies/forecast-comparison"},
};
export default function Page() { return <ForecastLabPage series="demand" comparison={summaries.demand as LabSummary}/>; }
