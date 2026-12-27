# Juz 14 course data

This directory contains **course-owned curation**, not copied Qur'an API dumps.

The canonical Qur'an text and word occurrences are imported into the database at setup time.
Human-reviewed English meanings and alternatives should be maintained here or in a future admin curation UI.

Recommended workflow:

1. import;
2. morphology enrichment;
3. `npm run data:stats`;
4. review `PROVISIONAL` lexemes page by page;
5. mark reviewed entries `REVIEWED` / `FINAL`.

## Contextual quiz audit

The occurrence risk index covers all 2,499 source tokens on pages 262–281.
Its classifications use Quranic Arabic Corpus (morphology v0.4, copyright
2011 Kais Dukes, GPL, https://corpus.quran.com/download/), together with
the stored Quran Foundation English glosses. Risk flags are conservative:
different translations of a lemma may reflect grammatical variation as well
as polysemy. The inventory is a screening aid, not a complete lexical or
tafsir certification.

`word-context-notes.json` contains manually reviewed occurrence-specific
glosses, accepted equivalents and explanation notes. The grammar reference
for each item is https://corpus.quran.com/wordmorphology.jsp?location=(SURAH:AYAH:WORD).
Original API glosses remain available in the database.

`word-morphology-corrections.json` holds checked corrections to labels derived from
the corpus. `scripts/build-word-explanations.py` applies them to
`word-morphology.json`, so regeneration keeps them.

To regenerate the risk index, export the dedicated database with
`node scripts/with-env.mjs tsx scripts/export-context-audit.ts test-results/context-audit-input.json`
(or invoke the local tsx CLI), and run
`python scripts/audit-contextual-words.py test-results/context-audit-input.json path/to/quranic-corpus-morphology-0.4.txt`.
The script refuses to generate an incomplete inventory.
