import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { lessonOccurrences } from "@/lib/lesson-words";
import { resolveWordQuizContent } from "@/lib/word-content";
import { wordMorphology } from "@/lib/word-explanations";
import type { SearchAyah } from "@/lib/course-search";

// The index contains course material only. No learner data or search terms.
async function loadCourse() {
  const pages = await prisma.page.findMany({
    where: { juzId: 14 }, orderBy: { unitNumber: "asc" },
    select: {
      unitNumber: true, mushafPage: true,
      occurrences: {
        orderBy: [{ surah: "asc" }, { ayah: "asc" }, { wordPosition: "asc" }],
        select: {
          id: true, location: true, verseKey: true, arabic: true, audioUrl: true, transliteration: true,
          sourceEnglish: true, sourceIndonesian: true, curatedEnglish: true, curatedIndonesian: true, curatedAlternatives: true,
          lexeme: { select: {
            id: true, courseStatus: true, root: true, englishPrimary: true, englishAlternatives: true,
            indonesian: true, reviewStatus: true, englishManuallyCurated: true
          } }
        }
      },
      sentenceSegments: {
        where: { curationStatus: "READY" }, orderBy: { segmentOrder: "asc" },
        select: {
          verse: { select: { surah: true, ayahNumber: true } },
          englishTranslation: true, indonesianTranslation: true
        }
      }
    }
  });

  const verses = new Map<string, SearchAyah>();
  for (const page of pages) {
    // A repeated word points to the lesson that teaches it on this page.
    const lessons = new Map(lessonOccurrences(page.occurrences).map((item, index) =>
      [item.lexeme.id, Math.floor(index / 6) + 1]));
    for (const item of page.occurrences) {
      const key = item.verseKey;
      if (!verses.has(key)) verses.set(key, {
        key, page: page.mushafPage, unit: page.unitNumber, words: [], english: "", indonesian: ""
      });
      const { english, indonesian, alternatives } = resolveWordQuizContent(item, item.lexeme);
      verses.get(key)!.words.push({
        id: item.id, location: item.location, arabic: item.arabic, latin: item.transliteration,
        english: english ?? null, indonesian, alternatives: alternatives.filter(value => value !== english),
        root: wordMorphology(item.location, item.arabic)?.root ?? item.lexeme.root,
        lesson: lessons.get(item.lexeme.id) ?? null, audioUrl: item.audioUrl
      });
    }
    for (const segment of page.sentenceSegments) {
      const ayah = verses.get(segment.verse.surah + ":" + segment.verse.ayahNumber);
      if (!ayah) continue;
      if (segment.englishTranslation) ayah.english = (ayah.english + " " + segment.englishTranslation).trim();
      if (segment.indonesianTranslation) ayah.indonesian = (ayah.indonesian + " " + segment.indonesianTranslation).trim();
    }
  }
  return [...verses.values()];
}

const searchIndex = unstable_cache(async () => {
  try {
    return await loadCourse();
  } catch (error) {
    // A sleeping database may exceed the first connection pool timeout.
    if (error instanceof Error && "code" in error && error.code === "P2024") return loadCourse();
    throw error;
  }
}, ["juz-14-search-v2"], { revalidate: 300 });

export async function GET() {
  return Response.json(await searchIndex(), { headers: { "Cache-Control": "private, max-age=60" } });
}
