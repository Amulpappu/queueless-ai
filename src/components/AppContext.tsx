"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Language, OrderSession, Profile, UserRole } from "@/types";

interface AppContextValue {
  lang: Language;
  setLang: (l: Language) => void;
  toggleLang: () => void;
  user: Profile | null;
  orderSession: OrderSession | null;
  demoMode: boolean;
  loadingAuth: boolean;
  refreshAuth: () => Promise<void>;
  demoSwitchRole: (role: UserRole) => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>("en");
  const [user, setUser] = useState<Profile | null>(null);
  const [orderSession, setOrderSession] = useState<OrderSession | null>(null);
  const [demoMode, setDemoMode] = useState(true);
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("qlai_lang") : null;
    if (saved === "ta" || saved === "en") setLangState(saved);
  }, []);

  const setLang = useCallback((l: Language) => {
    setLangState(l);
    if (typeof window !== "undefined") {
      localStorage.setItem("qlai_lang", l);
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "en" ? "ta" : "en");
  }, [lang, setLang]);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
        setOrderSession(data.orderSession || null);
        setDemoMode(Boolean(data.demoMode));
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const demoSwitchRole = useCallback(
    async (role: UserRole) => {
      await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      await refreshAuth();
    },
    [refreshAuth]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setOrderSession(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        user,
        orderSession,
        demoMode,
        loadingAuth,
        refreshAuth,
        demoSwitchRole,
        logout,
      }}
    >
      {demoMode && (
        <div
          role="status"
          className="w-full bg-amber-400 px-4 py-1.5 text-center text-xs font-extrabold tracking-wide text-stone-950 shadow-xs"
        >
          DEMO MODE · simulated data
        </div>
      )}
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
