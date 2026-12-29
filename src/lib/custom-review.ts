import { JUZ_14 } from "./juz14";

/** One vocabulary occurrence. Kept as a tuple because the whole juz is sent to the picker. */
export type ReviewEntry = [occurrenceId: number, lexemeId: number, unit: number, lesson: number, surah: number, ayah: number, flags: number];

export const STUDIED = 1;
export const WEAK = 2;
export const DUE = 4;
export const SAVED = 8;

export const SURAHS = [{ number: 15, name: "Al-Hijr", ayahs: 99 }, { number: 16, name: "An-Nahl", ayahs: 128 }] as const;
export const REVIEW_COUNTS = [10, 20, 50] as const;

export type WordFilter = "all" | "studied" | "new" | "due" | "weak" | "saved";
export type ReviewSelection = {
  by: "pages" | "lessons" | "ayahs";
  /** Unit numbers. */
  units: number[];
  /** Unit and lesson, such as "3.2". */
  lessons: string[];
  range: { surah: number; from: number; to: number };
  words: WordFilter;
  /** 0 means every matching word. */
  count: number;
  /** 0 keeps Mushaf order. Any other number is a shuffle that stays the same when the page reloads. */
  seed: number;
};

export const defaultSelection: ReviewSelection = {
  by: "pages", units: [], lessons: [], range: { surah: 15, from: 1, to: 15 }, words: "all", count: 20, seed: 0
};

const FILTERS: Record<WordFilter, (flags: number) => boolean> = {
  all: () => true,
  studied: (flags) => Boolean(flags & STUDIED),
  new: (flags) => !(flags & STUDIED),
  due: (flags) => Boolean(flags & DUE),
  weak: (flags) => Boolean(flags & WEAK),
  saved: (flags) => Boolean(flags & SAVED)
};

const pageOf = (unit: number) => unit + JUZ_14.firstMushafPage - 1;
const unitOf = (page: string) => Number(page) - JUZ_14.firstMushafPage + 1;
const validUnit = (unit: number) => Number.isInteger(unit) && unit >= 1 && unit <= JUZ_14.totalUnits;

export function hasMaterial(selection: ReviewSelection) {
  return selection.by === "pages" ? selection.units.length > 0 : selection.by === "lessons" ? selection.lessons.length > 0 : true;
}

/** Every word in the chosen pages, lessons or ayahs, once each, in Mushaf order. */
export function materialEntries(entries: ReviewEntry[], selection: ReviewSelection) {
  const units = new Set(selection.units);
  const lessons = new Set(selection.lessons);
  const { surah, from, to } = selection.range;
  const seen = new Set<number>();
  return entries.filter(([, lexemeId, unit, lesson, entrySurah, ayah]) => {
    // Lesson 0 marks a later occurrence of a word that its page already teaches.
    const included = selection.by === "ayahs" ? entrySurah === surah && ayah >= from && ayah <= to
      : lesson > 0 && (selection.by === "pages" ? units.has(unit) : lessons.has(`${unit}.${lesson}`));
    if (!included || seen.has(lexemeId)) return false;
    seen.add(lexemeId);
    return true;
  });
}

function shuffleKey(id: number, seed: number) {
  let value = Math.imul(id ^ seed, 0x9e3779b1);
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b);
  return (value ^ (value >>> 13)) >>> 0;
}

export function filterCount(material: ReviewEntry[], words: WordFilter) {
  return material.filter((entry) => FILTERS[words](entry[6])).length;
}

export function selectEntries(entries: ReviewEntry[], selection: ReviewSelection) {
  const matching = materialEntries(entries, selection).filter((entry) => FILTERS[selection.words](entry[6]));
  if (selection.seed) matching.sort((a, b) => shuffleKey(a[1], selection.seed) - shuffleKey(b[1], selection.seed));
  return selection.count ? matching.slice(0, selection.count) : matching;
}

export function selectionQuery(selection: ReviewSelection) {
  const query = new URLSearchParams({ scope: "custom" });
  if (selection.by === "pages") query.set("pages", [...selection.units].sort((a, b) => a - b).map(pageOf).join(","));
  else if (selection.by === "lessons") query.set("lessons", sortLessons(selection.lessons).map((key) => {
    const [unit, lesson] = key.split(".");
    return `${pageOf(Number(unit))}.${lesson}`;
  }).join(","));
  else query.set("ayahs", `${selection.range.surah}:${selection.range.from}-${selection.range.to}`);
  if (selection.words !== "all") query.set("words", selection.words);
  if (selection.count) query.set("count", String(selection.count));
  if (selection.seed) query.set("mix", String(selection.seed));
  return query.toString().replace(/%2C/g, ",").replace(/%3A/g, ":");
}

export type CustomReviewParams = { pages?: string; lessons?: string; ayahs?: string; words?: string; count?: string; mix?: string };

/** Returns null when the address names no usable material. */
export function parseSelection(params: CustomReviewParams): ReviewSelection | null {
  const count = Number(params.count);
  const seed = Number(params.mix);
  const selection: ReviewSelection = {
    ...defaultSelection,
    words: params.words && Object.hasOwn(FILTERS, params.words) ? params.words as WordFilter : "all",
    count: Number.isInteger(count) && count > 0 ? count : 0,
    seed: Number.isInteger(seed) && seed > 0 ? seed : 0
  };
  const list = (value: unknown) => typeof value === "string" ? value.split(",") : [];
  const units = [...new Set(list(params.pages).map(unitOf).filter(validUnit))];
  if (units.length) return { ...selection, by: "pages", units };
  const lessons = [...new Set(list(params.lessons).flatMap((item) => {
    const match = /^(\d+)\.([1-9]\d?)$/.exec(item);
    return match && validUnit(unitOf(match[1])) ? [`${unitOf(match[1])}.${match[2]}`] : [];
  }))];
  if (lessons.length) return { ...selection, by: "lessons", lessons };
  const range = /^(15|16):(\d{1,3})-(\d{1,3})$/.exec(typeof params.ayahs === "string" ? params.ayahs : "");
  if (range) return { ...selection, by: "ayahs", range: clampRange(Number(range[1]), Number(range[2]), Number(range[3])) };
  return null;
}

export function clampRange(surah: number, from: number, to: number) {
  const last = SURAHS.find((item) => item.number === surah)?.ayahs ?? SURAHS[0].ayahs;
  const clamp = (value: number) => Math.min(last, Math.max(1, Math.trunc(value) || 1));
  const [start, end] = [clamp(from), clamp(to)].sort((a, b) => a - b);
  return { surah, from: start, to: end };
}

export function sortLessons(lessons: string[]) {
  return [...lessons].sort((a, b) => {
    const [left, right] = [a.split(".").map(Number), b.split(".").map(Number)];
    return left[0] - right[0] || left[1] - right[1];
  });
}

/** Joins runs of numbers, such as "262–264, 270". */
export function numberRuns(values: number[]) {
  const runs: Array<[number, number]> = [];
  for (const value of [...values].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && value === last[1] + 1) last[1] = value;
    else runs.push([value, value]);
  }
  return runs.map(([start, end]) => start === end ? `${start}` : `${start}–${end}`).join(", ");
}

export function describeMaterial(selection: ReviewSelection) {
  if (selection.by === "ayahs") {
    const { surah, from, to } = selection.range;
    return `${SURAHS.find((item) => item.number === surah)?.name} ${surah}:${from === to ? from : `${from}–${to}`}`;
  }
  if (selection.by === "pages") return `Page${selection.units.length === 1 ? "" : "s"} ${numberRuns(selection.units.map(pageOf))}`;
  const byUnit = new Map<number, number[]>();
  for (const key of sortLessons(selection.lessons)) {
    const [unit, lesson] = key.split(".").map(Number);
    byUnit.set(unit, [...(byUnit.get(unit) ?? []), lesson]);
  }
  return [...byUnit].map(([unit, items]) => `Page ${pageOf(unit)}, lesson${items.length === 1 ? "" : "s"} ${numberRuns(items)}`).join(" · ");
}
