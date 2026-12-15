import Link from "next/link";
import { Settings } from "lucide-react";
import SpeechSettings from "@/components/SpeechSettings";

export default function SettingsPage() {
  return <main className="shell narrow-shell">
    <section className="page-heading"><span className="page-heading-icon"><Settings size={23} /></span><div><div className="kicker">Personal preferences</div><h1>Settings</h1><p>Adjust how vocabulary is spoken on this device.</p></div></section>
    <SpeechSettings />
    <p className="settings-footer"><Link href="/setup">Open system setup status</Link></p>
  </main>;
}
