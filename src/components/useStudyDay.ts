"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { studyDateKey } from "@/lib/daily-streak";
import { PROGRESS_UPDATED_EVENT } from "@/lib/progress-client";

export function useStudyDay(today: string) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => router.refresh();
    const checkDay = () => {
      if (studyDateKey(new Date()) !== today) refresh();
    };
    const nextMidnight = Date.parse(`${today}T00:00:00+08:00`) + 86_400_000;
    const timer = window.setTimeout(refresh, Math.max(1000, nextMidnight - Date.now() + 1000));
    document.addEventListener("visibilitychange", checkDay);
    window.addEventListener("focus", checkDay);
    window.addEventListener(PROGRESS_UPDATED_EVENT, refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkDay);
      window.removeEventListener("focus", checkDay);
      window.removeEventListener(PROGRESS_UPDATED_EVENT, refresh);
    };
  }, [router, today]);
}
