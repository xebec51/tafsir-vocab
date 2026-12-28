import Link from "next/link";
import MaterialEditor from "@/components/MaterialEditor";
import { AdminError, requireAdmin } from "@/lib/admin";

export const metadata = { title: "Edit material" };

export default async function AdminMaterialsPage({ searchParams }: { searchParams: Promise<{ kind?: string; id?: string }> }) {
  try {
    await requireAdmin();
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
    const forbidden = status === 403 || (error instanceof Error && /forbidden|admin.*required|administrator/i.test(error.message));
    return <main className="shell narrow-shell material-access"><span className="kicker">Editorial workspace</span><h1>{forbidden ? "Admin access required" : "Sign in to continue"}</h1><p>{forbidden ? "Your account does not have permission to edit learning materials. Sign in with an administrator account." : "Sign in with an administrator account to access the material library."}</p><Link href="/auth?next=%2Fadmin%2Fmaterials" className="button button-primary">{forbidden ? "Use another account" : "Sign in"}</Link><Link href="/" className="button button-secondary">Back to learning</Link></main>;
  }
  const params = await searchParams;
  const initialKind = params.kind === "WORD" || params.kind === "OCCURRENCE" ? params.kind : "SENTENCE";
  return <MaterialEditor initialKind={initialKind} initialId={params.id} />;
}
