import Link from "next/link";
import styles from "./Footer.module.css";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <p className={styles.line}>
          <Link href="/colophon">Colophon</Link>
        </p>
        <p className={styles.meta}>© {year}</p>
      </div>
    </footer>
  );
}
