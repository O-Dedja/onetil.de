import Link from "next/link";
import styles from "./Footer.module.css";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <p className={styles.line}>
          onetil.de — minimal, universal, useful, timeless.{" "}
          <Link href="/colophon">Read the colophon.</Link>
        </p>
        <p className={styles.meta}>
          © {year}. Built to be read in 2030 without embarrassment.
        </p>
      </div>
    </footer>
  );
}
