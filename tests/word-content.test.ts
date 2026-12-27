import test from "node:test";
import assert from "node:assert/strict";
import { gradeFrozenWordAnswer, resolveWordBreakdownContent, resolveWordQuizContent } from "../src/lib/word-content";
import { getQuizContext, safeWordDistractor, unambiguousMatchingBatches, verseWordParts, wordChoicePool } from "../src/lib/contextual-quiz";
import risk from "../data/juz14/word-context-risk.json";
import morphology from "../data/juz14/word-morphology.json";
import morphologyCorrections from "../data/juz14/word-morphology-corrections.json";
import { getQuranMorph, getWordNumberForms, wordMorphology, relatedWordLocations, specificWordExplanations } from "../src/lib/word-explanations";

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

test("Al-Hijr 15:7 grades contextual bring and accepted equivalents, not bare come", () => {
  const occurrence = { location: "15:7:3", arabic: "تَأْتِينَا", sourceEnglish: "you bring to us" };
  const content = resolveWordQuizContent(occurrence, lexeme);
  assert.equal(content.english, "you bring us");
  const q = { type: "SRS_REVIEW", expected: content.english!, accepted: content.alternatives };
  assert.equal(gradeFrozenWordAnswer(q, "You bring us the angels"), true);
  assert.equal(gradeFrozenWordAnswer(q, "you bring to us"), true);
  assert.equal(gradeFrozenWordAnswer(q, "you come to us"), false);
  assert.match(getQuizContext({ ...occurrence, english: content.english! }).explanation, /construction/);
});

test("future knowledge in 15:3 is contextual; related answer choices cannot be distractors", () => {
  const word = { lexemeId: 1, location: "15:3:7", arabic: "يَعْلَمُونَ", english: "they will know", alternatives: ["they will come to know"] };
  const known = { lexemeId: 2, location: "15:4:8", arabic: "مَّعْلُومٌۭ", english: "known", alternatives: [] };
  const other = { lexemeId: 3, location: "15:4:1", arabic: "وَمَا", english: "and not", alternatives: [] };
  assert.equal(getQuizContext(word).required, true);
  assert.match(getQuizContext(word).explanation, /future/);
  assert.equal(gradeFrozenWordAnswer({ type: "SRS_REVIEW", expected: word.english, accepted: word.alternatives }, "they will come to know"), true);
  assert.equal(safeWordDistractor(word, known), false);
  assert.deepEqual(wordChoicePool(word, [known, other], "en"), ["and not"]);
  assert.equal(unambiguousMatchingBatches([word, known, other], 6).length, 2);
});

test("verse highlighting uses the correct occurrence, preserving whitespace and pause marks", () => {
  const verse = "قَالَ ۚ قَالَ رَبُّكَ";
  const { parts, target } = verseWordParts(verse, "15:28:2", "قَالَ");
  assert.equal(parts.join(""), verse);
  assert.equal(parts[target], "قَالَ");
  assert.equal(parts.slice(0, target).join(""), "قَالَ ۚ ");
  assert.equal(verseWordParts(verse, "15:28:3", "غَيْرُ").target, -1);
});

test("the risk audit covers every Juz 14 occurrence and retains compact prompts", () => {
  assert.equal(Object.keys(risk).length, 2499);
  assert.ok(Object.values(risk).some(([reason]) => reason === ""));
  assert.ok(Object.values(risk).some(([reason]) => reason === "verb-preposition"));
});

test("Word Explanation covers the complete occurrence index and checks source Arabic", () => {
  assert.deepEqual(Object.keys(morphology).sort(), Object.keys(risk).sort());
  assert.equal(Object.values(morphology).filter((word) => word.root).length, 1594);
  for (const [location, word] of Object.entries(morphology)) {
    assert.ok(wordMorphology(location, word.arabic));
    assert.equal(wordMorphology(location, word.arabic + "x"), undefined);
  }
});

test("storehouses and keepers have the same root but different morphology", () => {
  const treasures = wordMorphology("15:21:6", morphology["15:21:6"].arabic)!;
  const keepers = wordMorphology("15:22:12", morphology["15:22:12"].arabic)!;
  assert.equal(treasures.root, "خ ز ن");
  assert.equal(keepers.root, treasures.root);
  assert.equal(treasures.pattern, "فَعَائِل");
  assert.match(treasures.classification, /broken plural/);
  assert.equal(keepers.pattern, "فَاعِل");
  assert.match(keepers.classification, /Active participle.*sound masculine plural/);
  assert.ok(relatedWordLocations("15:21:6", treasures).includes("15:22:12"));
  assert.ok(relatedWordLocations("15:22:12", keepers).includes("15:21:6"));
  assert.match(specificWordExplanations["15:22:12"].grammar, /negation/);
});

test("unannotated particles do not acquire speculative roots or patterns", () => {
  const word = Object.values(morphology).find((item) => !item.rootKey && item.tag === "P")!;
  assert.equal(word.root, null);
  assert.equal(word.pattern, null);
  assert.deepEqual(relatedWordLocations("unknown", word), []);
});

test("nominal forms distinguish attested Quranic examples and dictionary singulars", () => {
  const treasures = getWordNumberForms("15:21:6", morphology["15:21:6"].arabic)!;
  const keepers = getWordNumberForms("15:22:12", morphology["15:22:12"].arabic)!;
  assert.equal(treasures.number, "P");
  assert.equal(treasures.singular[0].arabic, "خِزَانَة");
  assert.equal(keepers.singular[0].arabic, "خَازِن");
  assert.ok(treasures.plural[0].location);
  const hearts = getWordNumberForms("15:12:4", morphology["15:12:4"].arabic)!;
  assert.ok(hearts.singular.length && hearts.dual.length && hearts.plural.length);
  assert.equal(getWordNumberForms("15:21:6", "invalid"), null);
});

test("QuranMorph supplies occurrence-aligned dictionary lemmas and separates same-root words", () => {
  const treasure = getQuranMorph("15:21:6", morphology["15:21:6"].arabic)!;
  const keeper = getQuranMorph("15:22:12", morphology["15:22:12"].arabic)!;
  assert.equal(treasure.lemmaId, "2021817700");
  assert.equal(keeper.lemmaId, "2021817500");
  assert.equal(treasure.posCode, "NOUN");
  assert.equal(treasure.singularVerified, true);
  assert.equal(keeper.singularVerified, true);
  assert.ok(keeper.plural.some(form => form.location === "39:71:14"));
  assert.equal(getQuranMorph("15:36:2", morphology["15:36:2"].arabic), null);
  assert.equal(getQuranMorph("15:21:6", "invalid"), null);
  assert.equal(Object.entries(morphology).filter(([location, word]) => getQuranMorph(location, word.arabic)).length, 2496);
  assert.equal(getQuranMorph("15:1:1", morphology["15:1:1"].arabic)?.dictionaryVerified, false);
});

test("Qabas-verified singular headword fills previously missing nominal forms", () => {
  const angels = getWordNumberForms("15:7:4", morphology["15:7:4"].arabic)!;
  assert.equal(angels.number, "P");
  assert.equal(angels.singular[0].arabic, "مَلَكٌ");
  assert.equal(angels.singular[0].source, "https://sina.birzeit.edu/qabas/lemma/202002750");
  assert.ok(angels.dual.some(form => form.location === "2:102:20"));
  assert.ok(angels.plural.length);
});

test("checked grammar corrections are applied to the learner morphology", () => {
  const words = morphology as Record<string, Record<string, unknown>>;
  for (const [location, correction] of Object.entries(morphologyCorrections)) {
    for (const [field, value] of Object.entries(correction)) assert.deepEqual(words[location][field], value, location);
  }
  assert.ok(morphology["15:3:2"].grammar.includes("jussive (مجزوم)"));
  assert.equal(morphology["15:7:2"].classification, "Exhortation particle");
});
