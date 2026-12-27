import Link from "next/link";
import type { ReactNode } from "react";
import type { CourseWord } from "@/lib/course";
import Flashcards from "./Flashcards";

export default function ReviewOptions({ words, cards, href, nextHref, children }: {
  words: CourseWord[];
  cards: boolean;
  href: string;
  nextHref?: string;
  children: ReactNode;
}) {
  if (!words.length) return children;
  // Only mount the graded session when requested. Each deck keeps occurrence order.
  return <div className="review-options">
    <nav className="switch-row lesson-view card-options" aria-label="Review format">
      <Link href={href} prefetch={false} aria-current={!cards ? "page" : undefined}>Quiz</Link>
      <Link href={href + "&view=cards"} prefetch={false} aria-current={cards ? "page" : undefined}>Flashcards</Link>
    </nav>
    {cards ? <Flashcards key={href} words={words} finish={
      <div className="toolbar centered">
        {nextHref && <Link className="button button-primary" href={nextHref + "&view=cards"}>Next deck</Link>}
        <Link className="button button-secondary" href={href}>Start quiz</Link>
      </div>
    } /> : children}
  </div>;
}
