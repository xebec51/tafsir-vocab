import type { Metadata, Viewport } from "next";
import { Amiri_Quran } from "next/font/google";
import AppHeader from "@/components/AppHeader";
import AccountProvider from "@/components/AccountProvider";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { StudyPreferences } from "@/components/StudyPreferences";
import { StudyTimer } from "@/components/StudyGoal";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import "./study.css";
import "./practice.css";
import "./search.css";

const arabicFont = Amiri_Quran({
  subsets: ["arabic"],
  weight: "400",
  variable: "--font-arabic-quran",
  display: "swap"
});

export const metadata: Metadata = {
  title: { default: "TafsirVocab", template: "%s | TafsirVocab" },
  description: "Qur'anic vocabulary training for English Tafsir."
};

export const viewport: Viewport = {
  colorScheme: "light dark"
};

export const preferredRegion = "sin1";

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={arabicFont.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} /></head>
      <body><AccountProvider><StudyPreferences><StudyTimer /><AppHeader />{children}</StudyPreferences></AccountProvider></body>
    </html>
  );
}
