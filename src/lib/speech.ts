import { readPreferences } from "./preferences";
export type EnglishAccent = "device" | "en-US" | "en-GB" | "en-AU";

export const ENGLISH_ACCENT_KEY = "tv.english-accent.v1";

export function readEnglishAccent(): EnglishAccent {
  if (typeof window === "undefined") return "device";
  try {
    const value = window.localStorage.getItem(ENGLISH_ACCENT_KEY);
    return value === "en-US" || value === "en-GB" || value === "en-AU" ? value : "device";
  } catch { return "device"; }
}

export function speakEnglish(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) return false;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text.trim());
  const voices = window.speechSynthesis.getVoices();
  const accent = readEnglishAccent();
  const voice = accent === "device"
    ? voices.find((candidate) => candidate.default && candidate.lang.toLowerCase().startsWith("en"))
      ?? voices.find((candidate) => candidate.lang.toLowerCase().startsWith("en"))
    : voices.find((candidate) => candidate.lang.toLowerCase() === accent.toLowerCase())
      ?? voices.find((candidate) => candidate.lang.toLowerCase().startsWith(accent.toLowerCase()));
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? (accent === "device" ? "en-US" : accent);
  utterance.rate = 0.82 * Number(readPreferences().speed);
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
  return true;
}
