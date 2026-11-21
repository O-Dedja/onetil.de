"use client";

import { createContext, useContext, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ancestors, CONCEPTS, narrowerConcepts, type ConceptId } from "@/lib/concepts";
import styles from "./ConceptGuide.module.css";

type Visit = { id: ConceptId; here?: string };
type OpenConcept = (visit: Visit, trigger: HTMLButtonElement) => void;
const ConceptContext = createContext<OpenConcept | null>(null);

export function ConceptTerm({ id, here, children }: Visit & { children?: ReactNode }) {
  const open = useContext(ConceptContext);
  const text = children ?? CONCEPTS[id].title;
  return (
    <button type="button" className={styles.term} aria-haspopup="dialog" title="Open concept map"
      data-concept={id} onClick={event => open?.({ id, here }, event.currentTarget)}>
      {text}
    </button>
  );
}

export function ConceptGuide({ children }: { children: ReactNode }) {
  const [trail, setTrail] = useState<Visit[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const origin = useRef<HTMLButtonElement | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const current = trail.at(-1);

  useEffect(() => {
    if (!current || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    if (scroller.current) scroller.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [current]);

  useEffect(() => {
    const dismiss = () => dialog.current?.close();
    window.addEventListener("popstate", dismiss);
    return () => window.removeEventListener("popstate", dismiss);
  }, []);

  const open = useCallback((visit: Visit, trigger: HTMLButtonElement) => {
    origin.current = trigger;
    setTrail([visit]);
  }, []);
  function close() {
    setTrail([]);
    if (origin.current?.isConnected) origin.current.focus({ preventScroll: true });
    origin.current = null;
  }
  function visit(id: ConceptId) {
    setTrail(previous => [...previous, { id }]);
  }

  const concept = current && CONCEPTS[current.id];
  return (
    <ConceptContext.Provider value={open}>
      {children}
      <dialog ref={dialog} className={styles.dialog} data-concept-guide aria-labelledby="concept-guide-title" aria-describedby="concept-guide-meaning"
        onClose={close} onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}>
        <div className={styles.sheet}>
          <header className={styles.toolbar}>
            <span>Concept guide</span>
            <div className={styles.toolbarActions}>
              {trail.length > 1 && <button type="button" onClick={() => setTrail(previous => previous.slice(0, -1))}>← Back</button>}
              <button type="button" className={styles.close} aria-label="Close concept guide" onClick={() => dialog.current?.close()}>
                <svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true"><path d="m4 4 10 10M14 4 4 14" stroke="currentColor" strokeWidth="1.4" fill="none"/></svg>
              </button>
            </div>
          </header>
          {current && concept && <div className={styles.scroller} ref={scroller}>
            <div className={styles.map}>
              {concept.broader && <>
                <nav className={styles.ancestors} aria-label="Broader categories">
                  <ol>{ancestors(current.id).map(id => <li key={id}>
                    <button type="button" onClick={() => visit(id)}>{CONCEPTS[id].title}</button>
                  </li>)}</ol>
                </nav>
                <p className={styles.upward}>Broader category</p>
              </>}
              <div className={styles.center}>
                <h2 id="concept-guide-title" ref={heading} tabIndex={-1}>{concept.title}</h2>
                <p id="concept-guide-meaning">{concept.meaning}</p>
              </div>
              <Branches key={current.id} id={current.id} visit={visit} />
            </div>
            {(current.here || concept.here || concept.source) && <div className={styles.context}>
              {(current.here || concept.here) && <div><h3>{current.here ? "On this page" : "On onetil"}</h3><p>{current.here ?? concept.here}</p></div>}
              {concept.source && <a href={concept.source[1]}>{concept.source[0]} <span aria-hidden="true">→</span></a>}
            </div>}
          </div>}
        </div>
      </dialog>
    </ConceptContext.Provider>
  );
}

function Branches({ id, visit }: { id: ConceptId; visit: (id: ConceptId) => void }) {
  const groups = [
    { name: "Narrower concepts", ids: narrowerConcepts(id) },
    { name: "Related concepts", ids: CONCEPTS[id].related ?? [] },
  ].filter(group => group.ids.length > 0);
  if (!groups.length) return null;

  return <div className={styles.branches}>
    {groups.map(group => <div className={styles.branch} key={group.name}>
      <h3>{group.name}</h3>
      <ul>{group.ids.map(id => <li key={id}><button type="button" onClick={() => visit(id)}>{CONCEPTS[id].title}</button></li>)}</ul>
    </div>)}
  </div>;
}
