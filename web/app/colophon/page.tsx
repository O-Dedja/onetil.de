import styles from "./page.module.css";

export const metadata = { title: "Colophon" };

export default function Colophon() {
  return (
    <article className={styles.wrap}>
      <header className={styles.header}>
        <p className="eyebrow">Colophon</p>
      </header>

      <div className="prose">
        <h2>MUTU</h2>
        <p className={styles.placeholder}>— minimal, universal, useful, timeless —</p>

        <h2>How it&rsquo;s built</h2>
        <p className={styles.placeholder}>—</p>

        <h2>On the data</h2>
        <p className={styles.placeholder}>—</p>
      </div>
    </article>
  );
}
