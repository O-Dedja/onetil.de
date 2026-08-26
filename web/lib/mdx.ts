import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { evaluate } from "@mdx-js/mdx";
import * as runtime from "react/jsx-runtime";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import type { ComponentType } from "react";

const NOTES_DIR = path.join(process.cwd(), "content", "notes");

export interface NoteFrontmatter {
  title: string;
  date: string; // ISO 8601
  summary: string;
  tags?: string[];
}

export interface NoteMeta extends NoteFrontmatter {
  slug: string;
}

/**
 * Compiling MDX by hand with `@mdx-js/mdx#evaluate` instead of adding
 * `next-mdx-remote` as a dependency: it's the same six lines that
 * library wraps, and owning them means understanding exactly what
 * runs on every note this site will ever publish.
 */
export async function getNote(
  slug: string
): Promise<{ frontmatter: NoteFrontmatter; Content: ComponentType }> {
  const raw = await readFile(path.join(NOTES_DIR, `${slug}.mdx`), "utf-8");
  const { data, content } = matter(raw);

  const { default: Content } = await evaluate(content, {
    ...runtime,
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
  } as Parameters<typeof evaluate>[1]);

  return { frontmatter: data as NoteFrontmatter, Content: Content as ComponentType };
}

export async function listNotes(): Promise<NoteMeta[]> {
  const files = await readdir(NOTES_DIR);
  const notes = await Promise.all(
    files
      .filter((file) => file.endsWith(".mdx"))
      .map(async (file) => {
        const raw = await readFile(path.join(NOTES_DIR, file), "utf-8");
        const { data } = matter(raw);
        return { slug: file.replace(/\.mdx$/, ""), ...(data as NoteFrontmatter) };
      })
  );
  return notes.sort((a, b) => (a.date < b.date ? 1 : -1));
}

export async function listNoteSlugs(): Promise<string[]> {
  const files = await readdir(NOTES_DIR);
  return files.filter((file) => file.endsWith(".mdx")).map((file) => file.replace(/\.mdx$/, ""));
}
