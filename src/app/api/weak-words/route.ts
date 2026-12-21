import { NextResponse } from "next/server";
import { resolveWordQuizContent } from "@/lib/word-content";
import { prisma } from "@/lib/prisma";
import { getLearnerId } from "@/lib/session";
import { reviewOccurrenceInclude } from "@/lib/course";

export async function GET() {
  const learnerId = await getLearnerId();
  const rows = await prisma.wordProgress.findMany({
    where: { learnerId, weakReviewRequired: { gt: 0 } },
    include: { lexeme: { include: reviewOccurrenceInclude(learnerId, true) } },
    orderBy: [{ weakReviewPassed: "asc" }, { wrongCount: "desc" }],
    take: 100
  });
  return NextResponse.json({
    words: rows.filter((row) => row.weakReviewPassed < row.weakReviewRequired).map((row) => {
      const occurrence = row.lexeme.attempts[0]?.occurrence ?? row.lexeme.occurrences[0];
      return {
        lexemeId: row.lexemeId,
        occurrenceId: occurrence?.id ?? null,
        arabic: occurrence?.arabic ?? row.lexeme.arabicDisplay,
        english: resolveWordQuizContent(occurrence ?? {}, row.lexeme).english,
        root: row.lexeme.root,
        correctCount: row.correctCount,
        wrongCount: row.wrongCount,
        weakReviewRequired: row.weakReviewRequired,
        weakReviewPassed: row.weakReviewPassed,
        masteryLevel: row.masteryLevel,
        verseKey: occurrence?.verseKey ?? null
      };
    })
  });
}
