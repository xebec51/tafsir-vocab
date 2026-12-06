-- Parse historical text defensively: malformed alternatives must not abort deployment.
CREATE OR REPLACE FUNCTION pg_temp.word_alternatives(raw TEXT) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE parsed JSONB;
BEGIN
  parsed := raw::jsonb;
  IF jsonb_typeof(parsed) = 'array' THEN RETURN parsed; END IF;
  RETURN '[]'::jsonb;
EXCEPTION WHEN OTHERS THEN RETURN '[]'::jsonb;
END;
$$;

-- Keep ordinality, unknown fields, existing frozen keys, and even unresolved entries.
WITH frozen AS (
  SELECT s.id, jsonb_agg(
    CASE WHEN w.id IS NULL OR meaning.english IS NULL OR jsonb_typeof(a.q) <> 'object' THEN a.q
    ELSE a.q
      || CASE WHEN NOT a.q ? 'expected' THEN jsonb_build_object('expected', CASE WHEN a.q->>'type' = 'ENGLISH_TO_ARABIC' THEN w.arabic ELSE meaning.english END) ELSE '{}'::jsonb END
      || CASE WHEN NOT a.q ? 'accepted' THEN jsonb_build_object('accepted', CASE WHEN a.q->>'type' = 'ENGLISH_TO_ARABIC' THEN jsonb_build_array(w.arabic) ELSE answers.accepted END) ELSE '{}'::jsonb END
      || CASE WHEN NOT a.q ? 'display' THEN jsonb_build_object('display', jsonb_build_object(
        'lexemeId', w."lexemeId", 'occurrenceId', w.id, 'arabic', w.arabic,
        'english', meaning.english, 'alternatives', answers.accepted,
        'indonesian', COALESCE(w."curatedIndonesian", l.indonesian, w."sourceIndonesian"),
        'contextArabic', w."contextArabic", 'verseKey', w."verseKey", 'audioUrl', w."audioUrl"
      )) ELSE '{}'::jsonb END
    END ORDER BY a.n
  ) AS plan
  FROM "StudySession" s
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s."questionPlan") = 'array' THEN s."questionPlan" ELSE '[]'::jsonb END) WITH ORDINALITY a(q, n)
  LEFT JOIN "WordOccurrence" w ON w.id::text = a.q->>'occurrenceId' AND w."lexemeId"::text = a.q->>'lexemeId'
  LEFT JOIN "Lexeme" l ON l.id = w."lexemeId"
  CROSS JOIN LATERAL (SELECT COALESCE(w."curatedEnglish", l."englishPrimary") AS english,
    CASE WHEN w."curatedAlternatives" IS NOT NULL AND jsonb_typeof(w."curatedAlternatives") = 'array' THEN w."curatedAlternatives"
         WHEN w."curatedAlternatives" IS NOT NULL OR w."curatedEnglish" IS NOT NULL THEN '[]'::jsonb
         ELSE pg_temp.word_alternatives(l."englishAlternatives") END AS alternatives) meaning
  CROSS JOIN LATERAL (SELECT jsonb_build_array(meaning.english) || COALESCE((
    SELECT jsonb_agg(value ORDER BY n) FROM jsonb_array_elements(meaning.alternatives) WITH ORDINALITY alt(value, n)
    WHERE jsonb_typeof(value) = 'string' AND length(trim(value #>> '{}')) > 0
  ), '[]'::jsonb) AS accepted) answers
  WHERE s.status = 'ACTIVE'
  GROUP BY s.id
)
UPDATE "StudySession" s SET "questionPlan" = frozen.plan
FROM frozen WHERE s.id = frozen.id AND s."questionPlan" IS DISTINCT FROM frozen.plan;
