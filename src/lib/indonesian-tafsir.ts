import { z } from "zod";

const QURANENC_API = "https://quranenc.com/api/v1";
const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";
// Republishing requires following the newest source version, so refresh daily.
const REVALIDATE_SECONDS = 60 * 60 * 24;
const AYAH_TAFSIR = "تفسير آية";
const AYAH_COUNTS: Record<number, number> = { 15: 99, 16: 128 };

export type TafsirKey = "indonesian_mokhtasar" | "id.jalalayn" | "indonesian_saadi";
export type TafsirEntry = {
  key: TafsirKey;
  title: string;
  author: string | null;
  sourceName: string;
  version: string | null;
  sourceUrl: string;
  /** Unmodified source text. Empty when the source has none; null when it could not be loaded. */
  passages: Array<{ fromAyah: number; toAyah: number; text: string }> | null;
};
export type IndonesianTafsir = { verseKey: string; entries: TafsirEntry[] };

const MokhtasarResponse = z.object({ result: z.object({ sura: z.coerce.number(), aya: z.coerce.number(), translation: z.string().nullable() }) });
const JalalaynResponse = z.object({ data: z.object({ text: z.string().nullable(), numberInSurah: z.number(), surah: z.object({ number: z.number() }), edition: z.object({ identifier: z.string() }) }) });
const SaadiResponse = z.object({ result: z.array(z.object({ sura: z.coerce.number(), from_aya: z.coerce.number(), to_aya: z.coerce.number(), type: z.string(), text: z.string().nullable() })) });
const VersionedItem = z.object({ key: z.string(), version: z.string() });

export function isJuz14Ayah(surah: number, ayah: number) {
  return Number.isInteger(ayah) && ayah >= 1 && ayah <= (AYAH_COUNTS[surah] ?? 0);
}

export function parseMokhtasar(data: unknown, surah: number, ayah: number) {
  const { result } = MokhtasarResponse.parse(data);
  if (result.sura !== surah || result.aya !== ayah) throw new Error("Tafsir response is for another ayah.");
  return result.translation?.trim() ? [{ fromAyah: ayah, toAyah: ayah, text: result.translation }] : [];
}

/** The API can answer with a default edition, so the edition is checked too. */
export function parseJalalayn(data: unknown, surah: number, ayah: number) {
  const result = JalalaynResponse.parse(data).data;
  if (result.edition.identifier !== "id.jalalayn" || result.surah.number !== surah || result.numberInSurah !== ayah) throw new Error("Tafsir response is for another ayah or edition.");
  return result.text?.trim() ? [{ fromAyah: ayah, toAyah: ayah, text: result.text }] : [];
}

/** Skips quoted passages and introductions; keeps commentary covering this ayah. */
export function parseSaadi(data: unknown, surah: number, ayah: number) {
  return SaadiResponse.parse(data).result
    .filter((block) => block.type === AYAH_TAFSIR && block.sura === surah && block.from_aya <= ayah && block.to_aya >= ayah && block.text?.trim())
    .map((block) => ({ fromAyah: block.from_aya, toAyah: block.to_aya, text: block.text! }));
}

export function parseVersion(data: unknown, key: TafsirKey) {
  const items = data && typeof data === "object" ? [data, ...Object.values(data).flat()] : [];
  for (const item of items) {
    const parsed = VersionedItem.safeParse(item);
    if (parsed.success && parsed.data.key === key) return parsed.data.version;
  }
  return null;
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { next: { revalidate: REVALIDATE_SECONDS }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Tafsir request failed: ${response.status}`);
  return response.json();
}

async function loadQuranEnc(key: TafsirKey, title: string, versionPath: string, passages: Promise<TafsirEntry["passages"]>, surah: number, ayah: number): Promise<TafsirEntry> {
  const [text, version] = await Promise.all([
    passages.catch(() => null),
    getJson(`${QURANENC_API}${versionPath}`).then((data) => parseVersion(data, key)).catch(() => null)
  ]);
  return { key, title, author: null, version, sourceName: "QuranEnc.com", sourceUrl: `https://quranenc.com/id/browse/${key}/${surah}/${ayah}`, passages: text };
}

async function loadJalalayn(surah: number, ayah: number): Promise<TafsirEntry> {
  const passages = await getJson(`${ALQURAN_CLOUD_API}/ayah/${surah}:${ayah}/id.jalalayn`)
    .then((data) => parseJalalayn(data, surah, ayah)).catch(() => null);
  return { key: "id.jalalayn", title: "Tafsir Jalalayn", author: "Jalaluddin al-Mahalli dan Jalaluddin as-Suyuthi", version: null, sourceName: "Tanzil.net, melalui Al Quran Cloud", sourceUrl: "https://tanzil.net/trans/", passages };
}

export async function getIndonesianTafsir(surah: number, ayah: number): Promise<IndonesianTafsir> {
  const entries = await Promise.all([
    loadQuranEnc("indonesian_mokhtasar", "Al-Mukhtaṣar fī Tafsīr Al-Qur`ān Al-Karīm", "/translations/updates?key=indonesian_mokhtasar",
      getJson(`${QURANENC_API}/translation/aya/indonesian_mokhtasar/${surah}/${ayah}`).then((data) => parseMokhtasar(data, surah, ayah)), surah, ayah),
    loadJalalayn(surah, ayah),
    loadQuranEnc("indonesian_saadi", "Tafsir As-Sa'di", "/tafsirs/list/id",
      getJson(`${QURANENC_API}/tafsir/aya/indonesian_saadi/${surah}/${ayah}`).then((data) => parseSaadi(data, surah, ayah)), surah, ayah)
  ]);
  return { verseKey: `${surah}:${ayah}`, entries };
}
