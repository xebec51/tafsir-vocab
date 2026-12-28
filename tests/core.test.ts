import { indexCourse, findCourse, type SearchWord } from "../src/lib/course-search";
import { lessonOccurrences } from "../src/lib/lesson-words";
import { studyReport } from "../src/lib/study-report";
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeArabic, courseStatusFor } from "../src/lib/arabic";
import { masteryFromProgress, starsForAccuracy } from "../src/lib/mastery";
import { nextReview } from "../src/lib/srs";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { maxAccessibleLesson } from "../src/lib/course";
import { categoriesToDocument, hasMeaningfulNoteContent } from "../src/lib/tafsir-notes";
import { advanceWordProgress } from "../src/lib/progress";
import { allReviewSessionPlan } from "../src/lib/review-plan";
import { advanceMasteryQueue, shuffleReviewQueue } from "../src/lib/mastery-queue";
import { nextWeakReviewProgress, shouldApplySessionSchedule } from "../src/lib/study-sessions";
import { alignedWordAudio } from "../src/lib/audio";
import { sentenceMatchingOptions, sentenceSessionProgress } from "../src/lib/sentence-quiz";
import { dailyStreakSummary, streakHistory, studyDateKey } from "../src/lib/daily-streak";
import { parseThemePreference, resolveTheme } from "../src/lib/theme";

test("daily streak uses UTC+8 midnight, deduplicates activity, and expires after a missed day", () => {
  const beforeMidnight = new Date("2026-12-21T15:59:59Z");
  const afterMidnight = new Date("2026-12-21T16:00:00Z");
  assert.equal(studyDateKey(beforeMidnight), "2026-12-21");
  assert.equal(studyDateKey(afterMidnight), "2026-12-22");
  const days = ["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-21"];
  const completed = dailyStreakSummary(days, beforeMidnight);
  assert.equal(completed.current, 3);
  assert.equal(completed.best, 3);
  assert.equal(completed.studiedToday, true);
  assert.equal(completed.totalDays, 3);
  const tomorrow = dailyStreakSummary(days, afterMidnight);
  assert.equal(tomorrow.current, 3);
  assert.equal(tomorrow.studiedToday, false);
  const missed = dailyStreakSummary(days, new Date("2026-12-22T16:00:00Z"));
  assert.equal(missed.current, 0);
  assert.equal(missed.best, 3);
  const restarted = dailyStreakSummary([...days, "2026-12-23"], new Date("2026-12-22T16:00:00Z"));
  assert.equal(restarted.current, 1);
  assert.equal(restarted.best, 3);
  assert.equal(restarted.week.length, 7);
  assert.equal(restarted.week.at(-1)?.studied, true);
});

test("word audio must match the source word position and reject another verse or untrusted host", () => {
  assert.equal(alignedWordAudio("wbw/015_001_001.mp3", "15:1:1"), "https://audio.qurancdn.com/wbw/015_001_001.mp3");
  assert.equal(alignedWordAudio("wbw/015_001_003.mp3", "15:1:2"), null);
  assert.equal(alignedWordAudio("wbw/015_002_002.mp3", "15:1:1"), null);
  assert.equal(alignedWordAudio("https://untrusted.example/wbw/015_001_001.mp3", "15:1:1"), null);
  assert.equal(alignedWordAudio(null, "15:1:1"), null);
  assert.equal(alignedWordAudio("https://[broken", "15:1:1"), null);
});

test("saved sentence progress moves misses to the end and restores mastered counts", () => {
  assert.deepEqual(sentenceSessionProgress(["a", "b"], [{ questionKey: "a", correct: false }]), { queue: ["b", "a"], total: 2, attempts: 1, correct: 0 });
  assert.deepEqual(sentenceSessionProgress(["a", "b"], [{ questionKey: "a", correct: false }, { questionKey: "b", correct: true }, { questionKey: "a", correct: true }]), { queue: [], total: 2, attempts: 3, correct: 2 });
});

test("sentence matching removes completed pairs while keeping shared translations and missed pairs", () => {
  const plan = [
    { key: "a", expected: "one", options: ["two", "one"] },
    { key: "b", expected: "one", options: ["two", "one"] },
    { key: "c", expected: "two", options: ["two", "one"] },
    { key: "d", expected: "three", options: ["three"] }
  ];
  assert.deepEqual(sentenceMatchingOptions(plan, ["b", "c", "d"]), ["two", "one"]);
  assert.deepEqual(sentenceMatchingOptions(plan, ["c", "d"]), ["two"]);
  assert.deepEqual(sentenceMatchingOptions(plan, ["d", "c"]), ["two"]);
  assert.deepEqual(sentenceMatchingOptions(plan, ["d"]), ["three"]);
  assert.deepEqual(sentenceMatchingOptions(plan, []), []);
});

test("Arabic normalization removes harakat and orthographic variants", () => {
  assert.equal(normalizeArabic("ٱلْعِلْمَ"), "العلم");
});

test("common particles are support vocabulary", () => {
  assert.equal(courseStatusFor("مِن", "from"), "SUPPORT");
  assert.equal(courseStatusFor("رَوَاسِيَ", "firm mountains"), "CORE");
});

test("SRS schedules new correct items for tomorrow", () => {
  assert.equal(nextReview({ quality: 5, intervalDays: 0, easeFactor: 2.5 }).intervalDays, 1);
});

test("SRS returns failed retrievals after ten minutes", () => {
  const now = new Date("2026-09-17T10:00:00Z");
  const result = nextReview({ quality: 1, intervalDays: 14, easeFactor: 2.5, now });
  assert.equal(result.intervalDays, 0);
  assert.equal(result.nextReviewAt.getTime() - now.getTime(), 10 * 60 * 1000);
});

test("mastery grows with retrieval history", () => {
  assert.equal(masteryFromProgress({ correctCount: 10, wrongCount: 1, streakCorrect: 4, intervalDays: 14 }), "MASTERED");
  assert.equal(starsForAccuracy(.91), 3);
});

test("password hashes are salted and verifiable", async () => {
  const first = await hashPassword("correct-horse-42");
  const second = await hashPassword("correct-horse-42");
  assert.notEqual(first, second);
  assert.equal(await verifyPassword("correct-horse-42", first), true);
  assert.equal(await verifyPassword("wrong-password", first), false);
});

test("SRS repairs invalid historic intervals before scheduling", () => {
  const now = new Date("2026-09-17T10:00:00Z");
  const result = nextReview({ quality: 5, intervalDays: 9_999_999, easeFactor: 100, now });
  assert.equal(result.intervalDays, 1);
  assert.equal(result.nextReviewAt.getTime() - now.getTime(), 24 * 60 * 60 * 1000);
  assert.equal(result.easeFactor, 2.6);
});

test("lesson access advances only one lesson beyond saved progress", () => {
  assert.equal(maxAccessibleLesson(13, 0, 0), 1);
  assert.equal(maxAccessibleLesson(13, 1, 0), 1);
  assert.equal(maxAccessibleLesson(13, 1, 1), 2);
  assert.equal(maxAccessibleLesson(13, 9, 8), 9);
  assert.equal(maxAccessibleLesson(13, 99, 99), 13);
  assert.equal(maxAccessibleLesson(13, 1, 0, true), 13);
});

test("batched attempts advance repeated word progress sequentially", () => {
  const now = new Date("2026-09-22T10:00:00Z");
  const first = advanceWordProgress(undefined, { correct: true, responseTimeMs: 3000 }, now);
  const second = advanceWordProgress(first, { correct: true, responseTimeMs: 5000 }, now);
  const failed = advanceWordProgress(second, { correct: false, responseTimeMs: 9000 }, now);

  assert.equal(second.correctCount, 2);
  assert.equal(second.streakCorrect, 2);
  assert.equal(second.intervalDays, 3);
  assert.equal(failed.correctCount, 2);
  assert.equal(failed.wrongCount, 1);
  assert.equal(failed.streakCorrect, 0);
  assert.equal(failed.intervalDays, 0);
});

test("tafsir note completion ignores empty structured placeholders", () => {
  assert.equal(hasMeaningfulNoteContent({ hasAsbab: "unknown", background: "", references: {} }), false);
  assert.equal(hasMeaningfulNoteContent({ hasAsbab: "no", background: "" }), true);
  assert.equal(hasMeaningfulNoteContent({ points: ["", { meaning: "Divine preservation" }] }), true);
});

test("passage note categories preserve an asbab report's specific ayat", () => {
  const restored = categoriesToDocument([{
    category: "asbabun_nuzul",
    content: { background: "A reported setting", relatedVerses: ["15:9", "15:10"] }
  }], null, []);
  assert.deepEqual(restored.asbabRelatedVerses, ["15:9", "15:10"]);
  assert.equal(restored.asbabBackground, "A reported setting");
});

test("all-word review sessions stay balanced and never exceed one hundred words", () => {
  assert.deepEqual(allReviewSessionPlan(100).map((session) => session.size), [100]);
  assert.deepEqual(allReviewSessionPlan(101).map((session) => session.size), [51, 50]);
  assert.deepEqual(allReviewSessionPlan(201).map((session) => session.size), [67, 67, 67]);
  assert.equal(allReviewSessionPlan(347).every((session) => session.size <= 100), true);
});

test("mastery quiz queues missed questions at the back until recalled", () => {
  assert.deepEqual(advanceMasteryQueue(["first", "second", "third"], false), ["second", "third", "first"]);
  assert.deepEqual(advanceMasteryQueue(["first", "second"], true), ["second"]);
});

test("review queue shuffles without mutating the source order", () => {
  const words = [1, 2, 3, 4];
  assert.deepEqual(shuffleReviewQueue(words, () => 0), [2, 3, 4, 1]);
  assert.deepEqual(words, [1, 2, 3, 4]);
});

test("a session schedules each word once, while its first miss still repairs review timing", () => {
  assert.equal(shouldApplySessionSchedule([], true), true);
  assert.equal(shouldApplySessionSchedule([{ correct: true }], true), false);
  assert.equal(shouldApplySessionSchedule([{ correct: false }], true), false);
  assert.equal(shouldApplySessionSchedule([{ correct: true }], false), true);
  assert.equal(shouldApplySessionSchedule([{ correct: false }], false), false);
});

test("a weak word needs three consecutive weak-focus recalls after a mistake", () => {
  let state = nextWeakReviewProgress({ required: 0, passed: 0 }, false, false);
  assert.deepEqual(state, { required: 3, passed: 0 });
  state = nextWeakReviewProgress(state, true, true);
  state = nextWeakReviewProgress(state, true, true);
  assert.deepEqual(state, { required: 3, passed: 2 });
  state = nextWeakReviewProgress(state, false, true);
  assert.deepEqual(state, { required: 3, passed: 0 });
  state = nextWeakReviewProgress(state, true, true);
  state = nextWeakReviewProgress(state, true, true);
  state = nextWeakReviewProgress(state, true, true);
  assert.deepEqual(state, { required: 3, passed: 3 });
});

test("theme preference overrides the device setting and falls back to it when invalid", () => {
  assert.equal(parseThemePreference("dark"), "dark");
  assert.equal(parseThemePreference(null), "system");
  assert.equal(parseThemePreference("sepia"), "system");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});

test("study reports use adjacent weeks, weighted accuracy and empty days", () => {
  const report = studyReport([
    { day: "2025-12-21", total: 8, correct: 4, xp: 60 },
    { day: "2025-12-28", total: 3, correct: 3, xp: 30 },
    { day: "2026-01-03", total: 1, correct: 0, xp: 2 }
  ], "2026-01-03");
  assert.equal(report.days.length, 28);
  assert.deepEqual(report.current, { active: 2, total: 4, correct: 3, accuracy: 75, xp: 32 });
  assert.equal(report.previous.accuracy, 50);
  assert.equal(studyReport([], "2026-01-03").current.accuracy, null);
});

test("streak history keeps complete runs across month and year boundaries", () => {
  const { runs, summary } = streakHistory([
    "2024-02-29", "2024-02-28", "2024-03-01", "2024-03-01",
    "2024-12-31", "2025-01-01", "2025-01-03"
  ], new Date("2025-01-02T04:00:00Z"));
  assert.deepEqual(runs, [
    { start: "2024-12-31", end: "2025-01-01", days: 2 },
    { start: "2024-02-28", end: "2024-03-01", days: 3 }
  ]);
  assert.equal(summary.totalDays, 5);
  assert.equal(summary.current, 2);
  assert.equal(summary.best, 3);
  assert.equal(summary.studiedToday, false);
});

test("history handles empty accounts, gaps and tied best streaks", () => {
  const now = new Date("2026-12-27T00:00:00Z");
  assert.deepEqual(streakHistory([], now).runs, []);
  const history = streakHistory(["2026-12-20", "2026-12-22"], now);
  assert.equal(history.summary.current, 0);
  assert.equal(history.summary.best, 1);
  assert.deepEqual(history.runs.map(run => run.days), [1, 1]);
});

test("search matches unvocalized Arabic, roots, transliteration, meanings and references", () => {
  const book: SearchWord = { id: 4, location: "15:1:4", arabic: "ٱلْكِتَـٰبِ", root: "ك ت ب",
    latin: "l-kitābi", english: "the Book", indonesian: "Al Kitab", alternatives: ["Scripture"], lesson: 1, audioUrl: null };
  const index = indexCourse([
    { key: "15:1", unit: 1, page: 262, words: [book, { ...book, id: 5, location: "15:1:5",
      arabic: "وَقُرْءَانٍۢ", latin: "waqur'ānin", english: "and a Quran", indonesian: "dan Al Qur'an", root: "ق ر أ", alternatives: [] }],
      english: "the Book and a clear Quran", indonesian: "Kitab dan Al Quran" },
    { key: "16:90", unit: 16, page: 277, words: [], english: "", indonesian: "" }
  ]);
  for (const query of ["كتاب", "الكتاب", "ٱلْكِتَـٰبِ", "كتب", "ك ت ب", "l kitaabi", "Book", "al kitab", "scripture"]) {
    assert.equal(findCourse(index, query).words[0]?.word.id, 4, query);
  }
  for (const query of ["قرآن", "قران", "Qur'an"]) assert.equal(findCourse(index, query).words[0]?.word.id, 5, query);
  for (const query of ["١٦:٩٠", "16:90", "An-Nahl 90", "Surat An Nahl ayat 90", "277"]) {
    assert.equal(findCourse(index, query).ayahs[0]?.key, "16:90", query);
  }
  assert.equal(findCourse(index, "15:1", 2).words.length, 0);
  assert.equal(findCourse(index, "الكتاب وقرآن").ayahs[0]?.key, "15:1");
  assert.equal(findCourse(index, "clear Quran").preferAyahs, true);
  assert.equal(findCourse(index, "!!!").ayahs.length, 0);
});

test("search falls back to everyday Arabic spelling and Indonesian romanization", () => {
  const words = [
    ["ٱلسَّمَـٰوَٰتِ", "l-samāwāti"], ["ٱلْحَيَوٰةَ", "l-ḥayata"], ["شَيْـًۭٔا", "shayan"], ["وَٱلْأَفْـِٔدَةَ", "wal-afidata"], ["جَنَّـٰتٍۢ", "jannātin"], ["تَشْكُرُونَ", "tashkurūna"]
  ].map(([arabic, latin], id): SearchWord => ({ id, location: "16:1:" + id, arabic, latin, english: null, indonesian: null,
    alternatives: [], root: null, lesson: null, audioUrl: null }));
  const index = indexCourse([{ key: "16:1", unit: 6, page: 267, words, english: "", indonesian: "" }]);
  const expected: [string, number][] = [["سموات", 0], ["السموات", 0], ["السماوات", 0], ["الحياة", 1], ["حياة", 1], ["شيئا", 2], ["الأفئدة", 3], ["jannah", 4], ["tasykurun", 5]];
  for (const [query, id] of expected) assert.equal(findCourse(index, query).words[0]?.word.id, id, query);
  assert.equal(findCourse(index, "ا").words.length > 0, true);
  assert.equal(findCourse(index, "ء").words.length, 0);
  assert.equal(findCourse(index, "zzz").words.length, 0);
});

test("lesson locations follow the first teachable occurrence and the core threshold", () => {
  const items = [1, 2, 2, 3, 4, 5].map((id, index) => ({
    index, curatedEnglish: null, lexeme: { id, courseStatus: id === 1 ? "SUPPORT" : "CORE", englishPrimary: "word" }
  }));
  assert.deepEqual(lessonOccurrences(items).map(item => item.index), [1, 3, 4, 5]);
  assert.deepEqual(lessonOccurrences(items.slice(0, 5)).map(item => item.index), [0, 1, 3, 4]);
});
