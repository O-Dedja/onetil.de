import Link from "next/link";
import styles from "./Footer.module.css";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <p className={styles.line}>Observed. Predicted. Checked.</p>
        <nav className={styles.footerLinks} aria-label="Footer"><Link href="/data">Data &amp; sources</Link><Link href="/studies/forecast-comparison">Forecast lab</Link><Link href="/colophon">Colophon</Link><a href="#main">Back to top ↑</a></nav>
        <p className={styles.meta}>© {year}</p>
      </div>
    </footer>
  );
}
