import WordExplanation from "@/components/WordExplanation";
import { quizContextFor, verseWordParts } from "@/lib/contextual-quiz";
import type { CourseWord } from "@/lib/course";

export function WordQuizContext({ word, force = false, hideTarget = false }: { word: CourseWord; force?: boolean; hideTarget?: boolean }) {
  if (!word.contextArabic) return null;
  const { parts, target } = verseWordParts(word.contextArabic, word.location, word.arabic);
  // Never reveal a reverse-translation answer if the target cannot be located.
  if (hideTarget && target < 0) return null;
  const verse = <div className="arabic context-arabic" lang="ar" dir="rtl">{parts.map((part, index) => index === target
    ? <mark key={index} className="quiz-context-target">{hideTarget ? "____" : part}</mark>
    : part)}</div>;
  const reference = `${word.verseKey.startsWith("15:") ? "Al-Hijr" : "An-Nahl"} · ${word.verseKey}`;
  if (force || quizContextFor(word).required) {
    return <div className="context-box"><span>{reference}</span>{verse}</div>;
  }
  return <details key={word.location} className="word-context-disclosure"><summary>Read in context · {reference}</summary>{verse}</details>;
}

export function WordContextExplanation({ word }: { word: CourseWord }) {
  return <WordExplanation occurrenceId={word.occurrenceId} arabic={word.arabic} english={word.english} frozenContext={quizContextFor(word).explanation} />;
}
