import { normalizeArabic } from "@/lib/arabic";

type LexemeMeaning = { englishPrimary: string | null; englishAlternatives: string; indonesian: string | null };
type OccurrenceMeaning = {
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

/** Quiz answers use canonical meanings unless this occurrence has been curated. */
export function resolveWordQuizContent(occurrence: OccurrenceMeaning, lexeme: LexemeMeaning) {
  const english = occurrence.curatedEnglish ?? lexeme.englishPrimary;
  const alternatives = occurrence.curatedAlternatives != null
    ? wordAlternatives(occurrence.curatedAlternatives)
    : occurrence.curatedEnglish != null ? [] : wordAlternatives(lexeme.englishAlternatives);
  return {
    english,
    alternatives: [...new Set([...(english ? [english] : []), ...alternatives])],
    indonesian: occurrence.curatedIndonesian ?? lexeme.indonesian ?? occurrence.sourceIndonesian ?? null
  };
}

/** Breakdown retains the original occurrence translation when no override exists. */
export function resolveWordBreakdownContent(occurrence: OccurrenceMeaning, lexeme: LexemeMeaning) {
  return {
    english: occurrence.curatedEnglish ?? occurrence.sourceEnglish ?? lexeme.englishPrimary,
    indonesian: occurrence.curatedIndonesian ?? occurrence.sourceIndonesian ?? lexeme.indonesian
  };
}
