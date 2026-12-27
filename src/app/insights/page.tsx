import Link from "next/link";
import { ArrowLeft, Award, Check, ChevronRight } from "lucide-react";
import { CardView } from "@/components/Flashcards";
import StudyGoal from "@/components/StudyGoal";
import { getInsights } from "@/lib/insights";
import { getLearnerId } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Insights" };
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const percent = (n: number | null) => n === null ? "—" : n + "%";

function Meter({ name, value, max, label }: { name: string; value: number; max: number; label: string }) {
  return <div className="report-meter">
    <span>{name}</span><strong>{label}</strong>
    <div className="progress-track"><span style={{ width: max ? 100 * value / max + "%" : "0%" }} /></div>
  </div>;
}

export default async function Insights() {
  const data = await getInsights(await getLearnerId());
  const { days, current, previous, levels, best, streak, hardest, units } = data;
  const missedCards = hardest.flatMap(({ lexemeId, lexeme, wrongCount }) => lexeme.englishPrimary ? [{
    id: String(lexemeId), reference: "Most missed words", arabic: lexeme.arabicDisplay,
    english: lexeme.englishPrimary, note: wrongCount + (wrongCount === 1 ? " mistake" : " mistakes")
  }] : []);
  const total = levels.reduce((sum, row) => sum + row._count, 0);
  const mastered = levels.find(row => row.masteryLevel === "MASTERED")?._count ?? 0;
  const achievements = [
    ["First lesson", best.accuracy !== null],
    ["Perfect lesson", best.perfect > 0],
    ["Seven-day streak", streak.best >= 7],
    ["10 words mastered", mastered >= 10],
    ["First unit", units > 0],
    ["All 20 units", units === 20]
  ] as const;
  const max = Math.max(1, ...days.map(d => d.total));
  return <main className="shell insights">
    <Link href="/" className="sentence-back"><ArrowLeft size={16} /> Learn</Link>
    <div className="dashboard-heading"><h1>Insights</h1><StudyGoal /></div>
    <div className="report-grid">
      <section className="report-panel weekly">
        <h2>Last seven days</h2>
        <p className="helper">Vocabulary and sentence attempts · UTC+8</p>
        <dl className="metric-grid">
          <div><dt>Active days</dt><dd>{current.active}/7</dd></div>
          <div><dt>Answers</dt><dd>{current.total}</dd></div>
          <div><dt>Accuracy</dt><dd>{percent(current.accuracy)}</dd></div>
          <div><dt>XP earned</dt><dd>{current.xp}</dd></div>
        </dl>
        <div className="week-bars">
          {days.slice(-7).map(d => <div key={d.day}>
            <strong>{d.total}</strong>
            <div><span style={{ height: 100 * d.total / max + "%" }} /></div>
            <span>{dateFormat.format(new Date(d.day))}</span>
          </div>)}
        </div>
        <p className="helper">Previous seven days · {previous.total} answers · {previous.accuracy === null ? "No score" : percent(previous.accuracy) + " accuracy"} · {previous.xp} XP</p>
      </section>
      <section className="report-panel">
        <h2>Activity calendar</h2>
        <p className="helper">Last 28 days · Colour intensity shows answer count</p>
        <div className="study-calendar">
          {days.slice(0,7).map(d => <span key={d.day}>{new Date(d.day).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" })}</span>)}
          {days.map(d => {
            const label = dateFormat.format(new Date(d.day)) + " · " + d.total + " answers";
            return <span key={d.day} className="calendar-day" title={label} aria-label={label}
              data-level={!d.total ? 0 : d.total / max > .6 ? 3 : d.total / max > .25 ? 2 : 1}>{Number(d.day.slice(-2))}</span>;
          })}
        </div>
        <p className="helper">Current streak · {streak.current} days &nbsp; Best · {streak.best} days</p>
        <Link href="/streak" className="sentence-subnav-link">Streak history <ChevronRight size={16} /></Link>
      </section>
      <section className="report-panel">
        <h2>Word mastery</h2>
        <p className="helper">{total} words practised · {units} of 20 units complete</p>
        {["New", "Learning", "Familiar", "Strong", "Mastered"].map(name => {
          const count = levels.find(row => row.masteryLevel === name.toUpperCase())?._count ?? 0;
          return <Meter key={name} name={name} value={count} max={total} label={String(count)} />;
        })}
        <p className="helper">{!data.remaining ? "Juz 14 complete" : data.estimate
          ? `About ${data.estimate} days left at your pace of first-time lesson reviews over the past 28 days.`
          : "Complete a lesson review to estimate your remaining study time."}</p>
      </section>
      <section className="report-panel">
        <h2>Recall accuracy</h2>
        <p className="helper">Correct answers across all vocabulary attempts</p>
        {Object.entries({ ARABIC_TO_ENGLISH: "Arabic → English", ENGLISH_TO_ARABIC: "English → Arabic", CONTEXT: "Ayah context", "15": "Al-Hijr", "16": "An-Nahl" }).map(([key, name]) => {
          const row = data.recall.find(r => r.label === key);
          return <Meter key={key} name={name} value={row?.correct ?? 0} max={row?.total ?? 0}
            label={row ? row.correct + "/" + row.total + " · " + percent(Math.round(100 * row.correct / row.total)) : "—"} />;
        })}
      </section>
      <section className="report-panel">
        <h2>Accuracy over four weeks</h2>
        <p className="helper">Weekly vocabulary and sentence results</p>
        {data.weeks.map(week => <Meter key={week.firstDay}
          name={dateFormat.format(new Date(week.firstDay)) + " · " + week.total + " answers"}
          value={week.correct} max={week.total} label={percent(week.accuracy)} />)}
      </section>
      <section className="report-panel">
        <h2>Most missed words</h2>
        {hardest.length === 0 && <p className="helper">Words you miss in practice will appear here.</p>}
        <CardView words={missedCards}>
          {hardest.map(word => <div key={word.lexemeId} className="missed-row">
            <span className="arabic" lang="ar" dir="rtl">{word.lexeme.arabicDisplay}</span>
            <span>{word.lexeme.englishPrimary}</span><small>{word.wrongCount} missed</small>
          </div>)}
        </CardView>
        <Link className="sentence-subnav-link" href="/review?scope=weak-list">Review weak words <ChevronRight size={16} /></Link>
      </section>
      <section className="report-panel bests">
        <h2>Personal bests</h2>
        <p>Lesson accuracy · <strong>{best.accuracy === null ? "—" : percent(Math.round(100 * best.accuracy))}</strong></p>
        <p>Fastest average correct answer · <strong>{best.speed === null ? "—" : (best.speed / 1000).toFixed(1) + " s"}</strong></p>
        <h3><Award size={18} /> Achievements</h3>
        <ul className="achievements">{achievements.map(([label, earned]) => <li key={label} data-earned={earned}>
          <span aria-label={earned ? "Earned" : "Not earned"} role="img">{earned && <Check size={14} />}</span>{label}
        </li>)}</ul>
      </section>
    </div>
  </main>;
}
