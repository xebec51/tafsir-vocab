import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getLearnerId } from "@/lib/session";
import { getCourseDistractorWords, type CourseWord } from "@/lib/course";
import { resolveWordQuizContent } from "@/lib/word-content";
import BookmarkPractice from "./BookmarkPractice";
import CopyBookmarks from "./CopyBookmarks";
import WordBookmark from "./WordBookmark";
import WordExplanation from "./WordExplanation";

export default async function SavedWords({ page, round }: { page: number; round: number }) {
  const learnerId = await getLearnerId();
  const rows = await prisma.wordBookmark.findMany({
    where: { learnerId, occurrence: { page: { juzId: 14 } } },
    select: { occurrence: { include: { lexeme: true, page: { select: { mushafPage: true } } } } },
    orderBy: [{ occurrence: { surah: "asc" } }, { occurrence: { ayah: "asc" } }, { occurrence: { wordPosition: "asc" } }]
  });
  const groups = new Map<number, CourseWord[]>();
  for (const { occurrence } of rows) {
    const { lexeme, page: { mushafPage } } = occurrence;
    const content = resolveWordQuizContent(occurrence, lexeme);
    if (!content.english) continue;
    const group = groups.get(mushafPage) ?? [];
    group.push({
      occurrenceId: occurrence.id, lexemeId: lexeme.id, location: occurrence.location,
      verseKey: occurrence.verseKey, arabic: occurrence.arabic, contextArabic: occurrence.contextArabic,
      ...content, english: content.english, audioUrl: occurrence.audioUrl, transliteration: occurrence.transliteration,
      root: lexeme.root, lemma: lexeme.lemma, partOfSpeech: lexeme.partOfSpeech,
      courseStatus: lexeme.courseStatus, masteryLevel: "NEW"
    });
    groups.set(mushafPage, group);
  }

  const pages = [...groups.keys()];
  const visible = groups.has(page) ? [page] : pages;
  const href = "/review?scope=saved" + (groups.has(page) ? "&page=" + page : "");
  // The review engine keys questions by lexeme. Keep repeated occurrences in separate rounds.
  const rounds: CourseWord[][] = [];
  for (const index of visible) {
    for (const word of groups.get(index)!) {
      const batch = rounds.find(items => items.length < 100 && !items.some(item => item.lexemeId === word.lexemeId));
      if (batch) batch.push(word);
      else rounds.push([word]);
    }
  }
  if (round === 1 && rounds.length) return <>
    <Link className="button button-secondary" href={href}>Back to bookmarks</Link>
    <BookmarkPractice key={href} rounds={rounds} distractors={await getCourseDistractorWords(learnerId, 40)} />
  </>;

  const exportRows = rows.map(({ occurrence }) => {
    const { english, indonesian } = resolveWordQuizContent(occurrence, occurrence.lexeme);
    return { page: occurrence.page.mushafPage, verse: occurrence.verseKey, arabic: occurrence.arabic, english, indonesian };
  });
  return <>
    <div className="bookmark-heading">
      <h1>Bookmarks</h1>
      {exportRows.length > 0 && <CopyBookmarks rows={exportRows} />}
    </div>
    {!pages.length ? <div className="empty-state"><h2>No bookmarks yet</h2>
      <p>Tap Bookmark during a vocabulary quiz to save a word with its ayah.</p>
      <Link href="/" className="button button-primary">Start learning</Link></div> : <>
      <nav className="review-session-picker" aria-label="Filter bookmarks by Mushaf page">
        <Link href="/review?scope=saved" className={groups.has(page) ? "" : "active"}>All pages</Link>
        {pages.map(index => <Link key={index} className={page === index ? "active" : ""}
          href={"/review?scope=saved&page=" + index}>Page {index}<span>{groups.get(index)!.length} saved</span></Link>)}
      </nav>
      <Link href={href + "&round=1"} className="button button-primary" prefetch={false}>
        Review bookmarks ({visible.reduce((count, index) => count + groups.get(index)!.length, 0)})
      </Link>
      <div className="bookmark-list">{visible.map(index => <section key={index} className="ayah-card">
        <div className="bookmark-heading">
          <h2>Page {index}</h2>
          <CopyBookmarks page={index} rows={exportRows.filter(row => row.page === index)} />
        </div>
        <div className="ayah-word-grid">{groups.get(index)!.map(word => <article className="ayah-word-chip" key={word.occurrenceId}>
          <div className="bookmark-row"><span className="verse-tag">Ayah {word.verseKey}</span><WordBookmark id={word.occurrenceId} refresh /></div>
          <span className="arabic-small" lang="ar" dir="rtl">{word.arabic}</span>
          <strong>{word.english}</strong>
          <span>{word.indonesian || "—"}</span>
          <WordExplanation occurrenceId={word.occurrenceId} arabic={word.arabic} english={word.english} />
        </article>)}</div>
      </section>)}</div>
    </>}
  </>;
}
