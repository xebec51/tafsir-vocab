import type { Metadata, Viewport } from "next";
import { Amiri_Quran } from "next/font/google";
import AppHeader from "@/components/AppHeader";
import AccountProvider from "@/components/AccountProvider";
import AppShell from "@/components/AppShell";
import { INSTALL_INIT_SCRIPT } from "@/lib/pwa";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { StudyPreferences } from "@/components/StudyPreferences";
import { StudyTimer } from "@/components/StudyGoal";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import "./study.css";
import "./practice.css";
import "./search.css";
import "./app.css";

const arabicFont = Amiri_Quran({
  subsets: ["arabic"],
  weight: "400",
  variable: "--font-arabic-quran",
  display: "swap"
});

export const metadata: Metadata = {
  title: { default: "TafsirVocab", template: "%s | TafsirVocab" },
  description: "Qur'anic vocabulary training for English Tafsir.",
  applicationName: "TafsirVocab",
  appleWebApp: { capable: true, title: "TafsirVocab", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" }],
    apple: "/icons/apple-touch-icon.png"
  }
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  // Lets the app use the full screen on phones; the CSS adds the safe-area insets.
  viewportFit: "cover"
};

export const preferredRegion = "sin1";

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={arabicFont.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `${THEME_INIT_SCRIPT};${INSTALL_INIT_SCRIPT}` }} /></head>
      <body><AccountProvider><StudyPreferences><StudyTimer /><AppHeader /><AppShell />{children}</StudyPreferences></AccountProvider></body>
    </html>
  );
}
