"use client";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { useAccount } from "@/components/AccountProvider";

export default function MaterialEditLink({ kind, id, label = "Edit material" }: { kind: "SENTENCE" | "WORD" | "OCCURRENCE"; id?: string | number; label?: string }) {
  const account = useAccount();
  if (!id || !account || account.role !== "ADMIN") return null;
  return <Link className="sentence-back" href={`/admin/materials?kind=${kind}&id=${encodeURIComponent(id)}`} target="_blank" rel="noopener" title="Open the editor in a new tab to keep your practice session"><Pencil size={14} />{label}</Link>;
}
