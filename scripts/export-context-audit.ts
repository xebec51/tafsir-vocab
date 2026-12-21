import { PrismaClient } from "@prisma/client";
import { writeFile } from "node:fs/promises";

const db = new PrismaClient();
async function main() {
  if (new URL(process.env.DATABASE_URL ?? "").pathname !== "/tafsir_vocab") {
    throw new Error("Select the dedicated TafsirVocab database.");
  }
  const output = process.argv[2];
  if (!output) throw new Error("Provide the output JSON path.");
  const rows = await db.wordOccurrence.findMany({
    where: { page: { juzId: 14 } },
    orderBy: [{ surah: "asc" }, { ayah: "asc" }, { wordPosition: "asc" }],
    select: {
      location: true, arabic: true, sourceEnglish: true, sourceIndonesian: true, contextArabic: true,
      lexeme: { select: { englishPrimary: true } }
    }
  });
  await writeFile(output, JSON.stringify(rows), "utf8");
  console.log(`Exported ${rows.length} vocabulary occurrences.`);
}
main().catch(() => {
  console.error("Could not export the vocabulary audit.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
