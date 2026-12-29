"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Layers, Play, X } from "lucide-react";
import {
  clampRange, defaultSelection, describeMaterial, filterCount, hasMaterial, materialEntries, parseSelection, REVIEW_COUNTS, selectEntries,
  selectionQuery, STUDIED, SURAHS, type ReviewEntry, type ReviewSelection, type WordFilter
} from "@/lib/custom-review";
import { JUZ_14 } from "@/lib/juz14";

const LAST_KEY = "tv.custom-review.v1";
const MATERIAL: Array<[ReviewSelection["by"], string]> = [["pages", "Pages"], ["lessons", "Lessons"], ["ayahs", "Ayahs"]];
const WORDS: Array<[WordFilter, string]> = [["all", "All words"], ["studied", "Studied"], ["new", "Not studied"], ["due", "Due now"], ["weak", "Weak"], ["saved", "Bookmarked"]];
// Page 267 holds the end of Al-Hijr and the start of An-Nahl; the learning path lists it under Al-Hijr.
const PAGE_GROUPS = [
  { name: "Al-Hijr", units: JUZ_14.units.filter((unit) => unit.unitNumber <= 6) },
  { name: "An-Nahl", units: JUZ_14.units.filter((unit) => unit.unitNumber > 6) }
];
const toggled = <T,>(items: T[], item: T) => items.includes(item) ? items.filter((value) => value !== item) : [...items, item];

export default function ReviewPicker({ entries, initial }: { entries: ReviewEntry[]; initial: ReviewSelection | null }) {
  const router = useRouter();
  const [selection, setSelection] = useState(initial ?? defaultSelection);
  const [lessonUnit, setLessonUnit] = useState(Number(initial?.lessons[0]?.split(".")[0] ?? 1));
  // The fields keep what is typed; the range is corrected when a field loses focus.
  const [typed, setTyped] = useState({ from: String(selection.range.from), to: String(selection.range.to) });
  const [starting, setStarting] = useState(false);
  const change = (changes: Partial<ReviewSelection>) => setSelection((current) => ({ ...current, ...changes }));

  useEffect(() => {
    if (initial) return;
    try {
      const last = parseSelection(Object.fromEntries(new URLSearchParams(localStorage.getItem(LAST_KEY) ?? "")));
      if (!last) return;
      setSelection(last);
      setTyped({ from: String(last.range.from), to: String(last.range.to) });
      if (last.lessons[0]) setLessonUnit(Number(last.lessons[0].split(".")[0]));
    } catch { /* Start with the defaults */ }
  }, [initial]);

  const lessonCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const [, , unit, lesson] of entries) counts.set(unit, Math.max(counts.get(unit) ?? 0, lesson));
    return counts;
  }, [entries]);
  const studiedUnits = useMemo(() => [...new Set(entries.filter((entry) => entry[3] > 0 && entry[6] & STUDIED).map((entry) => entry[2]))], [entries]);
  const material = useMemo(() => materialEntries(entries, selection), [entries, selection]);
  const matching = filterCount(material, selection.words);
  const chosen = selection.count ? Math.min(selection.count, matching) : matching;
  const surah = SURAHS.find((item) => item.number === selection.range.surah) ?? SURAHS[0];
  const pageLessons = Array.from({ length: lessonCounts.get(lessonUnit) ?? 0 }, (_, index) => `${lessonUnit}.${index + 1}`);
  const allLessons = pageLessons.length > 0 && pageLessons.every((key) => selection.lessons.includes(key));
  const otherLessons = selection.lessons.filter((key) => !key.startsWith(`${lessonUnit}.`));

  function setRange(changes: { surah?: number; from?: string; to?: string }) {
    const range = clampRange(changes.surah ?? selection.range.surah, Number(changes.from ?? typed.from), Number(changes.to ?? typed.to));
    change({ range });
    return range;
  }
  function start(cards: boolean) {
    // A new shuffle for each start; the address then keeps it for reloads.
    const next = selection.seed ? { ...selection, seed: 1 + Math.floor(Math.random() * 999999) } : selection;
    if (!selectEntries(entries, next).length) return;
    const query = selectionQuery(next);
    try { localStorage.setItem(LAST_KEY, query); } catch { /* Not remembered */ }
    setStarting(true);
    router.push(`/review?${query}${cards ? "&view=cards" : ""}`);
  }

  return <div className="review-picker">
    <section aria-labelledby="pick-material">
      <h2 id="pick-material">Material</h2>
      <div className="switch-row" role="group" aria-label="Choose material by">
        {MATERIAL.map(([key, label]) => <button key={key} type="button" aria-pressed={selection.by === key} onClick={() => change({ by: key })}>{label}</button>)}
      </div>

      {selection.by === "pages" ? <>
        {PAGE_GROUPS.map(({ name, units }) => {
          const numbers: number[] = units.map((unit) => unit.unitNumber);
          const all = numbers.every((unit) => selection.units.includes(unit));
          return <div className="pick-group" key={name} role="group" aria-label={`${name} pages`}>
            <div className="pick-heading"><h3>{name}</h3><button type="button" onClick={() => change({ units: all ? selection.units.filter((unit) => !numbers.includes(unit)) : [...new Set([...selection.units, ...numbers])] })}>{all ? "Clear" : "Select all"}</button></div>
            <div className="pick-grid">{units.map((unit) => <button key={unit.unitNumber} type="button" className="pick-chip" aria-pressed={selection.units.includes(unit.unitNumber)} aria-label={`Page ${unit.mushafPage}, unit ${unit.unitNumber}`} onClick={() => change({ units: toggled(selection.units, unit.unitNumber) })}><strong>{unit.mushafPage}</strong><span>Unit {unit.unitNumber}</span></button>)}</div>
          </div>;
        })}
        {studiedUnits.length ? <button className="pick-link" type="button" onClick={() => change({ units: studiedUnits })}>Select the pages I have studied</button> : null}
      </> : null}

      {selection.by === "lessons" ? <div className="pick-group" role="group" aria-label="Lessons">
        <label className="pick-field">Mushaf page
          <select value={lessonUnit} onChange={(event) => setLessonUnit(Number(event.target.value))}>{JUZ_14.units.map((unit) => <option key={unit.unitNumber} value={unit.unitNumber}>Page {unit.mushafPage} (unit {unit.unitNumber})</option>)}</select>
        </label>
        <div className="pick-heading"><h3>Lessons</h3><button type="button" onClick={() => change({ lessons: allLessons ? otherLessons : [...otherLessons, ...pageLessons] })}>{allLessons ? "Clear" : "Select all"}</button></div>
        <div className="pick-grid lessons">{pageLessons.map((key, index) => <button key={key} type="button" className="pick-chip" aria-pressed={selection.lessons.includes(key)} aria-label={`Lesson ${index + 1}`} onClick={() => change({ lessons: toggled(selection.lessons, key) })}><strong>{index + 1}</strong></button>)}</div>
        {selection.lessons.length ? <p className="pick-summary"><span>{describeMaterial(selection)}</span><button type="button" aria-label="Clear all lessons" onClick={() => change({ lessons: [] })}><X size={16} /></button></p> : <p className="helper">You can combine lessons from several pages.</p>}
      </div> : null}

      {selection.by === "ayahs" ? <div className="pick-group pick-range" role="group" aria-label="Ayah range">
        <label className="pick-field">Surah
          <select value={surah.number} onChange={(event) => {
            const next = SURAHS.find((item) => item.number === Number(event.target.value))!;
            setTyped({ from: "1", to: String(next.ayahs) });
            setRange({ surah: next.number, from: "1", to: String(next.ayahs) });
          }}>{SURAHS.map((item) => <option key={item.number} value={item.number}>{item.name} (1–{item.ayahs})</option>)}</select>
        </label>
        {(["from", "to"] as const).map((key) => <label className="pick-field" key={key}>{key === "from" ? "From ayah" : "To ayah"}
          <input type="number" inputMode="numeric" min={1} max={surah.ayahs} value={typed[key]}
            onChange={(event) => { setTyped({ ...typed, [key]: event.target.value }); if (event.target.value) setRange({ [key]: event.target.value }); }}
            onBlur={() => { const range = setRange({}); setTyped({ from: String(range.from), to: String(range.to) }); }} />
        </label>)}
      </div> : null}
    </section>

    <section aria-labelledby="pick-words">
      <h2 id="pick-words">Words</h2>
      <div className="pick-filters">{WORDS.map(([key, label]) => {
        const total = filterCount(material, key);
        return <button key={key} type="button" className="pick-filter" aria-pressed={selection.words === key} onClick={() => change({ words: key })}>{label}<span>{total}</span></button>;
      })}</div>
    </section>

    <section className="pick-options">
      <div><h2 id="pick-count">How many</h2><div className="switch-row" role="group" aria-labelledby="pick-count">{[...REVIEW_COUNTS, 0].map((count) => <button key={count} type="button" aria-pressed={selection.count === count} onClick={() => change({ count })}>{count || "All"}</button>)}</div></div>
      <div><h2 id="pick-order">Order</h2><div className="switch-row" role="group" aria-labelledby="pick-order"><button type="button" aria-pressed={!selection.seed} onClick={() => change({ seed: 0 })}>Mushaf</button><button type="button" aria-pressed={Boolean(selection.seed)} onClick={() => change({ seed: 1 })}>Shuffled</button></div></div>
    </section>

    <div className="pick-start">
      <p role="status">{!hasMaterial(selection) ? <span>Choose at least one {selection.by === "pages" ? "page" : "lesson"}.</span> : !matching ? <span>No words match. Try another filter.</span> : <><strong>{chosen} {chosen === 1 ? "word" : "words"}</strong>{chosen < matching ? <span>of {matching} that match</span> : null}</>}</p>
      <button type="button" className="button button-secondary" disabled={!chosen || starting} onClick={() => start(true)}><Layers size={18} /> Flashcards</button>
      <button type="button" className="button button-primary" disabled={!chosen || starting} onClick={() => start(false)}><Play size={18} /> Start quiz</button>
    </div>
  </div>;
}
