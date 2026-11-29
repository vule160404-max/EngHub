"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ExamCard } from "@/components/ExamCard";
import { ReadableExamItem, StitchedDocReader } from "@/components/StitchedDocReader";
import { useToast } from "@/components/ToastProvider";
import type { PublicExamItem } from "@/lib/catalog";

interface NavExamLink {
  id: string;
  slug: string;
  title: string;
}

export default function DocumentPage() {
  const params = useParams<{ id: string }>();
  const idOrSlug = params?.id || "";
  const router = useRouter();
  const {
    loading: authLoading,
    profile,
    entitlements,
    savedIds,
    authFetch,
    setSavedLocal,
  } = useAuth();
  const { showToast } = useToast();

  const [exam, setExam] = useState<ReadableExamItem | null>(null);
  const [prevExam, setPrevExam] = useState<NavExamLink | null>(null);
  const [nextExam, setNextExam] = useState<NavExamLink | null>(null);
  const [relatedExams, setRelatedExams] = useState<PublicExamItem[]>([]);
  const [folders, setFolders] = useState<Array<{ id: string; name: string }>>([]);
  const [savedFolderId, setSavedFolderId] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [progressStatus, setProgressStatus] = useState<string>("");
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMetadata = useCallback(async () => {
    if (authLoading || !idOrSlug) return;
    setErrorMsg(null);
    const res = await authFetch(`/api/exams/${encodeURIComponent(idOrSlug)}`);
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || "Không tìm thấy tài liệu.");
      return;
    }
    setExam(data.exam);
    setPrevExam(data.prevExam || null);
    setNextExam(data.nextExam || null);
    setRelatedExams(Array.isArray(data.relatedExams) ? data.relatedExams : []);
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
  }, [authLoading, idOrSlug, authFetch]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  async function handleSaveLibrary(
    toggleIfAlreadySaved = false,
    overrides?: { folderId?: string; status?: string },
  ) {
    if (!exam) return;
    if (!profile) {
      showToast("Hãy đăng nhập Google để lưu đề vào Thư viện của bạn.", "info");
      return;
    }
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

    const nextFolderId = overrides?.folderId !== undefined ? overrides.folderId : savedFolderId;
    const nextStatus = overrides?.status !== undefined ? overrides.status : progressStatus;

    const payload: Record<string, unknown> = {
      action: "save_exam",
      examId: exam.id,
      titleSnapshot: exam.title,
      folderId: nextFolderId || null,
    };
    if (entitlements?.capabilities.personalNotes || profile?.role === "admin") {
      payload.note = note;
    }
    if (entitlements?.capabilities.progressTracking || profile?.role === "admin") {
      payload.progressStatus = nextStatus || null;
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
    showToast("Đã lưu cập nhật vào Thư viện của bạn.", "success");
  }

  async function handleQuickSaveRelated(targetExam: PublicExamItem) {
    if (!profile) {
      showToast("Hãy đăng nhập Google để lưu đề vào Thư viện.", "info");
      return;
    }
    if (savedIds.has(targetExam.id)) {
      const res = await authFetch(
        `/api/library?type=saved&id=${encodeURIComponent(targetExam.id)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setSavedLocal(targetExam.id, false);
        showToast("Đã bỏ lưu đề khỏi Thư viện.", "info");
      }
      return;
    }
    const res = await authFetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_exam",
        examId: targetExam.id,
        titleSnapshot: targetExam.title,
      }),
    });
    if (res.ok) {
      setSavedLocal(targetExam.id, true);
      showToast("Đã lưu đề vào Thư viện của bạn.", "success");
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6">
        {exam ? (
          <>
            <StitchedDocReader
              exam={exam}
              isSaved={isSaved}
              onToggleSave={() => handleSaveLibrary(true)}
              backHref="/"
              onPrevExam={prevExam ? () => router.push(`/doc/${prevExam.slug}`) : null}
              onNextExam={nextExam ? () => router.push(`/doc/${nextExam.slug}`) : null}
              prevExamTitle={prevExam?.title ?? null}
              nextExamTitle={nextExam?.title ?? null}
              folders={folders}
              savedFolderId={savedFolderId}
              onSavedFolderChange={(val) => {
                setSavedFolderId(val);
                void handleSaveLibrary(false, { folderId: val });
              }}
              note={note}
              onNoteChange={setNote}
              progressStatus={progressStatus}
              onProgressChange={(val) => {
                setProgressStatus(val);
                void handleSaveLibrary(false, { status: val });
              }}
              onSaveDetails={() => handleSaveLibrary(false)}
            />

            {relatedExams.length > 0 && (
              <section className="mt-10">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-950">
                      Đề thi liên quan để luyện tiếp
                    </h2>
                    <p className="text-xs text-slate-500">
                      Cùng tỉnh thành hoặc cùng cấp độ với đề bạn vừa xem
                    </p>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {relatedExams.map((rel, idx) => (
                    <ExamCard
                      key={rel.id}
                      exam={rel}
                      isSaved={savedIds.has(rel.id)}
                      onToggleSave={handleQuickSaveRelated}
                      staggerIndex={idx}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        ) : errorMsg ? (
          <div className="rounded-2xl border border-red-200 bg-white p-8 text-center text-sm text-red-700">
            {errorMsg}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="eh-skeleton h-28 rounded-2xl border border-slate-200" />
            <div className="eh-skeleton h-[560px] rounded-2xl border border-slate-200" />
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
