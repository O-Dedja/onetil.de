# onetil.de — web

The Next.js (App Router, TypeScript) site. See the
[repository root README](../README.md) for the full picture and
[docs/architecture.md](../docs/architecture.md) for the reasoning
behind specific choices made in this directory.

## Commands

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build — also the most reliable correctness check
npm run start    # serve the production build locally
npx eslint .      # lint
```

## Where things live

- `app/` — routes. Each route's `page.tsx` sits next to its own
  `page.module.css`; there is no shared component library beyond
  `components/`.
- `components/ui/` — Nav, Footer.
- `components/charts/` — `TimeSeriesChart`, a server-rendered SVG
  component (zero client JavaScript) built on `d3-scale` / `d3-shape`.
- `content/notes/*.mdx` — essays, compiled by `lib/mdx.ts` with
  `remark-math` / `rehype-katex` for LaTeX.
- `lib/types.ts` — the data contract this site reads from
  `../data/registry/*.json`. Mirrored by hand in
  `../engine/onetil_engine/contracts.py`.
- `lib/data.ts` — reads `../data/registry`.

## Adding a note

Drop a new `.mdx` file into `content/notes/` with frontmatter:

```yaml
---
title: "..."
date: "YYYY-MM-DD"
summary: "..."
tags: ["...", "..."]
---
```

It appears on `/notes` automatically — `generateStaticParams` in
`app/notes/[slug]/page.tsx` picks up every file in that directory at
build time.
