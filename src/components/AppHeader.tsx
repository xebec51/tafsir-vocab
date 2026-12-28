"use client";

import ThemeToggle from "./ThemeToggle";
import { SearchButton } from "@/components/CourseSearch";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useAccount } from "@/components/AccountProvider";
import { BookOpenText, FileText, Home, Languages, LogIn, LogOut, RotateCcw, Settings, UserRound } from "lucide-react";
import { PROGRESS_UPDATED_EVENT } from "@/lib/progress-client";
import { clearSavedPages } from "@/lib/pwa";

const navigation = [
  { href: "/", label: "Learn", icon: Home },
  { href: "/sentences", label: "Sentences", icon: Languages },
  { href: "/review", label: "Review", icon: RotateCcw },
  { href: "/tafsir-notes", label: "Notes", icon: FileText },
  { href: "/tafsir-practice", label: "Tafsir", icon: BookOpenText }
];

export default function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const progressChanged = useRef(false);
  const account = useAccount();

  useEffect(() => {
    const markProgressChanged = () => {
      progressChanged.current = true;
    };
    const refreshRestoredPage = () => {
      if (!progressChanged.current) return;
      window.setTimeout(() => router.refresh(), 0);
    };

    window.addEventListener(PROGRESS_UPDATED_EVENT, markProgressChanged);
    window.addEventListener("popstate", refreshRestoredPage);
    return () => {
      window.removeEventListener(PROGRESS_UPDATED_EVENT, markProgressChanged);
      window.removeEventListener("popstate", refreshRestoredPage);
    };
  }, [router]);

  function isActive(href: string) {
    if (href === "/") return pathname === "/" || pathname === "/insights" || pathname === "/streak" || pathname.startsWith("/learn/");
    if (href === "/review" && ["/repeat", "/weak-words"].includes(pathname)) return true;
    return pathname.startsWith(href);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await clearSavedPages();
    window.location.href = "/";
  }

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link className="brand" href="/" prefetch={false} aria-label="TafsirVocab home">
          <span className="brand-mark"><BookOpenText size={20} strokeWidth={2.2} /></span>
          <span>TafsirVocab</span>
        </Link>

        <nav className="primary-nav" aria-label="Primary navigation">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link className={active ? "nav-item active" : "nav-item"} href={href} prefetch={false} key={href} aria-current={active ? "page" : undefined}>
                <Icon size={18} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="header-actions">
          <SearchButton compact />
          {account && account.role === "ADMIN" ? <Link className="nav-item" href="/admin/materials">Edit material</Link> : null}
          {account === null ? <span className="account-loading" aria-label="Loading account" /> : account ? (
            <div className="account-chip"><span className="account-avatar"><UserRound size={16} /></span><span>{account.displayName}</span><button type="button" onClick={() => void logout()} aria-label="Log out" title="Log out"><LogOut size={17} /></button></div>
          ) : (
            <Link className="sign-in-link" href="/auth" aria-label="Sign in"><LogIn size={17} /><span>Sign in</span></Link>
          )}
          <ThemeToggle />
          <Link className={`icon-button settings-link ${pathname.startsWith("/settings") ? "active" : ""}`} href="/settings" aria-label="Settings" title="Settings"><Settings size={19} /></Link>
        </div>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link className={active ? "mobile-nav-item active" : "mobile-nav-item"} href={href} prefetch={false} key={href} aria-current={active ? "page" : undefined}>
              <Icon size={21} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
