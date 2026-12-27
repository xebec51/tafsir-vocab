"use client";

import { ArrowLeft, ArrowRight, Check, RotateCcw, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CourseWord } from "@/lib/course";
import { WordPronunciation } from "./PronunciationAudio";
import { WordContextExplanation, WordQuizContext } from "./WordQuizContext";
import { usePreferences } from "./StudyPreferences";
import WordBookmark from "./WordBookmark";

export default function Flashcards({ words }: { words: CourseWord[] }) {
  const { prefs, update } = usePreferences();
  const [deck, setDeck] = useState(words);
  const [index, setIndex] = useState(0);
  const [back, setBack] = useState(false);
  const [again, setAgain] = useState(0);
  const reveal = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const word = deck[index];
  const autoplay = prefs.autoplay === "on";

  function move(offset: number) {
    setBack(false);
    setIndex(current => (current + offset + deck.length) % deck.length);
  }
  function rate(known: boolean) {
    const remaining = deck.filter((_, i) => index !== i);
    if (!known) {
      remaining.push(word);
      setAgain(count => count + 1);
    }
    setDeck(remaining);
    setIndex(index >= remaining.length ? 0 : index);
    setBack(false);
    reveal.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (!deck.length || event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable],dialog")) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        move(event.key === "ArrowRight" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [deck.length]);

  if (!word) return <div className="deck-finished">
    <Check size={28} /><h2>All {words.length} cards reviewed</h2>
    <p>Start matching to record your progress.</p>
    <button type="button" className="button button-secondary" onClick={() => {
      setDeck(words); setIndex(0); setAgain(0);
    }}><RotateCcw size={16} /> Study again</button>
  </div>;

  return <section className="deck" aria-label="Flashcards">
    <div className="deck-tools">
      <span aria-live="polite">{index + 1} of {deck.length} remaining</span>
      <button type="button" aria-pressed={autoplay} onClick={() => update({ autoplay: autoplay ? "off" : "on" })}>
        <Volume2 size={16} /> Auto audio {autoplay ? "on" : "off"}
      </button>
    </div>
    <div className="flashcard">
      <div className="bookmark-row"><span className="verse-tag">Ayah {word.verseKey}</span><WordBookmark key={word.occurrenceId} id={word.occurrenceId} /></div>
      <button className="flash-face" type="button" ref={reveal} aria-expanded={back}
        onTouchStart={event => {
          const point = event.touches[0];
          touch.current = { x: point.clientX, y: point.clientY };
          swiped.current = false;
        }}
        onTouchEnd={event => {
          if (!touch.current) return;
          const point = event.changedTouches[0];
          const dx = point.clientX - touch.current.x;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(point.clientY - touch.current.y)) {
            swiped.current = true;
            move(dx < 0 ? 1 : -1);
          }
          touch.current = null;
        }}
        onClick={event => {
          if (swiped.current && event.detail > 0) { swiped.current = false; return; }
          setBack(!back);
        }}>
        <span className="flash-content" key={word.occurrenceId + ":" + back + ":" + again}>
          <span className="arabic" lang="ar" dir="rtl">{word.arabic}</span>
          {back && <><strong className="meaning">{word.english}</strong>
            {word.indonesian && <span>{word.indonesian}</span>}
            {word.root && <span>Root · <bdi lang="ar" className="arabic">{word.root}</bdi></span>}</>}
          <small>{back ? "Hide meaning" : "Reveal meaning"}</small>
        </span>
      </button>
      <div className="deck-navigation">
        <button type="button" className="icon-button" disabled={deck.length < 2} aria-label="Previous card" onClick={() => move(-1)}><ArrowLeft size={18} /></button>
        <WordPronunciation key={word.occurrenceId + ":" + again} word={word} language={back ? "both" : "ar"} autoplay={autoplay} />
        <button type="button" className="icon-button" disabled={deck.length < 2} aria-label="Next card" onClick={() => move(1)}><ArrowRight size={18} /></button>
      </div>
    </div>
    {back && <>
      <div className="deck-rating">
        <button type="button" className="button button-secondary" onClick={() => rate(false)}><RotateCcw size={16} /> Again</button>
        <button type="button" className="button button-primary" onClick={() => rate(true)}><Check size={16} /> Got it</button>
      </div>
      <WordQuizContext word={word} />
      <WordContextExplanation key={word.occurrenceId} word={word} />
    </>}
    <p className="helper">Swipe or use ← → to browse. “Again” moves a card to the end. Ratings apply only to this practice deck.</p>
  </section>;
}
