import { z } from "zod";

export const MaterialKind = z.enum(["SENTENCE", "WORD", "OCCURRENCE"]);
export type MaterialKind = z.infer<typeof MaterialKind>;
export const MaterialContent = z.object({
  english: z.string().trim().max(12000),
  indonesian: z.string().trim().max(12000),
  alternatives: z.array(z.string().trim().min(1).max(8000)).max(30),
  explanation: z.string().trim().max(12000),
  source: z.string().trim().max(2000),
  sourceUrl: z.union([z.literal(""), z.url().max(2000).refine((value) => value.startsWith("https://"), "Use an HTTPS source URL.")])
}).strict();
export type MaterialContent = z.infer<typeof MaterialContent>;
export const MaterialChange = z.object({
  action: z.enum(["DRAFT", "PUBLISH", "ROLLBACK"]),
  version: z.number().int().min(0),
  content: MaterialContent.optional(),
  revisionId: z.string().min(1).max(100).optional()
}).strict().superRefine((value, ctx) => {
  if (value.action === "ROLLBACK" ? !value.revisionId : !value.content) ctx.addIssue({ code: "custom", message: "Provide the content or revision to restore." });
});

export function materialAnswerKey(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}]/gu, " ").replace(/\s+/g, " ").trim();
}

export function validatePublication(content: MaterialContent, kind: MaterialKind) {
  if (!content.english) throw new Error("An English translation is required before publication.");
  if (kind !== "SENTENCE" && content.english.length > 500) throw new Error("A word meaning must be at most 500 characters.");
  if (!content.source || !content.sourceUrl) throw new Error("Include a source and HTTPS reference before publication.");
  const keys = [content.english, ...content.alternatives].map(materialAnswerKey);
  if (keys.some((key) => !key) || new Set(keys).size !== keys.length) throw new Error("Remove empty or duplicate accepted answers, including the main answer.");
}
