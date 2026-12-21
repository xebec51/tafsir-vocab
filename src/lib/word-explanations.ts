import morphologyData from "../../data/juz14/word-morphology.json";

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
  contextualMeaning: string;
  grammarNote: string | null;
  source: string;
  dictionaryUrl: string | null;
  related: Array<{ location: string; arabic: string; english: string | null; classification: string; pattern: string | null }>;
};
