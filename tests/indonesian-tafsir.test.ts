import test from "node:test";
import assert from "node:assert/strict";
import { isJuz14Ayah, parseJalalayn, parseMokhtasar, parseSaadi, parseVersion } from "../src/lib/indonesian-tafsir";

const block = (from_aya: number, to_aya: number, type: string, text: string) => ({ id: 1, sura: 15, from_aya, to_aya, type, text });

test("tafsir lookups are limited to Juz 14", () => {
  assert.ok(isJuz14Ayah(15, 1) && isJuz14Ayah(15, 99) && isJuz14Ayah(16, 128));
  for (const [surah, ayah] of [[15, 0], [15, 100], [16, 129], [17, 1], [15, 1.5], [15, NaN]]) assert.equal(isJuz14Ayah(surah, ayah), false);
});

test("Al-Mukhtasar text stays unmodified and must belong to the requested ayah", () => {
  const data = { result: { id: "1805", sura: "15", aya: "3", arabic_text: "x", translation: "Teks  asli.\n", footnotes: null } };
  assert.deepEqual(parseMokhtasar(data, 15, 3), [{ fromAyah: 3, toAyah: 3, text: "Teks  asli.\n" }]);
  assert.throws(() => parseMokhtasar(data, 15, 4));
});

test("Jalalayn must match the requested ayah and edition", () => {
  const data = (identifier: string, text = "(Teks) asli ") => ({ code: 200, data: { text, numberInSurah: 3, surah: { number: 15 }, edition: { identifier } } });
  assert.deepEqual(parseJalalayn(data("id.jalalayn"), 15, 3), [{ fromAyah: 3, toAyah: 3, text: "(Teks) asli " }]);
  assert.throws(() => parseJalalayn(data("quran-uthmani"), 15, 3));
  assert.throws(() => parseJalalayn(data("id.jalalayn"), 15, 4));
});

test("As-Sa'di keeps commentary covering the ayah, including shared ranges", () => {
  const data = { result: [block(6, 9, "المقطع", "Terjemahan"), block(7, 8, "تفسير آية", "Tafsir 7-8"), block(9, 9, "تفسير آية", "Tafsir 9")] };
  assert.deepEqual(parseSaadi(data, 15, 8), [{ fromAyah: 7, toAyah: 8, text: "Tafsir 7-8" }]);
  assert.deepEqual(parseSaadi({ result: [block(40, 40, "تفسير آية", "")] }, 15, 40), []);
});

test("source versions are read from single and list responses", () => {
  assert.equal(parseVersion({ key: "indonesian_mokhtasar", version: "1.0.0" }, "indonesian_mokhtasar"), "1.0.0");
  assert.equal(parseVersion({ tafsirs: [{ key: "indonesian_saadi", version: "1.0.0" }] }, "indonesian_saadi"), "1.0.0");
  assert.equal(parseVersion({}, "indonesian_saadi"), null);
});
