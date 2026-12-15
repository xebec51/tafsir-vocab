"use client";

import { useEffect, useState } from "react";
import { Check, Volume2 } from "lucide-react";
import { EnglishPronunciation } from "@/components/PronunciationAudio";
import { ENGLISH_ACCENT_KEY, readEnglishAccent, type EnglishAccent } from "@/lib/speech";

const accents: Array<{ value: EnglishAccent; label: string; detail: string }> = [
  { value: "device", label: "Device default", detail: "Use your browser’s preferred English voice" },
  { value: "en-US", label: "American English", detail: "United States · en-US" },
  { value: "en-GB", label: "British English", detail: "United Kingdom · en-GB" },
  { value: "en-AU", label: "Australian English", detail: "Australia · en-AU" }
];

export default function SpeechSettings() {
  const [accent, setAccent] = useState<EnglishAccent>("device");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    setAccent(readEnglishAccent());
    if (!("speechSynthesis" in window)) return;
    const loadVoices = () => setVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
  }, []);

  function chooseAccent(value: EnglishAccent) {
    setAccent(value);
    try { window.localStorage.setItem(ENGLISH_ACCENT_KEY, value); } catch { /* Keep the selection for this page if storage is unavailable. */ }
    window.speechSynthesis?.cancel();
  }

  const selected = accents.find((item) => item.value === accent) ?? accents[0];
  const selectedVoiceAvailable = accent === "device"
    ? voices.some((voice) => voice.lang.toLowerCase().startsWith("en"))
    : voices.some((voice) => voice.lang.toLowerCase() === accent.toLowerCase() || voice.lang.toLowerCase().startsWith(`${accent.toLowerCase()}-`));

  return <section className="settings-panel">
    <div className="settings-panel-heading"><span className="settings-panel-icon"><Volume2 size={20} /></span><div><h2>English pronunciation</h2><p>Choose the accent used by your browser’s speech voice.</p></div></div>
    <fieldset className="accent-options">
      <legend>Preferred accent</legend>
      {accents.map((item) => <label key={item.value} className={`accent-option ${accent === item.value ? "selected" : ""}`}>
        <input type="radio" name="english-accent" value={item.value} checked={accent === item.value} onChange={() => chooseAccent(item.value)} />
        <span className="accent-option-copy"><strong>{item.label}</strong><small>{item.detail}</small></span>
        {accent === item.value ? <Check size={19} aria-hidden="true" /> : null}
      </label>)}
    </fieldset>
    <p className={`accent-availability ${voices.length && !selectedVoiceAvailable ? "accent-unavailable" : ""}`} role="status">
      {voices.length === 0 ? "Voice availability is provided by your browser and device." : selectedVoiceAvailable ? `A ${selected.label.toLowerCase()} voice is available on this device.` : `No ${selected.label.toLowerCase()} voice was found. Your browser may use its default English voice instead.`}
    </p>
    <div className="accent-sample"><div><strong>Try it</strong><span>The verses are clear.</span></div><EnglishPronunciation text="The verses are clear." /></div>
  </section>;
}
