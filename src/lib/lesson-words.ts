// Both lesson creation and the search index must use the same Mushaf order.
export function lessonOccurrences<T extends {
  lexeme: { id: number; englishPrimary: string | null; courseStatus: string };
  curatedEnglish: string | null;
}>(occurrences: T[]) {
  const seen = new Set<number>();
  const words = occurrences.filter(({ lexeme, curatedEnglish }) => {
    if (seen.has(lexeme.id) || (!lexeme.englishPrimary && !curatedEnglish)) return false;
    seen.add(lexeme.id);
    return true;
  });
  const core = words.filter(word => word.lexeme.courseStatus === "CORE");
  return core.length >= 4 ? core : words;
}
