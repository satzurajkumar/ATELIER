"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import type { UserProfile } from "@/lib/types";

interface AuthContextValue {
  user: UserProfile | null;
  needsAdminSetup: boolean;
  loadingAuth: boolean;
  refreshAuth: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? null);
      setNeedsAdminSetup(Boolean(data.needsAdminSetup));
    } catch {
      // Non-fatal if DB unavailable on startup
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          setUser(data.user ?? null);
          setNeedsAdminSetup(Boolean(data.needsAdminSetup));
        }
      })
      .catch(() => {
        // Non-fatal if DB unavailable on startup
      })
      .finally(() => {
        if (!cancelled) setLoadingAuth(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Automatically record page visits once auth state settles for real user/visitor analytics
  useEffect(() => {
    if (loadingAuth || !pathname) return;
    if (pathname.startsWith("/analytics")) return;

    void fetch("/api/analytics/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: pathname,
        referrer: typeof document !== "undefined" ? document.referrer : "",
      }),
    }).catch(() => {
      // Non-fatal analytics telemetry failure
    });
  }, [loadingAuth, pathname, user?.id]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      await refreshAuth();
    }
  }, [refreshAuth]);

  return (
    <AuthContext.Provider
      value={{
        user,
        needsAdminSetup,
        loadingAuth,
        refreshAuth,
        setUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return ctx;
}
