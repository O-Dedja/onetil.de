import type { Metadata } from "next";
import {ForecastLabPage} from "@/components/studies/ForecastLabPage";
import type {LabSummary} from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";
export const metadata:Metadata={"title": "Where the ocean meets the shore. · Forecast lab", "description": "A coastal tide gauge, every hour. Four models learn from observed water levels, rather than an astronomical tide forecast.", "alternates": {"canonical": "/studies/forecast-comparison/san-francisco"}};
export default function Page(){return <ForecastLabPage series="san-francisco" comparison={summaries["san-francisco"] as LabSummary}/>;}
