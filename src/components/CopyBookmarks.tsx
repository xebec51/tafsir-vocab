"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

type ExportRow = {
  page: number;
  verse: string;
  arabic: string;
  english?: string | null;
  indonesian: string | null;
};

function cell(value?: string | null) {
  const text = value?.replace(/[\t\r\n]+/g, " ").trim() || "—";
  return /^[=+@-]/.test(text) ? "'" + text : text;
}

export default function CopyBookmarks({ rows, page }: { rows: ExportRow[]; page?: number }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const label = page ? "Copy page " + page : "Copy all pages";
  const text = ["Page\tAyah\tArabic\tEnglish\tIndonesia", ...rows.map(row =>
    [String(row.page), row.verse, row.arabic, row.english, row.indonesian].map(cell).join("\t")
  )].join("\n");

  useEffect(() => {
    setState("idle");
  }, [text]);

  useEffect(() => {
    if (state !== "copied") return;
    const timer = window.setTimeout(() => setState("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("manual");
    }
  }

  return <>
    <button type="button" className="button button-secondary" onClick={copy}>
      {state === "copied" ? <Check size={16} /> : <Copy size={16} />}
      <span aria-live="polite">{state === "copied" ? "Copied (" + rows.length + ")" : label}</span>
    </button>
    {state === "manual" && <label className="bookmark-manual">
      Select the text below and use Copy on your device.
      <textarea readOnly rows={5} value={text} onFocus={event => event.currentTarget.select()} />
    </label>}
  </>;
}
