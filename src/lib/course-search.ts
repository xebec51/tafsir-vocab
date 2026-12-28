import { normalizeArabic } from "./arabic";

export type SearchWord = {
  id: number; location: string; arabic: string; latin: string | null;
  english: string | null; indonesian: string | null; alternatives: string[];
  root: string | null; lesson: number | null; audioUrl: string | null;
};

export type SearchAyah = {
  key: string; unit: number; page: number; words: SearchWord[];
  english: string; indonesian: string;
};

function latin(text: string) {
  return text.normalize("NFKD").toLowerCase().replace(/\p{M}|['’ʿʾ]/gu, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

// Quranic spelling may write a long alif as a dagger alif or a separate hamza.
function arabicForms(text: string) {
  const plain = text.normalize("NFKC");
  return [...new Set([normalizeArabic(plain).replaceAll("ءا", "ا"), normalizeArabic(plain.replace(/ٰ/g, "ا")).replaceAll("ءا", "ا")])].filter(Boolean);
}

function transliteration(text: string) {
  return latin(text).replaceAll(" ", "").replace(/([aiu])\1/g, "$1");
}

// Used only when the exact spelling finds nothing: hamza seats, long alifs and
// ta marbuta differ between Quranic and everyday spelling (ٱلْحَيَوٰةِ, الحياة).
function looseArabic(text: string) {
  return normalizeArabic(text.normalize("NFKC").replace(/وٰ/g, "").replace(/[ءأإآؤئ]/g, ""))
    .replaceAll("ا", "").replaceAll("ة", "ه");
}

// Common Indonesian romanization: syukur, dzikir, rahmah.
function looseLatin(text: string) {
  return transliteration(text).replaceAll("sy", "sh").replaceAll("dz", "dh").replaceAll("ts", "th").replace(/ah$/, "a");
}

export function indexCourse(verses: SearchAyah[]) {
  return verses.map(ayah => ({
    ayah,
    arabic: arabicForms(ayah.words.map(word => word.arabic).join(" ")),
    loose: looseArabic(ayah.words.map(word => word.arabic).join(" ")),
    translations: [latin(ayah.english), latin(ayah.indonesian)],
    latin: transliteration(ayah.words.map(word => word.latin).join(" ")),
    words: ayah.words.map(word => ({
      word, arabic: arabicForms(word.arabic), loose: looseArabic(word.arabic), root: normalizeArabic(word.root ?? ""),
      latin: transliteration(word.latin ?? ""),
      meanings: [word.english, word.indonesian, ...word.alternatives].map(value => latin(value ?? ""))
    }))
  }));
}

function reference(query: string) {
  const q = query.toLowerCase().replace(/[٠-٩۰-۹]/g, d => String(d.charCodeAt(0) & 15))
    .replace(/^(?:q[su]?\.?\s*|surah?\s+|surat\s+)/, "")
    .replace(/^(?:al[- ]?)?hijr\b|^الحجر(?=\s*[:./]?\s*[0-9])/, "15")
    .replace(/^(?:(?:an|al)[- ]?)?nahl\b|^النحل(?=\s*[:./]?\s*[0-9])/, "16")
    .replace(/\s*(?:ayat|ayah)\s*/, " ").trim();
  const ref = q.match(/^(\d+)\s*[:./\s]\s*(\d+)$/);
  if (ref) return (a: SearchAyah) => a.key === Number(ref[1]) + ":" + Number(ref[2]);
  if (/^\d+$/.test(q)) {
    const value = Number(q);
    if (value >= 262 && value <= 281) return (a: SearchAyah) => a.page === value;
    if (/hijr|nahl/i.test(query) && (value === 15 || value === 16)) {
      return (a: SearchAyah) => a.key.startsWith(value + ":");
    }
    return (a: SearchAyah) => a.key.endsWith(":" + value);
  }
  return null;
}

function rank(value: string, query: string) {
  if (!query || !value.includes(query)) return 0;
  if (value === query) return 5;
  if ((" " + value + " ").includes(" " + query + " ")) return 4;
  return value.startsWith(query) ? 3 : 1;
}

export function findCourse(index: ReturnType<typeof indexCourse>, input: string, unit = 0) {
  const exact = search(index, input, unit, false);
  return exact.words.length || exact.ayahs.length ? exact : search(index, input, unit, true);
}

function search(index: ReturnType<typeof indexCourse>, input: string, unit: number, loose: boolean) {
  const query = input.trim();
  const ref = reference(query);
  const looseQuery = looseArabic(query);
  const ar = loose ? [looseQuery].filter(value => value.length > 1) : arabicForms(query);
  const text = latin(query);
  const roman = loose ? looseLatin(query) : transliteration(query);
  const words: { word: SearchWord; ayah: SearchAyah; score: number }[] = [];
  const ayahs: SearchAyah[] = [];
  for (const row of index) {
    const { ayah } = row;
    if (unit && ayah.unit !== unit) continue;
    if (ref && !ref(ayah)) continue;
    let found = !!ref;
    for (const item of row.words) {
      const score = ref || !query ? 1 : ar.length
        ? Math.max(...ar.flatMap(q => [item.root === q ? 4 : 0, ...(loose ? [item.loose] : item.arabic).map(value => rank(value, q))]))
        : Math.max(rank(item.latin, roman), ...item.meanings.map(value => rank(value, text)));
      if (!score) continue;
      words.push({ word: item.word, ayah, score });
      found = true;
    }
    if (found || (ar.length ? ar.some(q => (loose ? [row.loose] : row.arabic).some(value => value.includes(q))) :
      rank(row.latin, roman) || row.translations.some(value => rank(value, text)))) ayahs.push(ayah);
  }
  words.sort((a, b) => b.score - a.score);
  return { words, ayahs, preferAyahs: !!ref || (!words.length && !!ayahs.length) };
}
