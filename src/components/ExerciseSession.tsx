"use client";

import WordBookmark from "@/components/WordBookmark";

import Flashcards, { CardView } from "./Flashcards";
import StudyGoal from "./StudyGoal";
import { usePreferences } from "./StudyPreferences";
import FocusControl, { type FocusState } from "./FocusControl";
import Link from "next/link";
import { revealFeedback, revealStep } from "./study-scroll";
import MaterialEditLink from "@/components/MaterialEditLink";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, RotateCcw, Star, X } from "lucide-react";
import type { CourseWord } from "@/lib/course";
import type { AttemptInput } from "@/lib/progress";
import { normalizeArabic } from "@/lib/arabic";
import { normalizeWordEnglish as normalizeEnglish } from "@/lib/word-content";
import { WordPronunciation } from "@/components/PronunciationAudio";
import { announceProgressUpdated } from "@/lib/progress-client";
import { advanceMasteryQueue } from "@/lib/mastery-queue";
import { quizContextFor, unambiguousMatchingBatches, wordChoicePool } from "@/lib/contextual-quiz";
import { WordQuizContext, WordContextExplanation } from "@/components/WordQuizContext";

type QuestionType = "ARABIC_TO_ENGLISH" | "ENGLISH_TO_ARABIC" | "CONTEXT";
type Question = { type: QuestionType; word: CourseWord };

function seededShuffle<T>(input: T[], seed: number) {
  const copy = [...input];
  let state = (seed >>> 0) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function optionsFor(word: CourseWord, words: CourseWord[], direction: "en" | "ar") {
  const correct = direction === "en" ? word.english : word.arabic;
  const pool = wordChoicePool(word, words, direction);
  const seed = word.lexemeId * 37 + (direction === "en" ? 11 : 23);
  return seededShuffle([correct, ...seededShuffle([...new Set(pool)], seed).slice(0, 3)], seed + 7);
}

type PendingAttempt = AttemptInput & { attemptId: string; questionKey: string };

async function saveAttempts(sessionId: string, attempts: PendingAttempt[]) {
  let xp = 0;
  for (const attempt of attempts) {
    const result = await fetch(`/api/study-sessions/${sessionId}/attempts`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attemptId: attempt.attemptId, questionKey: attempt.questionKey, response: attempt.response ?? "", responseTimeMs: attempt.responseTimeMs })
    });
    if (!result.ok) throw new Error("Progress attempts could not be saved.");
    const saved = await result.json();
    xp += saved.xpAwarded ?? 0;
  }
  const finalized = await fetch(`/api/study-sessions/${sessionId}/finalize`, { method: "POST" });
  if (!finalized.ok) throw new Error("The session is not ready to be finalized.");
  return xp;
}

const MATCH_BATCH_SIZE = 6;

function MatchingRound({ focus, words, onAttempt, onDone, attemptCount, correctAttempts }: { focus: FocusState; words: CourseWord[]; onAttempt: (word: CourseWord, type: string, correct: boolean, response: string, responseTimeMs: number) => void; onDone: () => void; attemptCount: number; correctAttempts: number }) {
  const batches = useMemo(() => unambiguousMatchingBatches(words, MATCH_BATCH_SIZE), [words]);
  const [batchIndex, setBatchIndex] = useState(0);
  const [left, setLeft] = useState<CourseWord | null>(null);
  const [right, setRight] = useState<CourseWord | null>(null);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [mismatch, setMismatch] = useState<Set<number>>(new Set());
  const [advancing, setAdvancing] = useState(false);
  const [explained, setExplained] = useState<CourseWord | null>(null);
  const batchWords = batches[batchIndex] ?? [];
  const completedBefore = batches.slice(0, batchIndex).reduce((total, batch) => total + batch.length, 0);
  const english = useMemo(() => seededShuffle(batchWords, batchWords.reduce((sum, word) => sum + word.lexemeId, 17 + batchIndex)), [batchIndex, batchWords]);

  function chooseLeft(word: CourseWord) {
    if (advancing || mismatch.size || matched.has(word.lexemeId)) return;
    setExplained(null);
    setLeft(word);
    if (right) resolve(word, right);
  }

  function chooseRight(word: CourseWord) {
    if (advancing || mismatch.size || !left || matched.has(word.lexemeId)) return;
    setRight(word);
    if (left) resolve(left, word);
  }

  function resolve(arabicWord: CourseWord, englishWord: CourseWord) {
    setExplained(arabicWord);
    if ([arabicWord.english, ...arabicWord.alternatives].some((accepted) => normalizeEnglish(accepted) === normalizeEnglish(englishWord.english))) {
      const next = new Set(matched).add(arabicWord.lexemeId);
      setMatched(next);
      onAttempt(arabicWord, "MATCH", true, englishWord.english, 0);
      setLeft(null);
      setRight(null);
      if (next.size === batchWords.length) {
        setAdvancing(true);
      }
      return;
    }

    setMismatch(new Set([arabicWord.lexemeId, englishWord.lexemeId]));
    onAttempt(arabicWord, "MATCH", false, englishWord.english, 0);
    setTimeout(() => {
      setLeft(null);
      setRight(null);
      setMismatch(new Set());
    }, 450);
  }

  function continueMatching() {
    if (batchIndex + 1 === batches.length) {
      onDone();
      return;
    }
    setBatchIndex((index) => index + 1);
    setMatched(new Set());
    setLeft(null);
    setRight(null);
    setMismatch(new Set());
    setExplained(null);
    setAdvancing(false);
  }

  return (
    <div ref={revealStep} className="exercise-card matching-card">
      <FocusControl state={focus} />
      <div className="match-header">
        <div>
          <div className="exercise-kicker">Warm-up <span aria-hidden="true">&middot;</span> Matching</div>
          <h2>Match Arabic with English</h2>
          <p className="muted">Choose an Arabic word, then its English meaning.</p>
        </div>
        <div className="match-score" aria-label={`${completedBefore + matched.size} of ${words.length} pairs matched`}>
          <strong>{completedBefore + matched.size}/{words.length}</strong><span>matched</span>
        </div>
      </div>
      {batches.length > 1 ? <div className="match-batch" aria-label={`Matching round ${batchIndex + 1} of ${batches.length}`}>Round {batchIndex + 1} of {batches.length} <span>{batchWords.length} pairs</span></div> : null}
      <div className={`match-guidance ${left || right ? "active" : ""}`} role="status" aria-live="polite">
        {left && !right ? <>Arabic selected: <span lang="ar" dir="rtl">{left.arabic}</span>. Now choose its English meaning.</> : left && right ? "Checking your pair..." : "Select an Arabic word first."}
      </div>
      {(left ?? explained) && quizContextFor((left ?? explained)!).required ? <WordQuizContext word={(left ?? explained)!} /> : null}
      {left || explained ? <WordBookmark key={(left ?? explained)!.occurrenceId} id={(left ?? explained)!.occurrenceId} /> : null}
      {explained ? <WordContextExplanation word={explained} /> : null}
      <div className="match-headings" aria-hidden="true"><span>Arabic</span><span>English</span></div>
      <div className="match-grid" key={batchIndex}>
        <div className="match-column">
          {batchWords.map((word) => (
            <button
              type="button"
              disabled={advancing || Boolean(mismatch.size) || matched.has(word.lexemeId)}
              lang="ar" dir="rtl"
              aria-pressed={left?.lexemeId === word.lexemeId}
              key={word.lexemeId}
              className={`match-chip arabic-small ${left?.lexemeId === word.lexemeId ? "selected" : ""} ${matched.has(word.lexemeId) ? "matched" : ""} ${mismatch.has(word.lexemeId) ? "mismatch" : ""}`}
              onClick={() => chooseLeft(word)}
            >
              {matched.has(word.lexemeId) ? <Check size={18} /> : null}<span>{word.arabic}</span>
            </button>
          ))}
        </div>
        <div className="match-column">
          {english.map((word) => (
            <button
              type="button"
              disabled={advancing || !left || Boolean(mismatch.size) || matched.has(word.lexemeId)}
              aria-pressed={right?.lexemeId === word.lexemeId}
              key={word.lexemeId}
              className={`match-chip ${right?.lexemeId === word.lexemeId ? "selected" : ""} ${matched.has(word.lexemeId) ? "matched" : ""} ${mismatch.has(word.lexemeId) ? "mismatch" : ""}`}
              onClick={() => chooseRight(word)}
            >
              {matched.has(word.lexemeId) ? <Check size={18} /> : null}<span>{word.english}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="match-progress">
        <div className="progress-track"><span style={{ transform: `scaleX(${((completedBefore + matched.size) / words.length)})` }} /></div>
        <span>{Math.round(attemptCount ? (correctAttempts / attemptCount) * 100 : 0)}% score</span>
      </div>
      {advancing ? <button type="button" className="button button-primary button-wide" onClick={continueMatching}>{batchIndex + 1 === batches.length ? "Continue to quiz" : "Next matching round"} <ArrowRight size={18} /></button> : null}
    </div>
  );
}

export default function ExerciseSession({
  words: initialWords,
  unitNumber,
  lesson,
  lessonCount,
  distractorWords,
  mode = "lesson",
  requiresReview = false,
  scopeLabel,
  doneHref = "/repeat",
  doneLabel = "Back to repeat"
}: {
  words: CourseWord[];
  unitNumber: number;
  lesson: number;
  lessonCount: number;
  distractorWords?: CourseWord[];
  mode?: "lesson" | "repeat" | "checkpoint";
  requiresReview?: boolean;
  scopeLabel?: string;
  doneHref?: string;
  doneLabel?: string;
}) {
  const { prefs, update } = usePreferences();
  const focus = useState(false);
  const [xp, setXp] = useState(0);
  const [words, setWords] = useState(initialWords);
  const [stage, setStage] = useState<"learn" | "match" | "quiz" | "done">("learn");
  const [questionQueue, setQuestionQueue] = useState<Question[]>(() => seededShuffle(words.flatMap((word) => [
    { type: "ARABIC_TO_ENGLISH" as const, word },
    { type: "ENGLISH_TO_ARABIC" as const, word },
    { type: "CONTEXT" as const, word }
  ]), unitNumber * 1000 + lesson));
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<null | { correct: boolean; expected: string }>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [matchingScore, setMatchingScore] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);
  const [correctAttempts, setCorrectAttempts] = useState(0);
  const [saving, setSaving] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [starting, setStarting] = useState(false);
  const pendingAttempts = useRef<PendingAttempt[]>([]);
  const studySessionId = useRef<string | null>(null);
  const finishing = useRef(false);
  const startedAt = useRef(Date.now());
  const router = useRouter();

  const questions = useMemo<Question[]>(() => seededShuffle(words.flatMap((word) => [
    { type: "ARABIC_TO_ENGLISH" as const, word },
    { type: "ENGLISH_TO_ARABIC" as const, word },
    { type: "CONTEXT" as const, word }
  ]), unitNumber * 1000 + lesson), [words, unitNumber, lesson]);
  const isRepeat = mode === "repeat";
  const isCheckpoint = mode === "checkpoint";
  const isReviewRound = isRepeat || isCheckpoint;
  const lessonPassed = correctCount === questions.length && matchingScore === words.length;
  const sessionScore = attemptCount ? Math.round((correctAttempts / attemptCount) * 100) : 0;
  const nextLessonHref = lesson < lessonCount ? `/learn/14/${unitNumber}?lesson=${lesson + 1}` : unitNumber < 20 ? `/learn/14/${unitNumber + 1}` : "/review";
  const checkpointHref = `/repeat?scope=checkpoint&unit=${unitNumber}&lesson=${lesson}`;

  async function startStudySession() {
    if (starting) return;
    setStarting(true); setSaveError("");
    try {
      const kind = isCheckpoint ? "CHECKPOINT" : isRepeat ? "REPEAT" : "LESSON";
      const response = await fetch("/api/study-sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, unitNumber, lesson, ...(isRepeat ? { wordIds: words.map((word) => word.lexemeId), occurrenceIds: words.map((word) => word.occurrenceId) } : {}) }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.id !== "string") throw new Error(payload.error || "Study session could not be started.");
      const snapshots = new Map<number, Partial<CourseWord>>((payload.words as CourseWord[]).map((word) => [word.lexemeId, word]));
      const frozenWords = words.map((word) => ({ ...word, ...snapshots.get(word.lexemeId), alternatives: snapshots.get(word.lexemeId)?.alternatives ?? [word.english] }));
      setWords(frozenWords);
      setQuestionQueue(seededShuffle(frozenWords.flatMap((word) => [
        { type: "ARABIC_TO_ENGLISH" as const, word },
        { type: "ENGLISH_TO_ARABIC" as const, word },
        { type: "CONTEXT" as const, word }
      ]), unitNumber * 1000 + lesson));
      studySessionId.current = payload.id;
      setStage("match");
    } catch (error) { setSaveError(error instanceof Error ? error.message : "Study session could not be started."); }
    finally { setStarting(false); }
  }

  useEffect(() => {
    if (stage !== "done" || !lessonPassed || isRepeat) return;
    router.prefetch(isCheckpoint ? doneHref : requiresReview ? checkpointHref : nextLessonHref);
  }, [checkpointHref, doneHref, isCheckpoint, isRepeat, lessonPassed, nextLessonHref, requiresReview, router, stage]);

  if (!words.length) {
    return <div className="empty-state"><h2>No vocabulary imported yet.</h2><p>Add Quran Foundation credentials, run the Juz 14 import, then return here.</p><code>npm run data:import:juz14</code></div>;
  }

  if (stage === "learn") {
    return (
      <div className="lesson-stack">
        <div className="lesson-progress"><span>{isReviewRound ? (scopeLabel ?? "Repeat round") : `Lesson ${lesson} of ${lessonCount}`}</span><span>{words.length} core words</span></div>
        <div className="switch-row lesson-view" aria-label="Study view" role="group">
          <button type="button" aria-pressed={prefs.view === "list"} onClick={() => update({view: "list"})}>List</button>
          <button type="button" aria-pressed={prefs.view === "cards"} onClick={() => update({view: "cards"})}>Flashcards</button>
        </div>
        {prefs.view === "cards" ? <Flashcards words={words} finish={<p>Continue to the exercise below to record your progress.</p>} /> : <div className="learn-grid">
          {words.map((word) => (
            <article className="vocab-card" key={word.lexemeId}>
              <div className="bookmark-row"><span className="verse-tag">Ayah {word.verseKey}</span><WordBookmark id={word.occurrenceId} /></div>
              <div className="arabic-word" lang="ar" dir="rtl">{word.arabic}</div>
              <div className="meaning-row">
                <strong className="meaning">{word.english}</strong>
                <WordPronunciation word={word} />
              </div>
              {word.indonesian ? <span className="helper">Indonesian <span aria-hidden="true">&middot;</span> {word.indonesian}</span> : null}
              <WordContextExplanation word={word} />
              <div className="toolbar"><MaterialEditLink kind="WORD" id={word.lexemeId} label="Edit general meaning" /><MaterialEditLink kind="OCCURRENCE" id={word.occurrenceId} label="Edit meaning in this ayah" /></div>
              <div className="word-meta">
                {word.root ? <span>Root <span aria-hidden="true">&middot;</span> {word.root}</span> : null}
                {word.partOfSpeech ? <span>{word.partOfSpeech}</span> : null}
                {word.masteryLevel !== "NEW" ? <span>{word.masteryLevel.toLowerCase()}</span> : null}
              </div>
            </article>
          ))}
        </div>}
        <button type="button" className="button button-primary button-wide lesson-continue" disabled={starting} onClick={() => void startStudySession()}>{starting ? "Starting..." : isCheckpoint ? "Start required review" : isRepeat ? "Start repeat round" : "Start matching"} <ArrowRight size={19} /></button>
        {saveError ? <div className="notice notice-error" role="alert">{saveError}</div> : null}
      </div>
    );
  }

  if (stage === "match") {
    return <MatchingRound focus={focus} words={words} onAttempt={trackAttempt} onDone={() => { setMatchingScore(words.length); setStage("quiz"); startedAt.current = Date.now(); }} attemptCount={attemptCount} correctAttempts={correctAttempts} />;
  }

  if (stage === "done") {
    const missed = new Set(pendingAttempts.current.filter(item => !item.correct).map(item => item.lexemeId));
    const missedWords = words.filter(word => missed.has(word.lexemeId));
    const accuracy = sessionScore;
    const stars = accuracy >= 90 ? 3 : accuracy >= 75 ? 2 : accuracy >= 60 ? 1 : 0;
    return (
      <div ref={revealStep} className="result-card">
        <div className={`result-icon ${accuracy < 75 ? "retry" : ""}`}>{accuracy >= 75 ? <Check size={34} /> : <RotateCcw size={30} />}</div>
        <div className="kicker">{isCheckpoint ? (lessonPassed ? "Required review complete" : "Review again") : isRepeat ? "Repeat complete" : lessonPassed ? "Lesson complete" : "More practice needed"}</div>
        <h2>{attemptCount === correctAttempts && !isReviewRound ? "Perfect lesson" : accuracy + "% accuracy"}</h2>
        <div className="result-gains"><strong>+{xp} XP</strong> · {words.length} words · {correctAttempts}/{attemptCount} correct</div>
        <div className="result-stars" aria-label={`${stars} of 3 stars`}>{[1, 2, 3].map((value) => <Star key={value} size={28} fill={value <= stars ? "currentColor" : "none"} />)}</div>
        <StudyGoal />
        {missed.size > 0 && <details className="mistake-list">
          <summary>Review mistakes ({missed.size})</summary>
          <CardView words={missedWords}>
            {missedWords.map(word =>
              <div className="mistake-row" key={word.occurrenceId}><span className="arabic" lang="ar" dir="rtl">{word.arabic}</span>
                <span>{word.english}</span><WordPronunciation word={word} language="ar" /></div>)}
          </CardView>
        </details>}
        <p>{isCheckpoint ? (lessonPassed ? "The next lesson is now unlocked." : "Complete every prompt to unlock the next lesson.") : isRepeat ? "This round updated your recall history and review schedule." : requiresReview && lessonPassed ? "Review every word once more to unlock the next lesson." : "Every word is now in your spaced-review schedule."}</p>
        <div className="toolbar centered">
          {isCheckpoint && lessonPassed ? (
            <Link className="button button-primary" href={doneHref}>{doneLabel} <ArrowRight size={18} /></Link>
          ) : isCheckpoint ? (
            <button type="button" className="button button-primary" onClick={resetSession}><RotateCcw size={18} /> Try review again</button>
          ) : isRepeat ? (
            <Link className="button button-primary" href={doneHref}>{doneLabel} <ArrowRight size={18} /></Link>
          ) : lessonPassed ? (
            <Link
              className={`button button-primary ${navigating ? "is-loading" : ""}`}
              href={requiresReview ? checkpointHref : nextLessonHref}
              aria-disabled={navigating}
              onClick={(event) => {
                if (navigating) {
                  event.preventDefault();
                  return;
                }
                setNavigating(true);
              }}
            >
              {navigating ? (requiresReview ? "Opening review..." : "Opening lesson...") : requiresReview ? "Review all words" : lesson < lessonCount ? "Next lesson" : unitNumber < 20 ? "Next unit" : "Start review"}
              {!navigating ? <ArrowRight size={18} /> : null}
            </Link>
          ) : (
            <button type="button" className="button button-primary" onClick={resetSession}><RotateCcw size={18} /> Try lesson again</button>
          )}
          {!isRepeat ? <Link className="button button-secondary" href={`/learn/14/${unitNumber}`} prefetch={false}>All lessons</Link> : null}
          <Link className="button button-secondary" href="/" prefetch={false}>Dashboard</Link>
        </div>
      </div>
    );
  }

  const question = questionQueue[0];
  const direction = question.type === "ENGLISH_TO_ARABIC" ? "ar" : "en";
  const options = optionsFor(question.word, distractorWords?.length ? distractorWords : words, direction);
  const prompt = question.type === "ENGLISH_TO_ARABIC" ? question.word.english : question.word.arabic;

  function trackAttempt(word: CourseWord, type: string, correct: boolean, response: string, responseTimeMs: number) {
    setAttemptCount((count) => count + 1);
    if (correct) setCorrectAttempts((count) => count + 1);
    pendingAttempts.current.push({
      attemptId: crypto.randomUUID(),
      questionKey: `${word.lexemeId}:${type}`,
      lexemeId: word.lexemeId,
      occurrenceId: word.occurrenceId,
      exerciseType: type,
      correct,
      response,
      responseTimeMs: Math.min(responseTimeMs, 600000)
    });
  }

  function evaluate(response: string) {
    if (feedback) return;
    let correct = false;
    if (question.type === "ENGLISH_TO_ARABIC") {
      correct = normalizeArabic(response) === normalizeArabic(question.word.arabic);
    } else {
      const accepted = question.word.alternatives.length ? question.word.alternatives : [question.word.english];
      correct = accepted.map(normalizeEnglish).includes(normalizeEnglish(response));
    }
    const expected = question.type === "ENGLISH_TO_ARABIC" ? question.word.arabic : question.word.english;
    setFeedback({ correct, expected });
    if (correct) setCorrectCount((count) => count + 1);
    trackAttempt(question.word, question.type, correct, response, Date.now() - startedAt.current);
  }

  async function next() {
    if (saving || finishing.current) return;
    if (!feedback?.correct) {
      setQuestionQueue((queue) => advanceMasteryQueue(queue, false));
      setAnswer("");
      setFeedback(null);
      setSaveError("");
      startedAt.current = Date.now();
      return;
    }
    if (questionQueue.length > 1) {
      setQuestionQueue((queue) => advanceMasteryQueue(queue, true));
      setAnswer("");
      setFeedback(null);
      setSaveError("");
      startedAt.current = Date.now();
      return;
    }
    finishing.current = true;
    setSaving(true);
    setSaveError("");
    try {
      if (!studySessionId.current) throw new Error("Study session could not be recovered. Restart the lesson.");
      setXp(await saveAttempts(studySessionId.current, [...pendingAttempts.current]));
      announceProgressUpdated();
      setAnswer("");
      setFeedback(null);
      setStage("done");
    } catch {
      setSaveError(isCheckpoint ? "Required review could not be saved. Check your connection and press Finish again." : isRepeat ? "Repeat attempts could not be saved. Check your connection and press Finish again." : "Progress could not be saved. Check your connection and press Finish again.");
    } finally {
      finishing.current = false;
      setSaving(false);
    }
  }

  function resetSession() {
    setQuestionQueue([...questions]);
    setAnswer("");
    setFeedback(null);
    setCorrectCount(0);
    setMatchingScore(0);
    setAttemptCount(0);
    setCorrectAttempts(0);
    setSaveError("");
    pendingAttempts.current = [];
    studySessionId.current = null;
    startedAt.current = Date.now();
    setStage("learn");
  }

  const questionLabel = question.type === "ENGLISH_TO_ARABIC" ? "Choose the Qur'anic Arabic"
    : question.type === "CONTEXT" || quizContextFor(question.word).required ? "What does this word mean in this ayah?"
    : "Choose the best English meaning";

  return (
    <div ref={feedback === null ? revealStep : null} className="exercise-card quiz-card">
      <FocusControl state={focus} />
      <div className="quiz-status"><span>{question.type === "CONTEXT" ? "Ayah context" : direction === "ar" ? "English to Arabic" : "Arabic to English"}</span><strong>{sessionScore}% score <small>{correctCount} / {questions.length} mastered</small></strong></div>
      <div className="quiz-progress" role="progressbar" aria-label="Lesson mastery progress" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={correctCount}><span style={{ transform: `scaleX(${(correctCount / questions.length)})` }} /></div>
      <div className="bookmark-row"><span className="verse-tag">Ayah {question.word.verseKey}</span><WordBookmark key={question.word.occurrenceId} id={question.word.occurrenceId} /></div>
      <WordQuizContext word={question.word} force={question.type === "CONTEXT"} hideTarget={direction === "ar" && !feedback} />
      <p className="question-label">{questionLabel}</p>
      <div key={question.word.occurrenceId + question.type} lang={question.type === "ENGLISH_TO_ARABIC" ? "en" : "ar"} dir={question.type === "ENGLISH_TO_ARABIC" ? "ltr" : "rtl"} className={question.type === "ENGLISH_TO_ARABIC" ? "prompt-english" : "prompt-arabic"}>{prompt}</div>

      {!feedback ? <div className="quiz-word-pronunciation"><WordPronunciation key={question.word.location} word={question.word} language={question.type === "ENGLISH_TO_ARABIC" ? "en" : "ar"} /></div> : null}

      <div className="choice-grid">
        {options.map((option, optionIndex) => {
          const selected = answer === option;
          const expected = feedback?.expected === option;
          const state = feedback ? (expected ? "correct-choice" : selected ? "wrong-choice" : "") : selected ? "selected-choice" : "";
          return (
            <button type="button" disabled={Boolean(feedback)} key={option} className={`choice ${question.type === "ENGLISH_TO_ARABIC" ? "arabic-choice" : ""} ${state}`} onClick={() => { setAnswer(option); evaluate(option); }}>
              <span className="choice-key">{optionIndex + 1}</span><span lang={direction} dir={direction === "ar" ? "rtl" : "ltr"}>{option}</span>
              {feedback && expected ? <Check className="choice-result-icon" size={19} /> : feedback && selected ? <X className="choice-result-icon" size={19} /> : null}
            </button>
          );
        })}
      </div>

      {saveError ? <div className="notice" role="alert">{saveError}</div> : null}

      {feedback ? (
        <div ref={revealFeedback} className={`feedback ${feedback.correct ? "feedback-good" : "feedback-bad"}`} role="status" aria-live="polite">
          <span className="feedback-icon" aria-hidden="true">{feedback.correct ? <Check size={22} /> : <X size={22} />}</span>
          <div><strong>{feedback.correct ? "Correct" : "Not quite"}</strong><span>Correct answer: <bdi lang={direction} className={direction === "ar" ? "arabic-small" : undefined}>{feedback.expected}</bdi></span><WordContextExplanation word={question.word} /><WordPronunciation word={question.word} />{question.word.indonesian ? <span className="helper">Indonesian <span aria-hidden="true">&middot;</span> {question.word.indonesian}</span> : null}<div className="toolbar"><MaterialEditLink kind="WORD" id={question.word.lexemeId} label="Edit general meaning" /><MaterialEditLink kind="OCCURRENCE" id={question.word.occurrenceId} label="Edit meaning in this ayah" /></div></div>
          <button type="button" className="button button-primary feedback-next" disabled={saving} onClick={() => void next()}>{saving ? "Saving progress..." : feedback.correct ? questionQueue.length === 1 ? "Finish" : "Next" : "Practice again later"}{!saving ? <ArrowRight size={18} /> : null}</button>
        </div>
      ) : null}
    </div>
  );
}
