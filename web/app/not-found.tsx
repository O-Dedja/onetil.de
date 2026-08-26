import Link from "next/link";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div
      style={{
        maxWidth: "var(--content-max)",
        margin: "0 auto",
        padding: "var(--space-10) var(--space-6)",
        display: "grid",
        gap: "var(--space-4)",
      }}
    >
      <p className="eyebrow">404</p>
      <h1 className="font-display" style={{ fontSize: "var(--step-4)", fontStyle: "italic" }}>
        Not in the registry.
      </h1>
      <p className="measure" style={{ color: "var(--ink-muted)", fontSize: "var(--step-1)" }}>
        Whatever you were looking for isn&rsquo;t at this address. It may
        have moved, or it may never have been published.
      </p>
      <p style={{ fontFamily: "var(--font-mono)", fontSize: "var(--step--1)" }}>
        <Link href="/">← Back to onetil.de</Link>
      </p>
    </div>
  );
}
