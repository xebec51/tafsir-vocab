import type { ReactNode } from "react";
import { CardView } from "./Flashcards";

type Segment = {
  id: string;
  verse: { surah: number; ayahNumber: number };
  arabicText: string;
  englishTranslation: string | null;
  indonesianTranslation: string | null;
  audioVerified: boolean;
  audioUrl: string | null;
  contextNote: string | null;
};

export default function SentenceCards({ segments, children }: { segments: Segment[]; children: ReactNode }) {
  const words = segments.flatMap(s => s.englishTranslation ? [{
    id: s.id,
    reference: "Ayah " + s.verse.surah + ":" + s.verse.ayahNumber,
    arabic: s.arabicText,
    english: s.englishTranslation,
    indonesian: s.indonesianTranslation,
    audioUrl: s.audioVerified ? s.audioUrl : null,
    note: s.contextNote
  }] : []);
  return <CardView words={words} label="Sentences">{children}</CardView>;
}
