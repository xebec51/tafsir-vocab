import test from "node:test";
import assert from "node:assert/strict";
import { gradeFrozenWordAnswer, resolveWordBreakdownContent, resolveWordQuizContent } from "../src/lib/word-content";

const lexeme = { englishPrimary: "the path", englishAlternatives: '["a road"]', indonesian: "jalan" };
const source = { sourceEnglish: "original path", sourceIndonesian: "sumber" };

test("quiz uses canonical meanings while breakdown preserves original source", () => {
  assert.deepEqual(resolveWordQuizContent(source, lexeme), { english: "the path", alternatives: ["the path", "a road"], indonesian: "jalan" });
  assert.deepEqual(resolveWordBreakdownContent(source, lexeme), { english: "original path", indonesian: "sumber" });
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
