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

// Set to true to grant all logged-in users full unrestricted access to every feature for free.
// Flip back to false when you want to re-enable paid subscription tiers & checkout.
export const FREE_OPEN_ACCESS_MODE = true;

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
    summary: "Trải nghiệm kho đề với 10 lượt tải đề miễn phí đầu tiên.",
    highlights: [
      "10 lượt tải đề PDF miễn phí đầu tiên (tải lại đề cũ không tốn lượt)",
      "Xem trước 2–3 trang đầu của mọi đề thi",
      "Nghe thử 30 giây đầu file nghe luyện tập",
      "Lưu tối đa 5 tài liệu yêu thích",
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
    name: "Khởi Động · 1 Tháng",
    rank: 1,
    durationDays: 30,
    priceVnd: 49000,
    planTag: "G1M",
    dailyDownloadLimit: 30,
    monthlyEquivalentVnd: 49000,
    savingsPercent: 0,
    summary: "Phù hợp ôn tập cấp tốc 30 ngày trước kỳ thi vào 10 hoặc tốt nghiệp THPT.",
    highlights: [
      "Tải thoải mái tới 30 đề thi PDF mỗi ngày",
      "Đọc trọn vẹn 100% trang đề thi, đối chiếu đáp án & phiếu tô A/B/C/D",
      "Xem đáp án chi tiết & nghe trọn bài Audio ngay trên web",
      "Luyện IELTS Studio (Writing, Từ vựng SM-2, Sửa lỗi, Nghe chép) đồng bộ đám mây",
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
    name: "Vượt Vũ Môn · 3 Tháng",
    badge: "Phổ biến nhất",
    rank: 2,
    durationDays: 90,
    priceVnd: 79000,
    planTag: "G3M",
    dailyDownloadLimit: 60,
    monthlyEquivalentVnd: 26300,
    savingsPercent: 46,
    summary: "Lựa chọn tối ưu cho học kỳ nước rút: tải trọn cả Đáp án PDF & File nghe MP3.",
    highlights: [
      "Toàn bộ quyền lợi gói Khởi Động (tải tới 60 đề/ngày)",
      "Tải xuống file Đáp án PDF & File nghe MP3 về máy để in ấn, ôn offline",
      "Lưu không giới hạn + tạo tối đa 10 thư mục môn học / chuyên đề",
      "Chế độ đọc ban đêm (nền tối) bảo vệ mắt khi cày đề buổi tối",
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
    name: "Tăng Tốc · 6 Tháng",
    rank: 3,
    durationDays: 180,
    priceVnd: 129000,
    planTag: "G6M",
    dailyDownloadLimit: 120,
    monthlyEquivalentVnd: 21500,
    savingsPercent: 56,
    summary: "Luyện đề chuyên sâu: chia đôi màn hình Đề – Đáp án & tải gộp ZIP nhiều đề.",
    highlights: [
      "Toàn bộ quyền lợi gói Vượt Vũ Môn (tải tới 120 đề/ngày)",
      "Xem song song Đề bên trái – Đáp án bên phải + ngăn đáp án di động",
      "Tải trọn bộ 1 lần tới 10 đề kèm đáp án & file nghe (file nén ZIP)",
      "Không giới hạn thư mục + ghi chú cá nhân trên từng đề thi",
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
    name: "Toàn Diện & Giáo Viên · 1 Năm",
    badge: "Tiết kiệm nhất",
    rank: 4,
    durationDays: 365,
    priceVnd: 229000,
    planTag: "G12M",
    dailyDownloadLimit: 300,
    monthlyEquivalentVnd: 19000,
    savingsPercent: 61,
    summary: "Dành cho học sinh ôn xuyên năm và giáo viên/gia sư cần tải bộ đề ZIP cho lớp học.",
    highlights: [
      "Toàn bộ quyền lợi gói Tăng Tốc (tải tới 300 đề/ngày)",
      "Tải hàng loạt tới 30 đề/lần (ZIP) theo Tỉnh/Thành hoặc Thầy/Cô",
      "Đánh dấu tiến độ (Chưa làm / Đã làm / Cần ôn lại) trên từng đề",
      "Ưu tiên gửi yêu cầu bổ sung đề thi mới của Sở hoặc trường chuyên",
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
