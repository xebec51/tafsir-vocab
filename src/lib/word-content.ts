import { normalizeArabic } from "@/lib/arabic";
import contextCorrections from "../../data/juz14/word-context-corrections.json";
import contextualNotes from "../../data/juz14/word-context-notes.json";

type LexemeMeaning = { englishPrimary: string | null; englishAlternatives: string; indonesian: string | null; reviewStatus?: string; englishManuallyCurated?: boolean };
type OccurrenceMeaning = {
  location?: string;
  arabic?: string;
  curatedEnglish?: string | null;
  curatedIndonesian?: string | null;
  curatedAlternatives?: unknown;
  sourceEnglish?: string | null;
  sourceIndonesian?: string | null;
};

export function normalizeWordEnglish(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").replace(/\s+/g, " ").trim().replace(/^(the|a|an|to)\s+/, "");
}

export function wordAlternatives(raw: unknown): string[] {
  if (typeof raw === "string") {
    try { return wordAlternatives(JSON.parse(raw)); } catch { return []; }
  }
  return Array.isArray(raw) ? raw.filter((value): value is string => typeof value === "string" && Boolean(value.trim())) : [];
}

export function gradeFrozenWordAnswer(question: { type: string; expected?: string; accepted?: string[] }, response: string) {
  if (typeof question.expected !== "string" || !Array.isArray(question.accepted) || !question.accepted.every((value) => typeof value === "string")) {
    throw new Error("This study session has no frozen answer key. Start a new session.");
  }
  const normalize = question.type === "ENGLISH_TO_ARABIC" ? normalizeArabic : normalizeWordEnglish;
  return [question.expected, ...question.accepted].map(normalize).includes(normalize(response));
}

const corrections = new Map(contextCorrections.flatMap((phrase) => phrase.map((word) => [
  word.location, { ...word, phrase: phrase.length > 1 ? phrase.map((part) => part.arabic).join(" ") : undefined }
] as const)));

export function wordContextCorrection(location?: string, arabic?: string) {
  const note = location && (contextualNotes as Record<string, { arabic: string; english: string; alternatives: string[]; explanation: string; indonesian?: string }>)[location];
  if (note && note.arabic === arabic) return { ...note, indonesian: note.indonesian ?? null };
  const word = location && corrections.get(location);
  if (!word || word.arabic !== arabic) return;
  if (location === "15:33:2") return { english: word.english, indonesian: "tidak", explanation: "لَمْ supplies the negation in لَمْ أَكُن (I was not / I am not)." };
  if (location === "15:33:3") return { english: word.english, indonesian: "aku ada", explanation: "أَكُن is the first-person form of ‘to be’. The negation comes from لَمْ. Together, لَمْ أَكُن means ‘I was not / I am not’ in this context." };
  return { english: word.english, indonesian: null, explanation: word.phrase ? `Read ${word.phrase} together in this ayah.` : "" };
}

export function resolveWordQuizContent(occurrence: OccurrenceMeaning, lexeme: LexemeMeaning, legacy = false) {
  const specific = legacy ? undefined : wordContextCorrection(occurrence.location, occurrence.arabic);
  // Only an explicitly curated shared meaning may replace a source gloss.
  // A generic VERIFIED status must not erase the form or tense in this ayah.
  const reviewedGeneral = lexeme.englishManuallyCurated || lexeme.reviewStatus === "REVIEWED" || lexeme.reviewStatus === "FINAL";
  const useGeneral = legacy || reviewedGeneral || !occurrence.sourceEnglish;
  const english = occurrence.curatedEnglish ?? specific?.english ?? (useGeneral ? lexeme.englishPrimary ?? occurrence.sourceEnglish : occurrence.sourceEnglish);
  const alternatives = occurrence.curatedAlternatives != null
    ? wordAlternatives(occurrence.curatedAlternatives)
    : occurrence.curatedEnglish != null ? [] : specific ? ("alternatives" in specific ? wordAlternatives(specific.alternatives) : []) : !useGeneral ? [] : wordAlternatives(lexeme.englishAlternatives);
  return {
    english,
    alternatives: [...new Set([...(english ? [english] : []), ...alternatives])],
    indonesian: occurrence.curatedIndonesian ?? specific?.indonesian ?? (useGeneral ? lexeme.indonesian ?? occurrence.sourceIndonesian : occurrence.sourceIndonesian ?? lexeme.indonesian) ?? null
  };
}

/** Breakdown retains the original occurrence translation when no override exists. */
export function resolveWordBreakdownContent(occurrence: OccurrenceMeaning, lexeme: LexemeMeaning) {
  return {
    english: occurrence.curatedEnglish ?? wordContextCorrection(occurrence.location, occurrence.arabic)?.english ?? occurrence.sourceEnglish ?? lexeme.englishPrimary,
    indonesian: occurrence.curatedIndonesian ?? wordContextCorrection(occurrence.location, occurrence.arabic)?.indonesian ?? occurrence.sourceIndonesian ?? lexeme.indonesian
  };
}
