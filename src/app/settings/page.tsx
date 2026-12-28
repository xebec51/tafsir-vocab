import { PreferenceControls } from "@/components/StudyPreferences";
import Link from "next/link";
import { Settings } from "lucide-react";
import SpeechSettings from "@/components/SpeechSettings";
import { InstallSettings } from "@/components/InstallApp";
import ThemeSettings from "@/components/ThemeSettings";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return <main className="shell narrow-shell">
    <section className="page-heading"><span className="page-heading-icon"><Settings size={23} /></span><div><div className="kicker">Personal preferences</div><h1>Settings</h1><p>Adjust appearance, study and pronunciation on this device.</p></div></section>
    <ThemeSettings />
    <PreferenceControls />
    <SpeechSettings />
    <InstallSettings />
    <p className="settings-footer"><Link href="/setup">Open system setup status</Link></p>
  </main>;
}
