import test from "node:test";
import assert from "node:assert/strict";
import { gradeFrozenWordAnswer, resolveWordBreakdownContent, resolveWordQuizContent } from "../src/lib/word-content";

const lexeme = { englishPrimary: "the path", englishAlternatives: '["a road"]', indonesian: "jalan" };
const source = { sourceEnglish: "original path", sourceIndonesian: "sumber" };

test("quiz uses the occurrence unless the general meaning was curated", () => {
  assert.deepEqual(resolveWordQuizContent(source, lexeme), { english: "original path", alternatives: ["original path"], indonesian: "sumber" });
  assert.deepEqual(resolveWordQuizContent(source, { ...lexeme, reviewStatus: "REVIEWED" }), { english: "the path", alternatives: ["the path", "a road"], indonesian: "jalan" });
  assert.deepEqual(resolveWordBreakdownContent(source, lexeme), { english: "original path", indonesian: "sumber" });
});

test("quiz preserves the ayah-specific gloss even when a shared lexeme is verified", () => {
  const occurrence = { location: "15:3:8", sourceEnglish: "they will come to know", sourceIndonesian: "mereka mengetahui" };
  const verifiedLexeme = { ...lexeme, englishPrimary: "to know", englishAlternatives: '["known"]', indonesian: "mengetahui", reviewStatus: "VERIFIED" };
  assert.deepEqual(resolveWordQuizContent(occurrence, verifiedLexeme), {
    english: "they will come to know",
    alternatives: ["they will come to know"],
    indonesian: "mereka mengetahui"
  });
});

test("explicitly edited general meanings still apply across occurrences", () => {
  const reviewed = { ...lexeme, englishPrimary: "reviewed meaning", englishManuallyCurated: true };
  assert.equal(resolveWordQuizContent(source, reviewed).english, "reviewed meaning");
});

test("Al-Hijr 15:32 uses the source tense and 15:33 keeps negation on the particle", () => {
  const shared = { ...lexeme, englishPrimary: "Will say", englishAlternatives: '["Will say"]' };
  const said = resolveWordQuizContent({ location: "15:32:1", arabic: "قَالَ", sourceEnglish: "He said" }, shared);
  assert.equal(said.english, "He said");
  assert.deepEqual(said.alternatives, ["He said"]);
  const akun = { location: "15:33:3", arabic: "أَكُن", sourceEnglish: "I am not" };
  assert.equal(resolveWordQuizContent(akun, shared).english, "I am");
  assert.equal(resolveWordBreakdownContent(akun, shared).english, "I am");
  assert.equal(resolveWordQuizContent({ location: "15:33:2", arabic: "لَمْ", sourceEnglish: "I am not" }, shared).english, "not");
  assert.equal(resolveWordQuizContent({ ...akun, curatedEnglish: "Edited meaning" }, shared).english, "Edited meaning");
  assert.equal(resolveWordQuizContent({ ...akun, arabic: "different" }, shared).english, "I am not");
});

test("occurrence overrides replace canonical meanings and stale alternatives", () => {
  const occurrence = { ...source, curatedEnglish: "the way", curatedIndonesian: "arah", curatedAlternatives: ["a route", 42] };
  assert.deepEqual(resolveWordQuizContent(occurrence, lexeme), { english: "the way", alternatives: ["the way", "a route"], indonesian: "arah" });
  assert.deepEqual(resolveWordBreakdownContent(occurrence, lexeme), { english: "the way", indonesian: "arah" });
  assert.deepEqual(resolveWordQuizContent({ curatedEnglish: "way" }, lexeme).alternatives, ["way"]);
  assert.deepEqual(resolveWordQuizContent({ curatedAlternatives: [] }, lexeme).alternatives, ["the path"]);
});

test("frozen English grading survives later edits and retains normalized matching", () => {
  const canonical = { ...lexeme };
  const content = resolveWordQuizContent({}, canonical);
  const question = { type: "CONTEXT", expected: content.english!, accepted: content.alternatives };
  canonical.englishPrimary = "river";
  canonical.englishAlternatives = '["stream"]';
  assert.equal(gradeFrozenWordAnswer(question, "PATH!"), true);
  assert.equal(gradeFrozenWordAnswer(question, "road"), true);
  assert.equal(gradeFrozenWordAnswer(question, "river"), false);
});

test("Arabic answer keys are frozen too, and unfrozen legacy plans fail closed", () => {
  assert.equal(gradeFrozenWordAnswer({ type: "ENGLISH_TO_ARABIC", expected: "كِتَابٌ", accepted: ["كِتَابٌ"] }, "كتاب"), true);
  assert.equal(gradeFrozenWordAnswer({ type: "ENGLISH_TO_ARABIC", expected: "كِتَابٌ", accepted: ["كِتَابٌ"] }, "قلم"), false);
  assert.throws(() => gradeFrozenWordAnswer({ type: "MATCH" }, "path"), /no frozen answer key/);
});
