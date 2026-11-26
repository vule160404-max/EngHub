"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderPlus, Lock, Send, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

interface UnlockedItem {
  id: string;
  titleSnapshot: string;
  source: string;
  unlockedAtMs: number;
}

interface SavedItem {
  id: string;
  examId: string;
  titleSnapshot: string;
  folderId: string | null;
  note: string | null;
  progressStatus: string | null;
}

interface FolderItem {
  id: string;
  name: string;
}

export default function LibraryPage() {
  const { loading: authLoading, profile, entitlements, authFetch } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<"unlocked" | "saved" | "requests">("unlocked");
  const [unlocked, setUnlocked] = useState<UnlockedItem[]>([]);
  const [saved, setSaved] = useState<SavedItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<string>("");
  const [newFolderName, setNewFolderName] = useState<string>("");

  const [requests, setRequests] = useState<Array<{ id: string; level: string; provinceOrSource: string; note: string; status: string }>>([]);
  const [reqLevel, setReqLevel] = useState("Vào 10");
  const [reqSource, setReqSource] = useState("");
  const [reqNote, setReqNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !profile) router.replace("/login");
  }, [authLoading, profile, router]);

  const loadLibrary = useCallback(async () => {
    if (!profile) return;
    const [libRes, reqRes] = await Promise.all([
      authFetch("/api/library"),
      authFetch("/api/requests"),
    ]);
    const lib = await libRes.json();
    const reqs = await reqRes.json();
    if (lib.ok) {
      setUnlocked(lib.unlocked || []);
      setSaved(lib.saved || []);
      setFolders(lib.folders || []);
    }
    if (reqs.ok) setRequests(reqs.requests || []);
  }, [profile, authFetch]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setMsg(null);
    const res = await authFetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_folder", name: newFolderName.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error || "Không tạo được thư mục.");
      return;
    }
    setNewFolderName("");
    await loadLibrary();
  }

  async function handleRemoveSaved(id: string) {
    await authFetch(`/api/library?type=saved&id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await loadLibrary();
  }

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await authFetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ level: reqLevel, provinceOrSource: reqSource, note: reqNote }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error || "Không gửi được yêu cầu.");
      return;
    }
    setReqSource("");
    setReqNote("");
    setMsg("Đã gửi yêu cầu bổ sung đề cho Admin!");
    await loadLibrary();
  }

  if (authLoading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-gray-500">
        Đang tải thư viện...
      </div>
    );
  }

  const canCreateFolders =
    profile.role === "admin" ||
    entitlements?.capabilities.maxFolders === null ||
    (entitlements?.capabilities.maxFolders ?? 0) > 0;
  const canRequestExams =
    profile.role === "admin" || Boolean(entitlements?.capabilities.priorityExamRequest);

  const visibleSaved = selectedFolder
    ? saved.filter((s) => s.folderId === selectedFolder)
    : saved;

  return (
    <div className="min-h-screen bg-[#f7f8fa]">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-900">Thư viện học tập của tôi</h1>
        <p className="mt-1 text-xs text-slate-500">
          Quản lý tất cả đề bạn đã mở khóa, đề đã lưu vào thư mục ôn tập và các yêu cầu bổ sung đề mới.
        </p>

        <div className="mt-4 flex flex-wrap gap-2 border-b border-gray-200 pb-3">
          {[
            { id: "unlocked", label: `Đã mở / Đã tải (${unlocked.length})` },
            { id: "saved", label: `Đã lưu & Thư mục (${saved.length})` },
            { id: "requests", label: "Yêu cầu bổ sung đề (Master)" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                tab === t.id ? "bg-blue-600 text-white" : "bg-white text-gray-700 border border-gray-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {msg && (
          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
            {msg}
          </div>
        )}

        {tab === "unlocked" && (
          <div className="mt-5 space-y-2.5">
            {unlocked.length === 0 ? (
              <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
                Bạn chưa mở khóa đề thi nào.
              </div>
            ) : (
              unlocked.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-4 py-3"
                >
                  <div>
                    <Link href={`/doc/${u.id}`} className="text-sm font-semibold text-gray-900 hover:text-blue-600">
                      {u.titleSnapshot || u.id}
                    </Link>
                    <div className="mt-0.5 text-xs text-gray-500">
                      Mở lúc {new Date(u.unlockedAtMs).toLocaleString("vi-VN")}
                    </div>
                  </div>
                  <Link
                    href={`/doc/${u.id}`}
                    className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700"
                  >
                    Mở lại
                  </Link>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "saved" && (
          <div className="mt-5 grid gap-6 md:grid-cols-12">
            <div className="md:col-span-4 space-y-3">
              <div className="rounded-xl border border-gray-200 bg-white p-4">
                <h2 className="text-sm font-bold text-gray-900">Thư mục môn học</h2>
                <div className="mt-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => setSelectedFolder("")}
                    className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium ${
                      selectedFolder === "" ? "bg-blue-50 text-blue-700" : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    Tất cả tài liệu đã lưu
                  </button>
                  {folders.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFolder(f.id)}
                      className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium ${
                        selectedFolder === f.id ? "bg-blue-50 text-blue-700" : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      {f.name}
                    </button>
                  ))}
                </div>

                {canCreateFolders ? (
                  <form onSubmit={handleCreateFolder} className="mt-3 flex gap-1.5">
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder="Tên thư mục mới..."
                      className="h-8 flex-1 rounded-lg border border-gray-200 px-2.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-semibold text-white"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <Link
                    href="/pricing"
                    className="mt-3 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] font-medium text-amber-800"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    Tạo thư mục từ gói Focus (79k)+
                  </Link>
                )}
              </div>
            </div>

            <div className="md:col-span-8 space-y-2.5">
              {visibleSaved.length === 0 ? (
                <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
                  Chưa có tài liệu nào được lưu trong mục này.
                </div>
              ) : (
                visibleSaved.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4"
                  >
                    <div>
                      <Link href={`/doc/${s.examId}`} className="text-sm font-semibold text-gray-900 hover:text-blue-600">
                        {s.titleSnapshot}
                      </Link>
                      {s.note && <p className="mt-1 text-xs text-gray-600">Ghi chú: {s.note}</p>}
                      {s.progressStatus && (
                        <span className="mt-1.5 inline-block rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          {s.progressStatus === "done"
                            ? "Đã làm xong"
                            : s.progressStatus === "review"
                              ? "Cần ôn lại"
                              : "Chưa làm"}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveSaved(s.id)}
                      className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === "requests" && (
          <div className="mt-5 space-y-5">
            {canRequestExams ? (
              <form onSubmit={handleSubmitRequest} className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
                <h2 className="text-sm font-bold text-gray-900">Gửi yêu cầu bổ sung đề còn thiếu</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    value={reqLevel}
                    onChange={(e) => setReqLevel(e.target.value)}
                    className="h-9 rounded-lg border border-gray-200 px-3 text-xs"
                  >
                    <option value="Vào 10">Thi vào 10</option>
                    <option value="THPT QG">THPT Quốc Gia</option>
                    <option value="Global Success">Global Success (Lớp 6–12)</option>
                  </select>
                  <input
                    type="text"
                    value={reqSource}
                    onChange={(e) => setReqSource(e.target.value)}
                    placeholder="Tỉnh thành / Bộ sách / Lớp..."
                    className="h-9 rounded-lg border border-gray-200 px-3 text-xs"
                  />
                </div>
                <textarea
                  rows={3}
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="Mô tả chi tiết đề hoặc file đáp án/audio bạn cần..."
                  className="w-full rounded-lg border border-gray-200 p-3 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Send className="h-3.5 w-3.5" />
                  Gửi yêu cầu ưu tiên
                </button>
              </form>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
                <Lock className="mx-auto h-7 w-7 text-amber-700" />
                <p className="mt-2 text-sm font-bold text-amber-900">
                  Đặc quyền dành riêng cho gói Master (1 Năm · 229k)
                </p>
                <Link
                  href="/pricing"
                  className="mt-3 inline-block rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Nâng cấp lên Master
                </Link>
              </div>
            )}

            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r.id} className="rounded-xl border border-gray-200 bg-white p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-900">
                      {r.level} {r.provinceOrSource ? `· ${r.provinceOrSource}` : ""}
                    </span>
                    <span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                      {r.status === "done"
                        ? "Đã bổ sung"
                        : r.status === "in_progress"
                          ? "Đang xử lý"
                          : "Đã tiếp nhận"}
                    </span>
                  </div>
                  <p className="mt-1 text-gray-600">{r.note}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
