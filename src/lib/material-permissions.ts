import type { MaterialKind } from "@/lib/material-validation";

export function canEditMaterial(role: string | undefined, kind: MaterialKind) {
  return role === "ADMIN" || (role === "SENTENCE_EDITOR" && kind === "SENTENCE");
}
