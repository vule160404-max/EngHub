"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileAudio,
  FileText,
  FolderOpen,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useToast } from "@/components/ToastProvider";
import { renderPdfFileToWebpPages } from "@/lib/admin/browser-render";
import { buildVietQRImageUrl, VIETQR_BANKS } from "@/lib/payments/vietqr";
import { ENGHUB_RENAME_PROMPT } from "@/lib/r2/rename-prompt";

interface PreviewParsedItem {
  name: string;
  folder: string;
  objectKey: string;
  supported: boolean;
  targetExamId?: string | null;
  kind: "exam" | "answer" | "audio" | "ignored";
  title: string;
  level: string;
  category: string;
  grade: number | null;
  examPeriod: string | null;
  provinceName: string | null;
  sourceName: string;
  examCode: string | null;
  year: number | null;
  isOfficial: boolean;
  matchKey: string;
  warnings: string[];
}

interface QueuedUploadFile {
  localId: string;
  file: File;
  editedName: string;
  status: "pending" | "uploading" | "done" | "error";
  errorMsg?: string;
  uploadedKey?: string;
}

const FOLDER_PRESETS = [
  { value: "", label: "Tự động phân loại theo tên file (Khuyên dùng)" },
  { value: "vao 10", label: "vao 10 (Đề thi vào lớp 10)" },
  { value: "thpt", label: "thpt (Đề thi THPT Quốc Gia)" },
  { value: "global success/lop 6", label: "global success/lop 6" },
  { value: "global success/lop 7", label: "global success/lop 7" },
  { value: "global success/lop 8", label: "global success/lop 8" },
  { value: "global success/lop 9", label: "global success/lop 9" },
  { value: "global success/lop 10", label: "global success/lop 10" },
  { value: "global success/lop 11", label: "global success/lop 11" },
  { value: "global success/lop 12", label: "global success/lop 12" },
  { value: "ielts", label: "ielts (Tài liệu IELTS)" },
];

function levelBadgeLabel(level: string, grade: number | null): string {
  if (level === "university") return "THPT";
  if (level === "ielts") return "IELTS";
  if (level === "global_success") return grade ? `Global Success Lớp ${grade}` : "Global Success";
  return "Vào 10";
}

function periodBadgeLabel(period: string | null): string | null {
  switch (period) {
    case "midterm_1":
      return "Giữa kỳ 1";
    case "final_1":
      return "Cuối kỳ 1";
    case "midterm_2":
      return "Giữa kỳ 2";
    case "final_2":
      return "Cuối kỳ 2";
    case "review":
      return "Ôn tập";
    default:
      return null;
  }
}

export default function AdminPage() {
  const { loading: authLoading, bootstrapPending, profile, authFetch } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [tab, setTab] = useState<"upload" | "ai" | "prompt" | "orders" | "users" | "requests">("upload");

  // AI Grader Configuration state (Admin-only NVIDIA NIM + Gemini)
  const [aiProvider, setAiProvider] = useState<"nvidia" | "gemini">("nvidia");
  const [nvidiaKeyDraft, setNvidiaKeyDraft] = useState("");
  const [nvidiaKeyMasked, setNvidiaKeyMasked] = useState("");
  const [hasNvidiaKey, setHasNvidiaKey] = useState(false);
  const [nvidiaModel, setNvidiaModel] = useState("meta/llama-3.3-70b-instruct");
  const [geminiKeyDraft, setGeminiKeyDraft] = useState("");
  const [geminiKeyMasked, setGeminiKeyMasked] = useState("");
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [geminiModel, setGeminiModel] = useState("gemini-2.5-flash");
  const [aiSaving, setAiSaving] = useState(false);

  // Upload portal state
  const [prefix, setPrefix] = useState("");
  const [queue, setQueue] = useState<QueuedUploadFile[]>([]);
  const [previews, setPreviews] = useState<Record<string, PreviewParsedItem>>({});
  const [previewLoading, setPreviewLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [autoRenderWebp, setAutoRenderWebp] = useState(true);
  const [autoSyncAfterUpload, setAutoSyncAfterUpload] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadSummary, setUploadSummary] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync state
  const [syncPrefix, setSyncPrefix] = useState("");
  const [syncResult, setSyncResult] = useState<Record<string, unknown> | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);

  // Orders, users & exam requests state
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [txns, setTxns] = useState<Array<Record<string, unknown>>>([]);
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [examRequests, setExamRequests] = useState<Array<Record<string, unknown>>>([]);
  const [adminMsg, setAdminMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Payment & ptn1411/pay-personal configuration state
  const [payBankCode, setPayBankCode] = useState("CAKE");
  const [payAccountNumber, setPayAccountNumber] = useState("0916045202");
  const [payAccountName, setPayAccountName] = useState("VU LE");
  const [payWebhookSecret, setPayWebhookSecret] = useState("");
  const [payPersonalUrl, setPayPersonalUrl] = useState("");
  const [paySaving, setPaySaving] = useState(false);

  useEffect(() => {
    if (!authLoading && !profile) router.replace("/login");
  }, [authLoading, profile, router]);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get("tab");
    if (t === "ai" || t === "upload" || t === "prompt" || t === "requests" || t === "orders" || t === "users") {
      setTab(t);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!profile || profile.role !== "admin") return;
    const [oRes, uRes, rRes, aiRes, payRes] = await Promise.all([
      authFetch("/api/admin/orders"),
      authFetch("/api/admin/users"),
      authFetch("/api/requests"),
      authFetch("/api/admin/ai-config"),
      authFetch("/api/admin/payment-config"),
    ]);
    const oData = await oRes.json();
    const uData = await uRes.json();
    const rData = await rRes.json().catch(() => ({ ok: false }));
    const aiData = await aiRes.json().catch(() => ({ ok: false }));
    const payData = await payRes.json().catch(() => ({ ok: false }));
    if (oData.ok) {
      setOrders(oData.orders || []);
      setTxns(oData.transactions || []);
    }
    if (uData.ok) setUsers(uData.users || []);
    if (rData.ok) setExamRequests(rData.requests || []);
    if (aiData.ok && aiData.config) {
      setAiProvider(aiData.config.provider === "gemini" ? "gemini" : "nvidia");
      setNvidiaModel(aiData.config.nvidiaModel || "meta/llama-3.3-70b-instruct");
      setGeminiModel(aiData.config.geminiModel || "gemini-2.5-flash");
      setHasNvidiaKey(Boolean(aiData.config.hasNvidiaKey));
      setNvidiaKeyMasked(aiData.config.nvidiaKeyMasked || "");
      setHasGeminiKey(Boolean(aiData.config.hasGeminiKey));
      setGeminiKeyMasked(aiData.config.geminiKeyMasked || "");
    }
    if (payData.ok && payData.config) {
      setPayBankCode(payData.config.bankCode || "MB");
      setPayAccountNumber(payData.config.accountNumber || "");
      setPayAccountName(payData.config.accountName || "");
      setPayWebhookSecret(payData.config.webhookSecret || "");
      setPayPersonalUrl(payData.config.payPersonalUrl || "");
    }
  }, [profile, authFetch]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  // Live preview classification whenever queue or prefix changes
  useEffect(() => {
    if (!profile || profile.role !== "admin" || queue.length === 0) {
      setPreviews({});
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const res = await authFetch("/api/admin/r2/preview-parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: queue.map((q) => ({
              name: q.editedName,
              prefix,
              size: q.file.size,
              contentType: q.file.type,
            })),
          }),
        });
        const data = await res.json();
        if (!cancelled && res.ok && data.ok && Array.isArray(data.results)) {
          const map: Record<string, PreviewParsedItem> = {};
          queue.forEach((item, idx) => {
            if (data.results[idx]) map[item.localId] = data.results[idx];
          });
          setPreviews(map);
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [queue, prefix, profile, authFetch]);

  function addFilesToQueue(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (!incoming.length) return;
    setUploadSummary(null);
    setQueue((prev) => {
      const next = [...prev];
      for (const file of incoming) {
        if (next.length >= 50) break;
        next.push({
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          editedName: file.name,
          status: "pending",
        });
      }
      return next;
    });
  }

  function updateQueuedName(localId: string, editedName: string) {
    setQueue((prev) =>
      prev.map((q) => (q.localId === localId ? { ...q, editedName, status: "pending", errorMsg: undefined } : q)),
    );
  }

  function removeQueuedFile(localId: string) {
    setQueue((prev) => prev.filter((q) => q.localId !== localId));
  }

  async function handleRunSync(dryRun: boolean, targetPrefix = syncPrefix) {
    setSyncBusy(true);
    setAdminMsg(null);
    try {
      const res = await authFetch("/api/admin/r2/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefix: targetPrefix, dryRun, pruneMissing: true }),
      });
      const data = await res.json();
      setSyncResult(data);
      if (res.ok && data.ok) {
        showToast(
          dryRun
            ? `Kiểm tra xong: ${data.syncedCount ?? 0} đề (${data.renderedExamsCount ?? 0} đề đã có trang ảnh).`
            : `Đã cập nhật ${data.syncedCount ?? 0} đề (${data.renderedExamsCount ?? 0} đề đọc trực tiếp) lên web!`,
          "success",
        );
      } else {
        showToast(`Lỗi đồng bộ: ${data.error || "Không xác định"}`, "error");
      }
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleUploadAll() {
    if (!queue.length || uploading) return;
    setUploading(true);
    setUploadSummary(null);

    let successCount = 0;
    let failCount = 0;
    let renderedPagesTotal = 0;

    for (const item of queue) {
      if (item.status === "done") {
        successCount += 1;
        continue;
      }

      setQueue((prev) =>
        prev.map((q) => (q.localId === item.localId ? { ...q, status: "uploading", errorMsg: undefined } : q)),
      );

      try {
        const finalName = item.editedName.trim() || item.file.name;
        const formData = new FormData();
        formData.append("file", item.file);
        formData.append("fileName", finalName);
        if (prefix.trim()) formData.append("prefix", prefix.trim());

        const res = await authFetch("/api/admin/r2/upload", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        const pv = previews[item.localId];
        const targetExamId = data.examId || pv?.targetExamId || null;
        const pageKind = data.parsed?.kind === "answer" ? "answer" : "exam";

        // Option B auto-render: convert uploaded PDF pages to trimmed WebP right in browser
        if (
          autoRenderWebp &&
          targetExamId &&
          finalName.toLowerCase().endsWith(".pdf") &&
          (data.parsed?.kind === "exam" || data.parsed?.kind === "answer")
        ) {
          const pages = await renderPdfFileToWebpPages(item.file);
          const CHUNK = 8;
          for (let i = 0; i < pages.length; i += CHUNK) {
            const slice = pages.slice(i, i + CHUNK);
            const pageForm = new FormData();
            pageForm.append("examId", targetExamId);
            pageForm.append("kind", pageKind);
            for (const pg of slice) {
              pageForm.append(`page_${pg.pageNum}`, pg.blob, `p${pg.pageNum}.webp`);
            }
            const upRes = await authFetch("/api/admin/r2/upload-pages", {
              method: "POST",
              body: pageForm,
            });
            if (upRes.ok) renderedPagesTotal += slice.length;
          }
        }

        successCount += 1;
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? { ...q, status: "done", uploadedKey: data.objectKey }
              : q,
          ),
        );
      } catch (err) {
        failCount += 1;
        const msg = err instanceof Error ? err.message : "Upload thất bại";
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId ? { ...q, status: "error", errorMsg: msg } : q,
          ),
        );
      }
    }

    setUploading(false);

    if (successCount > 0 && autoSyncAfterUpload) {
      setUploadSummary(
        `Đã tải ${successCount}/${queue.length} file (${renderedPagesTotal} trang ảnh WebP). Đang cập nhật lên web...`,
      );
      await handleRunSync(false, "");
      setUploadSummary(
        `Hoàn tất! Đã tải ${successCount}/${queue.length} file${failCount ? ` (${failCount} lỗi)` : ""}, tạo ${renderedPagesTotal} trang ảnh đọc trực tiếp và cập nhật lên EngHub.`,
      );
    } else {
      setUploadSummary(
        `Đã tải lên ${successCount}/${queue.length} file (${renderedPagesTotal} trang ảnh WebP)${failCount ? `, ${failCount} lỗi` : ""}.`,
      );
      if (successCount > 0) showToast(`Đã tải lên ${successCount} file`, "success");
    }
  }

  async function handleCopyText(text: string, key: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(`Đã sao chép ${label}!`, "success");
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
    } catch {
      showToast("Không thể sao chép tự động, hãy bôi đen và Ctrl+C.", "error");
    }
  }

  async function handleApproveOrder(refCode: string) {
    const note = window.prompt(`Nhập lý do/mã đối soát duyệt đơn ${refCode}:`, "Đã nhận chuyển khoản");
    if (!note) return;
    const res = await authFetch("/api/admin/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "approve_order", refCode, note }),
    });
    const data = await res.json();
    setAdminMsg(res.ok ? `Đã kích hoạt đơn ${refCode}` : `Lỗi: ${data.error}`);
    await loadAdminData();
  }

  async function handleSimulateOrderWebhook(refCode: string) {
    const res = await authFetch("/api/admin/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "simulate_webhook",
        refCode,
        note: "Mô phỏng webhook Pay-Personal tự động",
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAdminMsg(
        `Đã giả lập giao dịch chuyển khoản Pay-Personal cho đơn ${refCode} -> Hệ thống đã TỰ ĐỘNG kích hoạt đúng gói (${data.settlement?.planId || ""})!`,
      );
      showToast(`Đã tự động kích hoạt đơn ${refCode} qua luồng Webhook!`, "success");
    } else {
      setAdminMsg(`Lỗi mô phỏng webhook: ${data.error || data.settlement?.reason || "Không xác định"}`);
    }
    await loadAdminData();
  }

  async function handleGrantUserPlan(uid: string, planId: string) {
    const note = window.prompt(`Ghi chú cấp gói ${planId} cho user ${uid}:`, "Admin hỗ trợ kích hoạt");
    if (!note) return;
    const res = await authFetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid, planId, note }),
    });
    const data = await res.json();
    setAdminMsg(res.ok ? `Đã cập nhật gói ${planId} cho ${uid}` : `Lỗi: ${data.error}`);
    await loadAdminData();
  }

  async function handleUpdateRequestStatus(reqId: string, status: "open" | "done" | "closed") {
    const res = await authFetch("/api/requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: reqId, status }),
    });
    const data = await res.json();
    setAdminMsg(
      res.ok ? `Đã cập nhật trạng thái yêu cầu #${reqId.slice(0, 6)}` : `Lỗi: ${data.error}`,
    );
    await loadAdminData();
  }

  async function handleSaveAiConfig(
    e: React.FormEvent,
    opts?: { clearNvidiaKey?: boolean; clearGeminiKey?: boolean },
  ) {
    e.preventDefault();
    setAiSaving(true);
    setAdminMsg(null);
    try {
      const res = await authFetch("/api/admin/ai-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: aiProvider,
          nvidiaApiKey: nvidiaKeyDraft.trim() || undefined,
          nvidiaModel: nvidiaModel.trim(),
          geminiApiKey: geminiKeyDraft.trim() || undefined,
          geminiModel: geminiModel.trim(),
          clearNvidiaKey: opts?.clearNvidiaKey,
          clearGeminiKey: opts?.clearGeminiKey,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || "Lưu cấu hình AI thất bại.", "error");
        return;
      }
      setNvidiaKeyDraft("");
      setGeminiKeyDraft("");
      setHasNvidiaKey(Boolean(data.config.hasNvidiaKey));
      setNvidiaKeyMasked(data.config.nvidiaKeyMasked || "");
      setHasGeminiKey(Boolean(data.config.hasGeminiKey));
      setGeminiKeyMasked(data.config.geminiKeyMasked || "");
      setAdminMsg(
        `Đã lưu cấu hình AI chấm điểm IELTS (${data.config.provider === "nvidia" ? "NVIDIA NIM" : "Google Gemini"}).`,
      );
      showToast("Đã cập nhật khóa API chấm điểm AI trên hệ thống!", "success");
    } finally {
      setAiSaving(false);
    }
  }

  async function handleSavePaymentConfig(
    e: React.FormEvent,
    opts?: { regenerateSecret?: boolean },
  ) {
    e.preventDefault();
    setPaySaving(true);
    setAdminMsg(null);
    try {
      const res = await authFetch("/api/admin/payment-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankCode: payBankCode,
          accountNumber: payAccountNumber,
          accountName: payAccountName,
          webhookSecret: payWebhookSecret,
          payPersonalUrl,
          regenerateSecret: opts?.regenerateSecret,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || "Lưu cấu hình thanh toán thất bại.", "error");
        return;
      }
      setPayBankCode(data.config.bankCode || "MB");
      setPayAccountNumber(data.config.accountNumber || "");
      setPayAccountName(data.config.accountName || "");
      setPayWebhookSecret(data.config.webhookSecret || "");
      setPayPersonalUrl(data.config.payPersonalUrl || "");
      setAdminMsg(
        `Đã lưu cấu hình VietQR & Pay-Personal (${data.config.bankShortName} · ${data.config.accountNumber || "Chưa gắn STK"}).`,
      );
      showToast("Đã lưu cấu hình cổng thanh toán VietQR & Pay-Personal!", "success");
    } finally {
      setPaySaving(false);
    }
  }

  if (authLoading || bootstrapPending || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] text-sm text-slate-500">
        Đang kiểm tra quyền quản trị...
      </div>
    );
  }

  if (profile.role !== "admin") {
    return (
      <div className="flex min-h-screen flex-col bg-[#f8fafc]">
        <Navbar />
        <main className="mx-auto mt-16 max-w-md flex-1 px-4">
          <div className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
            <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
            <h1 className="mt-3 text-lg font-bold text-slate-900">Không có quyền truy cập</h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Trang này chỉ dành cho tài khoản quản trị viên được cấu hình trong <code>ADMIN_EMAILS</code>.
              Tài khoản hiện tại: <strong>{profile.email}</strong>.
            </p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const promptWithCurrentFiles = queue.length
    ? ENGHUB_RENAME_PROMPT.replace(
        "[DÁN DANH SÁCH TÊN FILE CỦA BẠN VÀO ĐÂY]",
        queue.map((q) => q.editedName).join("\n"),
      )
    : ENGHUB_RENAME_PROMPT;

  return (
    <div className="flex min-h-screen flex-col bg-[#f8fafc]">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Trang Quản trị &amp; Đăng tải Tài liệu
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Quản trị viên: <strong className="text-slate-700">{profile.email}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "upload", label: "Đăng tải tài liệu" },
              { id: "ai", label: "Khóa AI Chấm IELTS (NVIDIA Mặc định)" },
              { id: "prompt", label: "Prompt AI đổi tên" },
              { id: "requests", label: `Yêu cầu đề (${examRequests.length})` },
              { id: "orders", label: `Đơn nâng cấp (${orders.length})` },
              { id: "users", label: `Học viên (${users.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`eh-press rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  tab === t.id
                    ? "bg-slate-900 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {adminMsg && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-800">
            {adminMsg}
          </div>
        )}

        {tab === "upload" && (
          <div className="mt-6 space-y-6">
            {/* Smart Upload Portal */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Đăng tải tài liệu mới lên kho EngHub
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Hỗ trợ file PDF (Đề thi, Đáp án) và File nghe (MP3, M4A, WAV, OGG). Hệ thống tự phân loại theo tên file và tự ghép cặp Đề + Đáp án + File nghe.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("prompt")}
                  className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Mở Prompt AI đổi tên nhanh
                </button>
              </div>

              {/* 3-step quick guide */}
              <div className="mt-4 grid gap-2.5 rounded-xl border border-blue-100 bg-blue-50/50 p-3 text-xs text-slate-700 sm:grid-cols-3">
                <div className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">1</span>
                  <span><strong>Chọn file:</strong> Kéo thả file Đề, Đáp án hoặc File nghe vào khung bên dưới.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">2</span>
                  <span><strong>Kiểm tra phân loại:</strong> Xem hệ thống đã nhận đúng lớp/tỉnh chưa, có thể sửa tên ngay tại chỗ.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">3</span>
                  <span><strong>Tải lên:</strong> Bấm nút tải lên — đề sẽ tự động hiển thị trên trang chủ sau vài giây.</span>
                </div>
              </div>

              {/* Destination folder picker */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Danh mục lưu trữ (Thư mục)
                  </label>
                  <select
                    value={FOLDER_PRESETS.some((p) => p.value === prefix) ? prefix : "__custom__"}
                    onChange={(e) => {
                      if (e.target.value !== "__custom__") setPrefix(e.target.value);
                    }}
                    className="mt-1.5 h-9.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    {FOLDER_PRESETS.map((opt) => (
                      <option key={opt.value || "auto"} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Hoặc tự nhập tên thư mục riêng (không bắt buộc)
                  </label>
                  <input
                    type="text"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    placeholder="Để trống để hệ thống tự sắp xếp theo tên file"
                    className="mt-1.5 h-9.5 w-full rounded-lg border border-slate-200 px-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Drag and drop zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (e.dataTransfer.files?.length) addFilesToQueue(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                  dragActive
                    ? "border-blue-500 bg-blue-50/70"
                    : "border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/30"
                }`}
              >
                <UploadCloud className="h-9 w-9 text-blue-600" />
                <p className="mt-2 text-sm font-bold text-slate-800">
                  Kéo thả nhiều file tài liệu vào đây hoặc bấm để chọn file
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  PDF tối đa 50MB · Audio (MP3/M4A/WAV/OGG) tối đa 100MB · Tối đa 50 file/lần
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.mp3,.m4a,.wav,.ogg"
                  onChange={(e) => {
                    if (e.target.files?.length) addFilesToQueue(e.target.files);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
              </div>

              {/* Live Classification Preview Queue */}
              {queue.length > 0 && (
                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <span>Xem trước phân loại ({queue.length} file)</span>
                      {previewLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            promptWithCurrentFiles,
                            "prompt_files",
                            "Prompt AI kèm danh sách file",
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3 w-3" />
                        Copy Prompt + tên {queue.length} file này
                      </button>
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => setQueue([])}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Xóa danh sách
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    {queue.map((item) => {
                      const pv = previews[item.localId];
                      const pLabel = pv ? periodBadgeLabel(pv.examPeriod) : null;
                      return (
                        <div
                          key={item.localId}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            {pv?.kind === "audio" ? (
                              <FileAudio className="h-4 w-4 shrink-0 text-violet-600" />
                            ) : pv?.kind === "answer" ? (
                              <KeyRound className="h-4 w-4 shrink-0 text-emerald-600" />
                            ) : (
                              <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                            )}

                            <input
                              type="text"
                              value={item.editedName}
                              disabled={uploading || item.status === "done"}
                              onChange={(e) => updateQueuedName(item.localId, e.target.value)}
                              className="h-8 min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
                            />

                            <span className="text-[11px] text-slate-500">
                              {(item.file.size / 1024 / 1024).toFixed(2)} MB
                            </span>

                            {item.status === "uploading" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Đang tải lên...
                              </span>
                            )}
                            {item.status === "done" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                Đã lên R2
                              </span>
                            )}
                            {item.status === "error" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                                <XCircle className="h-3 w-3" />
                                {item.errorMsg || "Lỗi"}
                              </span>
                            )}

                            <button
                              type="button"
                              disabled={uploading}
                              onClick={() => removeQueuedFile(item.localId)}
                              title="Bỏ file này"
                              className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {pv && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span
                                className={`rounded-md px-2 py-0.5 font-semibold ${
                                  pv.kind === "answer"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : pv.kind === "audio"
                                      ? "bg-violet-100 text-violet-800"
                                      : pv.kind === "exam"
                                        ? "bg-blue-100 text-blue-800"
                                        : "bg-red-100 text-red-700"
                                }`}
                              >
                                {pv.kind === "answer"
                                  ? "Đáp án"
                                  : pv.kind === "audio"
                                    ? "Audio"
                                    : pv.kind === "exam"
                                      ? "Đề thi"
                                      : "Không hợp lệ"}
                              </span>
                              <span className="rounded-md bg-slate-200/80 px-2 py-0.5 font-semibold text-slate-700">
                                {levelBadgeLabel(pv.level, pv.grade)}
                              </span>
                              {pLabel && (
                                <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                                  {pLabel}
                                </span>
                              )}
                              <span className="rounded-md bg-white px-2 py-0.5 font-medium text-slate-600 ring-1 ring-slate-200">
                                Nguồn: {pv.sourceName}
                              </span>
                              {pv.year && (
                                <span className="rounded-md bg-white px-2 py-0.5 font-medium text-slate-600 ring-1 ring-slate-200">
                                  Năm {pv.year}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                                <FolderOpen className="h-3 w-3" />
                                {pv.objectKey}
                              </span>
                            </div>
                          )}

                          {pv && pv.warnings.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {pv.warnings.map((w, i) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200"
                                >
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                  {w}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={autoRenderWebp}
                          onChange={(e) => setAutoRenderWebp(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        Tự xuất ảnh từng trang đọc trực tiếp (WebP)
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={autoSyncAfterUpload}
                          onChange={(e) => setAutoSyncAfterUpload(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        Tự động đăng đề lên trang web ngay sau khi tải lên xong
                      </label>
                    </div>

                    <button
                      type="button"
                      disabled={uploading || queue.length === 0}
                      onClick={handleUploadAll}
                      className="eh-press inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                    >
                      {uploading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UploadCloud className="h-4 w-4" />
                      )}
                      {uploading
                        ? "Đang tải tài liệu lên..."
                        : `Tải lên ${queue.length} tài liệu`}
                    </button>
                  </div>
                </div>
              )}

              {uploadSummary && (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
                  {uploadSummary}
                </div>
              )}
            </section>

            {/* Manual R2 Sync card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Cập nhật lại toàn bộ kho đề lên trang web
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Chỉ cần bấm khi bạn thêm hoặc xóa file trực tiếp trên kho lưu trữ. Hệ thống sẽ quét lại và tự ghép Đề + Đáp án + File nghe.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={syncPrefix}
                    onChange={(e) => setSyncPrefix(e.target.value)}
                    placeholder="Lọc theo thư mục (để trống = tất cả)"
                    className="h-9 w-56 rounded-lg border border-slate-200 px-3 text-xs"
                  />
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={() => handleRunSync(true)}
                    className="eh-press inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? "animate-spin" : ""}`} />
                    Kiểm tra thử
                  </button>
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={() => handleRunSync(false)}
                    className="eh-press inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Cập nhật lên web
                  </button>
                </div>
              </div>

              {syncResult && (
                <pre className="mt-4 max-h-72 overflow-auto rounded-xl bg-slate-900 p-3.5 text-[11px] text-slate-100">
                  {JSON.stringify(syncResult, null, 2)}
                </pre>
              )}
            </section>

            {/* Option B Custom Domain CDN Setup Status */}
            <section className="rounded-2xl border border-blue-200 bg-blue-50/40 p-5 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Cấu hình CDN Phương án B (Không tính lượt mở R2 khi xem)
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Mỗi trang đề được lưu dưới dạng ảnh WebP siêu nhẹ kèm cache 1 năm tại Cloudflare CDN. Hiện tại:{" "}
                    {process.env.NEXT_PUBLIC_R2_CDN_URL ? (
                      <strong className="text-emerald-700">
                        Đang dùng CDN ({process.env.NEXT_PUBLIC_R2_CDN_URL})
                      </strong>
                    ) : (
                      <strong className="text-amber-700">
                        Chưa gắn Custom Domain — đang dùng chế độ Edge Cache dự phòng (/api/pages)
                      </strong>
                    )}
                  </p>
                </div>
              </div>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-xs text-slate-700">
                <li>
                  Tạo API Token R2 quyền <strong>Object Read &amp; Write</strong> cho bucket <code>mvklass-exam-files</code> (để lưu ảnh trang &amp; upload đề mới).
                </li>
                <li>
                  Trên Cloudflare R2 → Bucket <strong>mvklass-exam-files</strong> → Settings → <strong>Custom Domains</strong>: gắn tên miền phụ (VD: <code>cdn.tenmien.vn</code>) và bật Cache Rule <strong>Edge TTL: 1 year</strong> cho đường dẫn <code>/pages/*</code>.
                </li>
                <li>
                  Thêm biến <code>NEXT_PUBLIC_R2_CDN_URL=https://cdn.tenmien.vn</code> (loại Config) vào Vercel rồi Redeploy.
                </li>
              </ol>
            </section>
          </div>
        )}

        {tab === "ai" && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <KeyRound className="h-4 w-4 text-blue-600" />
                  Cấu hình Khóa API AI Chấm Điểm IELTS Writing (Chỉ Admin)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Chỉ quản trị viên mới có quyền nhập khóa API tại đây. Học viên ở trang <code>/ielts</code> chỉ cần bấm nút <strong>Chấm điểm AI tự động</strong> mà không cần tự nhập hay thấy khóa API của bạn.
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/20">
                {hasNvidiaKey
                  ? `Đang dùng: NVIDIA NIM (${nvidiaKeyMasked})`
                  : hasGeminiKey && aiProvider === "gemini"
                    ? `Đang dùng: Google Gemini (${geminiKeyMasked})`
                    : "Đang bật: Chế độ NVIDIA Mặc định (Tự động chấm điểm)"}
              </span>
            </div>

            <form onSubmit={(e) => void handleSaveAiConfig(e)} className="mt-6 space-y-6">
              {/* Active Provider Selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                  1. Chọn nguồn AI chấm điểm ưu tiên
                </label>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setAiProvider("nvidia")}
                    className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition-colors ${
                      aiProvider === "nvidia"
                        ? "border-emerald-600 bg-emerald-50/50"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900">
                        NVIDIA NIM API (Miễn phí · Khuyên dùng)
                      </span>
                      {hasNvidiaKey && (
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Đã gắn key
                        </span>
                      )}
                    </div>
                    <span className="mt-1 text-xs text-slate-600">
                      Sử dụng khóa miễn phí <code>nvapi-...</code> từ build.nvidia.com (Llama 3.3 70B, DeepSeek R1, Qwen 2.5 72B).
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAiProvider("gemini")}
                    className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition-colors ${
                      aiProvider === "gemini"
                        ? "border-blue-600 bg-blue-50/50"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900">
                        Google Gemini API (Dự phòng)
                      </span>
                      {hasGeminiKey && (
                        <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                          Đã gắn key
                        </span>
                      )}
                    </div>
                    <span className="mt-1 text-xs text-slate-600">
                      Sử dụng khóa <code>AIzaSy...</code> từ Google AI Studio (Gemini 2.5 Flash).
                    </span>
                  </button>
                </div>
              </div>

              {/* NVIDIA NIM Configuration Card */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Cấu hình khóa NVIDIA NIM Mặc định (build.nvidia.com)
                    </h3>
                    <p className="text-xs text-slate-600">
                      Hệ thống đã được thiết kế ưu tiên dùng nguồn <strong>NVIDIA NIM Mặc định</strong> (tự động đọc biến môi trường <code>NVIDIA_API_KEY</code> hoặc chạy chế độ chấm điểm NVIDIA mặc định tích hợp sẵn ngay cả khi để trống). Nếu muốn ghi đè bằng khóa <code>nvapi-...</code> riêng từ{" "}
                      <a
                        href="https://build.nvidia.com/explore/discover"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-emerald-700 underline"
                      >
                        build.nvidia.com
                      </a>
                      , bạn chỉ cần dán vào ô bên dưới.
                    </p>
                  </div>
                  <span className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-mono text-xs font-bold text-emerald-800">
                    Trạng thái: {nvidiaKeyMasked || "NVIDIA Mặc định (Đang bật)"}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Nhập NVIDIA API Key mới {hasNvidiaKey ? "(để trống nếu giữ nguyên key cũ)" : ""}
                    </label>
                    <input
                      type="password"
                      value={nvidiaKeyDraft}
                      onChange={(e) => setNvidiaKeyDraft(e.target.value)}
                      placeholder="nvapi-..."
                      className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Model NVIDIA NIM chấm bài
                    </label>
                    <select
                      value={nvidiaModel}
                      onChange={(e) => setNvidiaModel(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="meta/llama-3.3-70b-instruct">
                        meta/llama-3.3-70b-instruct (Khuyên dùng · Nhanh &amp; Chuẩn JSON)
                      </option>
                      <option value="qwen/qwen2.5-72b-instruct">
                        qwen/qwen2.5-72b-instruct (Qwen 2.5 72B)
                      </option>
                      <option value="deepseek-ai/deepseek-r1">
                        deepseek-ai/deepseek-r1 (DeepSeek R1)
                      </option>
                      <option value="google/gemma-2-27b-it">
                        google/gemma-2-27b-it (Gemma 2 27B)
                      </option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Google Gemini Fallback Configuration Card */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Khóa Google Gemini API (Tùy chọn / Dự phòng)
                    </h3>
                    <p className="text-xs text-slate-600">
                      Nếu bạn gắn cả 2 khóa, hệ thống sẽ ưu tiên nguồn bạn chọn ở mục 1 và tự động dự phòng sang nguồn còn lại.
                    </p>
                  </div>
                  {hasGeminiKey && (
                    <span className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-blue-800">
                      Key hiện tại: {geminiKeyMasked}
                    </span>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Nhập Gemini API Key mới {hasGeminiKey ? "(để trống nếu giữ nguyên key cũ)" : ""}
                    </label>
                    <input
                      type="password"
                      value={geminiKeyDraft}
                      onChange={(e) => setGeminiKeyDraft(e.target.value)}
                      placeholder="AIzaSy..."
                      className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Model Gemini
                    </label>
                    <select
                      value={geminiModel}
                      onChange={(e) => setGeminiModel(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="gemini-2.5-flash">gemini-2.5-flash (Khuyên dùng)</option>
                      <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap gap-2">
                  {hasNvidiaKey && (
                    <button
                      type="button"
                      disabled={aiSaving}
                      onClick={(e) => void handleSaveAiConfig(e, { clearNvidiaKey: true })}
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      Xóa key NVIDIA
                    </button>
                  )}
                  {hasGeminiKey && (
                    <button
                      type="button"
                      disabled={aiSaving}
                      onClick={(e) => void handleSaveAiConfig(e, { clearGeminiKey: true })}
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      Xóa key Gemini
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={aiSaving}
                  className="eh-press inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  <Check className="h-4 w-4" />
                  {aiSaving ? "Đang lưu cấu hình..." : "Lưu cấu hình khóa AI"}
                </button>
              </div>
            </form>
          </section>
        )}

        {tab === "prompt" && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Prompt AI Đổi Tên File Chuẩn EngHub (0% lỗi phân loại)
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Copy prompt bên dưới dán vào ChatGPT / Gemini / Claude kèm danh sách tên file gốc. Bot sẽ trả về bảng tên chuẩn + lệnh PowerShell đổi tên hàng loạt trong 1 giây.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyText(ENGHUB_RENAME_PROMPT, "prompt_base", "Prompt đổi tên chuẩn")}
                  className="eh-press inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  {copiedKey === "prompt_base" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === "prompt_base" ? "Đã copy!" : "Copy Prompt chuẩn"}
                </button>
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        promptWithCurrentFiles,
                        "prompt_with_queue",
                        "Prompt kèm danh sách file đang chọn",
                      )
                    }
                    className="eh-press inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Copy kèm {queue.length} file đang chọn
                  </button>
                )}
              </div>
            </div>

            <pre className="mt-4 max-h-[540px] overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
              {ENGHUB_RENAME_PROMPT}
            </pre>
          </section>
        )}

        {tab === "orders" && (
          <div className="mt-6 space-y-6">
            {/* Pay-Personal & VietQR Gateway Configuration Card */}
            <section className="rounded-2xl border border-blue-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <QrCode className="h-5 w-5 text-blue-600" />
                    Cấu hình Cổng Thanh Toán VietQR &amp; Kết Nối Pay-Personal (Tự động 24/7)
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Tích hợp trực tiếp với repo{" "}
                    <a
                      href="https://github.com/ptn1411/pay-personal"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-blue-700 underline"
                    >
                      ptn1411/pay-personal
                    </a>{" "}
                    (Cloudflare Worker + Email Routing / Shortcuts / SePay). Chọn ngân hàng nhận tiền để hiển thị mã VietQR chuẩn NAPAS 247 ở trang <code>/pricing</code>.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    payAccountNumber
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                      : "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20"
                  }`}
                >
                  {payAccountNumber
                    ? `VietQR đang bật: ${payBankCode} · ${payAccountNumber}`
                    : "Chưa nhập Số tài khoản nhận tiền"}
                </span>
              </div>

              <div className="mt-5 grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={(e) => void handleSavePaymentConfig(e)}
                  className="space-y-4 lg:col-span-7"
                >
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        1. Ngân hàng nhận tiền (40+ ngân hàng VietQR)
                      </label>
                      <select
                        value={payBankCode}
                        onChange={(e) => setPayBankCode(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        {VIETQR_BANKS.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.shortName} ({b.code}) — {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        2. Số tài khoản nhận tiền
                      </label>
                      <input
                        type="text"
                        value={payAccountNumber}
                        onChange={(e) => setPayAccountNumber(e.target.value)}
                        placeholder="VD: 0916045202 hoặc 688616046886"
                        className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        3. Tên chủ tài khoản (Không dấu, in hoa)
                      </label>
                      <input
                        type="text"
                        value={payAccountName}
                        onChange={(e) => setPayAccountName(e.target.value)}
                        placeholder="VD: VU LE"
                        className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold uppercase text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        4. Secret Token (Dùng chung với Pay-Personal)
                      </label>
                      <div className="mt-1.5 flex gap-1.5">
                        <input
                          type="text"
                          value={payWebhookSecret}
                          onChange={(e) => setPayWebhookSecret(e.target.value)}
                          placeholder="Secret xác thực HMAC / Bearer..."
                          className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={(e) => void handleSavePaymentConfig(e, { regenerateSecret: true })}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          title="Tạo mã bí mật ngẫu nhiên mới"
                        >
                          Tạo mới
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Quick Copy Integration Box for ptn1411/pay-personal */}
                  <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 text-xs text-slate-700 space-y-2.5">
                    <div className="font-extrabold text-slate-900">
                      Thông số điền vào mục &ldquo;Cấu hình Webhook&rdquo; trên Pay-Personal:
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
                        <div>
                          <div className="text-[10px] font-semibold text-slate-400">Target URL (Endpoint)</div>
                          <div className="font-mono text-[11px] font-bold text-slate-800 truncate max-w-[200px]">
                            {typeof window !== "undefined" ? `${window.location.origin}/api/webhooks/sepay` : "/api/webhooks/sepay"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `${window.location.origin}/api/webhooks/sepay`,
                              "pp_url",
                              "Target Webhook URL",
                            )
                          }
                          className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
                        <div>
                          <div className="text-[10px] font-semibold text-slate-400">Secret Token (HMAC-SHA256)</div>
                          <div className="font-mono text-[11px] font-bold text-slate-800 truncate max-w-[200px]">
                            {payWebhookSecret || "Chưa thiết lập"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(payWebhookSecret, "pp_secret", "Webhook Secret Token")
                          }
                          className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      • <strong>Định dạng Payload:</strong> Hỗ trợ cả <code>SePay (12 trường)</code> lẫn <code>Standard JSON</code> của Pay-Personal.{" "}
                      • <strong>Tiền tố mã đơn (Code Prefix):</strong> điền <code>PM</code> (hoặc <code>ENGHUB</code>).
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-blue-100 pt-2">
                      <span className="text-[11px] font-semibold text-blue-900">
                        Dùng CAKE + Gmail (<code>vule160404@gmail.com</code>) không cần mua tên miền:
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const origin =
                            typeof window !== "undefined"
                              ? window.location.origin
                              : "https://enghub.vercel.app";
                          const script = [
                            `// Dán vào https://script.google.com/ (tài khoản vule160404@gmail.com) và hẹn giờ chạy Mỗi phút`,
                            `const ENGHUB_WEBHOOK_URL = "${origin}/api/webhooks/sepay";`,
                            `const WEBHOOK_SECRET = "${payWebhookSecret || "enghub_pay_personal_secret_2026"}";`,
                            ``,
                            `function checkCakeEmailsAndActivateEngHub() {`,
                            `  const threads = GmailApp.search('is:unread newer_than:2d (from:no-reply@cake.vn OR "CAKE" OR "PM")', 0, 10);`,
                            `  for (const thread of threads) {`,
                            `    for (const msg of thread.getMessages()) {`,
                            `      if (!msg.isUnread()) continue;`,
                            `      const text = (msg.getSubject() || "") + "\\n" + (msg.getPlainBody() || msg.getBody() || "");`,
                            `      const refMatch = text.match(/(PM[0-9A-F]{10})/i);`,
                            `      if (!refMatch) continue;`,
                            `      const amtMatch = text.match(/(?:Số tiền|So tien|\\+)[^0-9+]*\\+?\\s*([\\d.,]{5,12})\\s*(?:đ|d|VND)?/i);`,
                            `      if (!amtMatch) continue;`,
                            `      const amountVnd = parseInt(amtMatch[1].replace(/\\D/g, ""), 10);`,
                            `      if (!amountVnd) continue;`,
                            `      UrlFetchApp.fetch(ENGHUB_WEBHOOK_URL, {`,
                            `        method: "post",`,
                            `        contentType: "application/json",`,
                            `        headers: { "X-Api-Key": WEBHOOK_SECRET },`,
                            `        payload: JSON.stringify({`,
                            `          id: "cake_" + msg.getId(),`,
                            `          bank_code: "CAKE",`,
                            `          transaction_type: "credit",`,
                            `          amount: amountVnd,`,
                            `          order_id: refMatch[1].toUpperCase(),`,
                            `          description: "ENGHUB " + refMatch[1].toUpperCase()`,
                            `        }),`,
                            `        muteHttpExceptions: true`,
                            `      });`,
                            `      msg.markRead();`,
                            `    }`,
                            `  }`,
                            `}`,
                          ].join("\n");
                          void handleCopyText(
                            script,
                            "cake_gas",
                            "Mã Google Apps Script tự đọc mail CAKE",
                          );
                        }}
                        className="eh-press inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                      >
                        <Copy className="h-3 w-3" />
                        Copy mã Google Apps Script cho CAKE (Đã điền sẵn URL &amp; Secret)
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-end">
                    <button
                      type="submit"
                      disabled={paySaving}
                      className="eh-press inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" />
                      {paySaving ? "Đang lưu cấu hình..." : "Lưu cấu hình VietQR & Pay-Personal"}
                    </button>
                  </div>
                </form>

                {/* Live VietQR Card Preview */}
                <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-[#f8fafc] p-4 text-center lg:col-span-5">
                  <span className="text-xs font-bold text-slate-700">
                    Xem trước thẻ VietQR hiển thị cho học sinh (Gói 79.000đ)
                  </span>
                  {payAccountNumber.trim() ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={buildVietQRImageUrl({
                        bankCode: payBankCode,
                        accountNumber: payAccountNumber,
                        accountHolder: payAccountName,
                        amount: 79000,
                        addInfo: "ENGHUB PM1A2B3C4D5E G3M",
                        template: "compact2",
                      })}
                      alt="Xem trước VietQR"
                      className="mt-3 h-64 w-auto rounded-xl border border-slate-200 bg-white object-contain p-2 shadow-xs"
                    />
                  ) : (
                    <div className="mt-3 flex h-56 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-4 text-xs text-slate-500">
                      Nhập Số tài khoản ở cột bên trái để xem trước mã QR NAPAS 247 trực tiếp.
                    </div>
                  )}
                </div>
              </div>
            </section>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">
                Đơn nâng cấp gói ({orders.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f8fafc] text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Mã đơn</th>
                      <th className="px-4 py-2.5">Email</th>
                      <th className="px-4 py-2.5">Gói</th>
                      <th className="px-4 py-2.5">Số tiền</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5">Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((o) => (
                      <tr key={String(o.id)}>
                        <td className="px-4 py-2.5 font-mono font-bold">{String(o.id)}</td>
                        <td className="px-4 py-2.5">{String(o.userEmail || o.uid)}</td>
                        <td className="px-4 py-2.5">{String(o.planName || o.planId)}</td>
                        <td className="px-4 py-2.5">{Number(o.amountVnd || 0).toLocaleString("vi-VN")}đ</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`rounded px-2 py-0.5 font-semibold ${
                              o.status === "paid"
                                ? "bg-emerald-50 text-emerald-700"
                                : o.status === "needs_review"
                                  ? "bg-amber-50 text-amber-800"
                                  : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {o.status === "paid"
                              ? "Đã thanh toán"
                              : o.status === "needs_review"
                                ? "Cần kiểm tra"
                                : "Chờ chuyển khoản"}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          {o.status !== "paid" && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleSimulateOrderWebhook(String(o.id))}
                                className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                title="Bắn gói tin Webhook Pay-Personal giả lập để kiểm tra luồng tự động kích hoạt gói"
                              >
                                Giả lập CK tự động
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleApproveOrder(String(o.id))}
                                className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                              >
                                Duyệt tay
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">
                Lịch sử chuyển khoản gần nhất ({txns.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f8fafc] text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Mã giao dịch</th>
                      <th className="px-4 py-2.5">Số tiền</th>
                      <th className="px-4 py-2.5">Nội dung CK</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {txns.map((t) => (
                      <tr key={String(t.id)}>
                        <td className="px-4 py-2.5 font-mono">{String(t.id)}</td>
                        <td className="px-4 py-2.5">{Number(t.amountVnd || 0).toLocaleString("vi-VN")}đ</td>
                        <td className="px-4 py-2.5">{String(t.transferContent || "")}</td>
                        <td className="px-4 py-2.5 font-semibold">{String(t.status || "")}</td>
                        <td className="px-4 py-2.5 text-red-600">{String(t.errorNote || "")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "users" && (
          <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f8fafc] text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Vai trò</th>
                    <th className="px-4 py-2.5">Lượt miễn phí đã dùng</th>
                    <th className="px-4 py-2.5">Gói hiện tại</th>
                    <th className="px-4 py-2.5">Cấp gói nhanh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const sub = (u.subscription as Record<string, unknown> | undefined) || {};
                    const planNames: Record<string, string> = {
                      free: "Miễn phí",
                      starter_1m: "1 tháng",
                      focus_3m: "3 tháng",
                      pro_6m: "6 tháng",
                      master_1y: "1 năm",
                    };
                    const curPlan = String(sub.planId || "free");
                    return (
                      <tr key={String(u.id)}>
                        <td className="px-4 py-2.5 font-medium">{String(u.email || u.id)}</td>
                        <td className="px-4 py-2.5">{u.role === "admin" ? "Quản trị viên" : "Học viên"}</td>
                        <td className="px-4 py-2.5">
                          {Number(u.freeDownloadsUsed || 0)}/{Number(u.freeQuotaLimit || 10)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{planNames[curPlan] || curPlan}</td>
                        <td className="px-4 py-2.5 space-x-1">
                          {(["starter_1m", "focus_3m", "pro_6m", "master_1y", "free"] as const).map((pid) => (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => handleGrantUserPlan(String(u.id), pid)}
                              className="rounded border border-slate-200 px-2 py-0.5 text-[11px] hover:bg-slate-100"
                            >
                              {planNames[pid]}
                            </button>
                          ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "requests" && (
          <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">
              Yêu cầu bổ sung đề từ học viên ({examRequests.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f8fafc] text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Học viên</th>
                    <th className="px-4 py-2.5">Cấp thi</th>
                    <th className="px-4 py-2.5">Tỉnh / Nguồn</th>
                    <th className="px-4 py-2.5">Nội dung yêu cầu</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-4 py-2.5">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {examRequests.map((r) => (
                    <tr key={String(r.id)}>
                      <td className="px-4 py-2.5 font-medium">{String(r.userEmail || r.uid)}</td>
                      <td className="px-4 py-2.5 font-semibold">{String(r.level || "")}</td>
                      <td className="px-4 py-2.5">{String(r.provinceOrSource || "—")}</td>
                      <td className="px-4 py-2.5 max-w-md">{String(r.note || "")}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded px-2 py-0.5 font-semibold ${
                            r.status === "done"
                              ? "bg-emerald-50 text-emerald-700"
                              : r.status === "closed"
                                ? "bg-slate-100 text-slate-500"
                                : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {r.status === "done"
                            ? "Đã bổ sung"
                            : r.status === "closed"
                              ? "Đã đóng"
                              : "Đang mở"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 space-x-1">
                        <button
                          type="button"
                          onClick={() => handleUpdateRequestStatus(String(r.id), "done")}
                          className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          Đã bổ sung
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateRequestStatus(String(r.id), "open")}
                          className="rounded border border-slate-200 px-2 py-0.5 text-[11px] hover:bg-slate-100"
                        >
                          Mở lại
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
