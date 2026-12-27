import { NextResponse } from "next/server";
import { getIndonesianTafsir, isJuz14Ayah } from "@/lib/indonesian-tafsir";

export async function GET(_request: Request, { params }: { params: Promise<{ surah: string; ayah: string }> }) {
  const values = await params;
  const surah = Number(values.surah);
  const ayah = Number(values.ayah);
  if (!isJuz14Ayah(surah, ayah)) return NextResponse.json({ error: "Ayah not found in Juz 14." }, { status: 404 });

  const tafsir = await getIndonesianTafsir(surah, ayah);
  if (tafsir.entries.every((entry) => entry.passages === null)) {
    return NextResponse.json({ error: "Tafsir source is unavailable." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(tafsir, { headers: { "Cache-Control": "no-store" } });
}
