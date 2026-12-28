"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { WifiOff } from "lucide-react";
import { savePageForOffline } from "@/lib/pwa";

function subscribeToConnection(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Registers the service worker, keeps study pages for offline reading, and says when the connection is lost. */
export default function AppShell() {
  const pathname = usePathname();
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => { /* The site works without it */ });
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    const timer = window.setTimeout(() => { void savePageForOffline(pathname + window.location.search); }, 3000);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return <div role="status">
    {online ? null : <p className="offline-notice"><WifiOff size={17} aria-hidden="true" /><span><strong>You’re offline.</strong> Saved pages still open. Answers are not recorded until you reconnect.</span></p>}
  </div>;
}
