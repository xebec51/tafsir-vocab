"use client";

import { useState } from "react";
import type { CourseWord } from "@/lib/course";
import ReviewSession from "./ReviewSession";

export default function BookmarkPractice({ rounds, distractors }: { rounds: CourseWord[][]; distractors: CourseWord[] }) {
  // Removing a bookmark mid-session must not shift the remaining questions.
  const [plan] = useState(rounds);
  const [index, setIndex] = useState(0);
  return <ReviewSession key={index} words={plan[index]} mode="saved" distractors={distractors}
    sessionNumber={index + 1} sessionTotal={plan.length}
    onNextRound={index + 1 < plan.length ? () => setIndex(index + 1) : undefined} />;
}
