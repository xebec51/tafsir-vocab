import morphologyData from "../../data/juz14/word-morphology.json";
import numberFormsData from "../../data/juz14/word-number-forms.json";
import quranMorphData from "../../data/juz14/quranmorph.json";

export type WordMorphology = {
  arabic: string;
  root: string | null;
  rootKey: string;
  lemma: string;
  tag: string;
  classification: string;
  arabicClassification: string;
  form: string | null;
  pattern: string | null;
  patternNote: string;
  grammar: string[];
};

const morphology = morphologyData as Record<string, WordMorphology>;
const byRoot = new Map<string, string[]>();
for (const [location, word] of Object.entries(morphology)) {
  if (!word.rootKey) continue;
  const entries = byRoot.get(word.rootKey) ?? [];
  entries.push(location);
  byRoot.set(word.rootKey, entries);
}

export function wordMorphology(location: string, arabic: string) {
  const word = morphology[location];
  return word?.arabic === arabic ? word : undefined;
}

export function relatedWordLocations(location: string, word: WordMorphology) {
  const candidates = (byRoot.get(word.rootKey) ?? []).filter((key) => key !== location && morphology[key].arabic !== word.arabic);
  // Prefer different lexical forms over other inflections of the very same lemma.
  const different = candidates.filter((key) => morphology[key].lemma !== word.lemma);
  const same = candidates.filter((key) => morphology[key].lemma === word.lemma);
  const seen = new Set<string>();
  return [...different, ...same].filter((key) => {
    const item = morphology[key];
    const signature = item.lemma === word.lemma ? item.arabic : item.lemma;
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  }).slice(0, 4);
}

export const specificWordExplanations: Record<string, { context: string; grammar: string; source: string }> = {
  "15:21:6": {
    context: "Khazāʾin means treasures or storehouses; the possessive suffix refers to each thing (shayʾ). The ayah places its reserves with Allah.",
    grammar: "خَزَائِن is the broken plural of خِزَانَة on فَعَائِل. The suffix ـهُ means ‘its’; the noun is nominative.",
    source: "https://corpus.quran.com/wordmorphology.jsp?location=(15:21:6)"
  },
  "15:22:12": {
    context: "Khāzinīn describes those who keep or store something. Here Allah supplies water, and the negated clause says humans are not its keepers or controllers.",
    grammar: "خَازِن is an active participle on فَاعِل. خَازِنِينَ is its sound masculine plural; بِـ reinforces the negation in مَا أَنْتُمْ لَهُ بِخَازِنِينَ and governs the genitive surface ending ـين.",
    source: "https://corpus.quran.com/wordmorphology.jsp?location=(15:22:12)"
  }
};

export type WordExplanationData = {
  location: string;
  english: string | null;
  arabic: string;
  verseKey: string;
  contextArabic: string | null;
  morphology: WordMorphology | null;
  numberForms: WordNumberForms | null;
  quranMorph: QuranMorphAnnotation | null;
  contextualMeaning: string;
  grammarNote: string | null;
  source: string;
  dictionaryUrl: string | null;
  related: Array<{ location: string; arabic: string; english: string | null; classification: string; pattern: string | null }>;
};


type NumberForm = { arabic: string; location?: string; source?: string; };
export type WordNumberForms = {
  number: "S" | "D" | "P" | null;
  singular: NumberForm[];
  dual: NumberForm[];
  plural: NumberForm[];
};

const numberForms = numberFormsData as Record<string, WordNumberForms>;

export type QuranMorphAnnotation = {
  lemma: string;
  lemmaId: string;
  pos: string;
  posCode: string;
  dictionaryVerified: boolean;
  singularVerified: boolean;
  number: "S" | "D" | "P" | null;
  singular: NumberForm[];
  dual: NumberForm[];
  plural: NumberForm[];
};

const quranMorph = quranMorphData as Record<string, QuranMorphAnnotation>;
export const qabasLemmaUrl = (id: string) => `https://sina.birzeit.edu/qabas/lemma/${encodeURIComponent(id)}`;

export function getQuranMorph(location: string, arabic: string): QuranMorphAnnotation | null {
  return wordMorphology(location, arabic) ? quranMorph[location] ?? null : null;
}

export function getWordNumberForms(location: string, arabic: string): WordNumberForms | null {
  const word = wordMorphology(location, arabic);
  if (!word || !["N", "ADJ"].includes(word.tag)) return null;
  const value = numberForms[location];
  const annotation = getQuranMorph(location, arabic);
  const number = annotation?.number ?? value?.number;
  if (!number && !annotation?.singularVerified && !annotation?.singular.length && !annotation?.dual.length && !annotation?.plural.length) return null;

  const dictionarySingular = nominalSingulars[location];
  const verifiedLemma = annotation?.singularVerified
    ? [{ arabic: annotation.lemma, source: qabasLemmaUrl(annotation.lemmaId) }]
    : [];
  return {
    number: number ?? null,
    singular: dictionarySingular && !value?.singular.length
      ? [dictionarySingular]
      : verifiedLemma.length ? verifiedLemma : annotation?.singular.length ? annotation.singular : value?.singular ?? [],
    dual: annotation?.dual.length ? annotation.dual : value?.dual ?? [],
    plural: annotation?.plural.length ? annotation.plural : value?.plural ?? []
  };
}
const pluralsSource = "https://github.com/forzagreen/ar-plurals";
const nominalSingulars: Record<string, NumberForm> = {
  "15:21:6": { arabic: "خِزَانَة", source: "https://en.wiktionary.org/wiki/خزانة" },
  "15:22:12": { arabic: "خَازِن", source: "https://corpus.quran.com/qurandictionary.jsp?q=xzn" },
  "15:16:5": { arabic: "بُرْج", source: pluralsSource },
  "15:40:2": { arabic: "عَبْد", source: pluralsSource },
  "15:42:2": { arabic: "عَبْد", source: pluralsSource },
  "15:45:5": { arabic: "عَيْن", source: pluralsSource },
  "15:47:9": { arabic: "سَرِير", source: pluralsSource },
  "15:49:2": { arabic: "عَبْد", source: pluralsSource },
  "16:2:10": { arabic: "عَبْد", source: pluralsSource },
  "16:8:3": { arabic: "حِمَار", source: pluralsSource },
  "16:35:29": { arabic: "رَسُول", source: pluralsSource },
  "16:80:10": { arabic: "جِلْد", source: pluralsSource },
  "16:112:15": { arabic: "نِعْمَة", source: pluralsSource },
  "16:121:2": { arabic: "نِعْمَة", source: pluralsSource }
};