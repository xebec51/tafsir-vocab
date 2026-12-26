import { NextResponse } from "next/server";
import { z } from "zod";
import { getLearnerId } from "@/lib/session";
import { ensureLearner } from "@/lib/learner";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const learnerId = await getLearnerId();
  const rows = await prisma.wordBookmark.findMany({ where: { learnerId }, select: { occurrenceId: true } });
  return NextResponse.json(rows.map(row => row.occurrenceId), { headers: { "Cache-Control": "private, no-store" } });
}

const change = z.object({ occurrenceId: z.number().int().positive().max(2147483647), saved: z.boolean() }).strict();

export async function PUT(request: Request) {
  const parsed = change.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid bookmark" }, { status: 400 });
  const { occurrenceId, saved } = parsed.data;
  const learnerId = await getLearnerId();
  const data = { learnerId, occurrenceId };
  if (saved) {
    const word = await prisma.wordOccurrence.findFirst({
      where: { id: occurrenceId, page: { juzId: 14 } }, select: { id: true }
    });
    if (!word) return NextResponse.json({ error: "Unknown word" }, { status: 404 });
    await ensureLearner(learnerId);
    await prisma.wordBookmark.createMany({ data: [data], skipDuplicates: true });
  } else {
    await prisma.wordBookmark.deleteMany({ where: data });
  }
  return NextResponse.json({ saved });
}
