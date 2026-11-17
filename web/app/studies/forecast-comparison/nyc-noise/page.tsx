import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { LabSummary } from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";
export const metadata: Metadata = {title:"The sound of a city. \u00b7 Forecast lab",description:"A daily count of published 311 noise reports, with reporting delays and revisions kept in view.",alternates:{canonical:"/studies/forecast-comparison/nyc-noise"}};
export default function Page() {return <ForecastLabPage series="nyc-noise" comparison={summaries["nyc-noise"] as LabSummary}/>;}
