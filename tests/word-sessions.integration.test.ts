import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Prisma } from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { createStudySession, recordStudyAttempt } from "../src/lib/study-sessions";
import { freezeLegacyWordSessions } from "../src/lib/word-session-freeze";
import { getDailyStreak } from "../src/lib/learner";
import { mergeAnonymousProgress } from "../src/lib/auth";
import { studyDate } from "../src/lib/daily-streak";

test("Word sessions freeze server keys, public prompts, and legacy plans", async () => {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://unused@localhost/unused").hostname;
  assert.ok(["localhost", "127.0.0.1"].includes(host) || process.env.SENTENCE_TEST_DATABASE === "1", "Select an isolated validation database.");
  const learnerId = `word_test_${randomUUID()}`;
  const lexeme = await prisma.lexeme.create({ data: { key: learnerId, arabicDisplay: "كتاب", englishPrimary: "book", englishAlternatives: '["volume"]', indonesian: "buku" } });
  try {
    const page = await prisma.page.findFirstOrThrow({ where: { juzId: 14 } });
    const occurrence = await prisma.wordOccurrence.create({ data: { pageId: page.id, lexemeId: lexeme.id,
      location: learnerId, verseKey: "15:1", surah: 15, ayah: 1, wordPosition: 9999,
      arabic: "كِتَابٌ", normalizedArabic: "كتاب", sourceEnglish: "source book",
      curatedEnglish: "the scripture", curatedAlternatives: ["a revelation"], curatedIndonesian: "kitab" } });
    const session = await createStudySession(learnerId, { kind: "REPEAT", wordIds: [lexeme.id], occurrenceIds: [occurrence.id] });
    const guest = randomUUID();
    await prisma.learner.create({ data: { id: guest } });
    const bookmark = { learnerId: guest, occurrenceId: occurrence.id };
    await prisma.wordBookmark.createMany({ data: [bookmark, bookmark], skipDuplicates: true });
    assert.equal(await prisma.wordBookmark.count({ where: bookmark }), 1);
    const other = { ...bookmark, learnerId: randomUUID() };
    assert.equal((await prisma.wordBookmark.deleteMany({ where: other })).count, 0);
    assert.equal(await prisma.wordBookmark.count({ where: other }), 0);
    const accountId = randomUUID();
    try {
      await prisma.user.create({ data: { id: accountId, passwordHash: "unused" } });
      const account = await mergeAnonymousProgress(accountId, guest, "Bookmark test");
      const moved = { learnerId: account.id, occurrenceId: occurrence.id };
      assert.equal(await prisma.wordBookmark.count({ where: moved }), 1);
      await prisma.wordBookmark.deleteMany({ where: moved });
      assert.equal(await prisma.wordBookmark.count({ where: moved }), 0);
    } finally {
      await prisma.learner.deleteMany({ where: { OR: [{ userId: accountId }, { id: guest }] } });
      await prisma.user.deleteMany({ where: { id: accountId } });
    }
    assert.equal(session.words[0].english, "the scripture");
    for (const question of session.questions) {
      assert.equal("expected" in question, false);
      assert.equal("accepted" in question, false);
    }
    const stored = await prisma.studySession.findUniqueOrThrow({ where: { id: session.id } });
    const plan = stored.questionPlan as Array<{ key: string; expected: string; accepted: string[]; type: string }>;
    assert.equal(plan.find((q) => q.type === "ENGLISH_TO_ARABIC")?.expected, "كِتَابٌ");
    await prisma.lexeme.update({ where: { id: lexeme.id }, data: { englishPrimary: "changed canonical" } });
    await prisma.wordOccurrence.update({ where: { id: occurrence.id }, data: { curatedEnglish: "changed occurrence", curatedAlternatives: [], arabic: "قلم" } });
    const answer = (key: string, response: string) => recordStudyAttempt(learnerId, session.id, { attemptId: randomUUID(), questionKey: key, response });
    assert.equal((await answer(`${lexeme.id}:CONTEXT`, "revelation")).correct, true);
    assert.equal((await answer(`${lexeme.id}:ARABIC_TO_ENGLISH`, "changed occurrence")).correct, false);
    assert.equal((await answer(`${lexeme.id}:ENGLISH_TO_ARABIC`, "كتاب")).correct, true);
    assert.equal(await prisma.dailyStudy.count({ where: { learnerId } }), 1);
    assert.equal((await getDailyStreak(learnerId)).studiedToday, true);

    // Exercise the exact migration SQL with historical, partially frozen, and unresolved entries.
    const legacyPlan = [
      { key: "legacy", type: "CONTEXT", occurrenceId: occurrence.id, lexemeId: lexeme.id, custom: "preserve me" },
      { key: "frozen", type: "ENGLISH_TO_ARABIC", occurrenceId: occurrence.id, lexemeId: lexeme.id, expected: "old Arabic", accepted: ["old Arabic"] },
      { key: "unresolved", type: "MATCH", occurrenceId: -1, lexemeId: -1 }
    ];
    const legacy = await prisma.studySession.create({ data: { learnerId, kind: "REPEAT", questionPlan: legacyPlan } });
    const sql = readFileSync("prisma/migrations/20261206091000_freeze_word_keys/migration.sql", "utf8");
    const split = sql.indexOf("-- Keep ordinality");
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(sql.slice(0, split));
      await tx.$executeRawUnsafe(sql.slice(split));
      const migrated = await tx.studySession.findUniqueOrThrow({ where: { id: legacy.id } });
      const migratedPlan = migrated.questionPlan as Array<Record<string, Prisma.JsonValue>>;
      assert.equal(migratedPlan.length, 3);
      assert.deepEqual(migratedPlan.map((q) => q.key), ["legacy", "frozen", "unresolved"]);
      assert.equal(migratedPlan[0].custom, "preserve me");
      assert.equal(migratedPlan[0].expected, "changed occurrence");
      assert.equal((migratedPlan[0].display as Record<string, unknown>).indonesian, "kitab");
      assert.equal(migratedPlan[1].expected, "old Arabic");
      assert.deepEqual(migratedPlan[1].accepted, ["old Arabic"]);
      assert.deepEqual(migratedPlan[2], legacyPlan[2]);
      await tx.$executeRawUnsafe(sql.slice(split));
      assert.deepEqual((await tx.studySession.findUniqueOrThrow({ where: { id: legacy.id } })).questionPlan, migrated.questionPlan);
    });
    // The rolling-deployment fallback must produce the same snapshot without losing fields.
    await prisma.studySession.update({ where: { id: legacy.id }, data: { questionPlan: legacyPlan } });
    await prisma.$transaction(async (tx) => freezeLegacyWordSessions(tx));
    const fallback = (await prisma.studySession.findUniqueOrThrow({ where: { id: legacy.id } })).questionPlan as Array<Record<string, Prisma.JsonValue>>;
    assert.equal(fallback.length, 3);
    assert.equal(fallback[0].custom, "preserve me");
    assert.equal(fallback[0].expected, "changed occurrence");
    assert.equal(fallback[1].expected, "old Arabic");
    assert.deepEqual(fallback[2], legacyPlan[2]);
  } finally {
    await prisma.learner.deleteMany({ where: { id: learnerId } });
    await prisma.lexeme.delete({ where: { id: lexeme.id } });
    await prisma.$disconnect();
  }
});

test("anonymous daily study history merges without counting overlapping days twice", async () => {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://unused@localhost/unused").hostname;
  assert.ok(["localhost", "127.0.0.1"].includes(host) || process.env.SENTENCE_TEST_DATABASE === "1", "Select an isolated validation database.");
  const id = `streak_merge_${randomUUID()}`;
  const sourceId = `${id}_anonymous`, targetId = `${id}_account`;
  const today = studyDate(new Date());
  const yesterday = new Date(today.getTime() - 86_400_000);
  const twoDaysAgo = new Date(today.getTime() - 2 * 86_400_000);
  try {
    await prisma.user.create({ data: { id, passwordHash: "unused", learner: { create: { id: targetId, isAnonymous: false } } } });
    await prisma.learner.create({ data: { id: sourceId, isAnonymous: true } });
    await prisma.dailyStudy.createMany({ data: [
      { learnerId: sourceId, studyDate: today }, { learnerId: sourceId, studyDate: yesterday },
      { learnerId: targetId, studyDate: yesterday }, { learnerId: targetId, studyDate: twoDaysAgo }
    ] });
    await mergeAnonymousProgress(id, sourceId, "Streak test");
    const summary = await getDailyStreak(targetId);
    assert.equal(summary.totalDays, 3);
    assert.equal(summary.current, 3);
    assert.equal(await prisma.dailyStudy.count({ where: { learnerId: sourceId } }), 0);
    assert.equal(await prisma.dailyStudy.count({ where: { learnerId: targetId } }), 3);
  } finally {
    await prisma.learner.deleteMany({ where: { id: { in: [sourceId, targetId] } } });
    await prisma.user.deleteMany({ where: { id } });
    await prisma.$disconnect();
  }
});
