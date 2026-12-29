import { SearchButton } from "@/components/CourseSearch";
import Link from "next/link";
import {
  ArrowRight, ChartNoAxesColumn, BookOpenText, CalendarDays, Check, ChevronRight, LockKeyhole,
  ListChecks, Repeat2, RotateCcw, Star, Target
} from "lucide-react";
import type { DashboardData } from "@/lib/dashboard";
import { JUZ_14 } from "@/lib/juz14";
import StudyGoal from "./StudyGoal";
import SurahSeal from "./SurahSeal";
import DailyStreak from "@/components/DailyStreak";
import { InstallCard } from "@/components/InstallApp";
import LockedItems from "@/components/LockedItems";

function lessonCountFor(coreWordCount: number, savedLessonCount?: number) {
  return Math.max(savedLessonCount ?? 1, Math.max(1, Math.ceil(coreWordCount / 6)));
}

function nextLessonFor(page: DashboardData["pages"][number] | undefined) {
  if (!page) return 1;
  const total = lessonCountFor(page.coreWordCount, page.progress?.lessonCount);
  if ((page.progress?.completedLessons ?? 0) > (page.progress?.reviewedLessons ?? 0)) {
    return Math.min(total, page.progress?.completedLessons ?? 1);
  }
  return Math.min(total, (page.progress?.reviewedLessons ?? 0) + 1);
}

export default function Dashboard({ data }: { data: DashboardData | null }) {
  if (!data?.pages.length) {
    return (
      <main className="shell narrow-shell">
        <section className="empty-state" role="alert">
          <h1>Juz 14 vocabulary</h1>
          <p>Course data is unavailable. Try loading your study progress again.</p>
          <div className="toolbar centered">
            <a className="button button-primary" href="/"><RotateCcw size={18} /> Try again</a>
            <Link className="button button-secondary" href="/setup">Check setup status</Link>
          </div>
        </section>
      </main>
    );
  }

  const pageMap = new Map(data.pages.map((page) => [page.unitNumber, page]));
  const completed = data.pages.filter((page) => page.progress?.completed).length;
  const nextUnit = data.pages.find((page) => !page.progress?.completed)?.unitNumber ?? 20;
  const nextPage = pageMap.get(nextUnit);
  const nextLesson = nextLessonFor(nextPage);
  const lessonReviewDue = (nextPage?.progress?.completedLessons ?? 0) > (nextPage?.progress?.reviewedLessons ?? 0);
  const continueHref = lessonReviewDue
    ? `/repeat?scope=checkpoint&unit=${nextUnit}&lesson=${nextLesson}`
    : `/learn/14/${nextUnit}?lesson=${nextLesson}`;
  const chapters = [
    { name: "Al-Hijr", arabic: "الحِجْر", number: 15 },
    { name: "An-Nahl", arabic: "النَّحْل", number: 16 }
  ];
  const courseProgress = Math.round((completed / 20) * 100);

  return (
    <main className="shell dashboard-shell">
        <div className="dashboard-heading">
          <h1>Juz 14 vocabulary</h1>
          <div className="dashboard-links">
          <time dateTime={data.streak.today}><CalendarDays size={18} />
            {new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(data.streak.today))}
          </time>
          <Link href="/insights" className="button button-secondary"><ChartNoAxesColumn size={18} /> Insights</Link>
          </div>
        </div>

        <SearchButton />
        <section className="overview-grid" aria-label="Daily learning overview">
          <div className="continue-card">
            <SurahSeal surah={nextPage?.surahLabel} />
            <div className="continue-copy">
              <span className="lesson-reference"><BookOpenText size={18} /> Unit {nextUnit} &middot; Lesson {nextLesson}{lessonReviewDue ? " review" : ""}</span>
              <h2 className={nextPage?.surahLabel?.includes("/") ? "combined-name" : undefined}>{nextPage?.surahLabel ?? "Juz 14"}</h2>
              <p>Mushaf page {261 + nextUnit}{nextPage && <> &middot; {nextPage.coreWordCount} core words</>}</p>
              <Link className="button button-light continue-button" href={continueHref}>
                {lessonReviewDue ? "Review words" : "Start lesson"} <ArrowRight size={18} />
              </Link>
            </div>
            <div className="course-progress">
              <div className="progress-track" role="progressbar" aria-label="Juz 14 completion" aria-valuemin={0} aria-valuemax={20} aria-valuenow={completed}>
                <span style={{ width: `${courseProgress}%` }} />
              </div>
              <span>{completed} of 20 units</span>
            </div>
          </div>

          <div className="study-summary">
            <DailyStreak streak={data.streak} />
            <dl className="metric-grid">
              <div><dt>Total XP</dt><dd>{data.learner.xp}</dd></div>
              <div><dt>Review due</dt><dd>{data.due}</dd></div>
              <div><dt>Weak words</dt><dd>{data.weak}</dd></div>
              <div><dt>Mastered</dt><dd>{data.mastered}</dd></div>
            </dl>
            <StudyGoal />
          </div>
        </section>

        <InstallCard />

        <section className="priority-section" aria-labelledby="priority-title">
          <h2 id="priority-title">Quick practice</h2>
          <div className="priority-grid">
            <Link className="priority-item choose-review" href="/review?scope=custom">
              <span className="priority-icon"><ListChecks size={20} /></span>
              <div><strong>Choose what to review</strong><span>Pages, lessons, ayahs or word lists</span></div>
              <ChevronRight size={18} />
            </Link>
            <Link className="priority-item" href="/review">
              <span className="priority-icon review"><RotateCcw size={20} /></span>
              <div><strong>Spaced review</strong><span>{data.due} due now</span></div>
              <ChevronRight size={18} />
            </Link>
            <Link className="priority-item" href="/repeat">
              <span className="priority-icon repeat"><Repeat2 size={20} /></span>
              <div><strong>Repeat rounds</strong><span>Lesson, page or juz</span></div>
              <ChevronRight size={18} />
            </Link>
            <Link className="priority-item" href="/review?scope=weak-list">
              <span className="priority-icon weak"><Target size={20} /></span>
              <div><strong>Weak words</strong><span>{data.weak} to revisit</span></div>
              <ChevronRight size={18} />
            </Link>
            <Link className="priority-item" href="/tafsir-practice">
              <span className="priority-icon tafsir"><BookOpenText size={20} /></span>
              <div><strong>Tafsir practice</strong><span>Explain an ayah</span></div>
              <ChevronRight size={18} />
            </Link>
          </div>
        </section>

        <section className="learning-path" id="learning-path" aria-labelledby="path-title">
          <div className="section-title-row path-heading">
            <div>
              <h2 id="path-title">Learning path</h2>
              <p>Al-Hijr to An-Nahl <span aria-hidden="true">&middot;</span> Mushaf pages 262-281</p>
            </div>
            {completed > 0 && completed < 20 && <a className="jump-current" href="#current-unit">Go to unit {nextUnit}</a>}
            <div className="completion-summary"><strong>{courseProgress}%</strong><span>complete</span></div>
          </div>

          <div className="chapter-path">
            {chapters.map(chapter => {
              const units = JUZ_14.units.filter(unit => {
                const page = pageMap.get(unit.unitNumber);
                // Page 267 bridges both surahs. Group each page by its opening ayah.
                const opening = page?.verseRange?.split(":")[0];
                if (opening === "15" || opening === "16") return chapter.number === Number(opening);
                return chapter.number === (unit.mushafPage <= 267 ? 15 : 16);
              });
              return <section className="chapter" key={chapter.number}>
                <h3><span>{chapter.name}</span><span lang="ar" dir="rtl" className="arabic">{chapter.arabic}</span></h3>
                <div className="path-list">
                  <LockedItems noun="unit" lockedFrom={units.findIndex((unit) => unit.unitNumber > 1 && !pageMap.get(unit.unitNumber - 1)?.progress?.completed && !pageMap.get(unit.unitNumber)?.progress?.completed && unit.unitNumber !== nextUnit)}>{units.map((unit) => {
                    const page = pageMap.get(unit.unitNumber);
                    const stars = page?.progress?.completed ? (page.progress.masteryStars ?? 0) : 0;
                    const previous = unit.unitNumber === 1 ? null : pageMap.get(unit.unitNumber - 1);
                    const unlocked = unit.unitNumber === 1 || Boolean(previous?.progress?.completed);
                    const status = page?.progress?.completed ? "completed" : unit.unitNumber === nextUnit ? "current" : unlocked ? "available" : "locked";
                    const unitLessonCount = lessonCountFor(page?.coreWordCount ?? 0, page?.progress?.lessonCount);
                    const unitNextLesson = nextLessonFor(page);
                    const unitReviewDue = (page?.progress?.completedLessons ?? 0) > (page?.progress?.reviewedLessons ?? 0);
                    const partialLabel = page?.progress && !page.progress.completed
                      ? unitReviewDue ? `Review lesson ${unitNextLesson}` : `Lesson ${unitNextLesson}/${unitLessonCount}`
                      : null;
                    const card = (
                      <>
                        <span className="unit-state-icon" aria-hidden="true">
                          {status === "completed" ? <Check size={18} /> : status === "locked" ? <LockKeyhole size={17} /> : unit.unitNumber}
                        </span>
                        <span className="unit-main">
                          <span className="unit-title-row"><strong>Unit {unit.unitNumber}</strong><span>Page {unit.mushafPage}</span></span>
                          {status === "current" && <span className="progress-track" aria-label="Lessons reviewed"><span style={{ width: Math.min(100, (page?.progress?.reviewedLessons ?? 0) / unitLessonCount * 100) + "%" }} /></span>}
                          <span className="unit-range">{page?.verseRange ?? `Mushaf page ${unit.mushafPage}`}</span>
                        </span>
                        <span className="unit-end">
                          {status === "completed" ? (
                            <span className="unit-stars" aria-label={`${stars} of 3 mastery stars`}>
                              {[1, 2, 3].map((value) => <Star key={value} size={16} fill={value <= stars ? "currentColor" : "none"} />)}
                            </span>
                          ) : (
                            <span className={`unit-status ${status}`}>{partialLabel ?? (status === "current" ? "Current" : status === "locked" ? "Locked" : "Ready")}</span>
                          )}
                          {page?.coreWordCount ? <span className="unit-word-count">{page.coreWordCount} core words</span> : null}
                        </span>
                        {unlocked ? <ChevronRight className="unit-chevron" size={20} /> : null}
                      </>
                    );

                    return unlocked ? (
                      <Link id={status === "current" ? "current-unit" : undefined} className={`path-unit ${status}`} href={`/learn/14/${unit.unitNumber}`} key={unit.unitNumber}>{card}</Link>
                    ) : (
                      <div className={`path-unit ${status}`} key={unit.unitNumber} aria-disabled="true">{card}</div>
                    );
                  })}</LockedItems>
                </div>
              </section>;
            })}
          </div>
        </section>
    </main>
  );
}
