import Link from "next/link";
import { RotateCcw } from "lucide-react";
import CustomReview from "@/components/CustomReview";
import WeakWords from "@/components/WeakWords";
import SavedWords from "@/components/SavedWords";
import ReviewOptions from "@/components/ReviewOptions";
import ReviewSession from "@/components/ReviewSession";
import { countLearnedWords, getCourseDistractorWords, getLearnedWords, getReviewWords, getWeakReviewWords } from "@/lib/course";
import type { CustomReviewParams } from "@/lib/custom-review";
import { allReviewSessionPlan } from "@/lib/review-plan";
import { getLearnerId } from "@/lib/session";
import { wordChoicePool } from "@/lib/contextual-quiz";

export const dynamic = "force-dynamic";

export const metadata = { title: "Review" };

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ scope?: string; session?: string; page?: string; round?: string; view?: string; edit?: string } & CustomReviewParams> }) {
  const params = await searchParams;
  const tabs = [
    ["due", "Due now", "/review"],
    ["weak-list", "Weak", "/review?scope=weak-list"],
    ["saved", "Bookmarks", "/review?scope=saved"],
    ["all", "Learned", "/review?scope=all"],
    ["custom", "Choose", "/review?scope=custom"]
  ];
  const current = params.scope === "weak" ? "weak-list" : params.scope ?? "due";
  return <main className="shell narrow-shell">
    <nav className="review-tabs" aria-label="Review mode">
      {tabs.map(([key, label, href]) => <Link key={key} href={href} prefetch={false}
        aria-current={current === key ? "page" : undefined} className={current === key ? "active" : ""}>{label}</Link>)}
    </nav>
    {current === "custom" ? <CustomReview {...params} />
      : current === "saved" ? <SavedWords cards={params.view === "cards"} page={Number(params.page)} round={Number(params.round)} />
      : params.scope === "weak-list" ? <><h1>Weak words</h1><WeakWords /></>
      : <ReviewPractice {...params} />}
  </main>;
}

async function ReviewPractice({ scope, session, view }: { scope?: string; session?: string; view?: string }) {
  const mode = scope === "all" ? "all" : scope === "weak" ? "weak" : "due";
  const cards = view === "cards";
  const learnerId = await getLearnerId();
  const learnedCount = mode === "all" ? await countLearnedWords(learnerId) : 0;
  const sessionPlan = mode === "all" ? allReviewSessionPlan(learnedCount) : [];
  const requestedSession = Number(session ?? "1");
  const activeSession = sessionPlan[Math.min(Math.max(0, Number.isInteger(requestedSession) ? requestedSession - 1 : 0), Math.max(0, sessionPlan.length - 1))];
  // Self-ratings never advance the due queue, so make every pending word reachable.
  const words = mode === "all"
    ? await getLearnedWords(learnerId, activeSession ? { skip: activeSession.offset, take: activeSession.size } : undefined)
    : mode === "weak"
      ? await getWeakReviewWords(learnerId, cards ? null : 30)
      : await getReviewWords(learnerId, cards ? null : 24);
  const distractors = !cards && words.some((word) => wordChoicePool(word, words, "en").length < 3) ? await getCourseDistractorWords(learnerId, 40) : [];

  const href = "/review?scope=" + mode + (activeSession ? "&session=" + activeSession.number : "");
  const nextSessionHref = activeSession && activeSession.number < sessionPlan.length ? `/review?scope=all&session=${activeSession.number + 1}` : undefined;

  return <>
    <section className="page-heading"><span className="page-heading-icon"><RotateCcw size={23} /></span><div><div className="kicker">{mode === "weak" ? "Targeted remediation" : mode === "all" ? "Complete recall" : "Spaced repetition"}</div><h1>{mode === "weak" ? "Strengthen weak words" : mode === "all" ? "Review all learned words" : "Review due words"}</h1><p>{cards && words.length ? `${words.length} ${words.length === 1 ? "card" : "cards"} in this set. Switch to Quiz to record recall and update your review schedule.` : mode === "weak" ? "Each weak word needs three successful recall rounds before it leaves this focus list." : mode === "all" ? learnedCount > 100 ? `${learnedCount} learned words are split into ${sessionPlan.length} balanced sessions of up to 100 words. Each completed session continues directly to the next.` : `Work through all ${learnedCount} vocabulary words you have studied so far.` : "Strengthen recall with focused Arabic-to-English retrieval."}</p></div></section>
    {sessionPlan.length > 1 ? <nav className="review-session-picker" aria-label="All-word review sessions">{sessionPlan.map((item) => <Link key={item.number} className={item.number === activeSession?.number ? "active" : ""} aria-current={item.number === activeSession?.number ? "page" : undefined} href={`/review?scope=all&session=${item.number}${cards ? "&view=cards" : ""}`} prefetch={false}>Session {item.number}<span>{item.size} words</span></Link>)}</nav> : null}
    <ReviewOptions cards={cards} words={words} href={href} nextHref={nextSessionHref}>
      <ReviewSession key={`${mode}-${activeSession?.number ?? 1}`} words={words} distractors={distractors} mode={mode} nextSessionHref={nextSessionHref} sessionNumber={activeSession?.number} sessionTotal={sessionPlan.length || undefined} />
    </ReviewOptions>
  </>;
}
