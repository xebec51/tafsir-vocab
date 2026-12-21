import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { AdminError } from "../src/lib/admin";
import { changeMaterial, materialDetail } from "../src/lib/materials";
import { MaterialChange, MaterialContent, materialAnswerKey, validatePublication, type MaterialKind } from "../src/lib/material-validation";
import { createSentenceSession, answerSentence } from "../src/lib/sentence-sessions";
import type { SentenceQuestion } from "../src/lib/sentence-quiz";
import { createStudySession, recordStudyAttempt } from "../src/lib/study-sessions";
import source from "./fixtures/sentence-source.json";

const status = (expected: number) => (error: unknown) => error instanceof AdminError && error.status === expected;
const content = (label: string): MaterialContent => ({
  english: `${label} meaning`, indonesian: `${label} Indonesian`,
  alternatives: [`${label} equivalent`, `${label} alternate`], explanation: `${label} explanation`,
  source: `${label} reference`, sourceUrl: "https://quran.com/15/1?translations=20"
});

test("material validation requires the editor shape and detects normalized duplicate answers", () => {
  assert.equal(materialAnswerKey("  Ｐreserved!  "), "preserved");
  assert.notEqual(materialAnswerKey("not preserved"), materialAnswerKey("preserved"));
  assert.equal(MaterialContent.safeParse({ ...content("Valid"), alternatives: "[]" }).success, false);
  assert.equal(MaterialContent.safeParse({ ...content("Valid"), unexpected: true }).success, false);
  assert.equal(MaterialChange.safeParse({ action: "DRAFT", version: 0 }).success, false);
  assert.equal(MaterialChange.safeParse({ action: "ROLLBACK", version: 0 }).success, false);
  assert.equal(MaterialChange.safeParse({ action: "PUBLISH", version: -1, content: content("Valid") }).success, false);
  assert.equal(MaterialChange.safeParse({ action: "ROLLBACK", version: 0, revisionId: "revision" }).success, true);
  assert.throws(() => validatePublication({ ...content("Valid"), alternatives: ["VALID meaning!"] }, "SENTENCE"), /duplicate/);
  assert.throws(() => validatePublication({ ...content("Valid"), english: "x".repeat(501) }, "WORD"), /500/);
  assert.throws(() => validatePublication({ ...content("Valid"), english: "x".repeat(501) }, "OCCURRENCE"), /500/);
  assert.doesNotThrow(() => validatePublication({ ...content("Valid"), english: "x".repeat(501) }, "SENTENCE"));
});

test("PostgreSQL material editor preserves live content, history and learner snapshots", async (suite) => {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://unused@localhost/unused").hostname;
  assert.ok(["localhost", "127.0.0.1"].includes(host) || process.env.SENTENCE_TEST_DATABASE === "1",
    "Use an explicitly selected isolated validation database.");
  const prefix = `material_test_${randomUUID()}`;
  const adminId = `${prefix}_admin`, userId = `${prefix}_user`, learnerId = `${prefix}_learner`;
  const segmentIds: string[] = [], lexemeIds: number[] = [], occurrenceIds: number[] = [], verseIds: number[] = [];
  const targets: Array<{ kind: MaterialKind; id: string }> = [];
  const canonical = (kind: MaterialKind, id: string) => kind === "SENTENCE"
    ? prisma.sentenceSegment.findUniqueOrThrow({ where: { id } })
    : kind === "WORD" ? prisma.lexeme.findUniqueOrThrow({ where: { id: Number(id) } })
      : prisma.wordOccurrence.findUniqueOrThrow({ where: { id: Number(id) } });
  const sentencePlan = async (id: string) => (await prisma.sentenceQuizSession.findUniqueOrThrow({ where: { id } })).questionPlan as unknown as SentenceQuestion[];
  type WordQuestion = { key: string; type: string; expected: string; accepted: string[] };
  const wordPlan = async (id: string) => (await prisma.studySession.findUniqueOrThrow({ where: { id } })).questionPlan as unknown as WordQuestion[];
  try {
    // Publication currently backfills ALL legacy active word plans. Refuse to touch copied users' sessions.
    const existing = await prisma.studySession.findMany({ where: { status: "ACTIVE" }, select: { questionPlan: true } });
    assert.ok(existing.every(({ questionPlan }) => Array.isArray(questionPlan) && questionPlan.every((q) =>
      q && typeof q === "object" && !Array.isArray(q) && "expected" in q && "accepted" in q && "display" in q)),
    "Existing active legacy word sessions would be mutated by publication; use a clean validation database.");
    await prisma.user.createMany({ data: [
      { id: adminId, username: `${prefix}_admin`, role: "ADMIN", passwordHash: "unused-integration-test", email: null },
      { id: userId, username: `${prefix}_member`, role: "USER", passwordHash: "unused-integration-test", email: null }
    ] });
    await prisma.learner.create({ data: { id: learnerId, xp: 37, tafsirAttempts: 3 } });
    const page = await prisma.page.findUniqueOrThrow({ where: { juzId_mushafPage: { juzId: 14, mushafPage: 262 } } });
    // Reserve distinct orders above 90000 without overwriting any concurrent run's fixtures.
    const highest = await prisma.sentenceSegment.aggregate({ where: { pageId: page.id }, _max: { segmentOrder: true, verseOrder: true } });
    const order = Math.max(90000, (highest._max.segmentOrder ?? 0) + 1, (highest._max.verseOrder ?? 0) + 1);
    assert.ok(source.length >= 4 && new Set(source.map((item) => item.arabic)).size >= 4);
    for (const [index, item] of source.entries()) {
      const old = await prisma.verse.findUnique({ where: { surah_ayahNumber: { surah: item.surah, ayahNumber: item.ayahNumber } } });
      const verse = old ?? await prisma.verse.create({ data: { surah: item.surah, ayahNumber: item.ayahNumber, arabicText: item.arabic } });
      if (!old) verseIds.push(verse.id);
      const segment = await prisma.sentenceSegment.create({ data: {
        id: `${prefix}_segment_${index}`, pageId: page.id, verseId: verse.id,
        segmentOrder: order + index, verseOrder: order + index, arabicText: item.arabic,
        englishTranslation: item.english, indonesianTranslation: `Original Indonesian ${index}`,
        acceptedAnswers: [`Original equivalent ${index}`], explanation: `Original explanation ${index}`,
        translationSource: item.source, sourceUrl: item.url, curationStatus: "READY"
      } });
      segmentIds.push(segment.id);
    }
    for (let index = 0; index < 2; index++) {
      const lexeme = await prisma.lexeme.create({ data: {
        key: `${prefix}_lexeme_${index}`, arabicDisplay: source[index].arabic,
        englishPrimary: `Original word ${index}`, englishAlternatives: JSON.stringify([`Original synonym ${index}`]),
        indonesian: `Original word Indonesian ${index}`, courseStatus: "CORE", reviewStatus: "VERIFIED"
      } });
      lexemeIds.push(lexeme.id);
      for (let position = 0; position < 2; position++) {
        const occurrence = await prisma.wordOccurrence.create({ data: {
          pageId: page.id, lexemeId: lexeme.id, location: `${prefix}:${index}:${position}`, verseKey: "15:1",
          surah: 15, ayah: 1, wordPosition: order + index * 2 + position,
          arabic: source[index].arabic, normalizedArabic: source[index].arabic,
          sourceEnglish: `Source word ${index}`, sourceIndonesian: `Source Indonesian ${index}`
        } });
        occurrenceIds.push(occurrence.id);
      }
    }
    targets.push({ kind: "SENTENCE", id: segmentIds[0] }, { kind: "WORD", id: String(lexemeIds[0]) },
      { kind: "OCCURRENCE", id: String(occurrenceIds[2]) });
    const due = new Date("2030-01-02T03:04:05Z");
    await prisma.wordProgress.create({ data: { learnerId, lexemeId: lexemeIds[0], correctCount: 7, wrongCount: 2, intervalDays: 9, nextReviewAt: due } });
    await prisma.sentenceProgress.create({ data: { learnerId, segmentId: segmentIds[0], correctCount: 4, wrongCount: 1, intervalDays: 6, nextReviewAt: due } });
    await prisma.pageProgress.create({ data: { learnerId, pageId: page.id, completedLessons: 2, bestAccuracy: 0.75 } });
    await prisma.tafsirNote.create({ data: { learnerId, verseId: (await prisma.sentenceSegment.findUniqueOrThrow({ where: { id: segmentIds[0] } })).verseId, category: "THEME", content: { text: "Keep my personal note" } } });
    const untouched = async () => ({
      learner: await prisma.learner.findUniqueOrThrow({ where: { id: learnerId } }),
      words: await prisma.wordProgress.findMany({ where: { learnerId }, orderBy: { id: "asc" } }),
      sentences: await prisma.sentenceProgress.findMany({ where: { learnerId }, orderBy: { id: "asc" } }),
      pages: await prisma.pageProgress.findMany({ where: { learnerId }, orderBy: { id: "asc" } }),
      notes: await prisma.tafsirNote.findMany({ where: { learnerId } }),
      siblingSentence: await canonical("SENTENCE", segmentIds[3]),
      categories: await prisma.lexeme.findMany({ where: { id: { in: lexemeIds } }, select: { id: true, courseStatus: true, reviewStatus: true, difficulty: true }, orderBy: { id: "asc" } })
    });
    const beforeEditing = await untouched();

    for (const { kind, id } of targets) {
      await suite.test(`${kind}: drafts are private, publication and rollback retain original provenance and alternatives`, async () => {
        const initial = await materialDetail(kind, id);
        const live = await canonical(kind, id);
        assert.equal(initial.item.version, 0);
        assert.equal(initial.draft, null);
        assert.deepEqual(initial.revisions, []);
        assert.equal(initial.item.affectedCount, kind === "WORD" ? 2 : 1);
        const draftContent = content(`${kind} draft`), publishedContent = content(`${kind} published`);
        const draft = await changeMaterial(adminId, kind, id, { action: "DRAFT", version: 0, content: draftContent });
        assert.equal(draft.item.version, 1);
        assert.deepEqual(draft.draft, { content: draftContent, version: 1 });
        assert.deepEqual(draft.item.content, initial.item.content);
        assert.deepEqual(await canonical(kind, id), live);
        assert.deepEqual(draft.revisions.map((r) => [r.version, r.action]), [[1, "DRAFT"], [0, "ORIGINAL"]]);
        assert.deepEqual(draft.revisions[1].content, initial.item.content);
        const published = await changeMaterial(adminId, kind, id, { action: "PUBLISH", version: 1, content: publishedContent });
        assert.equal(published.item.version, 2);
        assert.equal(published.draft, null);
        assert.deepEqual(published.item.content, publishedContent);
        assert.deepEqual(published.original, initial.item.content);
        const row = await canonical(kind, id);
        if ("englishTranslation" in row) {
          assert.equal(row.englishTranslation, publishedContent.english);
          assert.equal(row.indonesianTranslation, publishedContent.indonesian);
          assert.deepEqual(row.acceptedAnswers, publishedContent.alternatives);
          assert.equal(row.translationSource, publishedContent.source);
          assert.equal(row.sourceUrl, publishedContent.sourceUrl);
          assert.equal(row.explanation, publishedContent.explanation);
          assert.equal(row.arabicText, initial.item.arabic);
        } else if ("englishPrimary" in row) {
          assert.equal(row.englishPrimary, publishedContent.english);
          assert.equal(row.indonesian, publishedContent.indonesian);
          assert.deepEqual(JSON.parse(row.englishAlternatives), publishedContent.alternatives);
        } else {
          assert.equal(row.curatedEnglish, publishedContent.english);
          assert.equal(row.curatedIndonesian, publishedContent.indonesian);
          assert.deepEqual(row.curatedAlternatives, publishedContent.alternatives);
          assert.equal(row.sourceEnglish, "Source word 1");
        }
        const originalRevision = published.revisions.find((r) => r.action === "ORIGINAL")!;
        const publishedRevision = published.revisions.find((r) => r.action === "PUBLISH")!;
        const restored = await changeMaterial(adminId, kind, id, { action: "ROLLBACK", version: 2, revisionId: originalRevision.id });
        assert.equal(restored.item.version, 3);
        assert.deepEqual(restored.item.content, initial.item.content);
        const restoredRow = await canonical(kind, id);
        if ("englishTranslation" in restoredRow) {
          assert.equal(restoredRow.englishTranslation, initial.item.content.english);
          assert.deepEqual(restoredRow.acceptedAnswers, initial.item.content.alternatives);
        } else if ("englishPrimary" in restoredRow) {
          assert.equal(restoredRow.englishPrimary, initial.item.content.english);
          assert.deepEqual(JSON.parse(restoredRow.englishAlternatives), initial.item.content.alternatives);
        } else {
          assert.equal(restoredRow.curatedEnglish, initial.item.content.english);
          assert.deepEqual(restoredRow.curatedAlternatives, initial.item.content.alternatives);
        }
        const replayed = await changeMaterial(adminId, kind, id, { action: "ROLLBACK", version: 3, revisionId: publishedRevision.id });
        assert.equal(replayed.item.version, 4);
        assert.deepEqual(replayed.item.content, publishedContent);
        assert.deepEqual(replayed.original, initial.item.content);
        assert.deepEqual(replayed.revisions.map((r) => [r.version, r.action]), [[4, "ROLLBACK"], [3, "ROLLBACK"], [2, "PUBLISH"], [1, "DRAFT"], [0, "ORIGINAL"]]);
        const document = await prisma.materialDocument.findUniqueOrThrow({ where: { kind_targetId: { kind, targetId: id } }, include: { revisions: true } });
        assert.ok(document.revisions.every((r) => r.editorId === adminId));
        assert.deepEqual(await untouched(), beforeEditing);
      });
    }

    await suite.test("authorization is checked in the database, including all actions and missing editors", async () => {
      const { kind, id } = targets[0];
      const before = await materialDetail(kind, id), live = await canonical(kind, id);
      for (const editor of [userId, `${prefix}_missing`]) {
        for (const action of ["DRAFT", "PUBLISH", "ROLLBACK"] as const) {
          await assert.rejects(changeMaterial(editor, kind, id, { action, version: before.item.version,
            content: content("Unauthorized"), revisionId: before.revisions.find((r) => r.action === "ORIGINAL")!.id }), status(403));
        }
      }
      await prisma.user.update({ where: { id: adminId }, data: { role: "USER" } });
      try {
        await assert.rejects(changeMaterial(adminId, kind, id, { action: "DRAFT", version: before.item.version, content: content("Demoted") }), status(403));
      } finally {
        await prisma.user.update({ where: { id: adminId }, data: { role: "ADMIN" } });
      }
      assert.deepEqual(await materialDetail(kind, id), before);
      assert.deepEqual(await canonical(kind, id), live);
      // A denied first edit must not create even an empty document.
      await assert.rejects(changeMaterial(userId, "SENTENCE", segmentIds[2], { action: "DRAFT", version: 0, content: content("Denied") }), status(403));
      assert.equal(await prisma.materialDocument.count({ where: { kind: "SENTENCE", targetId: segmentIds[2] } }), 0);
    });

    await suite.test("sentence editors can publish and restore sentences but cannot edit vocabulary", async () => {
      const id = segmentIds[2];
      const before = await materialDetail("SENTENCE", id);
      await prisma.user.update({ where: { id: userId }, data: { role: "SENTENCE_EDITOR" } });
      try {
        for (const [kind, target] of [["WORD", String(lexemeIds[0])], ["OCCURRENCE", String(occurrenceIds[0])]] as const) {
          await assert.rejects(changeMaterial(userId, kind, target, { action: "PUBLISH", version: 0, content: content("Denied") }), status(403));
        }
        const published = await changeMaterial(userId, "SENTENCE", id, { action: "PUBLISH", version: before.item.version, content: content("Sentence editor") });
        assert.equal(published.item.content.english, "Sentence editor meaning");
        const original = published.revisions.find((revision) => revision.action === "ORIGINAL")!;
        const restored = await changeMaterial(userId, "SENTENCE", id, { action: "ROLLBACK", version: published.item.version, revisionId: original.id });
        assert.deepEqual(restored.item.content, before.item.content);
      } finally {
        await prisma.user.update({ where: { id: userId }, data: { role: "USER" } });
      }
    });

    await suite.test("concurrent edits using one version have exactly one winner and one 409", async () => {
      const id = segmentIds[1];
      // Establish the document first so this exercises its row lock and version comparison.
      await changeMaterial(adminId, "SENTENCE", id, { action: "DRAFT", version: 0, content: content("Initial") });
      const candidates = [content("Concurrent alpha"), content("Concurrent beta")];
      const results = await Promise.allSettled(candidates.map((candidate) => changeMaterial(adminId, "SENTENCE", id, { action: "PUBLISH", version: 1, content: candidate })));
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      const loser = results.find((r) => r.status === "rejected");
      assert.ok(loser?.status === "rejected" && status(409)(loser.reason));
      const winner = candidates[results.findIndex((r) => r.status === "fulfilled")];
      const saved = await materialDetail("SENTENCE", id);
      assert.equal(saved.item.version, 2);
      assert.deepEqual(saved.item.content, winner);
      assert.equal((await prisma.sentenceSegment.findUniqueOrThrow({ where: { id } })).englishTranslation, winner.english);
      assert.deepEqual(saved.revisions.map((r) => [r.version, r.action]), [[2, "PUBLISH"], [1, "DRAFT"], [0, "ORIGINAL"]]);
    });

    await suite.test("stale changes, draft/cross-document rollback and invalid publication are atomic", async () => {
      const { kind, id } = targets[0];
      const before = await materialDetail(kind, id), live = await canonical(kind, id);
      const ownDraft = before.revisions.find((r) => r.action === "DRAFT")!.id;
      const foreign = (await materialDetail("WORD", String(lexemeIds[0]))).revisions.find((r) => r.action === "ORIGINAL")!.id;
      for (const revisionId of [ownDraft, foreign, `${prefix}_missing_revision`]) {
        await assert.rejects(changeMaterial(adminId, kind, id, { action: "ROLLBACK", version: before.item.version, revisionId }), status(404));
      }
      for (const action of ["DRAFT", "PUBLISH", "ROLLBACK"]) {
        await assert.rejects(changeMaterial(adminId, kind, id, { action, version: 0, content: content("Stale"), revisionId: before.revisions.find((r) => r.action === "ORIGINAL")!.id }), status(409));
      }
      for (const invalid of [
        { ...content("Invalid"), english: "" }, { ...content("Invalid"), source: "" },
        { ...content("Invalid"), sourceUrl: "http://quran.com/15/1" },
        { ...content("Invalid"), alternatives: ["Invalid meaning!"] },
        { ...content("Invalid"), alternatives: ["Equivalent", "equivalent!"] }
      ]) {
        await assert.rejects(changeMaterial(adminId, kind, id, { action: "PUBLISH", version: before.item.version, content: invalid }), status(400));
      }
      assert.deepEqual(await materialDetail(kind, id), before);
      assert.deepEqual(await canonical(kind, id), live);
      assert.deepEqual(await untouched(), beforeEditing);
    });

    await suite.test("concurrent first publication creates one document and exactly one ORIGINAL revision", async () => {
      const id = segmentIds[3], initial = await materialDetail("SENTENCE", id);
      const edits = [content("First alpha"), content("First beta")];
      const results = await Promise.allSettled(edits.map((edit) => changeMaterial(adminId, "SENTENCE", id, { action: "PUBLISH", version: 0, content: edit })));
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      const loser = results.find((r) => r.status === "rejected");
      assert.ok(loser?.status === "rejected" && status(409)(loser.reason));
      const saved = await materialDetail("SENTENCE", id);
      assert.equal(saved.item.version, 1);
      assert.deepEqual(saved.item.content, edits[results.findIndex((r) => r.status === "fulfilled")]);
      assert.deepEqual(saved.original, initial.item.content);
      assert.deepEqual(saved.revisions.map((r) => [r.version, r.action]), [[1, "PUBLISH"], [0, "ORIGINAL"]]);
      assert.equal(await prisma.materialDocument.count({ where: { kind: "SENTENCE", targetId: id } }), 1);
    });

    await suite.test("sentence sessions retain old grading keys; new sessions grade the published alternatives", async () => {
      const id = segmentIds[2];
      const create = () => createSentenceSession(learnerId, { requestId: randomUUID(), scope: "page", segmentId: id, mode: "TYPING" });
      const old = await create(), oldPlan = await sentencePlan(old.id);
      const edit = content("Revised sentence");
      const current = await materialDetail("SENTENCE", id);
      await changeMaterial(adminId, "SENTENCE", id, { action: "PUBLISH", version: current.item.version, content: edit });
      assert.deepEqual(await sentencePlan(old.id), oldPlan);
      const fresh = await create(), [q] = await sentencePlan(fresh.id);
      assert.equal(q.expected, edit.english);
      assert.deepEqual(q.accepted, edit.alternatives);
      assert.equal(q.translationSource, edit.source);
      assert.equal(q.sourceUrl, edit.sourceUrl);
      const answer = (sessionId: string, question: SentenceQuestion, response: string) => answerSentence(learnerId, sessionId, { attemptId: randomUUID(), questionKey: question.key, response, responseTimeMs: 1000 });
      assert.equal((await answer(old.id, oldPlan[0], edit.english)).correct, false);
      assert.equal((await answer(old.id, oldPlan[0], oldPlan[0].expected)).correct, true);
      assert.equal((await answer(fresh.id, q, oldPlan[0].expected)).correct, false);
      assert.equal((await answer(fresh.id, q, edit.alternatives[0])).correct, true);
    });

    await suite.test("occurrence edits leave the lexeme, sibling occurrence and other material kinds untouched", async () => {
      const lexemeId = lexemeIds[1], occurrenceId = occurrenceIds[2];
      const lexeme = await prisma.lexeme.findUniqueOrThrow({ where: { id: lexemeId } });
      const sibling = await prisma.wordOccurrence.findUniqueOrThrow({ where: { id: occurrenceIds[3] } });
      const sentence = await materialDetail("SENTENCE", segmentIds[0]);
      const word = await materialDetail("WORD", String(lexemeId));
      const start = () => createStudySession(learnerId, { kind: "REVIEW", wordIds: [lexemeId], occurrenceIds: [occurrenceId] });
      const old = await start(), oldPlan = await wordPlan(old.id);
      const before = await materialDetail("OCCURRENCE", String(occurrenceId)), edit = content("Occurrence only");
      await changeMaterial(adminId, "OCCURRENCE", String(occurrenceId), { action: "PUBLISH", version: before.item.version, content: edit });
      assert.deepEqual(await wordPlan(old.id), oldPlan);
      assert.deepEqual(await prisma.lexeme.findUniqueOrThrow({ where: { id: lexemeId } }), lexeme);
      assert.deepEqual(await prisma.wordOccurrence.findUniqueOrThrow({ where: { id: sibling.id } }), sibling);
      assert.deepEqual(await materialDetail("SENTENCE", segmentIds[0]), sentence);
      assert.deepEqual(await materialDetail("WORD", String(lexemeId)), word);
      const fresh = await start();
      assert.equal(fresh.words[0].english, edit.english);
      assert.equal(fresh.words[0].indonesian, edit.indonesian);
      const other = await createStudySession(learnerId, { kind: "REVIEW", wordIds: [lexemeId], occurrenceIds: [sibling.id] });
      assert.equal(other.words[0].english, `Source word ${lexemeIds.indexOf(lexemeId)}`);
      const attempt = (sessionId: string, q: WordQuestion, response: string) => recordStudyAttempt(learnerId, sessionId, { attemptId: randomUUID(), questionKey: q.key, response, responseTimeMs: 1000 });
      assert.equal((await attempt(old.id, oldPlan[0], oldPlan[0].expected)).correct, true);
      const [freshQuestion] = await wordPlan(fresh.id);
      assert.equal((await attempt(fresh.id, freshQuestion, oldPlan[0].expected)).correct, false);
      assert.equal((await attempt(fresh.id, freshQuestion, edit.alternatives[1])).correct, true);
    });

    await suite.test("word publication preserves frozen and legacy answer snapshots while new sessions use the edit", async () => {
      const lexemeId = lexemeIds[0];
      const old = await createStudySession(learnerId, { kind: "REPEAT", wordIds: [lexemeId] });
      const oldPlan = await wordPlan(old.id);
      const original = await materialDetail("WORD", String(lexemeId));
      const legacy = await prisma.studySession.create({ data: { learnerId, kind: "REVIEW", questionPlan: [
        { key: `${lexemeId}:SRS_REVIEW`, lexemeId, occurrenceId: occurrenceIds[0], type: "SRS_REVIEW" },
        { key: `${lexemeId}:ENGLISH_TO_ARABIC`, lexemeId, occurrenceId: occurrenceIds[0], type: "ENGLISH_TO_ARABIC" }
      ] } });
      const edit = content("New general word");
      await changeMaterial(adminId, "WORD", String(lexemeId), { action: "PUBLISH", version: original.item.version, content: edit });
      assert.deepEqual(await wordPlan(old.id), oldPlan);
      const legacyPlan = await wordPlan(legacy.id);
      assert.equal(legacyPlan[0].expected, original.item.content.english);
      assert.deepEqual(legacyPlan[0].accepted, [original.item.content.english, ...original.item.content.alternatives]);
      assert.equal(legacyPlan[1].expected, source[0].arabic);
      const fresh = await createStudySession(learnerId, { kind: "REPEAT", wordIds: [lexemeId] });
      assert.equal(fresh.words[0].english, edit.english);
      const freshPlan = await wordPlan(fresh.id);
      const attempt = (sessionId: string, q: WordQuestion, response: string) => recordStudyAttempt(learnerId, sessionId, { attemptId: randomUUID(), questionKey: q.key, response, responseTimeMs: 1000 });
      const oldEnglish = oldPlan.find((q) => q.type === "ARABIC_TO_ENGLISH")!;
      assert.equal((await attempt(old.id, oldEnglish, edit.english)).correct, false);
      assert.equal((await attempt(old.id, oldEnglish, oldEnglish.expected)).correct, true);
      assert.equal((await attempt(legacy.id, legacyPlan[0], original.item.content.alternatives[0])).correct, true);
      assert.equal((await attempt(legacy.id, legacyPlan[1], source[0].arabic)).correct, true);
      const freshEnglish = freshPlan.find((q) => q.type === "ARABIC_TO_ENGLISH")!;
      assert.equal((await attempt(fresh.id, freshEnglish, oldEnglish.expected)).correct, false);
      assert.equal((await attempt(fresh.id, freshEnglish, edit.alternatives[0])).correct, true);
      assert.equal((await attempt(fresh.id, freshPlan.find((q) => q.type === "ENGLISH_TO_ARABIC")!, source[0].arabic)).correct, true);
    });
  } finally {
    // Documents have restrictive revision/editor FKs; never delete by broad category or user role.
    const owned = { OR: [
      { kind: "SENTENCE", targetId: { in: segmentIds } },
      { kind: "WORD", targetId: { in: lexemeIds.map(String) } },
      { kind: "OCCURRENCE", targetId: { in: occurrenceIds.map(String) } }
    ] };
    await prisma.materialRevision.deleteMany({ where: { document: owned } });
    await prisma.materialDocument.deleteMany({ where: owned });
    await prisma.learner.deleteMany({ where: { id: learnerId } });
    await prisma.wordOccurrence.deleteMany({ where: { id: { in: occurrenceIds } } });
    await prisma.lexeme.deleteMany({ where: { id: { in: lexemeIds } } });
    await prisma.sentenceSegment.deleteMany({ where: { id: { in: segmentIds } } });
    await prisma.verse.deleteMany({ where: { id: { in: verseIds } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, userId] } } });
    await prisma.$disconnect();
  }
});
