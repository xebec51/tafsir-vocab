import test from "node:test";
import assert from "node:assert/strict";
import {
  clampRange, defaultSelection, describeMaterial, DUE, filterCount, materialEntries, parseSelection, SAVED, selectEntries, selectionQuery, STUDIED, WEAK,
  type ReviewEntry, type ReviewSelection
} from "../src/lib/custom-review";

// Word 1 appears twice on page 262 and again on page 263.
const entries: ReviewEntry[] = [
  [10, 1, 1, 1, 15, 1, STUDIED | DUE],
  [11, 2, 1, 1, 15, 2, STUDIED | WEAK],
  [12, 3, 1, 2, 15, 3, 0],
  [13, 1, 1, 0, 15, 5, STUDIED | DUE],
  [20, 1, 2, 1, 15, 16, STUDIED | DUE],
  [21, 4, 2, 1, 15, 17, SAVED]
];
const pick = (changes: Partial<ReviewSelection>): ReviewSelection => ({ ...defaultSelection, count: 0, ...changes });
const ids = (items: ReviewEntry[]) => items.map(([id]) => id);

test("custom review combines pages, lessons or ayahs and keeps each word once", () => {
  assert.deepEqual(ids(selectEntries(entries, pick({ units: [1, 2] }))), [10, 11, 12, 21]);
  assert.deepEqual(ids(selectEntries(entries, pick({ units: [2] }))), [20, 21]);
  assert.deepEqual(ids(selectEntries(entries, pick({ by: "lessons", lessons: ["1.2", "2.1"] }))), [12, 20, 21]);
  // A later occurrence still belongs to its own ayah.
  assert.deepEqual(ids(selectEntries(entries, pick({ by: "ayahs", range: { surah: 15, from: 3, to: 5 } }))), [12, 13]);
  assert.deepEqual(selectEntries(entries, pick({ units: [] })), []);
});

test("custom review filters by word state, limits and shuffles the same way each time", () => {
  const material = materialEntries(entries, pick({ units: [1, 2] }));
  assert.deepEqual((["all", "studied", "new", "due", "weak", "saved"] as const).map((words) => filterCount(material, words)), [4, 2, 2, 1, 1, 1]);
  assert.deepEqual(ids(selectEntries(entries, pick({ units: [1, 2], count: 2 }))), [10, 11]);
  const many = Array.from({ length: 60 }, (_, index): ReviewEntry => [index + 1, index + 1, 1, 1, 15, 1, 0]);
  const shuffled = ids(selectEntries(many, pick({ units: [1], seed: 7 })));
  assert.deepEqual(shuffled, ids(selectEntries(many, pick({ units: [1], seed: 7 }))));
  assert.notDeepEqual(shuffled, ids(many));
  assert.notDeepEqual(shuffled, ids(selectEntries(many, pick({ units: [1], seed: 8 }))));
  assert.deepEqual([...shuffled].sort((a, b) => a - b), ids(many));
});

test("a custom review address round-trips and ignores invalid values", () => {
  for (const selection of [
    pick({ units: [1, 20], words: "weak", count: 20, seed: 42 }),
    pick({ by: "lessons", lessons: ["1.2", "3.10"] }),
    pick({ by: "ayahs", range: { surah: 16, from: 90, to: 128 }, words: "saved" })
  ]) assert.deepEqual(parseSelection(Object.fromEntries(new URLSearchParams(selectionQuery(selection)))), selection);
  assert.equal(selectionQuery(pick({ units: [1, 3] })), "scope=custom&pages=262,264");
  assert.equal(parseSelection({}), null);
  assert.equal(parseSelection({ pages: "1,999,abc", lessons: "262.0,5.1", ayahs: "17:1-5" }), null);
  assert.equal(parseSelection({ pages: "262", words: "constructor", count: "-4" })?.words, "all");
  assert.deepEqual(clampRange(15, 120, 0), { surah: 15, from: 1, to: 99 });
});

test("the chosen material is described in words", () => {
  assert.equal(describeMaterial(pick({ units: [3, 1, 2, 9] })), "Pages 262–264, 270");
  assert.equal(describeMaterial(pick({ by: "lessons", lessons: ["2.1", "1.10", "1.9"] })), "Page 262, lessons 9–10 · Page 263, lesson 1");
  assert.equal(describeMaterial(pick({ by: "ayahs", range: { surah: 16, from: 5, to: 5 } })), "An-Nahl 16:5");
});
