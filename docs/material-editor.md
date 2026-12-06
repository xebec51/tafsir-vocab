# Material editor

Administrators can open `/admin/materials` or use **Edit translation & answers**
on a sentence and **Edit meaning in this ayah** / **Edit general meaning** on words.
The header shows **Edit material** only to signed-in administrators.
Permissions are checked against the authenticated PostgreSQL user on every API
request and again inside the write transaction. Signup cannot grant admin access.

## Editing

- Sentence: English/Indonesian translations, accepted typing answers, explanation,
  source title and HTTPS reference. Arabic and verse/page membership are read only.
- Word: general quiz meaning and accepted alternatives for the shared Lexeme.
  The editor displays the number of affected occurrences.
- Word in context: an override for just one WordOccurrence. Original imported
  `sourceEnglish`/`sourceIndonesian` are retained. Quiz progress remains per Lexeme.

Save draft for unfinished work. Drafts are shared within the administrator
workspace but do not change published quizzes. Preview publication compares live
and proposed content and displays a learner example. Publishing requires an
English meaning, source, HTTPS reference, and distinct nonempty accepted answers.
An alternative answer need not repeat the main answer. References must support
manual corrections; an adaptation should be identified as such in the source.

History records the original content, drafts and publications with editor and
timestamp. Restore an original or published revision through its preview; this
creates a new publication instead of erasing history. Drafts can be reopened and
edited, but cannot be restored as a publication without validation.

Version checks return HTTP 409 when another tab changes the same material.
The editor preserves unsaved text on failure. Reopen the material to reconcile
with the latest version. Oversized and unknown fields, cross-origin mutations,
and unauthorized requests are rejected. User-entered text is rendered as text.

## Sessions and import safety

Each new Word and Sentence session stores its answer key and display content in
the server-side question plan. Publishing affects new sessions; attempts and
keys already saved are not recalculated. Old active Word plans are backfilled by
the additive migration, with a publication-time compatibility path for sessions
created by the old deployment during rollout. No XP, progress, SRS, accounts or
Tafsir Notes are reset. Reverting a revision also leaves progress intact.

The original content is retained in MaterialDocument and revision zero.
Imports preserve web-published Lexeme edits and occurrence overrides; the
sentence importer already skips existing segments. The manual sentence CLI
refuses to overwrite web-published revisions. Continue such edits in the web UI.

## Admin provisioning

`npm run admin:create` accepts one JSON line on stdin with `username` and
`password`. It hashes the password using the existing salted scrypt mechanism;
never put credentials in arguments, source files, fixtures, or environment files.
Provisioning requires the dedicated `tafsir_vocab` database and refuses to replace
another account or reset an existing password. Usernames are case-insensitive;
existing email sign-in and signup continue to work unchanged. There is no public
admin provisioning endpoint and no seeded/default administrator credential.

## Verification

Run typecheck, test:core, test:sentences, test:materials, test:words, and build.
Integration/E2E tests require localhost PostgreSQL or an explicitly selected
isolated validation branch (`SENTENCE_TEST_DATABASE=1`); never run fixture tests
against the production database. The editor E2E verifies sign-in, permissions,
draft persistence, publication, history restore, and mobile layout.
