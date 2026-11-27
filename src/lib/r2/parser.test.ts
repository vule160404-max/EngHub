import { describe, expect, it } from "vitest";
import { groupR2KeysToExams, parseR2Object, shouldIgnoreR2Key } from "./parser";

describe("R2 Key Exclusion & Filtering", () => {
  it("ignores online exam images, preview cache, rendered webp pages, and non-exam image files", () => {
    expect(shouldIgnoreR2Key("online/abc123/images/slot1-uuid.jpg")).toBe(true);
    expect(shouldIgnoreR2Key("previews/abc123.pdf")).toBe(true);
    expect(shouldIgnoreR2Key("pages/abc123/exam/p1.webp")).toBe(true);
    expect(shouldIgnoreR2Key("vao 10/cover.png")).toBe(true);
    expect(shouldIgnoreR2Key("vao 10/De HN 001 Vao 10 Ha Noi 2026.pdf")).toBe(false);
    expect(shouldIgnoreR2Key("global success/Audio De GK1 001 Lop 9.mp3")).toBe(false);
  });
});

describe("R2 Filename Parser (Real Bucket + Global Success)", () => {
  it("parses province entrance_10 exams and pairs answer PDFs", () => {
    const keys = [
      "vao 10/De CT 001 Vao 10 Can Tho 2026.pdf",
      "vao 10/Dap an De CT 001 Vao 10 Can Tho 2026.pdf",
      "vao 10/De HN 001 Vao 10 Ha Noi 2026.pdf",
      "vao 10/Dap an De HN 001 Vao 10 Ha Noi 2026.pdf",
      "online/1234/images/q1.jpg",
    ];
    const result = groupR2KeysToExams(keys);
    expect(result.ignoredCount).toBe(1);
    expect(result.exams).toHaveLength(2);

    const hn = result.exams.find((e) => e.provinceCode === "HN");
    expect(hn).toBeDefined();
    expect(hn?.title).toBe("Đề HN 001 Vào 10 Hà Nội 2026");
    expect(hn?.hasAnswer).toBe(true);
    expect(hn?.answerObjectKey).toBe("vao 10/Dap an De HN 001 Vao 10 Ha Noi 2026.pdf");

    const ct = result.exams.find((e) => e.provinceCode === "CT");
    expect(ct?.provinceName).toBe("Cần Thơ");
    expect(ct?.examSortOrder).toBeGreaterThan(hn!.examSortOrder);
  });

  it("parses VMP teacher + province codes cleanly (VMPHCM, VMPHP, VMPTH)", () => {
    const vmpHcm = parseR2Object("vao 10/De VMPHCM 005 Vao 10 Vu Mai Phuong TPHCM 2026.pdf");
    expect(vmpHcm.level).toBe("entrance_10");
    expect(vmpHcm.teacherName).toBe("Vũ Mai Phương");
    expect(vmpHcm.provinceCode).toBe("HCM");
    expect(vmpHcm.provinceName).toBe("TP Hồ Chí Minh");
    expect(vmpHcm.examCode).toBe("VMPHCM 005");
    expect(vmpHcm.sourceGroup).toBe("teacher");

    const vmpTh = parseR2Object("vao 10/De VMPTH 012 Vao 10 2026.pdf");
    expect(vmpTh.provinceCode).toBe("TH");
    expect(vmpTh.provinceName).toBe("Thanh Hóa");
    expect(vmpTh.teacherName).toBe("Vũ Mai Phương");
  });

  it("parses THPT aggregated sources without space before digits (LGH001, VIP001, TVHL 001)", () => {
    const lghGrouped = groupR2KeysToExams([
      "thpt/De LGH001 THPT Loi Giai Hay 2025.pdf",
      "thpt/Dap an De LGH001 THPT Loi Giai Hay 2025.pdf",
    ]);
    expect(lghGrouped.exams).toHaveLength(1);
    expect(lghGrouped.orphanAnswers).toHaveLength(0);
    expect(lghGrouped.exams[0].examCode).toBe("LGH 001");
    expect(lghGrouped.exams[0].sourceName).toBe("Lời Giải Hay");
    expect(lghGrouped.exams[0].hasAnswer).toBe(true);

    const vip = parseR2Object("thpt/De VIP001 THPT Suu tam 2025.pdf");
    expect(vip.level).toBe("university");
    expect(vip.examCode).toBe("VIP 001");
    expect(vip.sourceName).toBe("Sưu Tầm");

    const tvhl = parseR2Object("thpt/De TVHL 001 THPT Nguon tong hop 2025.pdf");
    expect(tvhl.level).toBe("university");
    expect(tvhl.examCode).toBe("TVHL 001");
    expect(tvhl.sourceName).toBe("Thư Viện Học Liệu");
  });

  it("parses Global Success grades 6-12 and periods without falling back to entrance_10", () => {
    const gk1 = parseR2Object("global-success/De GK1 001 Lop 9 Global Success Ha Noi 2026.pdf");
    expect(gk1.level).toBe("global_success");
    expect(gk1.grade).toBe(9);
    expect(gk1.examPeriod).toBe("midterm_1");
    expect(gk1.provinceCode).toBe("HN");
    expect(gk1.title).toContain("Tiếng Anh 9 Global Success");
    expect(gk1.title).toContain("Giữa kỳ 1");

    const ck2Grouped = groupR2KeysToExams([
      "global-success/De CK2 003 Lop 7 Global Success Thanh Hoa 2026.pdf",
      "global-success/Dap an De CK2 003 Lop 7 Global Success Thanh Hoa 2026.pdf",
      "global-success/Audio De CK2 003 Lop 7 Global Success Thanh Hoa 2026.mp3",
    ]);
    expect(ck2Grouped.exams).toHaveLength(1);
    expect(ck2Grouped.exams[0].grade).toBe(7);
    expect(ck2Grouped.exams[0].examPeriod).toBe("final_2");
    expect(ck2Grouped.exams[0].hasAnswer).toBe(true);
    expect(ck2Grouped.exams[0].hasAudio).toBe(true);
  });

  it("marks official exams properly", () => {
    const official = parseR2Object("vao 10/De Chinh Thuc Vao 10 Ha Noi 2025.pdf");
    expect(official.isOfficial).toBe(true);
    expect(official.examCode).toBe("CHINH_THUC");
    expect(official.title).toBe("Đề chính thức Vào 10 Hà Nội 2025");
  });
});
