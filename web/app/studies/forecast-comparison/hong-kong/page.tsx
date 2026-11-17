import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { LabSummary } from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";
export const metadata: Metadata = {title:"A city at the crossings. \u00b7 Forecast lab",description:"Travel rhythms, calendar effects and shocks, measured through daily border arrivals.",alternates:{canonical:"/studies/forecast-comparison/hong-kong"}};
export default function Page() {return <ForecastLabPage series="hong-kong" comparison={summaries["hong-kong"] as LabSummary}/>;}
