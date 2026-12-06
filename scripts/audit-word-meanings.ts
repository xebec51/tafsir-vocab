import { PrismaClient } from "@prisma/client";
import { cleanGloss } from "../src/lib/arabic";
import { getVersesByPage } from "../src/lib/quran-api";
import corrections from "../data/juz14/word-context-corrections.json";

const db = new PrismaClient();

async function main() {
  if (new URL(process.env.DATABASE_URL ?? "").pathname !== "/tafsir_vocab") throw new Error("Use the dedicated TafsirVocab database.");
  const reviewed = new Map(corrections.flat().map((word) => [word.location, word]));
  const seen = new Set<string>();
  const mismatches: string[] = [];
  const pendingReview = new Set<string>();
  let count = 0;
  let globalDifferences = 0;
  for (let page = 262; page <= 281; page++) {
    const [english, indonesian, words] = await Promise.all([
      getVersesByPage(page, "en"),
      getVersesByPage(page, "id"),
      db.wordOccurrence.findMany({ where: { page: { juzId: 14, mushafPage: page } }, include: { lexeme: true } })
    ]);
    const index = (verses: typeof english) => new Map(verses.flatMap((verse) => (verse.words ?? [])
      .filter((word) => word.char_type_name === "word")
      .map((word) => [word.location ?? `${verse.verse_key}:${word.position}`, word] as const)));
    const en = index(english);
    const id = index(indonesian);
    const stored = new Map(words.map((word) => [word.location, word]));
    for (const location of new Set([...en.keys(), ...id.keys(), ...stored.keys()])) {
      const word = stored.get(location);
      const enWord = en.get(location);
      const idWord = id.get(location);
      if (!word || enWord?.text_uthmani !== word.arabic || idWord?.text_uthmani !== word.arabic
        || cleanGloss(enWord.translation?.text) !== word.sourceEnglish || cleanGloss(idWord.translation?.text) !== word.sourceIndonesian) {
        mismatches.push(location);
        continue;
      }
      count++;
      if (word.sourceEnglish !== word.lexeme.englishPrimary) globalDifferences++;
      const correction = reviewed.get(location);
      if (correction?.arabic === word.arabic) seen.add(location);
      else if (correction) mismatches.push(location);
      if (!word.sourceEnglish) pendingReview.add(location);
      const previous = stored.get(`${word.verseKey}:${word.wordPosition - 1}`);
      if (previous && word.arabic !== previous.arabic && word.sourceEnglish
        && word.sourceEnglish.toLowerCase() === previous.sourceEnglish?.toLowerCase()) {
        pendingReview.add(previous.location);
        pendingReview.add(location);
      }
    }
  }
  const outstanding = [...pendingReview].filter((location) => !seen.has(location));
  console.log({ alignedWords: count, globalDifferences, reviewedLocations: seen.size, mismatches, outstanding });
  if (mismatches.length || outstanding.length || seen.size !== reviewed.size) process.exitCode = 1;
}

main().catch(() => {
  console.error("Word meanings could not be audited. Check the database and Quran Foundation configuration.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
