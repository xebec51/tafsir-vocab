"use client";

import { useState } from "react";
import type { CourseWord } from "@/lib/course";
import ReviewSession from "./ReviewSession";

const ROUND_SIZE = 100;

/** Splits a chosen set into rounds. The words stay fixed, because each answer can change which words match the filter. */
export default function RoundPractice({ words, distractors, weak }: { words: CourseWord[]; distractors: CourseWord[]; weak: boolean }) {
  const [rounds] = useState(() => {
    const count = Math.max(1, Math.ceil(words.length / ROUND_SIZE));
    return Array.from({ length: count }, (_, index) => words.slice(Math.floor(index * words.length / count), Math.floor((index + 1) * words.length / count)));
  });
  const [index, setIndex] = useState(0);
  return <ReviewSession key={index} words={rounds[index]} distractors={distractors} mode="custom" weak={weak}
    sessionNumber={index + 1} sessionTotal={rounds.length}
    onNextRound={index + 1 < rounds.length ? () => setIndex(index + 1) : undefined} />;
}
