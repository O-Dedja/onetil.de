import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildNotes } from "../scripts/build-notes.mjs";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function fixture(t) {
  const sourceDir = await mkdtemp(path.join(os.tmpdir(), "onetil-notes-"));
  await mkdir(path.join(webRoot, ".generated"), { recursive: true });
  const outputDir = await mkdtemp(path.join(webRoot, ".generated", "notes-test-"));
  t.after(() => Promise.all([rm(sourceDir, { recursive: true }), rm(outputDir, { recursive: true })]));
  return { sourceDir, outputDir };
}

const source = `---
title: A measured argument
date: "2026-10-25"
summary: A note with mathematics.
tags: [statistics]
---

## A useful identity

The interval has target $1 - \\alpha$.
`;

test("compiled notes render headings and accessible mathematics without runtime MDX evaluation", async t => {
  const dirs = await fixture(t);
  await writeFile(path.join(dirs.sourceDir, "measured-argument.mdx"), source);
  assert.deepEqual(await buildNotes(dirs), ["measured-argument"]);
  const { notes } = await import(pathToFileURL(path.join(dirs.outputDir, "index.js")).href);
  assert.equal(notes[0].frontmatter.date, "2026-10-25");
  const html = renderToStaticMarkup(createElement(notes[0].Content));
  assert.match(html, /<h2>A useful identity<\/h2>/);
  assert.match(html, /katex-mathml/);
  assert.match(html, /<math/);
  const compiled = await readFile(path.join(dirs.outputDir, "measured-argument.js"), "utf8");
  assert.doesNotMatch(compiled, /new Function|eval\(|node:fs|@mdx-js/);
});

test("invalid metadata fails compilation before replacing previously valid content", async t => {
  const dirs = await fixture(t);
  await writeFile(path.join(dirs.sourceDir, "measured-argument.mdx"), source);
  await buildNotes(dirs);
  const prior = await readFile(path.join(dirs.outputDir, "index.js"), "utf8");
  await writeFile(path.join(dirs.sourceDir, "measured-argument.mdx"), source.replace("2026-10-25", "2026-02-30"));
  await assert.rejects(buildNotes(dirs), /valid YYYY-MM-DD date/);
  assert.equal(await readFile(path.join(dirs.outputDir, "index.js"), "utf8"), prior);
});

test("removed notes do not linger in the generated manifest", async t => {
  const dirs = await fixture(t);
  const file = path.join(dirs.sourceDir, "measured-argument.mdx");
  await writeFile(file, source);
  await buildNotes(dirs);
  await rm(file);
  assert.deepEqual(await buildNotes(dirs), []);
  assert.doesNotMatch(await readFile(path.join(dirs.outputDir, "index.js"), "utf8"), /measured-argument/);
});
