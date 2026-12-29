"use client";

import WordBookmark from "@/components/WordBookmark";

import FocusControl from "./FocusControl";
import Link from "next/link";
import { revealFeedback, revealStep } from "./study-scroll";
import MaterialEditLink from "@/components/MaterialEditLink";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Inbox, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CourseWord } from "@/lib/course";
import { announceProgressUpdated } from "@/lib/progress-client";
import { WordPronunciation } from "@/components/PronunciationAudio";
import { advanceMasteryQueue, shuffleReviewQueue } from "@/lib/mastery-queue";
import { normalizeWordEnglish as normalize } from "@/lib/word-content";
import { quizContextFor, wordChoicePool } from "@/lib/contextual-quiz";
import { WordQuizContext, WordContextExplanation } from "@/components/WordQuizContext";

export default function ReviewSession({
  words: initialWords,
  distractors,
  mode,
  weak = mode === "weak",
  nextSessionHref,
  onNextRound,
  sessionNumber,
  sessionTotal
}: {
  words: CourseWord[];
  distractors: CourseWord[];
  mode: "saved" | "due" | "all" | "weak" | "page" | "custom";
  /** Counts correct answers toward the weak-word target. Every word must be weak. */
  weak?: boolean;
  nextSessionHref?: string;
  onNextRound?: () => void;
  sessionNumber?: number;
  sessionTotal?: number;
}) {
  const [words, setWords] = useState(initialWords);
  const [ready, setReady] = useState(false);
  const [startRetry, setStartRetry] = useState(0);
  const creation = useRef<Promise<{ id: string; words: CourseWord[] }> | null>(null);
  const [queue, setQueue] = useState<CourseWord[]>(() => shuffleReviewQueue(words));
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<null | boolean>(null);
  const [score, setScore] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);
  const [correctAttempts, setCorrectAttempts] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [checking, setChecking] = useState(false);
  const started = useRef(Date.now());
  const responseTime = useRef(0);
  const sessionId = useRef<string | null>(null);
  const activeAttemptId = useRef<string | null>(null);
  const recordedAttemptIds = useRef(new Set<string>());
  const router = useRouter();
  const sessionScore = attemptCount ? Math.round((correctAttempts / attemptCount) * 100) : 0;

  useEffect(() => {
    if (!initialWords.length || sessionId.current) return;
    let cancelled = false;
    creation.current ??= (async () => {
      const created = await fetch("/api/study-sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: weak ? "WEAK" : mode === "all" ? "ALL" : "REVIEW", wordIds: initialWords.map((item) => item.lexemeId), occurrenceIds: initialWords.map((item) => item.occurrenceId) }) });
      const payload = await created.json();
      if (!created.ok || typeof payload.id !== "string" || !Array.isArray(payload.words)) throw new Error(payload.error || "Review session could not be started.");
      return payload;
    })();
    void creation.current.then((payload) => {
      if (cancelled) return;
      const snapshots = new Map(payload.words.map((word) => [word.lexemeId, word]));
      const frozenWords = initialWords.map((word) => ({ ...word, ...snapshots.get(word.lexemeId) }));
      sessionId.current = payload.id;
      setWords(frozenWords);
      setQueue(shuffleReviewQueue(frozenWords));
      started.current = Date.now();
      setReady(true);
      setSaveError("");
    }).catch((error: unknown) => {
      if (cancelled) return;
      creation.current = null;
      setSaveError(error instanceof Error ? error.message : "Review session could not be started.");
    });
    return () => { cancelled = true; };
  }, [initialWords, mode, weak, startRetry]);

  useEffect(() => {
    if (queue.length || (!nextSessionHref && !onNextRound)) return;
    const timer = window.setTimeout(() => {
      if (onNextRound) onNextRound();
      else if (nextSessionHref) router.replace(nextSessionHref);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [nextSessionHref, onNextRound, queue.length, router]);

  const word = queue[0];
  const options = useMemo(() => {
    if (!word) return [];
    const pool = wordChoicePool(word, [...words, ...distractors], "en");
    const unique = [...new Set(pool)];
    const seed = word.lexemeId * 41 + queue.length;
    const shuffled = [...unique].sort((a, b) => ((a.length * 17 + seed) % 97) - ((b.length * 17 + seed) % 97));
    return [word.english, ...shuffled.slice(0, 3)]
      .sort((a, b) => ((a.charCodeAt(0) + seed) % 13) - ((b.charCodeAt(0) + seed) % 13));
  }, [distractors, queue.length, word, words]);

  if (!words.length) return <div className="empty-state"><span className="empty-icon"><Inbox size={28} /></span><h2>{mode === "all" ? "No learned words yet." : mode === "weak" ? "No weak words need remediation." : mode === "page" ? "No page vocabulary is available yet." : "You're caught up."}</h2><p>{mode === "weak" ? "Words leave Weak Focus after three correct recall rounds." : mode === "all" ? "Complete your first lesson to add vocabulary to this review." : mode === "page" ? "Import the Juz 14 vocabulary, then return to review this page." : "No words are due right now. You can still review everything you have learned."}</p><div className="toolbar centered">{mode === "due" ? <Link className="button button-primary" href="/review?scope=all">Review all learned words</Link> : null}<Link className="button button-secondary" href="/">Return to learning path</Link></div></div>;
  if (!ready) return <div className="notice" role="status">{saveError || "Preparing review..."}{saveError ? <button type="button" className="button button-secondary" onClick={() => { setSaveError(""); setStartRetry((value) => value + 1); }}>Retry</button> : null}</div>;
  async function check(response: string) {
    if (!ready || feedback !== null || checking) return;
    setChecking(true); setSaveError(""); setAnswer(response);
    responseTime.current = Date.now() - started.current;
    try {
      if (!sessionId.current) throw new Error("Review session could not be recovered.");
      activeAttemptId.current ??= crypto.randomUUID();
      const saved = await fetch(`/api/study-sessions/${sessionId.current}/attempts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId: activeAttemptId.current, questionKey: `${word.lexemeId}:SRS_REVIEW`, response, responseTimeMs: responseTime.current }) });
      const payload = await saved.json().catch(() => ({}));
      if (!saved.ok || typeof payload.correct !== "boolean") throw new Error(payload.error || "Review progress could not be saved.");
      const attemptId = activeAttemptId.current;
      if (attemptId && !recordedAttemptIds.current.has(attemptId)) {
        recordedAttemptIds.current.add(attemptId);
        setAttemptCount((count) => count + 1);
        if (payload.correct) setCorrectAttempts((count) => count + 1);
      }
      setFeedback(payload.correct);
      announceProgressUpdated();
    } catch (error) { setSaveError(error instanceof Error ? error.message : "Review progress could not be saved. Try again."); }
    finally { setChecking(false); }
  }

  async function next() {
    if (feedback === null || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      if (!sessionId.current) throw new Error("Review session could not be recovered.");
      if (feedback && queue.length === 1) {
        const result = await fetch(`/api/study-sessions/${sessionId.current}/finalize`, { method: "POST" });
        const payload = await result.json().catch(() => null) as { error?: string } | null;
        if (!result.ok) throw new Error(payload?.error ?? "Review session could not be finalized.");
      }
      if (feedback) {
        setScore((value) => value + 1);
        setQueue((items) => advanceMasteryQueue(items, true));
      } else {
        setQueue((items) => advanceMasteryQueue(items, false));
      }
      setAnswer("");
      setFeedback(null);
      activeAttemptId.current = null;
      started.current = Date.now();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Review progress could not be saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!queue.length && (nextSessionHref || onNextRound)) return <div ref={revealStep} className="result-card"><div className="result-icon"><Check size={34} /></div><div className="kicker">Session {sessionNumber} complete</div><h2>{sessionScore}% session score</h2><p>{correctAttempts} correct answers in {attemptCount} attempts. Preparing session {(sessionNumber ?? 0) + 1} of {sessionTotal}.</p><div className="loading-state"><span className="loading-spinner" /> Opening the next session...</div></div>;

  if (!queue.length) return <div ref={revealStep} className="result-card"><div className="result-icon"><Check size={34} /></div><div className="kicker">{mode === "weak" ? "Remedial round complete" : mode === "all" ? "Full review mastered" : mode === "page" ? "Page review mastered" : "Review mastered"}</div><h2>{sessionScore}% session score</h2><p>{correctAttempts} correct answers in {attemptCount} attempts. {mode === "weak" ? "Correct recall advanced each word one step toward its 3/3 weak-word target." : mode === "all" ? "Every learned word was answered correctly before this session closed." : mode === "saved" ? "Every bookmarked word in this round was recalled correctly." : mode === "custom" ? weak ? "Correct recall advanced each word one step toward its 3/3 weak-word target." : "Every word you chose was recalled correctly." : mode === "page" ? "Every vocabulary word on this Mushaf page was recalled correctly." : "Every scheduled word was recalled correctly and its SRS interval has been updated."}</p><div className="toolbar centered"><Link className="button button-primary" href={mode === "saved" ? "/review?scope=saved" : mode === "all" ? "/review?scope=all" : mode === "weak" ? "/review?scope=weak-list" : mode === "custom" ? "/review?scope=custom" : mode === "page" ? "/repeat" : "/"}>{mode === "saved" ? "View bookmarks" : mode === "all" ? "Review them again" : mode === "weak" ? "View weak words" : mode === "custom" ? "Choose again" : mode === "page" ? "Choose another page" : "Back to dashboard"}</Link>{mode === "all" || mode === "custom" ? <Link className="button button-secondary" href="/">Dashboard</Link> : null}</div></div>;

  return (
    <div ref={feedback === null ? revealStep : null} className="exercise-card review-card" data-started={checking || !!answer || attemptCount > 0}>
      <FocusControl />
      <div className={mode === "page" ? "quiz-status page-review-status" : "quiz-status"}>
        <span><RotateCcw size={15} /> {mode === "weak" ? "Weak-word remediation" : mode === "all" ? `All learned words${sessionNumber ? ` · Session ${sessionNumber}/${sessionTotal}` : ""}` : mode === "saved" ? "Bookmarks" : mode === "custom" ? `Your selection${(sessionTotal ?? 1) > 1 ? ` · Round ${sessionNumber}/${sessionTotal}` : ""}` : mode === "page" ? "Mushaf page review" : "Spaced review"}</span>
        <strong>{sessionScore}% score <small>{score} / {words.length} mastered</small></strong>
        {mode === "page" && <WordBookmark key={word.occurrenceId} id={word.occurrenceId} />}
      </div>
      <div className="quiz-progress" role="progressbar" aria-label="Review mastery progress" aria-valuemin={0} aria-valuemax={words.length} aria-valuenow={score}><span style={{ transform: `scaleX(${(score / words.length)})` }} /></div>
      <p className="question-label">{quizContextFor(word).required ? "What does this word mean in this ayah?" : "Choose the English meaning for this Qur'anic word."}</p>
      <div key={word.occurrenceId} className="prompt-arabic" lang="ar" dir="rtl">{word.arabic}</div>
      <div className="prompt-meta"><span className="verse-tag">Ayah {word.verseKey}</span>{mode !== "page" && <WordBookmark key={word.occurrenceId} id={word.occurrenceId} />}<span>{queue.length} to master</span></div>
      <WordQuizContext word={word} />
      {feedback === null ? <div className="quiz-word-pronunciation"><WordPronunciation key={word.location} word={word} language="ar" /></div> : null}
      <div className="choice-grid review-choice-grid">
        {options.map((option, optionIndex) => {
          const selected = answer === option;
          const expected = normalize(option) === normalize(word.english);
          const state = feedback !== null ? (expected ? "correct-choice" : selected ? "wrong-choice" : "") : selected ? "selected-choice" : "";
          return (
            <button type="button" disabled={feedback !== null || checking} key={option} className={`choice ${state}`} onClick={() => void check(option)}>
              <span className="choice-key">{optionIndex + 1}</span><span>{option}</span>
              {feedback !== null && expected ? <Check className="choice-result-icon" size={19} /> : feedback !== null && selected ? <X className="choice-result-icon" size={19} /> : null}
            </button>
          );
        })}
      </div>
      {feedback !== null ? (
        <div ref={revealFeedback} className={`feedback ${feedback ? "feedback-good" : "feedback-bad"}`} role="status" aria-live="polite">
          <span className="feedback-icon" aria-hidden="true">{feedback ? <Check size={22} /> : <X size={22} />}</span>
          <div><strong>{feedback ? "Correct" : "Review this one"}</strong><span>Correct answer: {word.english}</span><WordContextExplanation word={word} /><WordPronunciation word={word} />{word.indonesian ? <span className="helper">Indonesian <span aria-hidden="true">&middot;</span> {word.indonesian}</span> : null}<div className="toolbar"><MaterialEditLink kind="WORD" id={word.lexemeId} label="Edit general meaning" /><MaterialEditLink kind="OCCURRENCE" id={word.occurrenceId} label="Edit meaning in this ayah" /></div></div>
          <button type="button" className="button button-primary feedback-next" disabled={saving} onClick={() => void next()}>{saving ? "Saving..." : feedback ? queue.length === 1 ? "Finish" : "Next" : "Practice again later"} {!saving ? <ArrowRight size={18} /> : null}</button>
        </div>
      ) : null}
      {saveError ? <div className="notice notice-error" role="alert">{saveError}</div> : null}
    </div>
  );
}
