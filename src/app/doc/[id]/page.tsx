"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ReadableExamItem, StitchedDocReader } from "@/components/StitchedDocReader";
import { useToast } from "@/components/ToastProvider";

export default function DocumentPage() {
  const params = useParams<{ id: string }>();
  const idOrSlug = params?.id || "";
  const router = useRouter();
  const {
    loading: authLoading,
    profile,
    entitlements,
    authFetch,
    setSavedLocal,
  } = useAuth();
  const { showToast } = useToast();

  const [exam, setExam] = useState<ReadableExamItem | null>(null);
  const [folders, setFolders] = useState<Array<{ id: string; name: string }>>([]);
  const [savedFolderId, setSavedFolderId] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [progressStatus, setProgressStatus] = useState<string>("");
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !profile) {
      router.replace("/login");
    }
  }, [authLoading, profile, router]);

  const loadMetadata = useCallback(async () => {
    if (!profile || !idOrSlug) return;
    setErrorMsg(null);
    const res = await authFetch(`/api/exams/${encodeURIComponent(idOrSlug)}`);
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || "Không tìm thấy tài liệu.");
      return;
    }
    setExam(data.exam);
    setFolders(data.folders || []);
    if (data.saved) {
      setIsSaved(true);
      setSavedFolderId(data.saved.folderId || "");
      setNote(data.saved.note || "");
      setProgressStatus(data.saved.progressStatus || "");
    } else {
      setIsSaved(false);
    }

    try {
      const raw = localStorage.getItem("enghub_recent_exams");
      const list: Array<{ id: string; slug: string; title: string }> = raw ? JSON.parse(raw) : [];
      const next = [
        { id: data.exam.id, slug: data.exam.slug, title: data.exam.title },
        ...list.filter((x) => x.id !== data.exam.id),
      ].slice(0, 6);
      localStorage.setItem("enghub_recent_exams", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, [profile, idOrSlug, authFetch]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  async function handleSaveLibrary(toggleIfAlreadySaved = false) {
    if (!exam) return;
    if (toggleIfAlreadySaved && isSaved) {
      const del = await authFetch(`/api/library?type=saved&id=${encodeURIComponent(exam.id)}`, {
        method: "DELETE",
      });
      if (del.ok) {
        setIsSaved(false);
        setSavedLocal(exam.id, false);
        showToast("Đã bỏ lưu tài liệu khỏi thư viện.", "info");
      }
      return;
    }

    const payload: Record<string, unknown> = {
      action: "save_exam",
      examId: exam.id,
      titleSnapshot: exam.title,
      folderId: savedFolderId || null,
    };
    if (entitlements?.capabilities.personalNotes || profile?.role === "admin") {
      payload.note = note;
    }
    if (entitlements?.capabilities.progressTracking || profile?.role === "admin") {
      payload.progressStatus = progressStatus || null;
    }

    const res = await authFetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Không lưu được vào thư viện.", "warning");
      return;
    }
    setIsSaved(true);
    setSavedLocal(exam.id, true);
    showToast("Đã lưu tài liệu vào Thư viện của bạn.", "success");
  }

  if (authLoading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm text-slate-500">
        Đang tải tài liệu...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f8fafc]">
      <Navbar />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-5 sm:px-6">
        {exam ? (
          <StitchedDocReader
            exam={exam}
            isSaved={isSaved}
            onToggleSave={() => handleSaveLibrary(true)}
            backHref="/"
            folders={folders}
            savedFolderId={savedFolderId}
            onSavedFolderChange={setSavedFolderId}
            note={note}
            onNoteChange={setNote}
            progressStatus={progressStatus}
            onProgressChange={setProgressStatus}
            onSaveDetails={() => handleSaveLibrary(false)}
          />
        ) : errorMsg ? (
          <div className="rounded-xl border border-red-200 bg-white p-8 text-center text-sm text-red-700">
            {errorMsg}
          </div>
        ) : (
          <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
        )}
      </main>

      <Footer />
    </div>
  );
}
