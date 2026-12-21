import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { freezeLegacyWordSessions } from "@/lib/word-session-freeze";
import { resolveWordQuizContent, wordContextCorrection } from "@/lib/word-content";
import { AdminError } from "@/lib/admin";
import { canEditMaterial } from "@/lib/material-permissions";
import { MaterialChange, MaterialContent, type MaterialKind, validatePublication } from "@/lib/material-validation";

type DB = Prisma.TransactionClient;
function alternatives(raw: unknown, primary: string) {
  let value = raw;
  if (typeof raw === "string") { try { value = JSON.parse(raw); } catch { value = []; } }
  return Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === "string" && item !== primary))] : [];
}
const empty = { english: "", indonesian: "", alternatives: [] as string[], explanation: "", source: "", sourceUrl: "" };

async function readTarget(db: DB, kind: MaterialKind, id: string) {
  if (kind === "SENTENCE") {
    const value = await db.sentenceSegment.findFirst({ where: { id, page: { juzId: 14 } }, include: { verse: true, page: true } });
    if (!value) throw new AdminError("Sentence not found.", 404);
    const english = value.englishTranslation ?? "";
    return { id, kind, title: `Sentence ${value.segmentOrder}`, arabic: value.arabicText, reference: `Page ${value.page.mushafPage} · ${value.verse.surah}:${value.verse.ayahNumber}`, affectedCount: 1,
      content: { english, indonesian: value.indonesianTranslation ?? "", alternatives: alternatives(value.acceptedAnswers, english), explanation: value.explanation ?? value.contextNote ?? "", source: value.translationSource ?? "", sourceUrl: value.sourceUrl ?? "" } };
  }
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id))) throw new AdminError("Invalid word identifier.", 400);
  if (kind === "WORD") {
    const value = await db.lexeme.findFirst({ where: { id: Number(id), occurrences: { some: { page: { juzId: 14 } } } }, include: { _count: { select: { occurrences: true } } } });
    if (!value) throw new AdminError("Word not found.", 404);
    const english = value.englishPrimary ?? "";
    return { id, kind, title: "General word meaning", arabic: value.arabicDisplay, reference: `Vocabulary ${id}`, affectedCount: value._count.occurrences,
      content: { ...empty, english, indonesian: value.indonesian ?? "", alternatives: alternatives(value.englishAlternatives, english), source: "Quran Foundation word-by-word translation", sourceUrl: "https://quran.com" } };
  }
  const value = await db.wordOccurrence.findFirst({ where: { id: Number(id), page: { juzId: 14 } }, include: { lexeme: true, page: true } });
  if (!value) throw new AdminError("Word occurrence not found.", 404);
  const meaning = resolveWordQuizContent(value, value.lexeme);
  const correction = wordContextCorrection(value.location, value.arabic);
  return { id, kind, title: "Word meaning in this ayah", arabic: value.arabic, reference: `Page ${value.page.mushafPage} · ${value.location}`, affectedCount: 1,
    content: { ...empty, english: meaning.english ?? "", indonesian: meaning.indonesian ?? "", alternatives: meaning.alternatives.filter((answer) => answer !== meaning.english), explanation: correction?.explanation ?? "", source: correction ? "Contextual word gloss, TafsirVocab" : "Quran Foundation word-by-word translation", sourceUrl: `https://quran.com/${value.surah}/${value.ayah}` } };
}

export async function materialDetail(kind: MaterialKind, id: string, db: DB = prisma) {
  const [target, document] = await Promise.all([readTarget(db, kind, id), db.materialDocument.findUnique({ where: { kind_targetId: { kind, targetId: id } }, include: { revisions: { orderBy: { version: "desc" }, take: 50, include: { editor: { select: { displayName: true, username: true } } } } } })]);
  const published = MaterialContent.safeParse(document?.published);
  return { item: { ...target, content: published.success ? published.data : target.content, version: document?.version ?? 0 },
    original: document?.original ?? target.content,
    draft: document?.draft ? { content: document.draft as unknown as MaterialContent, version: document.version } : null,
    revisions: document?.revisions.map((revision) => ({ id: revision.id, version: revision.version, action: revision.action, content: revision.content, createdAt: revision.createdAt, editor: revision.editor.displayName ?? revision.editor.username ?? "Administrator" })) ?? [] };
}

export async function listMaterials(kind: MaterialKind, q: string, page?: number, offset = 0) {
  const ref = /^(\d+):(\d+)$/.exec(q);
  let ids: string[]; let total: number;
  if (kind === "SENTENCE") {
    const where: Prisma.SentenceSegmentWhereInput = { page: { juzId: 14, ...(page ? { mushafPage: page } : {}) }, ...(ref ? { verse: { surah: Number(ref[1]), ayahNumber: Number(ref[2]) } } : q ? { OR: [{ arabicText: { contains: q } }, { englishTranslation: { contains: q, mode: "insensitive" } }] } : {}) };
    const [rows, count] = await Promise.all([prisma.sentenceSegment.findMany({ where, select: { id: true }, orderBy: [{ pageId: "asc" }, { segmentOrder: "asc" }], skip: offset, take: 20 }), prisma.sentenceSegment.count({ where })]);
    ids = rows.map((row) => row.id); total = count;
  } else if (kind === "WORD") {
    const where: Prisma.LexemeWhereInput = { occurrences: { some: { page: { juzId: 14, ...(page ? { mushafPage: page } : {}) }, ...(ref ? { surah: Number(ref[1]), ayah: Number(ref[2]) } : {}) } }, ...(q && !ref ? { OR: [{ arabicDisplay: { contains: q } }, { englishPrimary: { contains: q, mode: "insensitive" } }] } : {}) };
    const [rows, count] = await Promise.all([prisma.lexeme.findMany({ where, select: { id: true }, orderBy: { id: "asc" }, skip: offset, take: 20 }), prisma.lexeme.count({ where })]);
    ids = rows.map((row) => String(row.id)); total = count;
  } else {
    const where: Prisma.WordOccurrenceWhereInput = { page: { juzId: 14, ...(page ? { mushafPage: page } : {}) }, ...(ref ? { surah: Number(ref[1]), ayah: Number(ref[2]) } : q ? { OR: [{ arabic: { contains: q } }, { sourceEnglish: { contains: q, mode: "insensitive" } }, { curatedEnglish: { contains: q, mode: "insensitive" } }, { lexeme: { englishPrimary: { contains: q, mode: "insensitive" } } }] } : {}) };
    const [rows, count] = await Promise.all([prisma.wordOccurrence.findMany({ where, select: { id: true }, orderBy: [{ pageId: "asc" }, { wordPosition: "asc" }], skip: offset, take: 20 }), prisma.wordOccurrence.count({ where })]);
    ids = rows.map((row) => String(row.id)); total = count;
  }
  // A bounded page keeps editor queries and payloads small.
  const [targets, documents] = await Promise.all([
    Promise.all(ids.map((id) => readTarget(prisma, kind, id))),
    prisma.materialDocument.findMany({ where: { kind, targetId: { in: ids } }, select: { targetId: true, version: true, published: true } })
  ]);
  const byTarget = new Map(documents.map((document) => [document.targetId, document]));
  const items = targets.map((target) => {
    const document = byTarget.get(target.id);
    const published = MaterialContent.safeParse(document?.published);
    return { ...target, content: published.success ? published.data : target.content, version: document?.version ?? 0 };
  });
  return { items, total };
}

export async function changeMaterial(editorId: string, kind: MaterialKind, id: string, raw: unknown) {
  const parsed = MaterialChange.safeParse(raw);
  if (!parsed.success) throw new AdminError(parsed.error.issues[0]?.message ?? "Invalid material change.");
  const input = parsed.data;
  return prisma.$transaction(async (tx) => {
    const editor = await tx.user.findUnique({ where: { id: editorId }, select: { role: true } });
    if (!canEditMaterial(editor?.role, kind)) throw new AdminError("You do not have permission to edit this material.", 403);
    const target = await readTarget(tx, kind, id);
    await tx.materialDocument.createMany({ data: [{ kind, targetId: id, original: target.content }], skipDuplicates: true });
    const document = await tx.materialDocument.findUniqueOrThrow({ where: { kind_targetId: { kind, targetId: id } } });
    await tx.$queryRaw`SELECT "id" FROM "MaterialDocument" WHERE "id" = ${document.id} FOR UPDATE`;
    const current = await tx.materialDocument.findUniqueOrThrow({ where: { id: document.id } });
    if (input.version !== current.version) throw new AdminError("This material changed in another tab. Reload it before saving your changes.", 409);
    let content = input.content!;
    if (input.action === "ROLLBACK") {
      const revision = await tx.materialRevision.findFirst({ where: { id: input.revisionId, documentId: current.id, action: { in: ["PUBLISH", "ROLLBACK", "ORIGINAL"] } } });
      if (!revision) throw new AdminError("Published revision not found.", 404);
      content = MaterialContent.parse(revision.content);
    }
    if (input.action !== "DRAFT") {
      try { validatePublication(content, kind); } catch (cause) { throw new AdminError(cause instanceof Error ? cause.message : "Invalid publication."); }
      // Snapshot legacy Word sessions before a changed key can affect their grading.
      if (kind === "WORD" || kind === "OCCURRENCE") {
        await freezeLegacyWordSessions(tx, undefined, kind === "WORD" ? { lexemeId: Number(id) } : { occurrenceId: Number(id) });
      }
      if (kind === "SENTENCE") await tx.sentenceSegment.update({ where: { id }, data: { englishTranslation: content.english, indonesianTranslation: content.indonesian || null, acceptedAnswers: content.alternatives, explanation: content.explanation || null, translationSource: content.source, sourceUrl: content.sourceUrl } });
      else if (kind === "WORD") {
        await tx.lexeme.update({ where: { id: Number(id) }, data: { englishPrimary: content.english, englishAlternatives: JSON.stringify(content.alternatives), indonesian: content.indonesian || null, englishManuallyCurated: true } });
        await tx.lexeme.updateMany({ where: { id: Number(id), reviewStatus: "PROVISIONAL" }, data: { reviewStatus: "REVIEWED" } });
      }
      else await tx.wordOccurrence.update({ where: { id: Number(id) }, data: { curatedEnglish: content.english, curatedIndonesian: content.indonesian || null, curatedAlternatives: content.alternatives } });
    }
    if (!current.version) await tx.materialRevision.create({ data: { documentId: current.id, version: 0, action: "ORIGINAL", content: current.original as Prisma.InputJsonValue, editorId } });
    await tx.materialDocument.update({ where: { id: current.id }, data: { version: { increment: 1 }, ...(input.action === "DRAFT" ? { draft: content } : { published: content, draft: Prisma.DbNull }) } });
    await tx.materialRevision.create({ data: { documentId: current.id, version: current.version + 1, action: input.action, content, editorId } });
    return materialDetail(kind, id, tx);
  }, { timeout: 20000 });
}
