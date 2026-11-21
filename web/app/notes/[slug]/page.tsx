import { ConceptTerm } from "@/components/ui/ConceptGuide";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getNote, listNoteSlugs } from "@/lib/mdx";
import styles from "./page.module.css";

export const dynamicParams = false;

export async function generateStaticParams() {
  const slugs = await listNoteSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const { frontmatter } = await getNote(slug);
    return { title: frontmatter.title, description: frontmatter.summary };
  } catch {
    return { title: "Note not found" };
  }
}

export default async function NotePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  let note: Awaited<ReturnType<typeof getNote>>;
  try {
    note = await getNote(slug);
  } catch {
    notFound();
  }

  const { frontmatter, Content } = note;

  return (
    <article className={styles.wrap}>
      <Link href="/notes" className={styles.back}>
        ← All notes
      </Link>
      <header className={styles.header}>
        <time dateTime={frontmatter.date} className={`${styles.date} font-mono`}>
          {new Date(frontmatter.date).toLocaleDateString("en", {
            year: "numeric",
            month: "long",
            day: "2-digit",
            timeZone: "UTC",
          })}
        </time>
        <h1 className={styles.title}>{frontmatter.title}</h1>
        {frontmatter.tags && (
          <ul className={styles.tags}>
            {frontmatter.tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        )}
      </header>
      <div className="prose">
        <Content components={{ ConceptTerm }} />
      </div>
    </article>
  );
}
