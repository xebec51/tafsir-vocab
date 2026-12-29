import Link from "next/link";
import { ListChecks } from "lucide-react";
import ReviewOptions from "@/components/ReviewOptions";
import ReviewPicker from "@/components/ReviewPicker";
import RoundPractice from "@/components/RoundPractice";
import { getCourseDistractorWords } from "@/lib/course";
import { describeMaterial, parseSelection, selectEntries, selectionQuery, type CustomReviewParams } from "@/lib/custom-review";
import { getEntryWords, getReviewEntries } from "@/lib/custom-review-data";
import { wordChoicePool } from "@/lib/contextual-quiz";
import { getLearnerId } from "@/lib/session";

const FILTER_LABELS = { all: "", studied: "studied ", new: "not yet studied ", due: "due ", weak: "weak ", saved: "bookmarked " };

export default async function CustomReview({ edit, view, ...params }: CustomReviewParams & { edit?: string; view?: string }) {
  const learnerId = await getLearnerId();
  const selection = parseSelection(params);
  const entries = await getReviewEntries(learnerId);

  if (!selection || edit) return <>
    <section className="page-heading"><span className="page-heading-icon"><ListChecks size={23} /></span><div><div className="kicker">Your own review</div><h1>Choose what to review</h1><p>Pick pages, lessons or ayahs, then practise with a quiz or flashcards.</p></div></section>
    <ReviewPicker entries={entries} initial={selection} />
  </>;

  const words = await getEntryWords(selectEntries(entries, selection), learnerId);
  const query = selectionQuery(selection);
  const cards = view === "cards";
  const distractors = !cards && words.some((word) => wordChoicePool(word, words, "en").length < 3) ? await getCourseDistractorWords(learnerId, 40) : [];
  const editHref = `/review?${query}&edit=1`;
  return <>
    <section className="custom-heading"><div><h1>{describeMaterial(selection)}</h1><p>{words.length} {FILTER_LABELS[selection.words]}{words.length === 1 ? "word" : "words"}, {selection.seed ? "shuffled" : "in Mushaf order"}</p></div><Link className="button button-secondary" href={editHref} prefetch={false}>Change</Link></section>
    {words.length ? <ReviewOptions words={words} cards={cards} href={`/review?${query}`}>
      <RoundPractice key={query} words={words} distractors={distractors} weak={selection.words === "weak"} />
    </ReviewOptions> : <div className="empty-state"><h2>No words match this choice.</h2><p>They may already be reviewed. Change the filter or add more material.</p><div className="toolbar centered"><Link className="button button-primary" href={editHref} prefetch={false}>Change selection</Link></div></div>}
  </>;
}
