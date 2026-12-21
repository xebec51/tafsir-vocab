import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { dailyStudyData, ensureLearner, nextStreak } from "@/lib/learner";
import { nextReview } from "@/lib/srs";
import { masteryFromProgress } from "@/lib/mastery";
import { alignedWordAudio } from "@/lib/audio";
import { resolveWordBreakdownContent, wordContextCorrection } from "@/lib/word-content";
import { MaterialContent } from "@/lib/material-validation";
import { missingPhrase, publicQuestion, sentenceMatchingOptions, sentenceScheduleApplies, sentenceSessionProgress, shuffled, translationMatches, type SentenceMode, type SentenceQuestion } from "@/lib/sentence-quiz";

export class SentenceError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const segmentInclude = {
  page: true, verse: true,
  words: { include: { occurrence: { include: { lexeme: { select: { root: true, partOfSpeech: true, englishPrimary: true, indonesian: true, englishAlternatives: true } } } } } }
} satisfies Prisma.SentenceSegmentInclude;
const candidateSelect = { id: true, arabicText: true, englishTranslation: true, verse: { select: { surah: true, ayahNumber: true, arabicText: true } } } satisfies Prisma.SentenceSegmentSelect;
type Candidate = Prisma.SentenceSegmentGetPayload<{ select: typeof candidateSelect }>;
function planFromJson(value: Prisma.JsonValue): SentenceQuestion[] { return value as unknown as SentenceQuestion[]; }

function sessionProgress(mode: string, plan: SentenceQuestion[], attempts: Array<{ questionKey: string; correct: boolean }>) {
  const progress = sentenceSessionProgress(plan.map((question) => question.key), attempts);
  return { ...progress, ...(mode === "MATCH" ? { matchingOptions: sentenceMatchingOptions(plan, progress.queue) } : {}) };
}

export async function createSentenceSession(learnerId: string, input: { requestId: string; mode: SentenceMode; page?: number; segmentId?: string; scope: "page" | "due" | "weak"; retrySessionId?: string }) {
  const [, duplicate] = await Promise.all([ensureLearner(learnerId), prisma.sentenceQuizSession.findUnique({ where: { requestId: input.requestId } })]);
  if (duplicate) {
    if (duplicate.learnerId !== learnerId) throw new SentenceError("Session not found.", 404);
    return { id: duplicate.id, session: await getSentenceSession(learnerId, duplicate.id) };
  }
  let retryIds: string[] | undefined;
  if (input.retrySessionId) {
    const session = await prisma.sentenceQuizSession.findFirst({ where: { id: input.retrySessionId, learnerId, status: "COMPLETED" }, include: { attempts: { where: { correct: false }, select: { segmentId: true } } } });
    if (!session) throw new SentenceError("Completed session not found.", 404);
    retryIds = [...new Set(session.attempts.map((attempt) => attempt.segmentId))];
    if (!retryIds.length) throw new SentenceError("This session has no incorrect answers to retry.");
  }
  if (input.scope === "page" && !input.page && !input.segmentId && !retryIds) throw new SentenceError("Choose a Mushaf page or sentence.");
  const progressFilter: Prisma.SentenceProgressWhereInput = input.scope === "due"
    ? { learnerId, nextReviewAt: { lte: new Date() } }
    : { learnerId, OR: [{ wrongCount: { gt: 0 }, masteryLevel: { in: ["NEW", "LEARNING"] } }, { nextReviewAt: { lte: new Date() } }] };
  const segments = await prisma.sentenceSegment.findMany({
    where: {
      curationStatus: "READY", englishTranslation: { not: null }, page: { juzId: 14, mushafPage: input.page ?? { gte: 262, lte: 281 } },
      ...(input.segmentId ? { id: input.segmentId } : retryIds ? { id: { in: retryIds } } : {}),
      ...(input.scope === "page" ? {} : { progresses: { some: progressFilter } })
    }, include: segmentInclude, orderBy: [{ page: { mushafPage: "asc" } }, { segmentOrder: "asc" }], take: 100
  });
  if (!segments.length) throw new SentenceError("No curated sentences are available for this selection.");
  const [pool, masteredProgress, publishedWords] = await Promise.all([
    prisma.sentenceSegment.findMany({ where: { curationStatus: "READY", englishTranslation: { not: null }, verse: { surah: { in: [...new Set(segments.map((item) => item.verse.surah))] } } }, select: candidateSelect, take: 300, orderBy: { segmentOrder: "asc" } }),
    prisma.sentenceProgress.findMany({ where: { learnerId, segmentId: { in: segments.map((segment) => segment.id) }, masteryLevel: "MASTERED" }, select: { segmentId: true } }),
    prisma.materialDocument.findMany({ where: { OR: [
      { kind: "WORD", targetId: { in: [...new Set(segments.flatMap((segment) => segment.words.map(({ occurrence }) => String(occurrence.lexemeId))))] } },
      { kind: "OCCURRENCE", targetId: { in: segments.flatMap((segment) => segment.words.map(({ occurrence }) => String(occurrence.id))) } }
    ], published: { not: Prisma.DbNull } }, select: { kind: true, targetId: true, published: true } })
  ]);
  const wordEdits = new Map(publishedWords.flatMap((word) => {
    const parsed = MaterialContent.safeParse(word.published);
    return parsed.success ? [[`${word.kind}:${word.targetId}`, parsed.data] as const] : [];
  }));
  const plan: SentenceQuestion[] = [];
  const masteredBefore = new Set(masteredProgress.map((progress) => progress.segmentId));
  for (const segment of shuffled(segments)) {
    if (input.mode === "LISTENING" && (!segment.audioVerified || !segment.audioUrl)) throw new SentenceError("Listening is pending verified audio alignment for this selection.");
    const phrase = missingPhrase(segment.englishTranslation!);
    if (input.mode === "MISSING_PHRASE" && !phrase) throw new SentenceError("A sentence is too short for Missing Phrase. Choose another mode or sentence.");
    const expected = input.mode === "ENGLISH_TO_ARABIC" ? segment.arabicText : input.mode === "MISSING_PHRASE" ? phrase!.expected : segment.englishTranslation!;
    const candidates = pool.filter((candidate) => candidate.id !== segment.id && candidate.verse.surah === segment.verse.surah)
      .map((candidate) => ({ candidate, rank: Math.abs(candidate.verse.ayahNumber - segment.verse.ayahNumber) + Math.abs(candidate.arabicText.length - segment.arabicText.length) / 40 }))
      .sort((a, b) => a.rank - b.rank).map(({ candidate }) => candidate);
    const choice = (candidate: Candidate) => input.mode === "ENGLISH_TO_ARABIC" ? candidate.arabicText : input.mode === "MISSING_PHRASE" ? missingPhrase(candidate.englishTranslation!)?.expected : candidate.englishTranslation;
    const distractors = [...new Set(candidates.map(choice).filter((text): text is string => Boolean(text) && text !== expected))].slice(0, 3);
    if (input.mode !== "TYPING" && distractors.length < 3) throw new SentenceError("Four distinct, related options are not available yet. Import more curated material or use Typing Translation.");
    plan.push({
      key: segment.id, segmentId: segment.id, page: segment.page.mushafPage, reference: `${segment.verse.surah}:${segment.verse.ayahNumber}`, arabic: segment.arabicText,
      wasMastered: masteredBefore.has(segment.id),
      materialVersion: segment.updatedAt.toISOString(),
      english: segment.englishTranslation!, expected, accepted: input.mode === "TYPING" && Array.isArray(segment.acceptedAnswers) ? segment.acceptedAnswers.filter((answer): answer is string => typeof answer === "string") : [],
      options: input.mode === "TYPING" ? [] : shuffled([expected, ...distractors]), context: segment.verse.arabicText,
      previous: pool.find((candidate) => candidate.verse.surah === segment.verse.surah && candidate.verse.ayahNumber === segment.verse.ayahNumber - 1)?.verse.arabicText ?? null,
      following: pool.find((candidate) => candidate.verse.surah === segment.verse.surah && candidate.verse.ayahNumber === segment.verse.ayahNumber + 1)?.verse.arabicText ?? null,
      translationSource: segment.translationSource!, sourceUrl: segment.sourceUrl, explanation: segment.explanation ?? segment.contextNote,
      audioUrl: segment.audioVerified ? segment.audioUrl : null, phrasePrompt: input.mode === "MISSING_PHRASE" ? phrase!.prompt : null,
      words: segment.words.sort((a, b) => a.occurrence.wordPosition - b.occurrence.wordPosition).map(({ occurrence: word }) => {
        const correction = wordContextCorrection(word.location, word.arabic);
        const edit = wordEdits.get(`OCCURRENCE:${word.id}`) ?? (correction ? undefined : wordEdits.get(`WORD:${word.lexemeId}`));
        return { arabic: word.arabic, english: edit?.english ?? resolveWordBreakdownContent(word, word.lexeme).english, root: word.lexeme.root, morphology: word.lexeme.partOfSpeech, audioUrl: alignedWordAudio(word.audioUrl, word.location), occurrenceId: word.id, lexemeId: word.lexemeId, ...(edit ? { explanation: edit.explanation, source: edit.source, sourceUrl: edit.sourceUrl } : correction ? { explanation: correction.explanation } : {}) };
      })
    });
  }
  if (input.mode === "MATCH") {
    for (let index = 0; index < plan.length; index += 3) {
      const group = plan.slice(index, index + 3);
      const options = shuffled([...new Set(group.map((question) => question.expected))]);
      for (const question of group) question.options = options;
    }
  }
  try {
    const session = await prisma.sentenceQuizSession.create({ data: { learnerId, requestId: input.requestId, mode: input.mode, questionPlan: plan as unknown as Prisma.InputJsonValue } });
    return { id: session.id, session: serializeSentenceSession({ ...session, attempts: [] }) };
  } catch (error) {
    if ((error as { code?: string }).code !== "P2002") throw error;
    const existing = await prisma.sentenceQuizSession.findUniqueOrThrow({ where: { requestId: input.requestId } });
    if (existing.learnerId !== learnerId) throw new SentenceError("Session not found.", 404);
    return { id: existing.id, session: await getSentenceSession(learnerId, existing.id) };
  }
}

export async function getSentenceSession(learnerId: string, id: string) {
  const session = await prisma.sentenceQuizSession.findFirst({ where: { id, learnerId }, include: { attempts: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } } });
  if (!session) throw new SentenceError("Session not found.", 404);
  const data = serializeSentenceSession(session);
  const legacy = data.questions.filter((question) => question.words.some((word) => word.audioUrl === undefined || word.occurrenceId === undefined));
  if (legacy.length) {
    const links = await prisma.sentenceSegmentWord.findMany({ where: { segmentId: { in: legacy.map((question) => question.segmentId) } }, select: { segmentId: true, occurrence: { select: { id: true, lexemeId: true, arabic: true, location: true, wordPosition: true, audioUrl: true } } }, orderBy: { occurrence: { wordPosition: "asc" } } });
    for (const question of legacy) {
      const words = links.filter((link) => link.segmentId === question.segmentId);
      question.words = question.words.map((word, index) => words[index]?.occurrence.arabic === word.arabic ? { ...word, occurrenceId: words[index].occurrence.id, lexemeId: words[index].occurrence.lexemeId, audioUrl: word.audioUrl === undefined ? alignedWordAudio(words[index].occurrence.audioUrl, words[index].occurrence.location) : word.audioUrl } : word);
    }
  }
  return data;
}

function serializeSentenceSession(session: Prisma.SentenceQuizSessionGetPayload<{ include: { attempts: true } }>) {
  const plan = planFromJson(session.questionPlan);
  return {
    id: session.id, mode: session.mode as SentenceMode, status: session.status, result: session.result,
    ...sessionProgress(session.mode, plan, session.attempts), createdAt: session.createdAt.toISOString(),
    questions: plan.map((question) => ({ ...publicQuestion(question), ...(session.mode === "ENGLISH_TO_ARABIC" ? { englishPrompt: question.english } : {}) })),
    lastFeedback: session.attempts.length ? (() => {
      const last = session.attempts[session.attempts.length - 1];
      const question = plan.find((item) => item.key === last.questionKey)!;
      return { key: question.key, correct: last.correct, english: question.english, expected: question.expected, explanation: question.explanation };
    })() : null
  };
}

export async function answerSentence(learnerId: string, id: string, input: { attemptId: string; questionKey: string; response: string; responseTimeMs: number }) {
  return prisma.$transaction(async (tx) => {
    // Serialize writes per learner and session, including retries arriving after a timeout.
    await tx.$queryRaw`SELECT "id" FROM "Learner" WHERE "id" = ${learnerId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "SentenceQuizSession" WHERE "id" = ${id} AND "learnerId" = ${learnerId} FOR UPDATE`;
    const session = await tx.sentenceQuizSession.findFirst({ where: { id, learnerId } });
    if (!session) throw new SentenceError("Session not found.", 404);
    const plan = planFromJson(session.questionPlan);
    const question = plan.find((item) => item.key === input.questionKey);
    if (!question) throw new SentenceError("Question does not belong to this session.");
    const attempts = await tx.sentenceQuizAttempt.findMany({ where: { sessionId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    const duplicate = await tx.sentenceQuizAttempt.findUnique({ where: { id: input.attemptId } });
    if (duplicate) {
      if (duplicate.sessionId !== id || duplicate.learnerId !== learnerId || duplicate.questionKey !== input.questionKey || duplicate.response !== input.response) throw new SentenceError("Attempt identity conflicts with a saved answer.", 409);
      return { correct: duplicate.correct, english: question.english, expected: question.expected, explanation: question.explanation, progress: sessionProgress(session.mode, plan, attempts) };
    }
    if (session.status !== "ACTIVE") throw new SentenceError("Session is already completed.", 409);
    const mastered = new Set(attempts.filter((attempt) => attempt.correct).map((attempt) => attempt.questionKey));
    if (mastered.has(question.key)) throw new SentenceError("This question has already been mastered.", 409);
    if (session.mode !== "TYPING" && !question.options.includes(input.response)) throw new SentenceError("Choose an available answer.");
    const correct = translationMatches(input.response, question.expected, question.accepted);
    const previous = attempts.filter((attempt) => attempt.segmentId === question.segmentId);
    const progress = await tx.sentenceProgress.findUnique({ where: { learnerId_segmentId: { learnerId, segmentId: question.segmentId } } });
    const schedule = sentenceScheduleApplies(previous, correct, progress?.lastReviewedAt ?? null)
      ? nextReview({ quality: correct ? 4 : 1, intervalDays: progress?.intervalDays ?? 0, easeFactor: progress?.easeFactor ?? 2.5 })
      : { intervalDays: progress?.intervalDays ?? 0, easeFactor: progress?.easeFactor ?? 2.5, nextReviewAt: progress?.nextReviewAt ?? new Date(Date.now() + 600000) };
    const correctCount = (progress?.correctCount ?? 0) + Number(correct);
    const wrongCount = (progress?.wrongCount ?? 0) + Number(!correct);
    const streakCorrect = correct ? (progress?.streakCorrect ?? 0) + 1 : 0;
    const data = { correctCount, wrongCount, streakCorrect, ...schedule, masteryLevel: masteryFromProgress({ correctCount, wrongCount, streakCorrect, intervalDays: schedule.intervalDays }), lastReviewedAt: new Date(), completedAt: progress?.completedAt ?? (correct ? new Date() : null) };
    await tx.sentenceProgress.upsert({ where: { learnerId_segmentId: { learnerId, segmentId: question.segmentId } }, create: { learnerId, segmentId: question.segmentId, ...data }, update: data });
    const xpAwarded = previous.length === 0 ? correct ? 10 : 2 : 0;
    const now = new Date();
    await tx.sentenceQuizAttempt.create({ data: { id: input.attemptId, learnerId, sessionId: id, segmentId: question.segmentId, questionKey: question.key, response: input.response, correct, responseTimeMs: input.responseTimeMs, xpAwarded, createdAt: now } });
    const learner = await tx.learner.findUniqueOrThrow({ where: { id: learnerId } });
    await tx.dailyStudy.createMany({ data: dailyStudyData(learnerId, now), skipDuplicates: true });
    await tx.learner.update({ where: { id: learnerId }, data: { xp: { increment: xpAwarded }, streakDays: nextStreak(learner.lastStudyDate, learner.streakDays, now), lastStudyDate: now } });
    return { correct, english: question.english, expected: question.expected, explanation: question.explanation, progress: sessionProgress(session.mode, plan, [...attempts, { questionKey: question.key, correct }]) };
  }, { timeout: 20000 });
}

export async function finalizeSentenceSession(learnerId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SentenceQuizSession" WHERE "id" = ${id} AND "learnerId" = ${learnerId} FOR UPDATE`;
    const session = await tx.sentenceQuizSession.findFirst({ where: { id, learnerId }, include: { attempts: true } });
    if (!session) throw new SentenceError("Session not found.", 404);
    if (session.status === "COMPLETED") return session.result;
    const plan = planFromJson(session.questionPlan);
    const passed = new Set(session.attempts.filter((attempt) => attempt.correct).map((attempt) => attempt.questionKey));
    if (passed.size !== plan.length) throw new SentenceError("Recall every sentence correctly before finishing.", 409);
    const correct = session.attempts.filter((attempt) => attempt.correct).length;
    const weak = [...new Set(session.attempts.filter((attempt) => !attempt.correct).map((attempt) => attempt.segmentId))];
    const mastered = await tx.sentenceProgress.count({ where: { learnerId, segmentId: { in: plan.filter((item) => !item.wasMastered).map((item) => item.segmentId) }, masteryLevel: "MASTERED" } });
    const lastSegment = await tx.sentenceSegment.findUnique({ where: { id: plan[plan.length - 1].segmentId } });
    const nextSegment = lastSegment && plan.length === 1 ? await tx.sentenceSegment.findFirst({ where: { pageId: lastSegment.pageId, segmentOrder: { gt: lastSegment.segmentOrder }, curationStatus: "READY" }, orderBy: { segmentOrder: "asc" }, select: { id: true, audioVerified: true } }) : null;
    const result = { totalQuestions: plan.length, totalAttempts: session.attempts.length, correct, incorrect: session.attempts.length - correct, accuracy: Math.round(correct / session.attempts.length * 100), timeSpentSeconds: Math.round((Date.now() - session.createdAt.getTime()) / 1000), masteredSentences: mastered, weakSentences: plan.filter((item) => weak.includes(item.segmentId)).map((item) => ({ id: item.segmentId, reference: item.reference, arabic: item.arabic })), page: plan[0].page, nextSegmentId: nextSegment?.id ?? null, nextListening: nextSegment?.audioVerified ?? false };
    await tx.sentenceQuizSession.update({ where: { id }, data: { status: "COMPLETED", completedAt: new Date(), result } });
    return result;
  }, { timeout: 20000 });
}
