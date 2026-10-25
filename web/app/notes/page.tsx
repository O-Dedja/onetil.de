import Link from "next/link";
import { listNotes } from "@/lib/mdx";
import styles from "./page.module.css";

export const metadata = { title: "Notes" };

export default async function NotesIndex() {
  const notes = await listNotes();

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <p className="eyebrow">The notebook</p>
        <h1 className={styles.title}>Arguments worth examining.</h1>
        <p className={styles.lede}>
          Essays on measurement, inference, and the categories we use to understand the world.
        </p>
      </header>

      <ol className={styles.list}>
        {notes.map((note) => (
          <li key={note.slug} className={styles.item}>
            <Link href={`/notes/${note.slug}`} className={styles.itemLink}>
              <time dateTime={note.date} className={`${styles.date} font-mono`}>
                {new Date(note.date).toLocaleDateString("en", {
                  year: "numeric",
                  month: "short",
                  day: "2-digit",
                  timeZone: "UTC",
                })}
              </time>
              <h2 className={styles.itemTitle}>{note.title}</h2>
              <p className={styles.itemSummary}>{note.summary}</p>
              {note.tags && (
                <ul className={styles.tags}>
                  {note.tags.map((tag) => (
                    <li key={tag}>{tag}</li>
                  ))}
                </ul>
              )}
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
