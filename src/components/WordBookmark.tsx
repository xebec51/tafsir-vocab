"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

function useBookmarks() {
  const [ids, setIds] = useState<Set<number> | null>(null);
  const [failed, setFailed] = useState(false);
  const fetching = useRef(false);
  const load = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    setFailed(false);
    try {
      const response = await fetch("/api/bookmarks", { cache: "no-store" });
      if (!response.ok) throw new Error();
      setIds(new Set(await response.json()));
    } catch {
      setFailed(true);
    } finally {
      fetching.current = false;
    }
  }, []);

  async function save(occurrenceId: number, saved: boolean) {
    const response = await fetch("/api/bookmarks", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ occurrenceId, saved }), keepalive: true
    });
    if (!response.ok) throw new Error();
    setIds(previous => {
      const updated = new Set(previous);
      if (saved) updated.add(occurrenceId);
      else updated.delete(occurrenceId);
      return updated;
    });
  }
  return { ids, failed, load, save };
}

const Bookmarks = createContext<ReturnType<typeof useBookmarks> | null>(null);

export function BookmarkProvider({ children }: { children: ReactNode }) {
  return <Bookmarks.Provider value={useBookmarks()}>{children}</Bookmarks.Provider>;
}

export default function WordBookmark({ id, refresh = false }: { id: number; refresh?: boolean }) {
  const { ids, failed, load, save } = useContext(Bookmarks)!;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => { if (!ids && !failed) void load(); }, [ids, failed, load]);
  const saved = ids?.has(id) ?? false;

  async function toggle() {
    if (failed) return load();
    if (pending || !ids) return;
    setPending(true);
    setError(false);
    try {
      await save(id, !saved);
      if (refresh) router.refresh();
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }
  return <button type="button" className="word-bookmark" aria-pressed={saved}
    disabled={pending || (!ids && !failed)} onClick={toggle}
    title={saved ? "Remove bookmark" : "Save to Review bookmarks"}>
    {saved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
    {failed || error ? "Retry bookmark" : pending ? "Saving?" : saved ? "Saved" : "Bookmark"}
  </button>;
}
