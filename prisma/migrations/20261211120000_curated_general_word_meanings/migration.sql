ALTER TABLE "Lexeme"
ADD COLUMN "englishManuallyCurated" BOOLEAN NOT NULL DEFAULT false;

-- Existing published WORD documents are explicit editor decisions. Preserve
-- their behavior when quiz resolution starts preferring occurrence glosses.
UPDATE "Lexeme" AS word
SET "englishManuallyCurated" = true
FROM "MaterialDocument" AS document
WHERE document.kind = 'WORD'
  AND document."targetId" = word.id::text
  AND document.published IS NOT NULL;
