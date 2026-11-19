import type { Metadata } from "next";
import {ForecastLabPage} from "@/components/studies/ForecastLabPage";
import type {LabSummary} from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";
export const metadata:Metadata={"title": "The world, reading. · Forecast lab", "description": "Hourly readership across English Wikipedia. Four models follow the daily rhythm of a global audience, with uncertainty kept in view.", "alternates": {"canonical": "/studies/forecast-comparison/wikipedia"}};
export default function Page(){return <ForecastLabPage series="wikipedia" comparison={summaries["wikipedia"] as LabSummary}/>;}
