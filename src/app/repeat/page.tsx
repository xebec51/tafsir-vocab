import Link from "next/link";
import { notFound } from "next/navigation";
import { BookMarked, BookOpen, BookOpenCheck, Layers3, Repeat2, Shuffle } from "lucide-react";
import ExerciseSession from "@/components/ExerciseSession";
import ReviewOptions from "@/components/ReviewOptions";
import ReviewSession from "@/components/ReviewSession";
import { getCourseDistractorWords, getJuzCourseWords, getUnitCourse, lessonSlice, type CourseWord } from "@/lib/course";
import { wordChoicePool } from "@/lib/contextual-quiz";
import { prisma } from "@/lib/prisma";
import { getLearnerId } from "@/lib/session";
import { JUZ_14 } from "@/lib/juz14";

export const dynamic = "force-dynamic";

type RepeatSearchParams = {
  scope?: string;
  view?: string;
  unit?: string;
  lesson?: string;
};

function dailyShuffle<T extends { lexemeId: number }>(words: T[], seed: number) {
  const today = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  return [...words].sort((a, b) => {
    const left = ((a.lexemeId * 1103515245 + seed + today) >>> 0) % 100000;
    const right = ((b.lexemeId * 1103515245 + seed + today) >>> 0) % 100000;
    return left - right;
  });
}

function repeatRound(words: CourseWord[], limit: number, seed: number) {
  const weak = words.filter((word) => word.masteryLevel === "LEARNING");
  const newWords = words.filter((word) => word.masteryLevel === "NEW");
  const strong = words.filter((word) => word.masteryLevel !== "LEARNING" && word.masteryLevel !== "NEW");
  const ordered = [
    ...dailyShuffle(weak, seed + 1),
    ...dailyShuffle(newWords, seed + 2),
    ...dailyShuffle(strong, seed + 3)
  ];
  const seen = new Set<number>();
  return ordered.filter((word) => {
    if (seen.has(word.lexemeId)) return false;
    seen.add(word.lexemeId);
    return true;
  }).slice(0, limit);
}

async function RepeatHub({ learnerId }: { learnerId: string }) {
  const pages = await prisma.page.findMany({
    where: { juzId: 14 },
    orderBy: { unitNumber: "asc" },
    include: { pageProgress: { where: { learnerId }, take: 1 } }
  });
  const nextPage = pages.find((page) => !page.pageProgress[0]?.completed) ?? pages[0];
  const nextProgress = nextPage?.pageProgress[0];
  const nextLessonCount = Math.max(1, Math.ceil((nextPage?.coreWordCount ?? 0) / 6));
  const reviewDue = (nextProgress?.completedLessons ?? 0) > (nextProgress?.reviewedLessons ?? 0);
  const nextLesson = reviewDue
    ? Math.min(nextLessonCount, nextProgress?.completedLessons ?? 1)
    : Math.min(nextLessonCount, (nextProgress?.reviewedLessons ?? 0) + 1);
  const featuredHref = reviewDue
    ? `/repeat?scope=checkpoint&unit=${nextPage?.unitNumber ?? 1}&lesson=${nextLesson}`
    : `/repeat?scope=lesson&unit=${nextPage?.unitNumber ?? 1}&lesson=${Math.max(1, nextProgress?.completedLessons ?? 1)}`;

  return (
    <>
      <section className="page-heading">
        <span className="page-heading-icon"><Repeat2 size={23} /></span>
        <div>
          <div className="kicker">Repeat center</div>
          <h1>Repeat vocabulary on purpose</h1>
          <p>Choose a focused lesson round, review every vocabulary word on one Mushaf page, or run a mixed Juz 14 loop.</p>
        </div>
      </section>

      <section className="repeat-focus-grid" aria-label="Repeat options">
        <Link className="repeat-focus-card featured" href={featuredHref}>
          <span className="repeat-icon"><Layers3 size={24} /></span>
          <div><strong>{reviewDue ? "Required lesson review" : "Repeat latest lesson"}</strong><span>{reviewDue ? "Complete this 6-word review to unlock the next lesson" : "Small 6-word loop for fast reinforcement"}</span></div>
          <span className="repeat-cta">{reviewDue ? "Due" : "Start"}</span>
        </Link>
        <Link className="repeat-focus-card" href={`/repeat?scope=unit&unit=${nextPage?.unitNumber ?? 1}`}>
          <span className="repeat-icon"><BookOpen size={24} /></span>
          <div><strong>Review current page</strong><span>Recall every vocabulary word on the active Mushaf page</span></div>
          <span className="repeat-cta">Page {nextPage?.mushafPage ?? 262}</span>
        </Link>
        <Link className="repeat-focus-card" href="/repeat?scope=all">
          <span className="repeat-icon"><Shuffle size={24} /></span>
          <div><strong>Repeat all material</strong><span>Daily mixed round from the full Juz 14 pool</span></div>
          <span className="repeat-cta">Mixed</span>
        </Link>
        <Link className="repeat-focus-card" href="/review?scope=all">
          <span className="repeat-icon"><BookMarked size={24} /></span>
          <div><strong>Review all learned words</strong><span>Recall every vocabulary word from your completed study</span></div>
          <span className="repeat-cta">Complete</span>
        </Link>
      </section>

      <section className="learning-path repeat-path" aria-labelledby="repeat-pages-title">
        <div className="section-title-row path-heading">
          <div>
            <span className="section-label">Page review</span>
            <h2 id="repeat-pages-title">Choose a Mushaf page</h2>
            <p>Review every vocabulary word on a page, or open its lessons one by one.</p>
            <Link className="text-link" href="/review?scope=custom">Choose several pages or lessons</Link>
          </div>
        </div>
        <div className="path-list">
          {JUZ_14.units.map((unit) => {
            const page = pages.find((item) => item.unitNumber === unit.unitNumber);
            const progress = page?.pageProgress[0];
            const lessonCount = Math.max(1, Math.ceil((page?.coreWordCount ?? 0) / 6));
            return (
              <div className="path-unit repeat-unit" key={unit.unitNumber}>
                <span className="unit-state-icon" aria-hidden="true">{String(unit.unitNumber).padStart(2, "0")}</span>
                <span className="unit-main">
                  <span className="unit-title-row"><strong>Unit {unit.unitNumber}</strong><span>Page {unit.mushafPage}</span></span>
                  <span className="unit-surah">{page?.surahLabel ?? "Juz 14"}</span>
                  <span className="unit-range">{lessonCount} lessons <span aria-hidden="true">&middot;</span> {page?.coreWordCount ?? 0} core words</span>
                </span>
                <span className="repeat-actions">
                  <Link className="mini-button" href={`/repeat?scope=unit&unit=${unit.unitNumber}`}>Review page</Link>
                  <Link className="mini-button" href={`/repeat?scope=unit&unit=${unit.unitNumber}&view=cards`}>Flashcards</Link>
                  {(progress?.completedLessons ?? 0) > (progress?.reviewedLessons ?? 0) ? <Link className="mini-button" href={`/repeat?scope=checkpoint&unit=${unit.unitNumber}&lesson=${progress?.completedLessons ?? 1}`}>Review due</Link> : null}
                  <Link className="mini-button" href={`/repeat?scope=lesson&unit=${unit.unitNumber}&lesson=${Math.min(lessonCount, Math.max(1, progress?.completedLessons ?? 1))}`}>Repeat lesson</Link>
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

export const metadata = { title: "Repeat rounds" };

export default async function RepeatPage({ searchParams }: { searchParams: Promise<RepeatSearchParams> }) {
  const query = await searchParams;
  const learnerId = await getLearnerId();
  const scope = query.scope;

  if (!scope) {
    return <main className="shell dashboard-shell"><RepeatHub learnerId={learnerId} /></main>;
  }

  let words: CourseWord[] = [];
  let title = "Repeat round";
  let description = "Review vocabulary without changing lesson completion progress.";
  let scopeLabel = "Repeat round";
  let unitNumber = 0;
  let lessonNumber = 1;
  let lessonCount = 1;
  let sessionMode: "repeat" | "checkpoint" = "repeat";
  let doneHref = "/repeat";
  let doneLabel = "Repeat center";

  if (scope === "lesson" || scope === "checkpoint") {
    unitNumber = Number(query.unit);
    lessonNumber = Number(query.lesson ?? "1") || 1;
    if (!Number.isInteger(unitNumber) || unitNumber < 1 || unitNumber > 20) notFound();
    const course = await getUnitCourse(unitNumber, learnerId);
    if (!course) notFound();
    const lesson = lessonSlice(course.words, lessonNumber, 6);
    words = lesson.words;
    lessonNumber = lesson.lesson;
    lessonCount = lesson.lessonCount;
    const progress = course.page.pageProgress[0];
    if (scope === "checkpoint") {
      if (!progress || lessonNumber > progress.completedLessons || lessonNumber > progress.reviewedLessons + 1) notFound();
      sessionMode = "checkpoint";
      doneHref = lessonNumber < lessonCount ? `/learn/14/${unitNumber}?lesson=${lessonNumber + 1}` : unitNumber < 20 ? `/learn/14/${unitNumber + 1}` : "/review";
      doneLabel = lessonNumber < lessonCount ? "Next lesson" : unitNumber < 20 ? "Next unit" : "Start review";
    }
    title = scope === "checkpoint" ? `Review Unit ${unitNumber}, Lesson ${lessonNumber}` : `Repeat Unit ${unitNumber}, Lesson ${lessonNumber}`;
    description = `${course.page.surahLabel ?? "Juz 14"} · Mushaf page ${course.page.mushafPage}`;
    scopeLabel = scope === "checkpoint" ? `Required review for lesson ${lessonNumber}` : `Repeat lesson ${lessonNumber} of ${lessonCount}`;
  } else if (scope === "unit") {
    unitNumber = Number(query.unit);
    if (!Number.isInteger(unitNumber) || unitNumber < 1 || unitNumber > 20) notFound();
    const course = await getUnitCourse(unitNumber, learnerId);
    if (!course) notFound();
    const cards = query.view === "cards";
    const distractors = !cards && course.words.some((word) => wordChoicePool(word, course.words, "en").length < 3) ? await getCourseDistractorWords(learnerId, 40) : [];
    return (
      <main className="shell narrow-shell lesson-shell">
        <section className="unit-heading">
          <div className="unit-heading-main">
            <span className="page-heading-icon"><BookOpenCheck size={22} /></span>
            <div><div className="kicker">Page review</div><h1>Mushaf page {course.page.mushafPage}</h1><p>{course.page.surahLabel ?? "Juz 14"} &middot; {course.page.verseRange ?? `Unit ${unitNumber}`} &middot; {course.words.length} vocabulary words</p></div>
          </div>
          <Link className="button button-secondary" href="/repeat">Review center</Link>
        </section>
        <ReviewOptions words={course.words} cards={cards} href={`/repeat?scope=unit&unit=${unitNumber}`}>
          <ReviewSession key={unitNumber} words={course.words} distractors={distractors} mode="page" />
        </ReviewOptions>
      </main>
    );
  } else if (scope === "all") {
    const allWords = await getJuzCourseWords(learnerId);
    words = repeatRound(allWords, 36, 1400);
    title = "Repeat all Juz 14 material";
    description = "A daily mixed round sampled from all available Juz 14 vocabulary.";
    scopeLabel = `Full-material repeat · ${words.length} words`;
  } else {
    notFound();
  }

  const extraDistractors = words.some((word) => wordChoicePool(word, words, "en").length < 3 || wordChoicePool(word, words, "ar").length < 3)
    ? await getCourseDistractorWords(learnerId, 40) : [];
  return (
    <main className="shell narrow-shell lesson-shell">
        <section className="unit-heading">
          <div className="unit-heading-main">
            <span className="page-heading-icon"><BookOpenCheck size={22} /></span>
            <div><div className="kicker">Repeat</div><h1>{title}</h1><p>{description}</p></div>
          </div>
          <Link className="button button-secondary" href="/repeat">Repeat center</Link>
        </section>
        <ExerciseSession key={scope + "-" + unitNumber + "-" + lessonNumber}
          words={words}
          distractorWords={[...words, ...extraDistractors]}
          unitNumber={unitNumber}
          lesson={lessonNumber}
          lessonCount={lessonCount}
          mode={sessionMode}
          scopeLabel={scopeLabel}
          doneHref={doneHref}
          doneLabel={doneLabel}
        />
    </main>
  );
}
