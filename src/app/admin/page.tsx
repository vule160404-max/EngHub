"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, RefreshCw, ShieldAlert, UploadCloud } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export default function AdminPage() {
  const { loading: authLoading, profile, authFetch } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<"r2" | "orders" | "users">("r2");
  const [prefix, setPrefix] = useState("");
  const [syncResult, setSyncResult] = useState<Record<string, unknown> | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);

  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [txns, setTxns] = useState<Array<Record<string, unknown>>>([]);
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [adminMsg, setAdminMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !profile) router.replace("/login");
  }, [authLoading, profile, router]);

  const loadAdminData = useCallback(async () => {
    if (!profile || profile.role !== "admin") return;
    const [oRes, uRes] = await Promise.all([
      authFetch("/api/admin/orders"),
      authFetch("/api/admin/users"),
    ]);
    const oData = await oRes.json();
    const uData = await uRes.json();
    if (oData.ok) {
      setOrders(oData.orders || []);
      setTxns(oData.transactions || []);
    }
    if (uData.ok) setUsers(uData.users || []);
  }, [profile, authFetch]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  async function handleRunSync(dryRun: boolean) {
    setSyncBusy(true);
    setAdminMsg(null);
    try {
      const res = await authFetch("/api/admin/r2/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefix, dryRun, pruneMissing: true }),
      });
      const data = await res.json();
      setSyncResult(data);
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleUploadFiles() {
    if (!uploadFiles.length) return;
    setUploadStatus("Đang xin Presigned PUT URL...");
    const res = await authFetch("/api/admin/r2/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prefix,
        files: uploadFiles.map((f) => ({ name: f.name, size: f.size, contentType: f.type })),
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setUploadStatus(`Lỗi: ${data.error}`);
      return;
    }

    let okCount = 0;
    for (let i = 0; i < data.uploads.length; i += 1) {
      const u = data.uploads[i];
      const file = uploadFiles[i];
      const putRes = await fetch(u.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": u.contentType },
        body: file,
      });
      if (putRes.ok) okCount += 1;
    }
    setUploadStatus(`Đã tải lên R2 ${okCount}/${data.uploads.length} file. Bấm "Đồng bộ R2" để đưa lên web.`);
    setUploadFiles([]);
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

  if (authLoading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-gray-500">
        Đang kiểm tra quyền quản trị...
      </div>
    );
  }

  if (profile.role !== "admin") {
    return (
      <div className="min-h-screen bg-[#f7f8fa]">
        <Navbar />
        <div className="mx-auto mt-16 max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
          <h1 className="mt-3 text-lg font-bold text-gray-900">Không có quyền truy cập</h1>
          <p className="mt-1 text-xs text-gray-600">
            Trang này chỉ dành cho tài khoản quản trị viên được cấu hình trong <code>ADMIN_EMAILS</code>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f8fa]">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-gray-900">Bảng điều khiển Quản trị</h1>
          <div className="flex gap-2">
            {[
              { id: "r2", label: "Kho R2 & Sync" },
              { id: "orders", label: `Đơn hàng & SePay (${orders.length})` },
              { id: "users", label: `Người dùng (${users.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                  tab === t.id ? "bg-gray-900 text-white" : "border border-gray-200 bg-white text-gray-700"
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

        {tab === "r2" && (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-base font-bold text-gray-900">Upload file lên R2 (PDF & MP3)</h2>
              <p className="mt-1 text-xs text-gray-500">
                Đặt tên đúng quy chuẩn (VD: <code>De GK1 001 Lop 9 Global Success Ha Noi 2026.pdf</code>).
              </p>
              <input
                type="text"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="Prefix thư mục (để trống để tự phân loại: vao 10 / thpt / global success)"
                className="mt-3 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs"
              />
              <input
                type="file"
                multiple
                accept=".pdf,.mp3,.m4a"
                onChange={(e) => setUploadFiles(Array.from(e.target.files || []))}
                className="mt-3 block w-full text-xs text-gray-600"
              />
              <button
                type="button"
                disabled={!uploadFiles.length}
                onClick={handleUploadFiles}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <UploadCloud className="h-4 w-4" />
                Upload {uploadFiles.length} file lên R2
              </button>
              {uploadStatus && <p className="mt-2 text-xs text-gray-700">{uploadStatus}</p>}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-base font-bold text-gray-900">Đồng bộ kho R2 sang Firestore</h2>
              <p className="mt-1 text-xs text-gray-500">
                Tự loại trừ <code>/online/&lt;id&gt;/images/</code>, <code>previews/</code> và file ảnh; ghép Đề + Đáp án + Audio.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => handleRunSync(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? "animate-spin" : ""}`} />
                  Chạy thử (Dry Run)
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => handleRunSync(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Check className="h-3.5 w-3.5" />
                  Áp dụng đồng bộ
                </button>
              </div>
              {syncResult && (
                <pre className="mt-4 max-h-72 overflow-auto rounded-lg bg-gray-900 p-3 text-[11px] text-gray-100">
                  {JSON.stringify(syncResult, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}

        {tab === "orders" && (
          <div className="mt-6 space-y-6">
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="border-b border-gray-200 px-4 py-3 text-sm font-bold text-gray-900">
                Đơn nâng cấp gói
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f7f8fa] text-gray-600">
                    <tr>
                      <th className="px-4 py-2.5">Mã đơn</th>
                      <th className="px-4 py-2.5">Email</th>
                      <th className="px-4 py-2.5">Gói</th>
                      <th className="px-4 py-2.5">Số tiền</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5">Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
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
                                  : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {String(o.status)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          {o.status !== "paid" && (
                            <button
                              type="button"
                              onClick={() => handleApproveOrder(String(o.id))}
                              className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                            >
                              Duyệt kích hoạt
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="border-b border-gray-200 px-4 py-3 text-sm font-bold text-gray-900">
                Biến động SePay gần nhất ({txns.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f7f8fa] text-gray-600">
                    <tr>
                      <th className="px-4 py-2.5">Txn Key</th>
                      <th className="px-4 py-2.5">Số tiền</th>
                      <th className="px-4 py-2.5">Nội dung CK</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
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
          <div className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f7f8fa] text-gray-600">
                  <tr>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Vai trò</th>
                    <th className="px-4 py-2.5">Free đã dùng</th>
                    <th className="px-4 py-2.5">Gói hiện tại</th>
                    <th className="px-4 py-2.5">Cấp gói thủ công</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {users.map((u) => {
                    const sub = (u.subscription as Record<string, unknown> | undefined) || {};
                    return (
                      <tr key={String(u.id)}>
                        <td className="px-4 py-2.5 font-medium">{String(u.email || u.id)}</td>
                        <td className="px-4 py-2.5">{String(u.role || "user")}</td>
                        <td className="px-4 py-2.5">
                          {Number(u.freeDownloadsUsed || 0)}/{Number(u.freeQuotaLimit || 10)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{String(sub.planId || "free")}</td>
                        <td className="px-4 py-2.5 space-x-1">
                          {["starter_1m", "focus_3m", "pro_6m", "master_1y", "free"].map((pid) => (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => handleGrantUserPlan(String(u.id), pid)}
                              className="rounded border border-gray-200 px-2 py-0.5 text-[11px] hover:bg-gray-100"
                            >
                              {pid}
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
      </main>
      <Footer />
    </div>
  );
}
