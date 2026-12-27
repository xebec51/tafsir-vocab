"use client";

import WordBookmark from "@/components/WordBookmark";

import Link from "next/link";
import WordExplanation from "@/components/WordExplanation";
import { ArrowRight, CheckCircle2, Target } from "lucide-react";
import { useEffect, useState } from "react";

type WeakWord = {
  lexemeId: number;
  occurrenceId: number | null;
  arabic: string;
  english: string | null;
  root: string | null;
  correctCount: number;
  wrongCount: number;
  weakReviewRequired: number;
  weakReviewPassed: number;
  masteryLevel: string;
  verseKey: string | null;
};

export default function WeakWords() {
  const [words, setWords] = useState<WeakWord[] | null>(null);

  useEffect(() => {
    fetch("/api/weak-words", { cache: "no-store" }).then((response) => response.json()).then((data) => setWords(data.words ?? []));
  }, []);

  if (!words) return <div className="loading-state"><span className="loading-spinner" /><span>Ranking your priority words</span></div>;
  if (!words.length) return <div className="empty-state"><span className="empty-icon"><CheckCircle2 size={28} /></span><h2>No weak words yet.</h2><p>Mistakes from lessons and reviews will automatically appear here.</p><Link className="button button-primary" href="/">Continue learning</Link></div>;

  return (
    <>
      <div className="weak-summary">
        <span className="priority-icon weak"><Target size={22} /></span>
        <div><strong>{words.length} words need attention</strong><span>Each needs three correct weak-focus recalls to recover.</span></div>
        <div className="weak-actions">
          <Link className="button button-secondary" href="/review?scope=weak">Start weak focus <ArrowRight size={17} /></Link>
          <Link className="button button-secondary" href="/review?scope=weak&view=cards">Flashcards</Link>
        </div>
      </div>
      <div className="weak-list">
        {words.map((word, index) => {
          const rate = Math.round((word.weakReviewPassed / word.weakReviewRequired) * 100);
          const priority = rate === 0 ? "Start remediation" : rate < 100 ? "Building recall" : "Recovered";
          return (
            <article className="weak-row" key={word.lexemeId}>
              <span className="weak-rank">{String(index + 1).padStart(2, "0")}</span>
              <div className="weak-word-main">
                <div className="arabic-word compact" lang="ar" dir="rtl">{word.arabic}</div>
                <strong>{word.english}</strong>
                {word.occurrenceId ? <WordBookmark id={word.occurrenceId} /> : null}
                <div className="word-meta">
                  {word.verseKey ? <span>Ayah {word.verseKey}</span> : null}
                  {word.root ? <span>Root <span aria-hidden="true">&middot;</span> {word.root}</span> : null}
                  <span>{word.masteryLevel.toLowerCase()}</span>
                </div>
                {word.occurrenceId ? <WordExplanation occurrenceId={word.occurrenceId} arabic={word.arabic} english={word.english} /> : null}
              </div>
              <div className="weak-score">
                <span className={`priority-label ${rate < 40 ? "urgent" : ""}`}>{priority}</span>
                <strong>{rate}%</strong>
                <span>{word.weakReviewPassed} of {word.weakReviewRequired} correct recalls</span>
                <div className="mini-progress" aria-label={`${rate}% weak-word recovery`}><span style={{ width: `${rate}%` }} /></div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
