import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { LabSummary } from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";

export const metadata: Metadata = {
  title:"An economy in the meter · Forecast comparison",
  description:"Compare four forecasts of German electricity demand and check their ranges against later observations.",
  alternates:{canonical:"/studies/forecast-comparison"},
};
export default function Page() { return <ForecastLabPage series="demand" comparison={summaries.demand as LabSummary}/>; }
