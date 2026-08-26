import Link from "next/link";
import styles from "./page.module.css";

export const metadata = { title: "Colophon" };

export default function Colophon() {
  return (
    <article className={styles.wrap}>
      <header className={styles.header}>
        <p className="eyebrow">Colophon</p>
        <h1 className={styles.title}>What this is, and how it&rsquo;s made.</h1>
      </header>

      <div className="prose">
        <p>
          onetil.de is a working notebook, not a portfolio: statistics,
          econometrics, forecasting, and the philosophy underneath them,
          worked out in public.
        </p>

        <h2>MUTU</h2>
        <p>Four ideas govern every decision here.</p>
        <p>
          <strong>Minimal</strong> — remove anything that doesn&rsquo;t earn
          its place. Fewer components, fewer colors, fewer words. Minimal
          doesn&rsquo;t mean empty: a plain interface can still rest on a lot
          of thought.
        </p>
        <p>
          <strong>Universal</strong> — favor structures that generalize. The
          same type scale sizes a headline and a chart label. The same data
          contract describes the next dataset as well as the first.
        </p>
        <p>
          <strong>Useful</strong> — a chart should reveal something, an
          interaction should give you a capability, a paragraph should tell
          you something you didn&rsquo;t already know. Decoration only earns
          its place if it helps you understand.
        </p>
        <p>
          <strong>Timeless</strong> — no gradients, no glassmorphism, no
          fashionable card grid. The display type is three centuries old
          (Caslon), paired with a face IBM designed to sit between humanist
          warmth and engineering precision (Plex). Judge the whole thing
          again in 2036.
        </p>
        <p>
          Durability is what happens when the other four are taken seriously
          for long enough — the fifth, unwritten principle. The code should
          still make sense to a stranger after the person who wrote it has
          moved on.
        </p>

        <h2>How it&rsquo;s built</h2>
        <p>
          A Next.js site in TypeScript renders everything you see — no
          client-side JavaScript runs the chart on this page; its SVG is
          computed on the server and shipped as plain markup. A separate
          Python engine handles acquisition, forecasting, and evaluation, and
          writes one JSON file per dataset to a shared registry. The site
          only ever reads that registry; it never calls a model directly.
          That seam is deliberate — change everything on one side of it
          without touching the other.
        </p>
        <p>
          The forecasting baseline is seasonal-naive with a closed-form
          prediction interval (Hyndman &amp; Athanasopoulos), chosen not
          because it is the most powerful method available but because it
          needs no fitting, its uncertainty has a derivation instead of a
          dial, and it is the bar every fancier model this site adds later —
          Chronos-2 included — has to clear before its extra complexity earns
          its place. See <Link href="/data">the data pages</Link> for what it
          actually scores.
        </p>

        <h2>On the illustrative data</h2>
        <p>
          Not every series here is live yet. Anything marked
          &ldquo;illustrative&rdquo; is a synthetic fixture standing in for a
          real open-data source until that source is wired up — its
          provenance says so explicitly, and nothing on this site is allowed
          to quietly treat it as measured. Honesty about what&rsquo;s real
          isn&rsquo;t a footnote here; it&rsquo;s the same principle that
          makes an uncertainty interval worth drawing in the first place.
        </p>

        <hr />
        <p>
          Built by August. <Link href="/notes">Read the notes</Link> or{" "}
          <Link href="/data">inspect the data</Link>.
        </p>
      </div>
    </article>
  );
}
