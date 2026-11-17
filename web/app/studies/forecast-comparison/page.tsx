import type { Metadata } from "next";
import { ForecastLabPage } from "@/components/studies/ForecastLabPage";
import type { Comparison } from "@/components/studies/ForecastComparison";
import comparison from "@/public/studies/forecast-comparison.json";

export const metadata: Metadata = {
  title:"An economy in the meter · Forecast comparison",
  description:"Genuine Chronos-2, TimesFM and Timestral forecasts of live daily German electricity demand.",
  alternates:{canonical:"/studies/forecast-comparison"},
};
export default function Page() { return <ForecastLabPage series="demand" comparison={comparison as Comparison}/>; }
