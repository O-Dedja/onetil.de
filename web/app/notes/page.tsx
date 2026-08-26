import Link from "next/link";
import { listNotes } from "@/lib/mdx";
import styles from "./page.module.css";

export const metadata = { title: "Notes" };

export default async function NotesIndex() {
  const notes = await listNotes();

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <p className="eyebrow">Notes</p>
        <h1 className={styles.title}>Mathematics, econometrics, epistemology.</h1>
        <p className={`${styles.lede} measure`}>
          Worked out in full: intuition first, then the formal definition,
          then the derivation, then why it matters.
        </p>
      </header>

      <ol className={styles.list}>
        {notes.map((note) => (
          <li key={note.slug} className={styles.item}>
            <Link href={`/notes/${note.slug}`} className={styles.itemLink}>
              <span className={`${styles.date} font-mono`}>
                {new Date(note.date).toLocaleDateString("en", {
                  year: "numeric",
                  month: "short",
                  day: "2-digit",
                })}
              </span>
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
