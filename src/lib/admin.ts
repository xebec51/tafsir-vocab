import { getCurrentIdentity } from "@/lib/session";
import { canEditMaterial } from "@/lib/material-permissions";
import type { MaterialKind } from "@/lib/material-validation";

export class AdminError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function requireAdmin() {
  const identity = await getCurrentIdentity();
  if (!identity) throw new AdminError("Sign in to access the material editor.", 401);
  if (identity.user.role !== "ADMIN") throw new AdminError("Only an administrator can edit shared learning material.", 403);
  return identity.user;
}

export async function requireMaterialEditor(kind: MaterialKind) {
  const identity = await getCurrentIdentity();
  if (!identity) throw new AdminError("Sign in to access the material editor.", 401);
  if (!canEditMaterial(identity.user.role, kind)) {
    throw new AdminError("You do not have permission to edit this material.", 403);
  }
  return identity.user;
}
