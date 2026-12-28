"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, Download, Smartphone, X } from "lucide-react";
import { dismissInstall, installDismissed, installState, promptInstall, subscribeToInstall, type InstallState } from "@/lib/pwa";

const useInstallState = () => useSyncExternalStore(subscribeToInstall, installState, (): InstallState => "unknown");

export function InstallSettings() {
  const state = useInstallState();
  return <section className="settings-panel" id="install">
    <div className="settings-panel-heading"><span className="settings-panel-icon"><Smartphone size={20} /></span><div><h2>Install app</h2><p>Open TafsirVocab from your home screen, in full screen.</p></div></div>
    {state === "installed" ? <p className="install-done"><Check size={18} /> You’re using the installed app.</p> : null}
    {state === "ready" ? <button className="button button-primary" type="button" onClick={() => void promptInstall()}><Download size={18} /> Install TafsirVocab</button> : null}
    {state === "ios" ? <ol className="install-steps">
      <li><Link href="/auth?next=/settings">Sign in</Link> first if you want your progress in the app. The app does not share this browser’s guest progress.</li>
      <li>Tap <strong>Share</strong> in the browser toolbar.</li>
      <li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
    </ol> : null}
    {state === "manual" ? <p className="helper">Open your browser’s menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. If neither is there, the app may already be installed, or this browser can’t install it.</p> : null}
    <p className="helper install-note">Pages you open are kept on this device for 7 days, so you can read them offline. Quizzes and audio need a connection.</p>
  </section>;
}

export function InstallCard() {
  const state = useInstallState();
  const [hidden, setHidden] = useState(false);
  const dismissed = useSyncExternalStore(subscribeToInstall, installDismissed, () => true);
  if (hidden || dismissed || (state !== "ready" && state !== "ios")) return null;

  return <aside className="install-card" aria-label="Install TafsirVocab">
    <span className="install-card-icon"><Smartphone size={20} /></span>
    <div><strong>Keep TafsirVocab on your home screen</strong><span>Opens in full screen, with saved pages for offline reading.</span></div>
    {state === "ready"
      ? <button className="button button-primary" type="button" onClick={() => void promptInstall()}>Install</button>
      : <Link className="button button-primary" href="/settings#install">See how</Link>}
    <button className="install-dismiss" type="button" aria-label="Dismiss" onClick={() => { dismissInstall(); setHidden(true); }}><X size={18} /></button>
  </aside>;
}
