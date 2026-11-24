import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { LabSummary } from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";

export const metadata: Metadata = {
  title:"When the wind turns · Forecast comparison",
  description:"Compare four forecasts of German wind generation and check their ranges against later observations.",
  alternates:{canonical:"/studies/forecast-comparison/wind"},
};
export default function Page() { return <ForecastLabPage series="wind" comparison={summaries.wind as LabSummary}/>; }
