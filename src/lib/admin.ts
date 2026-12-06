import { getCurrentIdentity } from "@/lib/session";

export class AdminError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function requireAdmin() {
  const identity = await getCurrentIdentity();
  if (!identity) throw new AdminError("Sign in to access the material editor.", 401);
  if (identity.user.role !== "ADMIN") throw new AdminError("Only an administrator can edit shared learning material.", 403);
  return identity.user;
}
