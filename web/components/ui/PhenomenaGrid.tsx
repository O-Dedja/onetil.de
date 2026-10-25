"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import type { SeriesArtifact } from "@/lib/types";
import { categoryFor, formatValue, formatDate, isHistorical } from "@/lib/presentation";
import styles from "./PhenomenaGrid.module.css";

interface PhenomenaGridProps {
  initialSeries: SeriesArtifact[];
}

export function PhenomenaGrid({ initialSeries }: PhenomenaGridProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    initialSeries.forEach((s) => {
      const cat = categoryFor(s.id);
      set.add(cat);
    });
    return Array.from(set);
  }, [initialSeries]);

  const filteredSeries = useMemo(() => {
    return initialSeries.filter((s) => {
      const cat = categoryFor(s.id);
      const matchesCat = selectedCategory === "All" || cat === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.provenance.units.toLowerCase().includes(q) ||
        s.forecastMeta?.model.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [initialSeries, selectedCategory, searchQuery]);

  return (
    <div className={styles.container}>
      {/* Search and Category Filter Toolbar */}
      <div className={styles.filterToolbar}>
        <div className={styles.categoryPills} role="group" aria-label="Dataset categories">
          {categories.map((cat) => {
            const count =
              cat === "All"
                ? initialSeries.length
                : initialSeries.filter((s) => (categoryFor(s.id)) === cat).length;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={selectedCategory === cat}
                className={`${styles.catPill} ${
                  selectedCategory === cat ? styles.activeCatPill : ""
                }`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat} <span className={styles.countBadge}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.searchBox}>
          <svg
            className={styles.searchIcon}
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            placeholder="Find a phenomenon…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={styles.searchInput}
            aria-label="Filter phenomena"
          />
        </div>
      </div>

      <p className={styles.resultCount} role="status">{filteredSeries.length} of {initialSeries.length} series</p>
      {/* Grid of Phenomena Cards */}
      {filteredSeries.length === 0 ? (
        <div className={styles.noResults}>
          <p className="font-mono">No phenomena matched &ldquo;{searchQuery}&rdquo;</p>
          <button
            type="button"
            className={styles.resetBtn}
            onClick={() => {
              setSelectedCategory("All");
              setSearchQuery("");
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className={styles.grid}>
          {filteredSeries.map((s) => {
            const cat = categoryFor(s.id);
            const lastObs = s.observations[s.observations.length - 1];
            const hasFc = s.forecast && s.forecast.length > 0;

            return (
              <article key={s.id} className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardMetaTop}>
                    <span className={styles.categoryBadge}>{cat}</span>
                    {s.illustrative && <span className={styles.badge}>illustrative</span>}
                    {(hasFc || isHistorical(s)) && (
                      <span className={styles.modelBadge} title={`Forecast model: ${s.forecastMeta?.model}`}>
                        {isHistorical(s) ? "Historical record" : s.forecastMeta?.model ?? "Published forecast"}
                      </span>
                    )}
                  </div>
                  <h2 className={styles.cardTitle}>
                    <Link href={`/data/${s.id}`} className={styles.titleLink}>
                      {s.title}
                    </Link>
                  </h2>
                </div>

                <p className={styles.cardSummary}>{s.summary}</p>
                <div className={styles.chartArea}>
                  <TimeSeriesChart
                    observations={s.observations}
                    forecast={s.forecast}
                    unit={s.provenance.units}
                    seriesLabel={s.title}
                    frequency={s.provenance.frequency}
                    forecastMeta={s.forecastMeta}
                    compact
                  />
                </div>

                <div className={styles.cardFooter}>
                  <div className={styles.readingBlock}>
                    <span className={styles.readingLabel}>Last observation</span>
                    <span className={`${styles.readingValue} font-mono`}>
                      {lastObs ? `${formatValue(lastObs.value)} ${s.provenance.units}` : "—"}
                    </span>
                    <span className={styles.readingDate}>
                      {lastObs ? formatDate(lastObs.date) : ""}
                    </span>
                  </div>

                  <div className={styles.cardAction}>
                    <Link href={`/data/${s.id}`} className={styles.inspectBtn}>
                      Explore series →
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
