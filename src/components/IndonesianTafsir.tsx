"use client";

import { useRef, useState } from "react";
import type { IndonesianTafsir as TafsirData } from "@/lib/indonesian-tafsir";

const ARABIC_RUN = /([\u0600-\u06FF](?:[\u0600-\u06FF\s]*[\u0600-\u06FF])?|[\uFD3E\uFD3F])/;

/** Isolates Arabic runs. The source orders ornate brackets for left-to-right text, so they stay outside the runs. */
function TafsirText({ text }: { text: string }) {
  return <p className="tafsir-text">{text.split(ARABIC_RUN).map((part, index) => index % 2
    ? <bdi className="inline-arabic" lang="ar" dir={/[\uFD3E\uFD3F]/.test(part) ? "ltr" : "rtl"} key={index}>{part}</bdi> : part)}</p>;
}

export default function IndonesianTafsir({ surah, ayah }: { surah: number; ayah: number }) {
  const [data, setData] = useState<TafsirData | null>(null);
  const [error, setError] = useState(false);
  const loading = useRef(false);

  async function load() {
    if (loading.current || data) return;
    loading.current = true;
    setError(false);
    try {
      const response = await fetch(`/api/tafsir/${surah}/${ayah}`);
      if (!response.ok) throw new Error("Tafsir unavailable");
      setData(await response.json());
    } catch {
      setError(true);
    } finally {
      loading.current = false;
    }
  }

  return <details className="sentence-disclosure" onToggle={(event) => { if (event.currentTarget.open) void load(); }}>
    <summary>Tafsir Bahasa Indonesia</summary>
    <div className="indonesian-tafsir" lang="id" aria-live="polite">
      {error ? <><p>Tafsir belum bisa dimuat.</p><button className="button button-secondary" type="button" onClick={() => void load()}>Coba lagi</button></> : !data ? <p className="helper">Memuat tafsir…</p> : data.entries.map((entry) => <section key={entry.key}>
        <h3>{entry.title}</h3>
        {entry.author ? <p className="tiny">{entry.author}</p> : null}
        {entry.passages === null ? <p className="helper">Tafsir ini sedang tidak bisa dimuat.</p> : entry.passages.length === 0 ? <p className="helper">Sumber tidak memuat teks untuk ayat ini.</p> : entry.passages.map((passage) => <div key={passage.fromAyah}>
          {passage.fromAyah !== passage.toAyah ? <p className="tiny">Tafsir untuk ayat {passage.fromAyah}–{passage.toAyah}</p> : null}
          <TafsirText text={passage.text} />
        </div>)}
        <p className="tiny">Sumber: <a href={entry.sourceUrl} target="_blank" rel="noreferrer">{entry.sourceName}</a>{entry.version ? ` · versi ${entry.version}` : ""}</p>
      </section>)}
    </div>
  </details>;
}
