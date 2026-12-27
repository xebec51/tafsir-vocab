"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Account = { id: string; displayName: string; role?: string } | false | null;
const AccountContext = createContext<Account>(null);
export function useAccount() { return useContext(AccountContext); }
export default function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/me", { cache: "no-store", signal: controller.signal })
      .then((response) => response.json())
      .then((data) => setAccount(data.authenticated ? data.user : false))
      .catch((error) => { if (error.name !== "AbortError") setAccount(false); });
    return () => controller.abort();
  }, []);
  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}
