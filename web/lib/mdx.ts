import type { ComponentType } from "react";
import { notes as compiledNotes } from "@/.generated/notes/index.js";

export interface NoteFrontmatter {
  title: string;
  date: string;
  summary: string;
  tags?: string[];
}

export interface NoteMeta extends NoteFrontmatter {
  slug: string;
}

interface CompiledNote {
  slug: string;
  frontmatter: NoteFrontmatter;
  Content: ComponentType;
}

// Only repository-authored notes are compiled. Looking up a slug in this list
// avoids reading arbitrary paths, and works in runtimes without a filesystem.
const notes = compiledNotes as CompiledNote[];

export async function getNote(
  slug: string
): Promise<{ frontmatter: NoteFrontmatter; Content: ComponentType }> {
  const note = notes.find(note => note.slug === slug);
  if (!note) throw new Error("Note not found");
  return { frontmatter: note.frontmatter, Content: note.Content };
}

export async function listNotes(): Promise<NoteMeta[]> {
  return notes.map(({ slug, frontmatter }) => ({ slug, ...frontmatter }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function listNoteSlugs(): Promise<string[]> {
  return notes.map(note => note.slug);
}
