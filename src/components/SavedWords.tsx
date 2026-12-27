import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getLearnerId } from "@/lib/session";
import { getCourseDistractorWords, type CourseWord } from "@/lib/course";
import { resolveWordQuizContent } from "@/lib/word-content";
import ReviewOptions from "./ReviewOptions";
import BookmarkPractice from "./BookmarkPractice";
import CopyBookmarks from "./CopyBookmarks";
import WordBookmark from "./WordBookmark";
import WordExplanation from "./WordExplanation";

export default async function SavedWords({ page, round, cards }: { page: number; round: number; cards: boolean }) {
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
  const selected = visible.flatMap(index => groups.get(index)!);
  const quizHref = href + "&round=1";
  if ((round === 1 || cards) && selected.length) {
    // Only quizzes key questions by lexeme. Cards preserve each bookmarked ayah.
    const rounds: CourseWord[][] = [];
    if (!cards) {
      for (const word of selected) {
        const batch = rounds.find(items => items.length < 100 && !items.some(item => item.lexemeId === word.lexemeId));
        if (batch) batch.push(word);
        else rounds.push([word]);
      }
    }
    return <>
      <div className="bookmark-heading">
        <h1>{groups.has(page) ? "Page " + page + " bookmarks" : "All bookmarks"}</h1>
        <Link className="button button-secondary" prefetch={false} href={href}>Back to bookmarks</Link>
      </div>
      <ReviewOptions words={selected} cards={cards} href={quizHref}>
        {!cards && <BookmarkPractice key={href} rounds={rounds} distractors={await getCourseDistractorWords(learnerId, 40)} />}
      </ReviewOptions>
    </>;
  }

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
      <div className="toolbar bookmark-actions">
        <Link href={quizHref} className="button button-primary" prefetch={false}>Review bookmarks ({selected.length})</Link>
        <Link href={quizHref + "&view=cards"} className="button button-secondary" prefetch={false}>Flashcards ({selected.length})</Link>
      </div>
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
