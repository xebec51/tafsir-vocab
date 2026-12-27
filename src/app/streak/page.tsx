import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLearnerId } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { streakHistory, studyDateKey } from "@/lib/daily-streak";
import StreakCalendar from "./StreakCalendar";
import "./streak.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Streak history" };

export default async function StreakPage() {
  const learner = await prisma.learner.findUnique({
    where: { id: await getLearnerId() },
    select: { lastStudyDate: true, studyDays: { select: { studyDate: true } } }
  });
  const dates = learner?.studyDays.map(row => row.studyDate.toISOString().slice(0, 10)) ?? [];
  if (learner?.lastStudyDate) dates.push(studyDateKey(learner.lastStudyDate));

  return <main className="shell streak-history">
    <Link href="/" className="sentence-back"><ArrowLeft size={16} /> Learn</Link>
    <h1>Streak history</h1>
    <StreakCalendar {...streakHistory(dates)} />
  </main>;
}
