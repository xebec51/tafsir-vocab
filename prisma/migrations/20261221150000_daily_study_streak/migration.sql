CREATE TABLE "DailyStudy" (
    "learnerId" TEXT NOT NULL,
    "studyDate" DATE NOT NULL,
    CONSTRAINT "DailyStudy_pkey" PRIMARY KEY ("learnerId", "studyDate"),
    CONSTRAINT "DailyStudy_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "Learner"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Restore actual recorded study days, including older lesson completions.
INSERT INTO "DailyStudy" ("learnerId", "studyDate")
SELECT "learnerId", ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Singapore')::date
FROM "Attempt"
UNION
SELECT "learnerId", ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Singapore')::date
FROM "SentenceQuizAttempt"
UNION
SELECT "learnerId", ("lastStudiedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Singapore')::date
FROM "PageProgress" WHERE "lastStudiedAt" IS NOT NULL
UNION
SELECT id, ("lastStudyDate" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Singapore')::date
FROM "Learner" WHERE "lastStudyDate" IS NOT NULL
ON CONFLICT DO NOTHING;
