export type PlanId = "free" | "starter_1m" | "focus_3m" | "pro_6m" | "master_1y";
export type PaidPlanId = Exclude<PlanId, "free">;

export interface PlanCapabilities {
  fullPreview: boolean;
  viewAnswerInline: boolean;
  downloadAnswerPdf: boolean;
  streamAudioFull: boolean;
  downloadAudioMp3: boolean;
  maxBookmarks: number | null; // null = unlimited
  maxFolders: number | null; // null = unlimited, 0 = disabled
  personalNotes: boolean;
  darkReader: boolean;
  splitView: boolean;
  cleanPrint: boolean;
  zipBundleLimit: number;
  earlyAccess: boolean;
  progressTracking: boolean;
  priorityExamRequest: boolean;
}

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  badge?: string;
  rank: number;
  durationDays: number;
  priceVnd: number;
  planTag: string;
  dailyDownloadLimit: number | null; // null for free (uses freeQuotaLimit=10 lifetime unique unlocks)
  monthlyEquivalentVnd: number;
  savingsPercent: number;
  summary: string;
  highlights: string[];
  capabilities: PlanCapabilities;
}

export const FREE_QUOTA_LIMIT = 10;

export const SUBSCRIPTION_PLANS: Record<PlanId, SubscriptionPlan> = {
  free: {
    id: "free",
    name: "Free",
    rank: 0,
    durationDays: 0,
    priceVnd: 0,
    planTag: "FREE",
    dailyDownloadLimit: null,
    monthlyEquivalentVnd: 0,
    savingsPercent: 0,
    summary: "Trải nghiệm kho đề với 10 lượt mở khóa đầu tiên.",
    highlights: [
      "10 lượt tải đề PDF miễn phí đầu tiên (tính theo đề duy nhất)",
      "Xem trước 2–3 trang đầu của mọi đề thi",
      "Nghe thử 30 giây đầu file Audio luyện nghe",
      "Lưu tối đa 5 tài liệu đánh dấu",
    ],
    capabilities: {
      fullPreview: false,
      viewAnswerInline: false,
      downloadAnswerPdf: false,
      streamAudioFull: false,
      downloadAudioMp3: false,
      maxBookmarks: 5,
      maxFolders: 0,
      personalNotes: false,
      darkReader: false,
      splitView: false,
      cleanPrint: false,
      zipBundleLimit: 0,
      earlyAccess: false,
      progressTracking: false,
      priorityExamRequest: false,
    },
  },
  starter_1m: {
    id: "starter_1m",
    name: "Starter · 1 Tháng",
    rank: 1,
    durationDays: 30,
    priceVnd: 49000,
    planTag: "G1M",
    dailyDownloadLimit: 30,
    monthlyEquivalentVnd: 49000,
    savingsPercent: 0,
    summary: "Ôn tập gấp trước kỳ kiểm tra trong 30 ngày.",
    highlights: [
      "Tải không giới hạn Đề thi PDF (fair-use 30 đề/ngày)",
      "Mở toàn bộ trang xem trước đề PDF không bị che mờ",
      "Xem Đáp án chi tiết & Nghe toàn bộ Audio trực tiếp trên web",
      "Lưu tối đa 30 tài liệu yêu thích",
    ],
    capabilities: {
      fullPreview: true,
      viewAnswerInline: true,
      downloadAnswerPdf: false,
      streamAudioFull: true,
      downloadAudioMp3: false,
      maxBookmarks: 30,
      maxFolders: 0,
      personalNotes: false,
      darkReader: false,
      splitView: false,
      cleanPrint: false,
      zipBundleLimit: 0,
      earlyAccess: false,
      progressTracking: false,
      priorityExamRequest: false,
    },
  },
  focus_3m: {
    id: "focus_3m",
    name: "Focus · 3 Tháng",
    badge: "Phổ biến nhất",
    rank: 2,
    durationDays: 90,
    priceVnd: 79000,
    planTag: "G3M",
    dailyDownloadLimit: 60,
    monthlyEquivalentVnd: 26300,
    savingsPercent: 46,
    summary: "Lựa chọn tối ưu cho trọn 1 học kỳ với quyền tải Đáp án & Audio.",
    highlights: [
      "Toàn bộ quyền lợi Starter (fair-use 60 đề/ngày)",
      "Mở khóa Tải xuống File Đáp án PDF & Audio .mp3 về máy",
      "Không giới hạn lưu tài liệu + Tạo tối đa 10 Thư mục môn học",
      "Chế độ đọc ban đêm (Dark Reader) bảo vệ mắt",
    ],
    capabilities: {
      fullPreview: true,
      viewAnswerInline: true,
      downloadAnswerPdf: true,
      streamAudioFull: true,
      downloadAudioMp3: true,
      maxBookmarks: null,
      maxFolders: 10,
      personalNotes: false,
      darkReader: true,
      splitView: false,
      cleanPrint: false,
      zipBundleLimit: 0,
      earlyAccess: false,
      progressTracking: false,
      priorityExamRequest: false,
    },
  },
  pro_6m: {
    id: "pro_6m",
    name: "Pro · 6 Tháng",
    rank: 3,
    durationDays: 180,
    priceVnd: 129000,
    planTag: "G6M",
    dailyDownloadLimit: 120,
    monthlyEquivalentVnd: 21500,
    savingsPercent: 56,
    summary: "Luyện đề tăng tốc với Split-View song song và Tải Combo ZIP.",
    highlights: [
      "Toàn bộ quyền lợi Focus (fair-use 120 đề/ngày)",
      "Split-View song song: Đề bên trái – Đáp án bên phải + In sạch",
      "Tải Combo ZIP (gộp Đề + Đáp án + Audio hoặc tới 10 đề/lần)",
      "Không giới hạn Thư mục + Ghi chú cá nhân + Truy cập sớm đề mới",
    ],
    capabilities: {
      fullPreview: true,
      viewAnswerInline: true,
      downloadAnswerPdf: true,
      streamAudioFull: true,
      downloadAudioMp3: true,
      maxBookmarks: null,
      maxFolders: null,
      personalNotes: true,
      darkReader: true,
      splitView: true,
      cleanPrint: true,
      zipBundleLimit: 10,
      earlyAccess: true,
      progressTracking: false,
      priorityExamRequest: false,
    },
  },
  master_1y: {
    id: "master_1y",
    name: "Master · 1 Năm",
    badge: "Tiết kiệm nhất",
    rank: 4,
    durationDays: 365,
    priceVnd: 229000,
    planTag: "G12M",
    dailyDownloadLimit: 300,
    monthlyEquivalentVnd: 19000,
    savingsPercent: 61,
    summary: "Đồng hành cả năm học với tải hàng loạt và theo dõi tiến độ ôn.",
    highlights: [
      "Toàn bộ quyền lợi Pro (fair-use cao nhất 300 đề/ngày)",
      "Tải hàng loạt tới 30 đề/lần theo Bộ / Tỉnh / Global Success",
      "Đánh dấu tiến độ (Chưa làm / Đã làm / Cần ôn lại) trên từng đề",
      "Gửi yêu cầu ưu tiên Admin bổ sung đề hoặc tỉnh còn thiếu",
    ],
    capabilities: {
      fullPreview: true,
      viewAnswerInline: true,
      downloadAnswerPdf: true,
      streamAudioFull: true,
      downloadAudioMp3: true,
      maxBookmarks: null,
      maxFolders: null,
      personalNotes: true,
      darkReader: true,
      splitView: true,
      cleanPrint: true,
      zipBundleLimit: 30,
      earlyAccess: true,
      progressTracking: true,
      priorityExamRequest: true,
    },
  },
};

export const PAID_PLAN_LIST: SubscriptionPlan[] = [
  SUBSCRIPTION_PLANS.starter_1m,
  SUBSCRIPTION_PLANS.focus_3m,
  SUBSCRIPTION_PLANS.pro_6m,
  SUBSCRIPTION_PLANS.master_1y,
];

export function isPaidPlanId(value: unknown): value is PaidPlanId {
  return (
    value === "starter_1m" ||
    value === "focus_3m" ||
    value === "pro_6m" ||
    value === "master_1y"
  );
}
