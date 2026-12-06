import type { Prisma } from "@prisma/client";
import { resolveWordQuizContent } from "@/lib/word-content";

/** Covers sessions created by the old deployment during a rolling rollout. Call before publishing. */
export async function freezeLegacyWordSessions(tx: Prisma.TransactionClient, sessionId?: string, target?: { lexemeId?: number; occurrenceId?: number }) {
  // Filter in PostgreSQL: avoid transferring every modern session plan on each edit.
  const sessions = await tx.$queryRaw<Array<{ id: string; questionPlan: Prisma.JsonValue }>>`
    SELECT s.id, s."questionPlan" FROM "StudySession" s
    WHERE s.status = 'ACTIVE' AND (${sessionId ?? null}::text IS NULL OR s.id = ${sessionId ?? null})
    AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s."questionPlan") = 'array' THEN s."questionPlan" ELSE '[]'::jsonb END) q
      WHERE jsonb_typeof(q) = 'object' AND (NOT q ? 'expected' OR NOT q ? 'accepted' OR NOT q ? 'display')
      AND (${target?.lexemeId ?? null}::int IS NULL OR q->>'lexemeId' = ${String(target?.lexemeId ?? "")})
      AND (${target?.occurrenceId ?? null}::int IS NULL OR q->>'occurrenceId' = ${String(target?.occurrenceId ?? "")})
    )`;
  for (const session of sessions) {
    if (!Array.isArray(session.questionPlan)) continue;
    const plan = session.questionPlan;
    const legacy = plan.filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry) && (!("expected" in entry) || !("accepted" in entry) || !("display" in entry)));
    if (!legacy.length) continue;
    const ids = legacy.flatMap((entry) => entry && typeof entry === "object" && !Array.isArray(entry) && typeof entry.occurrenceId === "number" ? [entry.occurrenceId] : []);
    const occurrences = await tx.wordOccurrence.findMany({ where: { id: { in: ids } }, include: { lexeme: true } });
    const byId = new Map(occurrences.map((word) => [word.id, word]));
    const frozen = plan.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry) || typeof entry.occurrenceId !== "number") return entry;
      const word = byId.get(entry.occurrenceId);
      if (!word || word.lexemeId !== entry.lexemeId) return entry;
      const content = resolveWordQuizContent(word, word.lexeme, true);
      if (!content.english) return entry;
      const display = { lexemeId: word.lexemeId, occurrenceId: word.id, arabic: word.arabic,
        english: content.english, alternatives: content.alternatives, indonesian: content.indonesian,
        contextArabic: word.contextArabic, verseKey: word.verseKey, audioUrl: word.audioUrl };
      return { ...entry,
        ...(!("expected" in entry) ? { expected: entry.type === "ENGLISH_TO_ARABIC" ? word.arabic : content.english } : {}),
        ...(!("accepted" in entry) ? { accepted: entry.type === "ENGLISH_TO_ARABIC" ? [word.arabic] : content.alternatives } : {}),
        ...(!("display" in entry) ? { display } : {}) };
    });
    await tx.studySession.updateMany({ where: { id: session.id, status: "ACTIVE", questionPlan: { equals: session.questionPlan } }, data: { questionPlan: frozen as Prisma.InputJsonValue } });
  }
}
