import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { LabSummary } from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";
export const metadata: Metadata = {title:"A river in motion. \u00b7 Forecast lab",description:"Official discharge observations at station 08MF005, with any historical gaps made visible.",alternates:{canonical:"/studies/forecast-comparison/fraser"}};
export default function Page() {return <ForecastLabPage series="fraser" comparison={summaries["fraser"] as LabSummary}/>;}
