import { NextResponse } from "next/server";
import { AdminError, requireMaterialEditor } from "@/lib/admin";
import { changeMaterial, materialDetail } from "@/lib/materials";
import { MaterialKind } from "@/lib/material-validation";

type Context = { params: Promise<{ kind: string; id: string }> };
function failure(cause: unknown) {
  return NextResponse.json({ error: cause instanceof AdminError ? cause.message : "Material could not be saved or loaded. Please retry." }, { status: cause instanceof AdminError ? cause.status : 500 });
}
async function target(context: Context) {
  const params = await context.params;
  const kind = MaterialKind.safeParse(params.kind);
  if (!kind.success || params.id.length > 100) throw new AdminError("Invalid material identifier.");
  return { kind: kind.data, id: params.id };
}
export async function GET(_request: Request, context: Context) {
  try {
    const { kind, id } = await target(context);
    await requireMaterialEditor(kind);
    return NextResponse.json(await materialDetail(kind, id), { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) { return failure(cause); }
}
export async function POST(request: Request, context: Context) {
  try {
    const { kind, id } = await target(context);
    const user = await requireMaterialEditor(kind);
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) throw new AdminError("Cross-origin changes are not allowed.", 403);
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") throw new AdminError("Use a JSON request.", 415);
    if (Number(request.headers.get("content-length") ?? 0) > 100000) throw new AdminError("Material is too large.", 413);
    const reader = request.body?.getReader();
    if (!reader) throw new AdminError("Provide material content.");
    const chunks: Uint8Array[] = []; let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 100000) { await reader.cancel(); throw new AdminError("Material is too large.", 413); }
      chunks.push(value);
    }
    let body: unknown;
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new AdminError("Invalid JSON request."); }
    return NextResponse.json(await changeMaterial(user.id, kind, id, body), { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) { return failure(cause); }
}
