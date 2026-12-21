import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getQuizContext } from "@/lib/contextual-quiz";
import { resolveWordQuizContent } from "@/lib/word-content";
import { getQuranMorph, getWordNumberForms, relatedWordLocations, specificWordExplanations, wordMorphology, type WordExplanationData } from "@/lib/word-explanations";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const occurrenceId = Number(id);
  if (!Number.isSafeInteger(occurrenceId) || occurrenceId < 1 || occurrenceId > 2147483647) {
    return NextResponse.json({ error: "Invalid vocabulary ID." }, { status: 400 });
  }
  const word = await prisma.wordOccurrence.findFirst({
    where: { id: occurrenceId, page: { juzId: 14 } },
    include: { lexeme: true }
  });
  if (!word) return NextResponse.json({ error: "Vocabulary not found." }, { status: 404 });

  const morphology = wordMorphology(word.location, word.arabic);
  const english = resolveWordQuizContent(word, word.lexeme).english ?? null;
  const specific = morphology ? specificWordExplanations[word.location] : undefined;
  const contextual = getQuizContext({ location: word.location, arabic: word.arabic, english: english ?? "" });
  const locations = morphology ? relatedWordLocations(word.location, morphology) : [];
  const relatedRows = locations.length ? await prisma.wordOccurrence.findMany({
    where: { location: { in: locations }, page: { juzId: 14 } }, include: { lexeme: true }
  }) : [];
  const related = locations.flatMap((location) => {
    const row = relatedRows.find((item) => item.location === location);
    const annotation = row && wordMorphology(row.location, row.arabic);
    return row && annotation ? [{
      location, arabic: row.arabic, english: resolveWordQuizContent(row, row.lexeme).english ?? null,
      classification: annotation.classification, pattern: annotation.pattern
    }] : [];
  });
  const result: WordExplanationData = {
    location: word.location, english, arabic: word.arabic, verseKey: word.verseKey,
    contextArabic: word.contextArabic, morphology: morphology ?? null, numberForms: getWordNumberForms(word.location, word.arabic),
    quranMorph: getQuranMorph(word.location, word.arabic),
    contextualMeaning: specific?.context || contextual.explanation,
    grammarNote: specific?.grammar ?? null,
    source: specific?.source ?? `https://corpus.quran.com/wordmorphology.jsp?location=(${word.location})`,
    dictionaryUrl: morphology?.rootKey ? `https://corpus.quran.com/qurandictionary.jsp?q=${encodeURIComponent(morphology.rootKey)}` : null,
    related
  };
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
