import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { LabSummary } from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";

export const metadata: Metadata = {
  title:"A market that never sleeps · Forecast comparison",
  description:"Compare four forecasts of Bitcoin’s daily US dollar close and check their ranges against later observations.",
  alternates:{canonical:"/studies/forecast-comparison/bitcoin"},
};
export default function Page() { return <ForecastLabPage series="bitcoin" comparison={summaries.bitcoin as LabSummary}/>; }
