import { createInterface } from "node:readline";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { hashPassword, verifyPassword } from "../src/lib/password";

const db = new PrismaClient();
const Input = z.object({ username: z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_-]{2,39}$/), password: z.string().min(8).max(128) }).strict();
async function main() {
  if (decodeURIComponent(new URL(process.env.DATABASE_URL ?? "").pathname.slice(1)) !== "tafsir_vocab") throw new Error("Use the dedicated TafsirVocab database.");
  // Supply one JSON line over stdin; never pass passwords in command arguments or files.
  if (process.stdin.isTTY) process.stdin.setRawMode(true);
  const lines = createInterface({ input: process.stdin, terminal: false });
  let input: z.infer<typeof Input> | undefined;
  for await (const line of lines) { input = Input.parse(JSON.parse(line)); break; }
  lines.close();
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  process.stdin.pause();
  if (!input) throw new Error("Provide account credentials on stdin.");
  const username = input.username.toLowerCase();
  const existing = await db.user.findUnique({ where: { username } });
  if (existing) {
    if (existing.role !== "ADMIN" || !await verifyPassword(input.password, existing.passwordHash)) throw new Error("This username already exists; no account was changed.");
  } else {
    const passwordHash = await hashPassword(input.password);
    await db.user.create({ data: { username, displayName: input.username, passwordHash, role: "ADMIN", learner: { create: { id: crypto.randomUUID(), displayName: input.username, isAnonymous: false } } } });
  }
  console.log("Administrator account is ready. No password was logged.");
}
main().catch(() => { console.error("Administrator provisioning failed. No existing password or permissions were changed."); process.exitCode = 1; }).finally(() => db.$disconnect());
