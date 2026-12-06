UPDATE "Lexeme" AS word
SET "reviewStatus" = 'REVIEWED'
FROM "MaterialDocument" AS document
WHERE document.kind = 'WORD'
  AND document."targetId" = word.id::text
  AND document.published IS NOT NULL
  AND word."reviewStatus" = 'PROVISIONAL';
