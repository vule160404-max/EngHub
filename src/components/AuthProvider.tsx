"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from "firebase/auth";
import {
  createGoogleProvider,
  getClientAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase/client";
import type { EffectivePermissions } from "@/lib/entitlements";

export interface AuthUserSummary {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: "user" | "admin";
}

interface AuthContextValue {
  firebaseReady: boolean;
  loading: boolean;
  firebaseUser: User | null;
  profile: AuthUserSummary | null;
  entitlements: EffectivePermissions | null;
  unlockedIds: Set<string>;
  savedIds: Set<string>;
  authError: string | null;
  signInGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setSavedLocal: (examId: string, saved: boolean) => void;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(err: unknown): string {
  const code = typeof err === "object" && err !== null && "code" in err
    ? String((err as { code?: unknown }).code || "")
    : "";

  switch (code) {
    case "auth/popup-blocked":
      return "Trình duyệt đang chặn cửa sổ bật lên (pop-up). Hệ thống đang chuyển sang trang đăng nhập Google...";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Bạn đã đóng cửa sổ đăng nhập Google. Vui lòng bấm lại để tiếp tục.";
    case "auth/unauthorized-domain":
      return "Tên miền trang web này chưa được thêm vào Authorized domains trong Firebase Authentication.";
    case "auth/network-request-failed":
      return "Lỗi kết nối mạng khi liên hệ Google. Vui lòng kiểm tra Internet và thử lại.";
    case "auth/user-disabled":
      return "Tài khoản này hiện đang bị tạm khóa. Vui lòng liên hệ Zalo 0916 045 202.";
    default:
      return err instanceof Error ? err.message : "Đăng nhập Google thất bại. Vui lòng thử lại.";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const firebaseReady = isFirebaseClientConfigured();
  const [loading, setLoading] = useState<boolean>(firebaseReady);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthUserSummary | null>(null);
  const [entitlements, setEntitlements] = useState<EffectivePermissions | null>(null);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [authError, setAuthError] = useState<string | null>(null);

  const fetchBootstrap = useCallback(async (user: User) => {
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/auth/bootstrap", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAuthError(data.error || "Không thể đồng bộ tài khoản.");
        return;
      }
      setProfile(data.user);
      setEntitlements(data.entitlements);
      setUnlockedIds(new Set(Array.isArray(data.unlockedExamIds) ? data.unlockedExamIds : []));
      setSavedIds(new Set(Array.isArray(data.savedExamIds) ? data.savedExamIds : []));
      setAuthError(null);
    } catch {
      setAuthError("Lỗi kết nối máy chủ xác thực.");
    }
  }, []);

  const setSavedLocal = useCallback((examId: string, saved: boolean) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (saved) next.add(examId);
      else next.delete(examId);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!firebaseReady) {
      setLoading(false);
      return;
    }
    const auth = getClientAuth();

    // Handle redirect return if browser fell back to signInWithRedirect
    getRedirectResult(auth).catch((err) => {
      const code = typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code || "")
        : "";
      if (code) setAuthError(formatFirebaseAuthError(err));
    });

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await fetchBootstrap(user);
      } else {
        setProfile(null);
        setEntitlements(null);
        setUnlockedIds(new Set());
        setSavedIds(new Set());
      }
      setLoading(false);
    });
    return () => unsub();
  }, [firebaseReady, fetchBootstrap]);

  const signInGoogle = useCallback(async () => {
    if (!firebaseReady) return;
    setAuthError(null);
    const auth = getClientAuth();
    const provider = createGoogleProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code || "")
        : "";

      // Seamless automatic fallback when popups are blocked (mobile WebViews, strict browsers, etc.)
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          setAuthError(formatFirebaseAuthError(redirectErr));
          return;
        }
      }

      setAuthError(formatFirebaseAuthError(err));
    }
  }, [firebaseReady]);

  const logout = useCallback(async () => {
    if (!firebaseReady) return;
    const auth = getClientAuth();
    await signOut(auth);
  }, [firebaseReady]);

  const refreshProfile = useCallback(async () => {
    if (firebaseUser) {
      await fetchBootstrap(firebaseUser);
    }
  }, [firebaseUser, fetchBootstrap]);

  const authFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      if (firebaseUser) {
        const token = await firebaseUser.getIdToken();
        headers.set("Authorization", `Bearer ${token}`);
      }
      return fetch(input, { ...init, headers });
    },
    [firebaseUser],
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseReady,
        loading,
        firebaseUser,
        profile,
        entitlements,
        unlockedIds,
        savedIds,
        authError,
        signInGoogle,
        logout,
        refreshProfile,
        setSavedLocal,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
