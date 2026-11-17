import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { LabSummary } from "@/components/studies/ForecastLabLoader";
import summaries from "@/.generated/forecast-labs.json";
export const metadata: Metadata = {title:"The edge of the ice. \u00b7 Forecast lab",description:"A daily satellite-derived record of the Northern Hemisphere\u2019s changing ice cover.",alternates:{canonical:"/studies/forecast-comparison/arctic-ice"}};
export default function Page() {return <ForecastLabPage series="arctic-ice" comparison={summaries["arctic-ice"] as LabSummary}/>;}
