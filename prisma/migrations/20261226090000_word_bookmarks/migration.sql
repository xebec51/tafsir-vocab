CREATE TABLE "WordBookmark" (
  "learnerId" TEXT NOT NULL REFERENCES "Learner"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "occurrenceId" INTEGER NOT NULL REFERENCES "WordOccurrence"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("learnerId", "occurrenceId")
);
CREATE INDEX "WordBookmark_occurrenceId_idx" ON "WordBookmark"("occurrenceId");
