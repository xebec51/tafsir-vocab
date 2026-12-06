import { NextResponse } from "next/server";
import { requireAdmin, AdminError } from "@/lib/admin";
import { listMaterials } from "@/lib/materials";
import { MaterialKind } from "@/lib/material-validation";

export async function GET(request: Request) {
  try {
    await requireAdmin();
    const search = new URL(request.url).searchParams;
    const kind = MaterialKind.safeParse(search.get("kind") ?? "SENTENCE");
    const page = search.get("page") ? Number(search.get("page")) : undefined;
    const offset = Number(search.get("offset") ?? 0);
    if (!kind.success || (page !== undefined && (!Number.isInteger(page) || page < 262 || page > 281)) || !Number.isInteger(offset) || offset < 0 || offset > 10000) throw new AdminError("Invalid material filter.");
    return NextResponse.json(await listMaterials(kind.data, (search.get("q") ?? "").trim().slice(0, 200), page, offset), { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) { return NextResponse.json({ error: cause instanceof AdminError ? cause.message : "Material could not be loaded." }, { status: cause instanceof AdminError ? cause.status : 500 }); }
}
