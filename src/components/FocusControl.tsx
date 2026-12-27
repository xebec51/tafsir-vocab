"use client";

import { Maximize, Minimize } from "lucide-react";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

export type FocusState = [boolean, Dispatch<SetStateAction<boolean>>];

export default function FocusControl({ state }: { state?: FocusState }) {
  const local = useState(false);
  const [focus, setFocus] = state ?? local;
  const control = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      const card = control.current?.closest(".exercise-card");
      if (!card || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], dialog")) return;
      if (document.querySelector("dialog[open], [aria-modal=true]")) return;
      if (event.key === "Escape") setFocus(false);
      if (event.key.toLowerCase() === "f") setFocus(value => !value);
      if (/^[1-4]$/.test(event.key)) {
        const answer = card.querySelectorAll<HTMLButtonElement>(".choice")[Number(event.key) - 1];
        if (answer && !answer.disabled) {
          event.preventDefault();
          control.current?.blur();
          answer.click();
        }
      }
      if (event.key === "Enter" && !(event.target instanceof Element && event.target.closest("button:not(:disabled), a, summary"))) {
        const next = card.querySelector<HTMLButtonElement>(".feedback-next:not(:disabled)");
        if (next) { event.preventDefault(); next.click(); }
      }
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, [setFocus]);
  return <button ref={control} type="button" className="focus-control" aria-pressed={focus}
    aria-keyshortcuts="f" onClick={() => setFocus(!focus)} title="Focus (F) · Choose 1–4 · Enter to continue · Esc to exit">
    {focus ? <Minimize size={16} /> : <Maximize size={16} />}{focus ? "Exit focus" : "Focus"}
  </button>;
}
