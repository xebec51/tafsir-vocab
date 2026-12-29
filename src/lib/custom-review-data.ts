import type { CourseWord } from "@/lib/course";
import { DUE, SAVED, STUDIED, WEAK, type ReviewEntry } from "@/lib/custom-review";
import { lessonOccurrences } from "@/lib/lesson-words";
import { prisma } from "@/lib/prisma";
import { resolveWordQuizContent } from "@/lib/word-content";

const LESSON_SIZE = 6;

/** Lists every taught word in Juz 14 with its lesson and this learner's state. */
export async function getReviewEntries(learnerId: string): Promise<ReviewEntry[]> {
  const [occurrences, bookmarks] = await Promise.all([
    prisma.wordOccurrence.findMany({
      where: { page: { juzId: 14 }, OR: [{ curatedEnglish: { not: null } }, { lexeme: { englishPrimary: { not: null } } }] },
      orderBy: [{ surah: "asc" }, { ayah: "asc" }, { wordPosition: "asc" }],
      select: {
        id: true, surah: true, ayah: true, curatedEnglish: true,
        page: { select: { unitNumber: true } },
        lexeme: {
          select: {
            id: true, englishPrimary: true, courseStatus: true,
            progresses: { where: { learnerId }, take: 1, select: { correctCount: true, wrongCount: true, nextReviewAt: true, weakReviewRequired: true, weakReviewPassed: true } }
          }
        }
      }
    }),
    prisma.wordBookmark.findMany({ where: { learnerId, occurrence: { page: { juzId: 14 } } }, select: { occurrence: { select: { lexemeId: true } } } })
  ]);
  const saved = new Set(bookmarks.map((bookmark) => bookmark.occurrence.lexemeId));
  const now = new Date();
  const units = new Map<number, typeof occurrences>();
  for (const occurrence of occurrences) {
    const unit = units.get(occurrence.page.unitNumber);
    if (unit) unit.push(occurrence);
    else units.set(occurrence.page.unitNumber, [occurrence]);
  }

  return [...units].sort(([a], [b]) => a - b).flatMap(([unit, items]) => {
    const taught = lessonOccurrences(items);
    const lessonOf = new Map(taught.map((item, index) => [item.id, Math.floor(index / LESSON_SIZE) + 1]));
    const lexemes = new Set(taught.map((item) => item.lexeme.id));
    return items.filter((item) => lexemes.has(item.lexeme.id)).map((item): ReviewEntry => {
      const progress = item.lexeme.progresses[0];
      const flags = (progress && progress.correctCount + progress.wrongCount > 0 ? STUDIED : 0)
        | (progress && progress.weakReviewPassed < progress.weakReviewRequired ? WEAK : 0)
        | (progress?.nextReviewAt && progress.nextReviewAt <= now ? DUE : 0)
        | (saved.has(item.lexeme.id) ? SAVED : 0);
      return [item.id, item.lexeme.id, unit, lessonOf.get(item.id) ?? 0, item.surah, item.ayah, flags];
    });
  });
}

/** Loads the chosen occurrences in the order given. */
export async function getEntryWords(entries: ReviewEntry[], learnerId: string): Promise<CourseWord[]> {
  const rows = await prisma.wordOccurrence.findMany({
    where: { id: { in: entries.map(([id]) => id) }, page: { juzId: 14 } },
    include: { lexeme: { include: { progresses: { where: { learnerId }, take: 1, select: { masteryLevel: true } } } } }
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return entries.flatMap(([id]) => {
    const occurrence = byId.get(id);
    if (!occurrence) return [];
    const { lexeme } = occurrence;
    const content = resolveWordQuizContent(occurrence, lexeme);
    if (!content.english) return [];
    return [{
      lexemeId: lexeme.id, occurrenceId: occurrence.id, location: occurrence.location, verseKey: occurrence.verseKey,
      arabic: occurrence.arabic, lemma: lexeme.lemma, root: lexeme.root, partOfSpeech: lexeme.partOfSpeech,
      transliteration: occurrence.transliteration, ...content, english: content.english,
      contextArabic: occurrence.contextArabic, audioUrl: occurrence.audioUrl, courseStatus: lexeme.courseStatus,
      masteryLevel: lexeme.progresses[0]?.masteryLevel ?? "NEW"
    } satisfies CourseWord];
  });
}
