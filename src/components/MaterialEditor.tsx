"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { normalizeTranslation as materialAnswerKey } from "@/lib/sentence-quiz";

type Kind = "SENTENCE" | "WORD" | "OCCURRENCE";
type Content = { english: string; indonesian: string; alternatives: string[]; explanation: string; source: string; sourceUrl: string };
type Item = { id: string; kind: Kind; title: string; arabic: string; reference: string; version: number; content: Content; affectedCount: number };
type Revision = { id: string; version: number; action: string; createdAt: string; editor: string; content: Content };
type Detail = { item: Item; revisions: Revision[]; draft: { content: Content; version: number } | null };
const kinds: { value: Kind; label: string }[] = [{ value: "SENTENCE", label: "Sentence" }, { value: "WORD", label: "Word" }, { value: "OCCURRENCE", label: "Word in context" }];
const fields = [{ key: "english", label: "English" }, { key: "indonesian", label: "Indonesian" }, { key: "alternatives", label: "Accepted alternatives" }, { key: "explanation", label: "Explanation" }, { key: "source", label: "Source" }, { key: "sourceUrl", label: "Source URL" }] as const;
const same = (a: Content, b: Content) => JSON.stringify(a) === JSON.stringify(b);
const endpoint = (item: Pick<Item, "kind" | "id">) => `/api/admin/materials/${item.kind}/${encodeURIComponent(item.id)}`;
const message = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Please try again.";
async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${body?.error || `Request failed (${response.status}).`}${response.status === 409 ? " Your edits are preserved. Close and reopen this material to load the latest version; nothing was overwritten." : ""}`);
  if (!body) throw new Error("The server returned an unreadable response. Please try again.");
  return body as T;
}
function validUrl(value: string) {
  if (!value.trim()) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

export default function MaterialEditor({ initialKind = "SENTENCE", initialId }: { initialKind?: Kind; initialId?: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState("");
  const [filters, setFilters] = useState({ q: "", page: "" });
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState<{ items: Item[]; total: number }>({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState<Pick<Item, "kind" | "id"> | null>(initialId ? { kind: initialKind, id: initialId } : null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setListError("");
    const params = new URLSearchParams({ kind, q: filters.q, offset: String(offset) });
    if (filters.page) params.set("page", filters.page);
    request<{ items: Item[]; total: number }>(`/api/admin/materials?${params}`, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setList(data); })
      .catch((error) => { if (!controller.signal.aborted) setListError(message(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [kind, filters, offset, refresh]);

  return <main className="shell material-library">
    <header className="material-heading"><div><span className="kicker">Editorial workspace</span><h1>Material library</h1><p>Refine translations. Keep every change traceable.</p></div><span className="material-badge">Admin access</span></header>
    <section className="material-catalog" aria-label="Material library">
      <div className="material-kind-switch" role="group" aria-label="Material type">{kinds.map((entry) => <button type="button" key={entry.value} aria-pressed={kind === entry.value} onClick={() => { setKind(entry.value); setOffset(0); }}>{entry.label}</button>)}</div>
      <form className="material-filters" onSubmit={(event) => { event.preventDefault(); setOffset(0); setFilters({ q: query.trim(), page }); }}>
        <label className="material-search">Search materials<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Arabic, translation or reference…" /></label>
        <label>Mushaf page<input type="number" min="262" max="281" step="1" value={page} onChange={(event) => setPage(event.target.value)} placeholder="262–281" /></label>
        <button className="button button-primary" type="submit">Apply filters</button>
      </form>
      <div className="material-list-heading"><h2>{kinds.find((entry) => entry.value === kind)?.label} materials</h2><span role="status">{loading ? "Loading…" : listError ? "Unavailable" : `${list.total} ${list.total === 1 ? "material" : "materials"}`}</span></div>
      {listError ? <div className="material-empty" role="alert"><p>{listError}</p><button className="button button-secondary" onClick={() => setRefresh((value) => value + 1)}>Try again</button></div> : loading ? <p className="material-empty" role="status">Loading your library…</p> : !list.items.length ? <div className="material-empty"><h3>No materials found</h3><p>Try another search, page, or material type.</p></div> : <ul className="material-list">{list.items.map((item) => <li key={`${item.kind}:${item.id}`}><button className="material-row" onClick={() => setSelected({ kind: item.kind, id: item.id })} aria-label={`Edit ${item.title}, ${item.reference}`}><span className="material-row-copy"><small>{item.reference} · v{item.version}</small><strong>{item.title}</strong><span>{item.content.english || "No English translation yet"}</span></span><span className="material-row-arabic" lang="ar" dir="rtl">{item.arabic}</span><span className="material-edit-label">Edit <span aria-hidden="true">↗</span></span></button></li>)}</ul>}
      {!loading && !listError && list.total > 0 ? <nav className="material-pagination" aria-label="Material results"><span>Showing {list.items.length ? offset + 1 : 0}–{offset + list.items.length} of {list.total}</span><div><button type="button" className="button button-secondary" disabled={offset === 0} onClick={() => setOffset((value) => Math.max(0, value - 20))}>Previous</button><button type="button" className="button button-secondary" disabled={!list.items.length || offset + list.items.length >= list.total} onClick={() => setOffset((value) => value + list.items.length)}>Next</button></div></nav> : null}
    </section>
    {selected ? <EditorDialog key={`${selected.kind}:${selected.id}`} selected={selected} onClose={() => setSelected(null)} onPublished={() => { setRefresh((value) => value + 1); router.refresh(); }} /> : null}
  </main>;
}

export function EditorDialog({ selected, onClose, onPublished, activePractice = false }: { selected: Pick<Item, "kind" | "id">; onClose: () => void; onPublished: () => void; activePractice?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [content, setContent] = useState<Content | null>(null);
  const [baseline, setBaseline] = useState<Content | null>(null);
  const [alternatives, setAlternatives] = useState("");
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState<"edit" | "preview" | "history">("edit");
  const [restore, setRestore] = useState<Revision | null>(null);
  const dirty = !!content && !!baseline && (!same(content, baseline) || alternatives !== baseline.alternatives.join("\n"));
  const unsaved = dirty || busy;
  const proposed = restore?.content ?? content;
  const urlInvalid = !!proposed && !validUrl(proposed.sourceUrl);

  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    node?.showModal(); document.body.style.overflow = "hidden";
    return () => { node?.close(); document.body.style.overflow = overflow; if (previous instanceof HTMLElement) previous.focus(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    request<Detail>(endpoint(selected), { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      const value = data.draft?.content ?? data.item.content;
      setDetail(data); setContent(value); setBaseline(value); setAlternatives(value.alternatives.join("\n")); setVersion(data.draft?.version ?? data.item.version);
    }).catch((err) => { if (!controller.signal.aborted) setError(message(err)); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selected, retry]);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
  function close() {
    if (busy) return;
    if (!dirty || window.confirm("Discard your unsaved changes and close this material?")) onClose();
  }
  function change(key: keyof Content, value: string) {
    if (!content) return;
    setRestore(null); setNotice("");
    if (key === "alternatives") setAlternatives(value);
    setContent({ ...content, [key]: key === "alternatives" ? value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) : value });
  }
  function keepPublishedTranslation() {
    if (!detail || !content) return;
    const published = detail.item.content.english.trim();
    const key = materialAnswerKey(published);
    if (!key || [content.english, ...content.alternatives].some((value) => materialAnswerKey(value) === key)) return;
    change("alternatives", [...content.alternatives, published].join("\n"));
  }
  async function save(action: "DRAFT" | "PUBLISH" | "ROLLBACK") {
    if (!detail || !content || busy || (action !== "DRAFT" && view !== "preview")) return;
    const target = action === "ROLLBACK" ? restore?.content : content;
    if (!target || !validUrl(target.sourceUrl)) { setError("Use a valid HTTPS source URL, or leave it blank."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request<{ item: Item; draft?: Detail["draft"]; revisions?: Revision[] }>(endpoint(selected), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, version, ...(action === "ROLLBACK" ? { revisionId: restore?.id } : { content: target }) }) });
      const draft = action === "DRAFT" ? result.draft ?? { content: target, version: result.item.version } : result.draft ?? null;
      const nextContent = draft?.content ?? result.item.content;
      setDetail({ item: result.item, draft, revisions: result.revisions ?? detail.revisions });
      setContent(nextContent); setBaseline(nextContent); setAlternatives(nextContent.alternatives.join("\n")); setVersion(draft?.version ?? result.item.version); setRestore(null); setView("edit");
      setNotice(action === "DRAFT" ? "Draft saved. Published material is unchanged." : action === "ROLLBACK" ? "Revision restored and published." : "Changes published successfully.");
      if (action !== "DRAFT") onPublished();
      // History is optional in mutation responses; refresh it without replacing editor content.
      if (!result.revisions) {
        try { const latest = await request<Detail>(endpoint(selected)); setDetail((current) => current ? { ...current, revisions: latest.revisions } : current); }
        catch { setNotice((current) => `${current} Reopen this material to reload revision history.`); }
      }
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="material-dialog" aria-labelledby="material-dialog-title" aria-describedby="material-dialog-description" onCancel={(event) => { event.preventDefault(); close(); }}>
    <header className="material-dialog-heading"><div><span className="kicker">{detail ? `${detail.item.reference} · Revision v${detail.item.version}` : "Material editor"}</span><h2 id="material-dialog-title">{detail?.item.title ?? "Open material"}</h2><p id="material-dialog-description">{activePractice ? "Published changes apply to all learners in new practice sessions. The current session keeps its saved answer key." : "Review, save a draft, or publish a new version for all learners."}</p></div><button type="button" className="material-close" aria-label="Close editor" disabled={busy} onClick={close}>×</button></header>
    <div className="material-dialog-body" aria-busy={busy || loading}>
      {error ? <div className="material-error" role="alert">{error}{!detail && !loading ? <button className="button button-secondary" onClick={() => setRetry((value) => value + 1)}>Try again</button> : null}</div> : null}
      {notice ? <p className="material-success" role="status">{notice}</p> : null}
      {loading ? <p role="status">Loading material and revisions…</p> : detail && content && proposed ? <>
        <section className="material-arabic-panel" aria-label="Original Arabic, read only"><span className="section-label">Original Arabic · read only</span><p lang="ar" dir="rtl">{detail.item.arabic}</p></section>
        {detail.item.kind === "SENTENCE" && view === "edit" && detail.item.content.english && ![content.english, ...content.alternatives].some((value) => materialAnswerKey(value) === materialAnswerKey(detail.item.content.english)) ? <button type="button" className="button button-secondary" disabled={busy} onClick={keepPublishedTranslation}>Keep previous translation as an accepted alternative</button> : null}
        {detail.item.kind === "WORD" && detail.item.affectedCount > 1 ? <p className="material-warning" role="note">Shared word: publishing or restoring this material affects {detail.item.affectedCount} occurrences. Review the translation in context before continuing.</p> : null}
        <nav className="material-editor-nav" aria-label="Editor views">{(["edit", "preview", "history"] as const).map((tab) => <button type="button" key={tab} aria-current={view === tab ? "page" : undefined} disabled={busy} onClick={() => { setView(tab); if (tab !== "preview") setRestore(null); }}>{tab === "edit" ? "Edit content" : tab === "preview" ? "Publication preview" : `History (${detail.revisions.length})`}</button>)}</nav>
        {view === "edit" ? <div className="material-form-grid">{fields.map(({ key, label }) => <label key={key} className={key === "explanation" || key === "alternatives" ? "material-field-wide" : ""}>{label}{key === "sourceUrl" ? <input aria-label={label} type="url" value={content.sourceUrl} disabled={busy} aria-invalid={urlInvalid} aria-describedby="material-source-help" onChange={(event) => change(key, event.target.value)} placeholder="https://" /> : <textarea aria-label={label} rows={key === "explanation" ? 5 : 3} value={key === "alternatives" ? alternatives : content[key]} disabled={busy} onChange={(event) => change(key, event.target.value)} />}{key === "alternatives" ? <small>One accepted alternative per line.</small> : null}{key === "sourceUrl" ? <small id="material-source-help">Required for publication. Use a complete HTTPS URL.{urlInvalid ? " This URL is invalid." : ""}</small> : null}</label>)}</div> : view === "preview" ? <section aria-label="Publication review"><div className="material-review-heading"><h3>{restore ? `Restore revision v${restore.version}` : "Review your changes"}</h3><p>{restore ? "Confirming will publish this earlier content as a new version." : "Compare the published material with the version learners will see."}</p></div><div className="material-comparison"><div><h4>Before · published</h4><ContentPreview content={detail.item.content} /></div><div><h4>After · {restore ? "restored revision" : "proposed publication"}</h4><ContentPreview content={proposed} /></div></div><div className="material-sample"><span className="section-label">Learner preview · {detail.item.reference}</span><p className="material-sample-arabic" lang="ar" dir="rtl">{detail.item.arabic}</p><p>{proposed.english || "No English translation"}</p></div>{urlInvalid ? <p className="material-error" role="alert">The source URL must use HTTPS. Update the content before publishing.</p> : null}</section> : <section className="material-history" aria-label="Revision history"><p className="helper">Restoring creates a new published version. You will review it first.</p>{detail.revisions.length ? <ol>{detail.revisions.map((revision) => <li key={revision.id}><div><strong>Version {revision.version} <span className="material-badge">{revision.action}</span></strong><p>{revision.editor} · <time dateTime={revision.createdAt}>{new Date(revision.createdAt).toLocaleString()}</time></p><p>{revision.content.english || "No English translation"}</p></div><button type="button" className="button button-secondary" disabled={busy || revision.action === "DRAFT"} onClick={() => { if (dirty && !window.confirm("Restoring this revision will replace your unsaved edits if you confirm publication. Continue to preview?")) return; setRestore(revision); setView("preview"); }}>Review restore</button></li>)}</ol> : <p>No revisions yet.</p>}</section>}
      </> : null}
    </div>
    <footer className="material-dialog-footer"><span role="status">{busy ? "Saving…" : dirty ? "Unsaved changes" : detail?.draft ? "Saved draft" : "Published version"}</span><div><button type="button" className="button button-secondary" disabled={busy} onClick={close}>Close</button>{detail && content && !loading ? <>{!restore ? <button type="button" className="button button-secondary" disabled={busy || urlInvalid} onClick={() => void save("DRAFT")}>Save draft</button> : null}{view === "preview" ? <button type="button" className="button button-primary" disabled={busy || urlInvalid} onClick={() => void save(restore ? "ROLLBACK" : "PUBLISH")}>{restore ? "Confirm restore & publish" : "Confirm publication"}</button> : <button type="button" className="button button-primary" disabled={busy || urlInvalid} onClick={() => { setRestore(null); setView("preview"); }}>Preview publication</button>}</> : null}</div></footer>
  </dialog>;
}

function ContentPreview({ content }: { content: Content }) {
  return <dl className="material-content-preview">{fields.map(({ key, label }) => <div key={key}><dt>{label}</dt><dd>{key === "alternatives" ? content.alternatives.join("\n") || "—" : content[key] || "—"}</dd></div>)}</dl>;
}
