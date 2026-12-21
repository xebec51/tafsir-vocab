import { normalizeArabic } from "@/lib/arabic";
import { normalizeWordEnglish, wordContextCorrection } from "@/lib/word-content";
import risk from "../../data/juz14/word-context-risk.json";

type QuizWord = {
  lexemeId: number; location: string; arabic: string; english: string;
  alternatives: string[]; contextArabic?: string | null;
  quizContext?: { required: boolean; explanation: string; family: string };
};

const risks = risk as Record<string, string[]>;
const explanations: Record<string, string> = {
  "verb-preposition": "Read the verb together with its following preposition and complement. The construction determines which meaning fits.",
  verb: "The verb's form, subject and surrounding particles determine its person, tense and meaning.",
  particle: "This particle or grammatical expression gets its function from the words around it.",
  grammar: "The attached pronoun or grammatical form affects who or what is meant.",
  polysemy: "This word has more than one possible gloss. The surrounding words determine the intended sense.",
  construction: "Read this noun with its governing preposition or neighbouring noun to understand the relationship."
};

export function getQuizContext(word: Pick<QuizWord, "location" | "arabic" | "english">) {
  const [reason, family, detail] = risks[word.location] ?? ["", "", ""];
  const correction = wordContextCorrection(word.location, word.arabic);
  const specific = correction && normalizeWordEnglish(correction.english) === normalizeWordEnglish(word.english) ? correction.explanation : "";
  return {
    required: Boolean(reason || correction),
    explanation: specific || detail || explanations[reason] || "",
    family
  };
}

export function quizContextFor(word: QuizWord) {
  return word.quizContext ?? getQuizContext(word);
}

/** Preserve source whitespace and signs, marking only the verified word position. */
export function verseWordParts(verse: string, location: string, arabic: string) {
  const parts = verse.split(/(\s+)/);
  const positions = parts.flatMap((part, index) => normalizeArabic(part) ? [index] : []);
  const position = Number(location.split(":")[2]);
  let target = positions[position - 1];
  if (target == null || normalizeArabic(parts[target]) !== normalizeArabic(arabic)) {
    const matches = positions.filter((index) => normalizeArabic(parts[index]) === normalizeArabic(arabic));
    target = matches.length === 1 ? matches[0] : -1;
  }
  return { parts, target };
}

const stop = new Set(["the", "a", "an", "to", "of", "in", "on", "for", "by", "with", "and", "or", "but", "so", "then", "he", "she", "they", "we", "you", "i", "it", "his", "her", "their", "our", "your", "is", "are", "was", "were", "will", "would", "has", "have", "had", "that", "as", "from", "them", "him", "me", "us"]);
const synonymGroups = [
  "know knowledge known knowing learn aware ascertain recognize realise realize",
  "bring brought come came coming arrival arrive fetch produce",
  "path way road route course straight",
  "mercy compassion merciful gracious grace",
  "say said speak spoke tell told utter declare proclaim announce",
  "truth true truthful right righteousness correct",
  "nation community people folk group tribe",
  "punishment torment chastisement penalty suffering",
  "give gave given grant bestowed bestow provide provided supply",
  "fear afraid dread awe fearful",
  "sign signs verse verses proof evidence",
  "leader model example exemplar parable similitude comparison",
  "create created creation make made fashion form",
  "believe belief faith believer faithful",
  "deny denied reject disbelieve disbelief",
  "lord master owner guardian protector",
  "doubt certainty certainly assuredly surely undoubtedly",
  "reminder remembrance message revelation scripture book",
  "clear plain manifest evident obvious apparent distinct",
  "good beautiful fair excellent gracious pleasing",
  "criminal sinners wrongdoers wicked evildoers guilty",
  "anger wrath rage displeasure",
  "help aid assist support assistance",
  "guide guidance guided direct lead",
  "forgive pardon overlook absolve forgiveness",
  "conceal hide hidden secret secretly",
  "reveal disclose expose manifest public publicly",
  "destroy perish ruin annihilate destruction",
  "raise resurrect revival revive rise",
  "life living alive live",
  "death dead die deceased",
  "command order decree injunction enjoin",
  "worship devotion religion obedience",
  "blessing favor favour bounty gift",
  "trust rely reliance dependence depend",
  "mock ridicule scoff deride derision",
  "refuge shelter protection protector",
  "voice sound cry shout",
  "home house dwelling abode residence",
  "sky skies heaven heavens",
  "earth land soil ground",
  "fire flame blaze",
  "water rain drink",
  "wealth riches property possessions",
  "food eat eating nourishment sustenance provision"
].map((group) => new Set(group.split(" ")));

function terms(value: string) {
  return normalizeWordEnglish(value).split(/[^a-z0-9]+/).filter((part) => part && !stop.has(part));
}

function meaningsOverlap(a: QuizWord, b: QuizWord) {
  const left = [a.english, ...a.alternatives];
  const right = [b.english, ...b.alternatives];
  if (left.some((x) => right.some((y) => normalizeWordEnglish(x) === normalizeWordEnglish(y)))) return true;
  const l = left.flatMap(terms), r = right.flatMap(terms);
  return l.some((x) => r.some((y) => x === y || (x.length >= 4 && y.length >= 4 && x.slice(0, 4) === y.slice(0, 4))))
    || synonymGroups.some((group) => l.some((x) => group.has(x)) && r.some((x) => group.has(x)));
}

export function safeWordDistractor(word: QuizWord, candidate: QuizWord) {
  if (word.lexemeId === candidate.lexemeId || normalizeArabic(word.arabic) === normalizeArabic(candidate.arabic)) return false;
  const family = quizContextFor(word).family;
  if (family && family === quizContextFor(candidate).family) return false;
  return !meaningsOverlap(word, candidate);
}

export function wordChoicePool(word: QuizWord, words: QuizWord[], direction: "en" | "ar") {
  const normalize = direction === "en" ? normalizeWordEnglish : normalizeArabic;
  const unique = new Map<string, string>();
  for (const candidate of words) {
    if (!safeWordDistractor(word, candidate)) continue;
    const value = direction === "en" ? candidate.english : candidate.arabic;
    if (value && !unique.has(normalize(value))) unique.set(normalize(value), value);
  }
  return [...unique.values()];
}

export function unambiguousMatchingBatches<T extends QuizWord>(words: T[], size: number) {
  const batches: T[][] = [];
  for (const word of words) {
    const batch = batches.find((items) => items.length < size && items.every((other) => safeWordDistractor(word, other)));
    if (batch) batch.push(word);
    else batches.push([word]);
  }
  return batches;
}
