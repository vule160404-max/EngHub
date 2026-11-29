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
  originalPriceVnd?: number;
  dailyCostVnd: number;
  planTag: string;
  dailyDownloadLimit: number | null; // null for free (uses freeQuotaLimit=10 lifetime unique unlocks)
  monthlyEquivalentVnd: number;
  savingsPercent: number;
  summary: string;
  hookLine: string;
  highlights: string[];
  capabilities: PlanCapabilities;
}

export const FREE_QUOTA_LIMIT = 10;

// Paid subscription tiers & VietQR / Pay-Personal checkout are active when false.
export const FREE_OPEN_ACCESS_MODE = false;

export const SUBSCRIPTION_PLANS: Record<PlanId, SubscriptionPlan> = {
  free: {
    id: "free",
    name: "Dùng thử",
    rank: 0,
    durationDays: 0,
    priceVnd: 0,
    dailyCostVnd: 0,
    planTag: "FREE",
    dailyDownloadLimit: null,
    monthlyEquivalentVnd: 0,
    savingsPercent: 0,
    summary: "Tặng sẵn 10 đề mở khóa miễn phí đầu tiên.",
    hookLine: "Trải nghiệm ngay không cần thẻ",
    highlights: [
      "Mở khóa miễn phí 10 đề đầu tiên (tải lại không trừ lượt)",
      "Đọc thử 2 trang đầu của toàn bộ 500+ đề thi",
      "Nghe thử 30 giây đầu file nghe luyện tập",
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
    name: "Nước Rút · 1 Tháng",
    rank: 1,
    durationDays: 30,
    priceVnd: 49000,
    originalPriceVnd: 69000,
    dailyCostVnd: 1600,
    planTag: "G1M",
    dailyDownloadLimit: 30,
    monthlyEquivalentVnd: 49000,
    savingsPercent: 0,
    summary: "Ôn cấp tốc 30 ngày trước kỳ thi vào 10 & THPT.",
    hookLine: "Chỉ 1.600đ/ngày · Bằng 1 bữa sáng",
    highlights: [
      "Đọc trọn đề & xem Đáp án chi tiết trực tuyến",
      "Tải 30 đề PDF/ngày + Nghe trọn bài Audio trên web",
      "Chấm điểm IELTS Writing AI & đồng bộ tiến độ ôn tập",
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
    name: "Bứt Phá · 3 Tháng",
    badge: "Phổ biến nhất",
    rank: 2,
    durationDays: 90,
    priceVnd: 79000,
    originalPriceVnd: 147000,
    dailyCostVnd: 870,
    planTag: "G3M",
    dailyDownloadLimit: 60,
    monthlyEquivalentVnd: 26300,
    savingsPercent: 46,
    summary: "Thêm 30k so với gói 1 tháng — Được gấp 3 thời gian + Tải Đáp án PDF & MP3.",
    hookLine: "Chỉ 870đ/ngày · 82% học sinh chọn gói này",
    highlights: [
      "Tải trọn cả Đề PDF, Đáp án PDF & File nghe MP3 về máy",
      "Tải 60 đề/ngày + Chế độ Tập trung (làm tối xung quanh)",
      "Lưu đề không giới hạn & tạo 10 thư mục chuyên đề",
      "Trọn quyền phòng luyện IELTS AI (Chấm Writing, SM-2)",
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
    name: "Chuyên Sâu · 6 Tháng",
    rank: 3,
    durationDays: 180,
    priceVnd: 129000,
    originalPriceVnd: 294000,
    dailyCostVnd: 710,
    planTag: "G6M",
    dailyDownloadLimit: 120,
    monthlyEquivalentVnd: 21500,
    savingsPercent: 56,
    summary: "Cày đề cả học kỳ: chia đôi màn hình Đề | Đáp án & tải gộp ZIP.",
    hookLine: "Chỉ 710đ/ngày · Tiết kiệm 56%",
    highlights: [
      "Xem song song Đề bên trái | Đáp án bên phải cực nhanh",
      "Tải gộp 1 lần 10 đề kèm Đáp án & Audio (file ZIP)",
      "Tải 120 đề/ngày + Ghi chú cá nhân ngay trên từng đề",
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
    name: "Cả Năm & Giáo Viên · 1 Năm",
    badge: "Tiết kiệm nhất",
    rank: 4,
    durationDays: 365,
    priceVnd: 229000,
    originalPriceVnd: 588000,
    dailyCostVnd: 620,
    planTag: "G12M",
    dailyDownloadLimit: 300,
    monthlyEquivalentVnd: 19000,
    savingsPercent: 61,
    summary: "Ôn xuyên năm hoặc Giáo viên/Gia sư tải bộ đề ZIP cho cả lớp.",
    hookLine: "Chỉ 620đ/ngày · Tiết kiệm 359.000đ",
    highlights: [
      "Tải hàng loạt 30 đề/lần (ZIP) theo Tỉnh hoặc Thầy/Cô",
      "Tải 300 đề/ngày + Theo dõi trạng thái Đã làm / Cần ôn lại",
      "Ưu tiên yêu cầu Admin bổ sung đề mới của Sở / Trường chuyên",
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
