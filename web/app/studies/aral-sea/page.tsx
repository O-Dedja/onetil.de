import type { Metadata } from "next";
import { ConceptTerm } from "@/components/ui/ConceptGuide";
import chronology from "@/public/studies/aral-sea/frames.json";
import depthSurvey from "@/public/studies/aral-sea/depth-survey.json";
import { ARAL_ASSETS } from "@/lib/aral-sea";
import { AralExplorer } from "./AralExplorer";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "The shrinking Aral Sea",
  description: "Decades of satellite imagery trace the Aral Sea’s retreat, the partial recovery in the north, and the shifting waterline in the south.",
  alternates: { canonical: "/studies/aral-sea" },
};

export default function AralSea() {
  const { frames, width, height, resolutionMeters } = chronology;
  const survey = depthSurvey.mapSamples.map(id => depthSurvey.observations.find(p => p.sample === id)!);
  return <div className={styles.page}>
    <header className={styles.hero}>
      <p className="eyebrow">Satellite study · Kazakhstan and Uzbekistan</p>
      <h1>The shrinking Aral Sea.</h1>
      <p>One sea became several basins. Move through the satellite record to see where the water went, and where it came back.</p>
    </header>
    <AralExplorer frames={frames} width={width} height={height} resolution={resolutionMeters} surveys={survey} />
    <section className={styles.context} aria-labelledby="aral-change">
      <h2 id="aral-change">Why the basins diverged</h2>
      <p>Large-scale irrigation diverted water from the rivers that fed the Aral Sea. The sea split as it shrank. In 2005, Kazakhstan completed the Kok-Aral Dam to retain water in the north. The shallow eastern basin of the South Aral dried out in 2014 and has held water intermittently since. <a href="https://science.nasa.gov/earth/earth-observatory/world-of-change/aral-sea/">NASA’s history of the retreat</a></p>
    </section>
    <details className={styles.methods}>
      <summary>Sources, dates and how we measured</summary>
      <p>Each frame combines Landsat Collection 2 surface reflectance scenes taken between 15 July and 21 September on the same 240 m equal-area grid. The date range covers the contributing acquisitions. Clouds, cloud shadows, snow and fill are masked. A mosaic can include more than one acquisition date. Gray gaps mark unavailable image pixels. Each autumn the archive checks for a new late-summer view.</p>
      <p>Open water reflects less infrared light than bright salt flats. We classify it using the green and shortwave infrared bands, with extra near-infrared and shortwave limits to reject reflective salt deposits. The chart counts those pixels within fixed north, west and east regions. Each region must have at least 98% usable coverage. Gaps are excluded from the count. Salt flats, shallow water and mixed pixels can affect the boundary. The saved data include exact scene IDs, coverage and region boundaries.</p>
      <p>The separately dated depth layer shows ten original observations from <ConceptTerm id="bathymetry">a 1980 survey</ConceptTerm>. The download contains all 27 soundings. Water depth for an image date requires a water-surface elevation and a compatible lakebed elevation at the same site.</p>
      <p className={styles.sources}><a href="https://www.usgs.gov/landsat-missions/landsat-collection-2">USGS Landsat Collection 2</a>
        <a href="https://planetarycomputer.microsoft.com/dataset/landsat-c2-l2">Scene catalog</a>
        <a href={depthSurvey.source}>Piontkovski &amp; Aladin · CC BY 3.0</a>
        <a href={`${ARAL_ASSETS}/frames.json`} download>Frame data · JSON</a>
        <a href={`${ARAL_ASSETS}/depth-survey.json`} download>Depth soundings · JSON</a></p>
    </details>
  </div>;
}
