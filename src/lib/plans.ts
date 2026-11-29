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
  tierLabel: string;
  periodLabel: string;
  badge?: string;
  rank: number;
  durationDays: number;
  priceVnd: number;
  originalPriceVnd?: number;
  dailyCostVnd: number;
  planTag: string;
  dailyDownloadLimit: number | null;
  monthlyEquivalentVnd: number;
  savingsPercent: number;
  summary: string;
  hookLine: string;
  highlights: string[];
  capabilities: PlanCapabilities;
}

export const FREE_QUOTA_LIMIT = 10;

export const FREE_OPEN_ACCESS_MODE = false;

export const SUBSCRIPTION_PLANS: Record<PlanId, SubscriptionPlan> = {
  free: {
    id: "free",
    name: "Basic",
    tierLabel: "Basic",
    periodLabel: "Miễn phí",
    rank: 0,
    durationDays: 0,
    priceVnd: 0,
    dailyCostVnd: 0,
    planTag: "FREE",
    dailyDownloadLimit: null,
    monthlyEquivalentVnd: 0,
    savingsPercent: 0,
    summary: "10 lượt mở đề miễn phí đầu tiên.",
    hookLine: "0đ · Dùng ngay",
    highlights: [
      "Mở khóa miễn phí 10 đề đầu tiên",
      "Xem trước 2 trang đầu mọi đề thi",
      "Nghe thử 30 giây file Audio",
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
    name: "Standard · 1 Tháng",
    tierLabel: "Standard",
    periodLabel: "1 tháng (30 ngày)",
    rank: 1,
    durationDays: 30,
    priceVnd: 49000,
    originalPriceVnd: 69000,
    dailyCostVnd: 1600,
    planTag: "G1M",
    dailyDownloadLimit: 30,
    monthlyEquivalentVnd: 49000,
    savingsPercent: 0,
    summary: "Mở toàn bộ đề & xem đáp án trực tuyến trong 30 ngày.",
    hookLine: "1.600đ / ngày",
    highlights: [
      "Đọc trọn đề & xem Đáp án trên web",
      "Tải 30 đề PDF/ngày · Nghe trọn Audio",
      "Chấm điểm IELTS Writing AI tự động",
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
    name: "Plus · 3 Tháng",
    tierLabel: "Plus",
    periodLabel: "3 tháng (90 ngày)",
    badge: "Khuyên dùng",
    rank: 2,
    durationDays: 90,
    priceVnd: 79000,
    originalPriceVnd: 147000,
    dailyCostVnd: 870,
    planTag: "G3M",
    dailyDownloadLimit: 60,
    monthlyEquivalentVnd: 26300,
    savingsPercent: 46,
    summary: "Tải trọn file Đáp án PDF, Audio MP3 & Chế độ Tập trung.",
    hookLine: "870đ / ngày · Tiết kiệm 46%",
    highlights: [
      "Tải file Đề PDF, Đáp án PDF & Audio MP3",
      "Tải 60 đề/ngày · Chế độ đọc Tập trung",
      "Lưu đề không giới hạn & 10 thư mục riêng",
      "Trọn quyền phòng luyện IELTS AI",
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
    tierLabel: "Pro",
    periodLabel: "6 tháng (180 ngày)",
    rank: 3,
    durationDays: 180,
    priceVnd: 129000,
    originalPriceVnd: 294000,
    dailyCostVnd: 710,
    planTag: "G6M",
    dailyDownloadLimit: 120,
    monthlyEquivalentVnd: 21500,
    savingsPercent: 56,
    summary: "Chia đôi màn hình Đề | Đáp án & tải gộp 10 đề ZIP.",
    hookLine: "710đ / ngày · Tiết kiệm 56%",
    highlights: [
      "Xem song song Đề bên trái | Đáp án bên phải",
      "Tải gộp 10 đề/lần (file nén ZIP)",
      "Tải 120 đề/ngày · Ghi chú trên từng đề",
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
    name: "Max · 1 Năm",
    tierLabel: "Max",
    periodLabel: "1 năm (365 ngày)",
    badge: "Tối đa",
    rank: 4,
    durationDays: 365,
    priceVnd: 229000,
    originalPriceVnd: 588000,
    dailyCostVnd: 620,
    planTag: "G12M",
    dailyDownloadLimit: 300,
    monthlyEquivalentVnd: 19000,
    savingsPercent: 61,
    summary: "Trọn năm học & Giáo viên cần tải bộ 30 đề ZIP.",
    hookLine: "620đ / ngày · Tiết kiệm 61%",
    highlights: [
      "Tải hàng loạt 30 đề/lần (ZIP cho lớp học)",
      "Tải 300 đề/ngày · Đánh dấu tiến độ làm bài",
      "Ưu tiên yêu cầu bổ sung đề mới",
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
