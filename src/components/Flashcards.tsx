"use client";

import { ArrowLeft, ArrowRight, Check, RotateCcw, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CourseWord } from "@/lib/course";
import PronunciationAudio, { EnglishPronunciation, WordPronunciation } from "./PronunciationAudio";
import { WordContextExplanation, WordQuizContext } from "./WordQuizContext";
import { usePreferences } from "./StudyPreferences";
import WordBookmark from "./WordBookmark";

export type TextCard = {
  id: string;
  reference: string;
  arabic: string;
  english: string;
  indonesian?: string | null;
  root?: string | null;
  note?: string | null;
  audioUrl?: string | null;
};

type Card = CourseWord | TextCard;

// Keep the answer above the mobile navigation without skipping a long translation.
function revealRating(rating: HTMLDivElement | null) {
  if (!rating) return;
  const meaning = rating.closest(".deck")?.querySelector(".meaning");
  if (meaning && rating.getBoundingClientRect().bottom - meaning.getBoundingClientRect().top > window.innerHeight - 168) {
    meaning.scrollIntoView({ block: "start" });
  } else {
    rating.scrollIntoView({ block: "nearest" });
  }
}

function revealFront(front: HTMLSpanElement | null) {
  if (front && front.getBoundingClientRect().top < 64) {
    front.closest(".flashcard")?.scrollIntoView({ block: "start" });
  }
}

// Keep the list and the deck mutually exclusive so the answers stay hidden.
export function CardView({ words, children, label = "List", context = false }: {
  words: Card[]; children: ReactNode; label?: string; context?: boolean;
}) {
  const [cards, setCards] = useState(false);
  if (!words.length) return children;
  return <>
    <div className="switch-row lesson-view card-options" role="group" aria-label="Study view">
      <button type="button" aria-pressed={!cards} onClick={() => setCards(false)}>{label}</button>
      <button type="button" aria-pressed={cards} onClick={() => setCards(true)}>Flashcards</button>
    </div>
    {cards ? <Flashcards words={words} context={context} /> : children}
  </>;
}

export default function Flashcards({ words, context = false, finish }: {
  words: Card[]; context?: boolean; finish?: ReactNode;
}) {
  const { prefs, update } = usePreferences();
  const [deck, setDeck] = useState(words);
  const [index, setIndex] = useState(0);
  const [back, setBack] = useState(false);
  const [again, setAgain] = useState(0);
  const reveal = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const word = deck[index];
  const cardId = word && ("occurrenceId" in word ? word.occurrenceId : word.id);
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
    setIndex(index === deck.length - 1 ? 0 : index);
    setBack(false);
    reveal.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (!reveal.current?.getClientRects().length || !deck.length || event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable],dialog")) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        move(event.key === "ArrowRight" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [deck.length]);

  if (!word) return <div className="deck-finished" role="status">
    <Check size={28} /><h2>{words.length === 1 ? "Card reviewed" : `All ${words.length} cards reviewed`}</h2>
    <p>{again ? `You chose “Again” ${again} ${again === 1 ? "time" : "times"}.` : "No repeats needed."}</p>
    {finish}
    <button type="button" className="button button-secondary" onClick={() => {
      setDeck(words); setIndex(0); setAgain(0);
    }}><RotateCcw size={16} /> Study again</button>
  </div>;

  return <section className="deck" aria-label="Flashcards">
    <div className="deck-tools">
      <span aria-live="polite">{index + 1} of {deck.length} remaining</span>
      {word.audioUrl && <button type="button" aria-pressed={autoplay} onClick={() => update({ autoplay: autoplay ? "off" : "on" })}>
        <Volume2 size={16} /> Auto audio {autoplay ? "on" : "off"}
      </button>}
    </div>
    <div className="progress-track deck-progress" role="progressbar" aria-label="Cards recalled" aria-valuemin={0} aria-valuemax={words.length} aria-valuenow={words.length - deck.length}><span style={{ transform: `scaleX(${1 - deck.length / words.length})` }} /></div>
    <div className="flashcard">
      <div className="bookmark-row">
        <span className="verse-tag">{"occurrenceId" in word ? "Ayah " + word.verseKey : word.reference}</span>
        {"occurrenceId" in word && <WordBookmark key={cardId} id={word.occurrenceId} />}
      </div>
      {context && "occurrenceId" in word && <WordQuizContext word={word} force />}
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
        <span ref={back ? null : revealFront} className={"occurrenceId" in word ? "flash-content" : "flash-content flash-text"} key={cardId + ":" + back + ":" + again}>
          <span className="arabic" lang="ar" dir="rtl">{word.arabic}</span>
          {back && <><strong className="meaning">{word.english}</strong>
            {word.indonesian && <span>{word.indonesian}</span>}
            {"note" in word && word.note && <span className="helper">{word.note}</span>}
            {word.root && <span>Root · <bdi lang="ar" className="arabic">{word.root}</bdi></span>}</>}
          <small>{back ? "Hide meaning" : "Reveal meaning"}</small>
        </span>
      </button>
      <div className="deck-navigation">
        <button type="button" className="icon-button" disabled={deck.length < 2} aria-label="Previous card" onClick={() => move(-1)}><ArrowLeft size={18} /></button>
        {"occurrenceId" in word
          ? <WordPronunciation key={cardId + ":" + again} word={word} language={back ? "both" : "ar"} autoplay={autoplay} />
          : <div className="word-audio-actions" key={cardId + ":" + again}>
            {word.audioUrl && <PronunciationAudio src={word.audioUrl} label="Play Arabic recitation" autoplay={autoplay} />}
            {back && <EnglishPronunciation text={word.english} />}
          </div>}
        <button type="button" className="icon-button" disabled={deck.length < 2} aria-label="Next card" onClick={() => move(1)}><ArrowRight size={18} /></button>
      </div>
    </div>
    {back && <>
      <div className="deck-rating" ref={revealRating}>
        <button type="button" className="button button-secondary" onClick={() => rate(false)}><RotateCcw size={16} /> Again</button>
        <button type="button" className="button button-primary" onClick={() => rate(true)}><Check size={16} /> Got it</button>
      </div>
      {"occurrenceId" in word && <>
        {!context && <WordQuizContext word={word} />}
        <WordContextExplanation key={cardId} word={word} />
      </>}
    </>}
    <p className="helper">Swipe or use ← → to browse. “Again” moves a card to the end. Self-ratings don’t change your quiz score or review schedule.</p>
  </section>;
}
