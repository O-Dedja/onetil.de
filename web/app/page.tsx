import Link from "next/link";
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import { listSeries } from "@/lib/data";
import styles from "./page.module.css";

export default async function Home() {
  const series = await listSeries();
  const featured = series[0];

  return (
    <>
      <section className={styles.hero}>
        <div className={styles.heroText}>
          <p className="eyebrow">A note on how this site thinks</p>
          <h1 className={styles.title}>
            A forecast is a claim about uncertainty, not a prophecy.
          </h1>
          <p className={`${styles.lede} measure`}>
            onetil.de is a working notebook: open data, honest models, and the
            writing that connects them. Solid lines are what happened. Dashed
            lines are what a model projects, shaded by how little it actually
            knows.
          </p>
        </div>

        {featured ? (
          <div className={styles.chartBlock}>
            <TimeSeriesChart
              observations={featured.observations}
              forecast={featured.forecast}
              unit={featured.provenance.units}
              seriesLabel={featured.title}
              caption={`${featured.title} · ${featured.provenance.units} · ${
                featured.illustrative ? "illustrative fixture, see " : "source: "
              }${featured.provenance.source}`}
            />
            <p className={styles.chartLink}>
              <Link href={`/data/${featured.id}`}>
                Full provenance and evaluation for this series →
              </Link>
            </p>
          </div>
        ) : (
          <p className={`${styles.empty} font-mono`}>
            No dataset has been published to the registry yet. Run{" "}
            <code>scripts/run_pipeline.py</code> to generate the first one.
          </p>
        )}
      </section>

      <hr className="hairline" />

      <section className={styles.triptych}>
        <TriptychItem
          eyebrow="01"
          title="Notes"
          body="Mathematics, econometrics, and epistemology, worked out in full — intuition first, derivation second."
          href="/notes"
          cta="Read the notes"
        />
        <TriptychItem
          eyebrow="02"
          title="Data"
          body="Every series this site shows, with its source, its model, and how that model has actually performed."
          href="/data"
          cta="Inspect the datasets"
        />
        <TriptychItem
          eyebrow="03"
          title="Colophon"
          body="What MUTU means, how the site is built, and why it is designed to survive its own author."
          href="/colophon"
          cta="Read the colophon"
        />
      </section>
    </>
  );
}

function TriptychItem({
  eyebrow,
  title,
  body,
  href,
  cta,
}: {
  eyebrow: string;
  title: string;
  body: string;
  href: string;
  cta: string;
}) {
  return (
    <article className={styles.triptychItem}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className={styles.triptychTitle}>{title}</h2>
      <p className={styles.triptychBody}>{body}</p>
      <Link href={href} className={styles.triptychLink}>
        {cta} <span aria-hidden="true">→</span>
      </Link>
    </article>
  );
}
