"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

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
      <p className="eyebrow">Error</p>
      <h1 className="font-display" style={{ fontSize: "var(--step-4)", fontStyle: "italic" }}>
        Something broke.
      </h1>
      <p className="measure" style={{ color: "var(--ink-muted)", fontSize: "var(--step-1)" }}>
        The page hit an unexpected error instead of rendering. Try again, or
        come back later.
      </p>
      <button
        onClick={() => reset()}
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: "var(--step--1)",
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          background: "none",
          color: "var(--ink)",
          border: "var(--line-width) solid var(--line)",
          padding: "var(--space-3) var(--space-5)",
          cursor: "pointer",
          width: "fit-content",
        }}
      >
        Try again
      </button>
    </div>
  );
}
