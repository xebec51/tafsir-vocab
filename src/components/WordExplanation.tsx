"use client";

import { useRef, useState } from "react";
import { BookOpenText, ChevronDown } from "lucide-react";
import { verseWordParts } from "@/lib/contextual-quiz";
import type { WordExplanationData } from "@/lib/word-explanations";

type Props = {
  occurrenceId: number;
  arabic: string;
  english: string | null;
  frozenContext?: string;
};

export default function WordExplanation(props: Props) {
  return <ExplanationPanel key={props.occurrenceId + ":" + props.english} {...props} />;
}

function ExplanationPanel({ occurrenceId, arabic, english, frozenContext }: Props) {
  const [data, setData] = useState<WordExplanationData | null>(null);
  const [error, setError] = useState(false);
  const loading = useRef(false);

  async function load() {
    if (loading.current || data) return;
    loading.current = true;
    setError(false);
    try {
      const response = await fetch(`/api/words/${occurrenceId}/explanation`, { cache: "no-store" });
      if (!response.ok) throw new Error("Explanation unavailable");
      setData(await response.json());
    } catch {
      setError(true);
    } finally {
      loading.current = false;
    }
  }

  const m = data?.morphology;
  const verse = data?.contextArabic ? verseWordParts(data.contextArabic, data.location, data.arabic) : null;
  const meaningChanged = !!data && data.english !== english && english != null;
  return <details className="word-explanation" onToggle={(event) => { if (event.currentTarget.open) void load(); }}>
    <summary><BookOpenText size={16} aria-hidden="true" /><span>Word Explanation</span><ChevronDown className="explanation-chevron" size={16} aria-hidden="true" /></summary>
    {!data ? <div className="word-explanation-body" aria-live="polite">
      {error ? <><p>Could not load the explanation.</p><button className="button button-secondary" type="button" onClick={() => void load()}>Try again</button></> : <p className="helper">Loading word explanation…</p>}
    </div> : <div className="word-explanation-body">
      <div className="explanation-title"><span className="arabic-small" lang="ar" dir="rtl">{arabic}</span><span className="verse-tag">Ayah {data.verseKey}</span></div>
      <section><h4>Root <span lang="ar" dir="rtl">جذر</span></h4>
        {m?.root ? <p className="explanation-root" lang="ar" dir="rtl">{m.root}</p> : <p className="helper">No root annotated for this occurrence.</p>}
      </section>
      <section><h4>Word Formation <span lang="ar" dir="rtl">الصرف</span></h4>
        {m ? <><p>{m.classification}{m.arabicClassification ? <> · <span lang="ar" dir="rtl">{m.arabicClassification}</span></> : null}{m.form ? <> · Form {m.form}</> : null}</p>
          {m.pattern ? <p>Wazan <span className="explanation-pattern" lang="ar" dir="rtl">{m.pattern}</span></p> : null}
          {m.patternNote ? <p className="helper">{m.patternNote}</p> : !m.pattern && m.root ? <p className="helper">Exact wazan is pending verification.</p> : null}
        </> : <p className="helper">Morphology pending verification for this occurrence.</p>}
      </section>
      {data.quranMorph ? <section><h4>Dictionary Form <span lang="ar" dir="rtl">المدخل المعجمي</span></h4>
        <p className="arabic-small" lang="ar" dir="rtl">{data.quranMorph.lemma}</p>
        <p><span lang="ar" dir="rtl">{data.quranMorph.pos}</span> · {data.quranMorph.posCode}</p>
        {data.quranMorph.dictionaryVerified ? <a href={`https://sina.birzeit.edu/qabas/lemma/${encodeURIComponent(data.quranMorph.lemmaId)}`} target="_blank" rel="noreferrer">Open Qabas dictionary entry</a> : null}
      </section> : null}
      {data.numberForms ? <section><h4>Singular, Dual &amp; Plural</h4>
        <p className="helper">This occurrence: {data.numberForms.number === "S" ? "singular" : data.numberForms.number === "D" ? "dual" : data.numberForms.number === "P" ? "plural" : "number not explicitly annotated"}. Quranic examples may retain prefixes, suffixes and case endings. The same lemma may have different senses.</p>
        <dl className="number-forms">{(["singular", "dual", "plural"] as const).map((number) => <div key={number}><dt>{number === "singular" ? "Singular · مفرد" : number === "dual" ? "Dual · مثنى" : "Plural · جمع"}</dt><dd>{data.numberForms![number].length ? data.numberForms![number].map((form) => <a key={form.location ?? form.arabic} href={form.source ?? `https://corpus.quran.com/wordmorphology.jsp?location=(${form.location})`} target="_blank" rel="noreferrer"><span className="arabic-small" dir="rtl" lang="ar">{form.arabic}</span><small>{form.location ? form.location.split(":").slice(0, 2).join(":") : "Dictionary"}</small></a>) : <span className="helper">Not yet annotated</span>}</dd></div>)}</dl>
      </section> : null}
      <section><h4>Contextual Meaning</h4><p><strong>{english ?? data.english ?? "Meaning pending curation"}</strong></p>
        <p>{(meaningChanged ? frozenContext : data.contextualMeaning) || "Compare the meaning with the highlighted word in its ayah. A more specific contextual explanation is pending curation."}</p>
        {meaningChanged ? <p className="helper">This question uses its saved meaning.</p> : null}
        {verse ? <p className="arabic explanation-verse" lang="ar" dir="rtl">{verse.parts.map((part, index) => index === verse.target ? <mark className="quiz-context-target" key={index}>{part}</mark> : part)}</p> : null}
      </section>
      {data.grammarNote || m?.grammar.length ? <section><h4>Grammar Notes</h4>{data.grammarNote ? <p>{data.grammarNote}</p> : null}
        {m?.grammar.length ? <ul>{m.grammar.map((note) => <li key={note}>{note}</li>)}</ul> : null}
      </section> : null}
      <section><h4>Related Words</h4>
        {data.related.length ? <ul className="explanation-related">{data.related.map((word) => <li key={word.location}><span className="arabic-small" lang="ar" dir="rtl">{word.arabic}</span><div><strong>{word.english ?? "Meaning pending curation"}</strong><p>{word.classification}{word.pattern ? <> · <span lang="ar" dir="rtl">{word.pattern}</span></> : null}</p><a href={`https://corpus.quran.com/wordmorphology.jsp?location=(${word.location})`} target="_blank" rel="noreferrer">{word.location.split(":").slice(0, 2).join(":")}</a></div></li>)}</ul> : <p className="helper">{m?.root ? "No other annotated form of this root in Juz 14." : "Root-based comparison is unavailable."}</p>}
      </section>
      {data.quranMorph ? <details className="explanation-citations"><summary>QuranMorph &amp; Qabas citations</summary>
        <p>Akra, D., Hammouda, T., &amp; Jarrar, M. (2025). <a href="https://sina.birzeit.edu/quran/" target="_blank" rel="noreferrer">QuranMorph: Morphologically Annotated Quranic Corpus</a>. Technical Report, Birzeit University. <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Selected annotations linked to Juz 14 and Quranic number examples.</p>
        <p>Jarrar, M., &amp; Hammouda, T. (2024). <a href="https://www.jarrar.info/publications/JH24.pdf" target="_blank" rel="noreferrer">Qabas: An Open-Source Arabic Lexicographic Database</a>. LREC-COLING, 13363–13370. <a href="https://creativecommons.org/licenses/by-nd/4.0/" target="_blank" rel="noreferrer">CC BY-ND 4.0</a>.</p>
        <p>Jarrar, M., &amp; Amayreh, H. (2019). <a href="https://www.jarrar.info/publications/JA19.pdf" target="_blank" rel="noreferrer">An Arabic-Multilingual Database with a Lexicographic Search Engine</a>. NLDB, 234–246.</p>
        <p>Jarrar, M. (2021). <a href="https://www.jarrar.info/publications/J21.pdf" target="_blank" rel="noreferrer">The Arabic Ontology – An Arabic Wordnet with Ontologically Clean Content</a>. Applied Ontology, 16(1), 1–26.</p>
      </details> : null}
      <div className="explanation-sources"><a href={data.source} target="_blank" rel="noreferrer">Quranic Arabic Corpus · morphology</a>{data.dictionaryUrl ? <a href={data.dictionaryUrl} target="_blank" rel="noreferrer">Root dictionary</a> : null}</div>
    </div>}
  </details>;
}
