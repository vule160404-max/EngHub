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
  signingIn: boolean;
  bootstrapPending: boolean;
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
const REDIRECT_PENDING_KEY = "enghub_google_redirect_ts";
const ROLE_CACHE_PREFIX = "enghub_role_";

function readCachedRole(uid: string): "user" | "admin" {
  if (typeof window === "undefined") return "user";
  try {
    return sessionStorage.getItem(`${ROLE_CACHE_PREFIX}${uid}`) === "admin" ? "admin" : "user";
  } catch {
    return "user";
  }
}

function buildOptimisticProfile(user: User): AuthUserSummary {
  const email = (user.email || "").trim().toLowerCase();
  const fallbackName = email ? email.split("@")[0] : "Học viên";
  return {
    uid: user.uid,
    email,
    displayName: user.displayName || fallbackName,
    photoURL: user.photoURL || "",
    role: readCachedRole(user.uid),
  };
}

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code || "")
      : "";

  switch (code) {
    case "auth/popup-blocked":
      return "Trình duyệt đang chặn cửa sổ bật lên (pop-up). Hãy bấm cho phép Pop-up trên thanh địa chỉ rồi thử lại.";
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
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [bootstrapPending, setBootstrapPending] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthUserSummary | null>(null);
  const [entitlements, setEntitlements] = useState<EffectivePermissions | null>(null);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [authError, setAuthError] = useState<string | null>(null);

  const applyOptimisticUser = useCallback((user: User) => {
    setFirebaseUser(user);
    setProfile((prev) => (prev?.uid === user.uid ? prev : buildOptimisticProfile(user)));
    setAuthError(null);
    setLoading(false);
  }, []);

  const fetchBootstrap = useCallback(async (user: User) => {
    setBootstrapPending(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/auth/bootstrap", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const msg =
          data.error === "FIREBASE_ADMIN_CERT_ERROR"
            ? "Lỗi cấu hình khóa Firebase Admin trên server (kiểm tra FIREBASE_PRIVATE_KEY trên Vercel)."
            : data.error || "Không thể đồng bộ tài khoản.";
        setAuthError(msg);
        setProfile(null);
        setEntitlements(null);
        setSigningIn(false);
        return;
      }
      if (typeof window !== "undefined" && data.user?.uid && data.user?.role) {
        try {
          sessionStorage.setItem(`${ROLE_CACHE_PREFIX}${data.user.uid}`, String(data.user.role));
        } catch {
          // ignore storage errors
        }
      }
      setProfile(data.user);
      setEntitlements(data.entitlements);
      setUnlockedIds(new Set(Array.isArray(data.unlockedExamIds) ? data.unlockedExamIds : []));
      setSavedIds(new Set(Array.isArray(data.savedExamIds) ? data.savedExamIds : []));
      setAuthError(null);
      setSigningIn(false);
    } catch {
      setAuthError("Lỗi kết nối máy chủ xác thực.");
      setSigningIn(false);
    } finally {
      setBootstrapPending(false);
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

    let cancelled = false;
    const auth = getClientAuth();
    let unsub: (() => void) | undefined;
    let lastBootstrappedUid: string | null = null;

    async function initAuth() {
      const hasPendingRedirect =
        typeof window !== "undefined" && Boolean(sessionStorage.getItem(REDIRECT_PENDING_KEY));

      // Only block initial listener if returning from a fallback OAuth redirect handshake.
      if (hasPendingRedirect) {
        try {
          const redirectRes = await getRedirectResult(auth);
          if (redirectRes?.user && typeof window !== "undefined") {
            sessionStorage.removeItem(REDIRECT_PENDING_KEY);
          }
        } catch (err) {
          if (!cancelled) {
            const code =
              typeof err === "object" && err !== null && "code" in err
                ? String((err as { code?: unknown }).code || "")
                : "";
            if (code) setAuthError(formatFirebaseAuthError(err));
          }
        }
      }

      if (cancelled) return;

      unsub = onAuthStateChanged(auth, (user) => {
        if (cancelled) return;
        if (user) {
          if (typeof window !== "undefined") {
            sessionStorage.removeItem(REDIRECT_PENDING_KEY);
          }
          // Hydrate UI immediately from Firebase User so /login redirects at once;
          // fetchBootstrap syncs role/entitlements/bookmarks concurrently.
          applyOptimisticUser(user);
          if (lastBootstrappedUid !== user.uid) {
            lastBootstrappedUid = user.uid;
            void fetchBootstrap(user);
          }
        } else {
          lastBootstrappedUid = null;
          setFirebaseUser(null);
          setProfile(null);
          setEntitlements(null);
          setUnlockedIds(new Set());
          setSavedIds(new Set());
          setSigningIn(false);

          if (typeof window !== "undefined") {
            const pendingTs = Number(sessionStorage.getItem(REDIRECT_PENDING_KEY) || 0);
            if (pendingTs && Date.now() - pendingTs < 120_000) {
              sessionStorage.removeItem(REDIRECT_PENDING_KEY);
              setAuthError(
                "Trình duyệt đang chặn cả Pop-up lẫn cookie chuyển hướng từ firebaseapp.com. Hãy mở biểu tượng chặn Pop-up trên thanh địa chỉ trình duyệt (hoặc bật 'Cho phép cửa sổ bật lên') rồi bấm lại 'Tiếp tục với Google'.",
              );
            }
          }
          setLoading(false);
        }
      });
    }

    initAuth();
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [firebaseReady, applyOptimisticUser, fetchBootstrap]);

  const signInGoogle = useCallback(async () => {
    if (!firebaseReady || signingIn) return;
    setAuthError(null);
    setSigningIn(true);
    const auth = getClientAuth();
    const provider = createGoogleProvider();
    try {
      const cred = await signInWithPopup(auth, provider);
      if (cred.user) {
        applyOptimisticUser(cred.user);
      }
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code || "")
          : "";

      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        try {
          if (typeof window !== "undefined") {
            sessionStorage.setItem(REDIRECT_PENDING_KEY, String(Date.now()));
          }
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          if (typeof window !== "undefined") {
            sessionStorage.removeItem(REDIRECT_PENDING_KEY);
          }
          setSigningIn(false);
          setAuthError(formatFirebaseAuthError(redirectErr));
          return;
        }
      }

      setSigningIn(false);
      setAuthError(formatFirebaseAuthError(err));
    }
  }, [firebaseReady, signingIn, applyOptimisticUser]);

  const logout = useCallback(async () => {
    if (!firebaseReady) return;
    setSigningIn(false);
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
      const activeUser = firebaseUser || (firebaseReady ? getClientAuth().currentUser : null);
      if (activeUser) {
        const token = await activeUser.getIdToken();
        headers.set("Authorization", `Bearer ${token}`);
      }
      return fetch(input, { ...init, headers });
    },
    [firebaseReady, firebaseUser],
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseReady,
        loading,
        signingIn,
        bootstrapPending,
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
