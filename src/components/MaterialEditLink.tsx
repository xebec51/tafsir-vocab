"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Pencil } from "lucide-react";
import { useAccount } from "@/components/AccountProvider";
import { canEditMaterial } from "@/lib/material-permissions";

const EditorDialog = dynamic(() => import("@/components/MaterialEditor").then((module) => module.EditorDialog), {
  ssr: false,
  loading: () => <span className="tiny" role="status">Opening editor…</span>
});

export default function MaterialEditLink({ kind, id, label = "Edit material" }: { kind: "SENTENCE" | "WORD" | "OCCURRENCE"; id?: string | number; label?: string }) {
  const account = useAccount();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => ({ kind, id: String(id) }), [kind, id]);
  if (!id || !account || !canEditMaterial(account.role, kind)) return null;
  if (kind === "SENTENCE") return <>
    <button type="button" className="sentence-back sentence-edit-button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Pencil size={14} />{label}</button>
    {open ? <EditorDialog key={selected.id} selected={selected} activePractice={pathname === "/sentences/practice"} onClose={() => setOpen(false)} onPublished={() => { if (pathname !== "/sentences/practice") router.refresh(); }} /> : null}
  </>;
  return <Link className="sentence-back" href={`/admin/materials?kind=${kind}&id=${encodeURIComponent(id)}`} target="_blank" rel="noopener" title="Open the editor in a new tab to keep your practice session"><Pencil size={14} />{label}</Link>;
}
