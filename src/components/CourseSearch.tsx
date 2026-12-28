"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { findCourse, indexCourse, type SearchAyah, type SearchWord } from "@/lib/course-search";
import { JUZ_14 } from "@/lib/juz14";
import WordBookmark from "./WordBookmark";
import { WordPronunciation } from "./PronunciationAudio";

const openSearch = "tv:open-search";

export function SearchButton({ unit = 0, compact = false }: { unit?: number; compact?: boolean }) {
  const label = unit ? "Search this unit" : "Search words and ayahs";
  return <button type="button" className={compact ? "icon-button search-icon" : "search-trigger"}
    aria-label={compact ? "Open search" : label} title={compact ? label + " (Ctrl K)" : undefined} aria-haspopup="dialog"
    onClick={() => window.dispatchEvent(new CustomEvent(openSearch, { detail: unit }))}>
    <Search size={19} />
    {!compact && <><span>{label}</span><kbd>Ctrl K</kbd></>}
  </button>;
}

function reference(ayah: SearchAyah) {
  return (ayah.key.startsWith("15:") ? "Al-Hijr " : "An-Nahl ") + ayah.key;
}

function Location({ ayah, word }: { ayah: SearchAyah; word?: SearchWord }) {
  return <small>Page {ayah.page} · Unit {ayah.unit}{word?.lesson && <> · Lesson {word.lesson}</>}</small>;
}

function Passage({ ayah, word: initial, close }: Selection & { close: () => void }) {
  const [word, selectWord] = useState(initial);
  return <article className="lookup-passage">
    <h2>{reference(ayah)}</h2>
    <Location ayah={ayah} word={word} />
    <p className="lookup-verse arabic" dir="rtl" lang="ar">
      {ayah.words.map(item => <span key={item.id}><button type="button" aria-pressed={word?.id === item.id}
        onClick={() => selectWord(item)}>{item.arabic}</button>{" "}</span>)}
    </p>
    {word ? <section className="lookup-definition">
      <div className="lookup-pair">
        <div><strong>{word.english}</strong>{word.indonesian && <span lang="id">{word.indonesian}</span>}
          <small>{word.latin}{word.root && <> · Root <bdi lang="ar" dir="rtl">{word.root}</bdi></>}</small>
        </div>
        <span className="arabic" dir="rtl" lang="ar">{word.arabic}</span>
      </div>
      <div className="lookup-actions">
        <WordBookmark key={word.id} id={word.id} />
        <WordPronunciation key={word.location} word={{ ...word, english: word.english ?? "" }} language="ar" />
        {word.lesson && <Link prefetch={false} onClick={close} href={"/repeat?scope=lesson&unit=" + ayah.unit + "&lesson=" + word.lesson}>
          Practice lesson {word.lesson} <ArrowUpRight size={16} /></Link>}
      </div>
      {!word.lesson && <p className="helper">This word is not part of a lesson in Unit {ayah.unit}.</p>}
    </section> : <p className="helper">Select any Arabic word to see its meaning and save it.</p>}
    {ayah.english && <p>{ayah.english}</p>}
    {ayah.indonesian && <p lang="id">{ayah.indonesian}</p>}
    <Link className="lookup-notes" onClick={close} prefetch={false} href={"/tafsir-notes/" + ayah.key.replace(":", "/")}>
      Open Tafsir Notes <ArrowUpRight size={16} />
    </Link>
  </article>;
}

type Selection = { ayah: SearchAyah; word?: SearchWord };

export default function CourseSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const previous = useRef(0);
  const [active, setActive] = useState(false);
  const [index, setIndex] = useState<ReturnType<typeof indexCourse>>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [unit, setUnit] = useState(0);
  const [tab, setTab] = useState<"words" | "ayahs">();
  const [limit, setLimit] = useState(20);
  const [selection, setSelection] = useState<Selection>();
  const results = useMemo(() => findCourse(unit || query.trim() ? index ?? [] : [], query, unit), [index, query, unit]);
  const mode = tab ?? (results.preferAyahs ? "ayahs" : "words");
  const empty = !query.trim() && !unit;
  const close = () => dialog.current?.close();

  function reset() {
    setSelection(undefined);
    setLimit(20);
    setTab(undefined);
    scroll.current?.scrollTo(0, 0);
  }

  useEffect(() => {
    function show(scope: number) {
      if (document.querySelector("dialog[open], [aria-modal=true]")) return;
      setUnit(scope);
      setQuery("");
      reset();
      setActive(true);
      dialog.current?.showModal();
      input.current?.focus();
    }
    const open = (event: Event) => show((event as CustomEvent<number>).detail);
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (dialog.current?.open) input.current?.focus();
      else show(0);
    }
    window.addEventListener(openSearch, open);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener(openSearch, open);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);

  useEffect(() => {
    if (!active || index || failed) return;
    const controller = new AbortController();
    fetch("/api/course-search", { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const verses: SearchAyah[] = await response.json();
      if (!verses.length) throw new Error();
      setIndex(indexCourse(verses));
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [active, index, failed]);

  function inspect(item: Selection) {
    if (!selection) previous.current = scroll.current?.scrollTop ?? 0;
    setSelection(item);
    input.current?.blur();
    scroll.current?.scrollTo(0, 0);
  }

  function change(value: string) {
    reset();
    setQuery(value);
  }

  return <dialog ref={dialog} className="course-search" aria-label="Search Juz 14"
    onClose={() => { setActive(false); setSelection(undefined); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="lookup-panel">
      <div className="lookup-field">
        <Search size={20} />
        <input ref={input} type="search" dir="auto" value={query} autoComplete="off" maxLength={160}
          placeholder="Word, meaning or ayah" aria-label="Word, meaning or ayah"
          onChange={event => change(event.target.value)}
          onKeyDown={event => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing || empty) return;
            if (mode === "words" && results.words[0]) inspect(results.words[0]);
            if (mode === "ayahs" && results.ayahs[0]) inspect({ ayah: results.ayahs[0] });
          }} />
        <button type="button" className="icon-button" onClick={close} aria-label="Close search"><X size={20} /></button>
      </div>
      <div className="lookup-controls">
        {selection ? <button type="button" className="lookup-back" onClick={() => {
          setSelection(undefined);
          requestAnimationFrame(() => scroll.current?.scrollTo(0, previous.current));
        }}><ArrowLeft size={16} /> Results</button> : !empty && index ?
          <div role="group" aria-label="Search results">
            {(["words", "ayahs"] as const).map(key => <button key={key} type="button" aria-pressed={key === mode}
              onClick={() => { reset(); setTab(key); }}>{key === "words" ? "Words" : "Ayahs"} <span>{results[key].length}</span></button>)}
          </div> : <strong>Juz 14</strong>}
        <select value={unit} aria-label="Search scope" onChange={event => { reset(); setUnit(Number(event.target.value)); }}>
          <option value={0}>All units</option>
          {JUZ_14.units.map(item => <option key={item.unitNumber} value={item.unitNumber}>Unit {item.unitNumber}</option>)}
        </select>
      </div>
      <div className="lookup-scroll" ref={scroll}>
        {failed ? <div className="lookup-message" role="alert"><p>Could not load the vocabulary.</p>
          <button type="button" className="button button-secondary" onClick={() => setFailed(false)}>Try again</button></div>
        : empty ? <div className="lookup-message">
          <h2>Find a word or ayah</h2>
          <p>Search Arabic with or without harakat, a root, a transliteration, or a meaning in English or Indonesian.</p>
          <div className="lookup-examples">{["الكتاب", "rahmat", "dhikr", "16:90"].map(example =>
            <button key={example} type="button" onClick={() => change(example)}>{example}</button>)}</div>
          <p>Enter a reference like 15:9, a surah and ayah like An-Nahl 90, or a page number from 262 to 281.</p>
        </div> : !index ? <p className="lookup-message" role="status">Loading Juz 14…</p>
        : selection ? <Passage key={selection.word?.id ?? selection.ayah.key} {...selection} close={close} />
        : !results[mode].length ? <div className="lookup-message" role="status">
          <h2>No matching {mode}</h2><p>Try a shorter spelling or an ayah number.</p>
          {unit > 0 && <button type="button" className="button button-secondary" onClick={() => { reset(); setUnit(0); }}>Search all units</button>}
        </div> : <>
          <span className="sr-only" role="status">{results[mode].length} {mode} found</span>
          {mode === "words" ? results.words.slice(0, limit).map(({ word, ayah }) =>
            <button className="lookup-row" key={word.id} type="button" onClick={() => inspect({ word, ayah })}>
              <span className="lookup-pair">
                <span><strong>{word.english ?? word.latin}</strong>{word.indonesian && <span lang="id">{word.indonesian}</span>}</span>
                <span className="lookup-script"><span className="arabic" dir="rtl" lang="ar">{word.arabic}</span><small>{word.latin}</small></span>
              </span>
              <span className="lookup-source"><b>{ayah.key}</b><Location ayah={ayah} word={word} /><ChevronRight size={16} /></span>
            </button>) : results.ayahs.slice(0, limit).map(ayah =>
            <button className="lookup-row" type="button" key={ayah.key} onClick={() => inspect({ ayah })}>
              <span className="lookup-source"><b>{reference(ayah)}</b><Location ayah={ayah} /><ChevronRight size={16} /></span>
              <span className="lookup-line arabic" lang="ar" dir="rtl">{ayah.words.map(item => item.arabic).join(" ")}</span>
            </button>)}
          {results[mode].length > limit && <button type="button" className="lookup-more" onClick={() => setLimit(limit + 20)}>Show more {mode}</button>}
        </>}
      </div>
    </div>
  </dialog>;
}
