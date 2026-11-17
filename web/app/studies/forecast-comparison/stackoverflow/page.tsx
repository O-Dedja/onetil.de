import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { LabSummary } from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";
export const metadata: Metadata = {title:"Questions in a changing world. \u00b7 Forecast lab",description:"The daily pulse of public programming questions, compared with four forecasting models.",alternates:{canonical:"/studies/forecast-comparison/stackoverflow"}};
export default function Page() {return <ForecastLabPage series="stackoverflow" comparison={summaries["stackoverflow"] as LabSummary}/>;}
