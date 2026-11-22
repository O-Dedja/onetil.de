"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./Nav.module.css";

const LINKS = [
  { href: "/data", label: "Data" },
  { href: "/studies/forecast-comparison", label: "Forecast lab" },
  { href: "/events", label: "Events" },
  { href: "/studies", label: "Studies" },
  { href: "/notes", label: "Notes" },
  { href: "/colophon", label: "Colophon" },
];

export function Nav() {
  const pathname=usePathname();
  const current = (href: string) => {
    if (href === '/studies' && pathname.startsWith('/studies/forecast-comparison')) return false;
    return pathname === href || pathname.startsWith(href + '/');
  };
  return (
    <header className={styles.nav}>
      <div className={styles.inner}>
        <div className={styles.brandGroup}>
          <Link href="/" className={styles.wordmark} aria-label="onetil.de — home">
            <Mark />
            <span>onetil</span>
          </Link>
        </div>

        <div className={styles.rightGroup}>
          <nav aria-label="Primary">
            <ul className={styles.links}>
              {LINKS.map((link) => (
                <li key={link.href}>
                  {link.href === "/studies" ? (
                    // A document navigation also resets scroll reliably in the
                    // current Workers router when entering a long-form study.
                    <a href={link.href} aria-current={current(link.href)?'page':undefined}>{link.label}</a>
                  ) : <Link href={link.href} aria-current={current(link.href)?'page':undefined}>{link.label}</Link>}
                </li>
              ))}
            </ul>
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

/**
 * The recurring mark: a line observed, then a line projected — the
 * same motif used in the favicon and the chart's forecast origin.
 * It is the one shape in the system that repeats on purpose.
 */
function Mark() {
  return (
    <svg
      className={styles.mark}
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M1 13 L7 9 L11 11"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 11 L17 5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray="1.5 3"
      />
      <circle cx="11" cy="11" r="1.5" fill="currentColor" />
    </svg>
  );
}
