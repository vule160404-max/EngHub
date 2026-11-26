export interface ProvinceEntry {
  code: string;
  name: string;
  rank: number;
  aliases: string[];
}

export const PROVINCES: ProvinceEntry[] = [
  { code: "HN", name: "Hà Nội", rank: 1, aliases: ["hn", "ha noi"] },
  { code: "HCM", name: "TP Hồ Chí Minh", rank: 2, aliases: ["hcm", "tphcm", "sg", "tp hcm", "tp ho chi minh", "ho chi minh", "sai gon"] },
  { code: "TH", name: "Thanh Hóa", rank: 3, aliases: ["th", "thanh hoa"] },
  { code: "NA", name: "Nghệ An", rank: 4, aliases: ["na", "nghe an"] },
  { code: "HT", name: "Hà Tĩnh", rank: 5, aliases: ["ht", "ha tinh"] },
  { code: "HUE", name: "Huế", rank: 6, aliases: ["hue", "tth", "thua thien hue"] },
  { code: "DNG", name: "Đà Nẵng", rank: 7, aliases: ["dng", "dna", "da nang"] },
  { code: "HP", name: "Hải Phòng", rank: 8, aliases: ["hp", "hai phong"] },
  { code: "QNI", name: "Quảng Ninh", rank: 9, aliases: ["qni", "qninh", "quang ninh"] },
  { code: "CB", name: "Cao Bằng", rank: 10, aliases: ["cb", "cao bang"] },
  { code: "LS", name: "Lạng Sơn", rank: 11, aliases: ["ls", "lang son"] },
  { code: "BN", name: "Bắc Ninh", rank: 12, aliases: ["bn", "bac ninh"] },
  { code: "BG", name: "Bắc Giang", rank: 13, aliases: ["bg", "bac giang"] },
  { code: "BK", name: "Bắc Kạn", rank: 14, aliases: ["bk", "bac kan"] },
  { code: "ND", name: "Nam Định", rank: 15, aliases: ["nd", "nam dinh"] },
  { code: "HNA", name: "Hà Nam", rank: 16, aliases: ["hna", "hnam", "ha nam"] },
  { code: "TB", name: "Thái Bình", rank: 17, aliases: ["tb", "thai binh"] },
  { code: "NB", name: "Ninh Bình", rank: 18, aliases: ["nb", "ninh binh"] },
  { code: "HD", name: "Hải Dương", rank: 19, aliases: ["hd", "hai duong"] },
  { code: "HY", name: "Hưng Yên", rank: 20, aliases: ["hy", "hung yen"] },
  { code: "VP", name: "Vĩnh Phúc", rank: 21, aliases: ["vp", "vinh phuc"] },
  { code: "PT", name: "Phú Thọ", rank: 22, aliases: ["pt", "phu tho"] },
  { code: "TNG", name: "Thái Nguyên", rank: 23, aliases: ["tng", "tnguyen", "thai nguyen"] },
  { code: "TQ", name: "Tuyên Quang", rank: 24, aliases: ["tq", "tuyen quang"] },
  { code: "HGI", name: "Hà Giang", rank: 25, aliases: ["hgi", "hgiang", "ha giang"] },
  { code: "LC", name: "Lào Cai", rank: 26, aliases: ["lc", "lao cai"] },
  { code: "DB", name: "Điện Biên", rank: 27, aliases: ["db", "dien bien"] },
  { code: "LCH", name: "Lai Châu", rank: 28, aliases: ["lch", "lai chau"] },
  { code: "YB", name: "Yên Bái", rank: 29, aliases: ["yb", "yen bai"] },
  { code: "SL", name: "Sơn La", rank: 30, aliases: ["sl", "son la"] },
  { code: "HB", name: "Hòa Bình", rank: 31, aliases: ["hb", "hbg", "hoa binh"] },
  { code: "QB", name: "Quảng Bình", rank: 32, aliases: ["qb", "quang binh"] },
  { code: "QT", name: "Quảng Trị", rank: 33, aliases: ["qt", "quang tri"] },
  { code: "QNA", name: "Quảng Nam", rank: 34, aliases: ["qna", "quang nam"] },
  { code: "QNG", name: "Quảng Ngãi", rank: 35, aliases: ["qng", "quang ngai"] },
  { code: "BDI", name: "Bình Định", rank: 36, aliases: ["bdi", "bdinh", "binh dinh"] },
  { code: "PY", name: "Phú Yên", rank: 37, aliases: ["py", "phu yen"] },
  { code: "KH", name: "Khánh Hòa", rank: 38, aliases: ["kh", "khanh hoa"] },
  { code: "NT", name: "Ninh Thuận", rank: 39, aliases: ["nt", "ninh thuan"] },
  { code: "BTH", name: "Bình Thuận", rank: 40, aliases: ["bth", "bthuan", "binh thuan"] },
  { code: "KT", name: "Kon Tum", rank: 41, aliases: ["kt", "kon tum"] },
  { code: "GL", name: "Gia Lai", rank: 42, aliases: ["gl", "gia lai"] },
  { code: "DL", name: "Đắk Lắk", rank: 43, aliases: ["dl", "dlk", "daklak", "dak lak"] },
  { code: "DNO", name: "Đắk Nông", rank: 44, aliases: ["dno", "dkn", "daknong", "dak nong"] },
  { code: "LD", name: "Lâm Đồng", rank: 45, aliases: ["ld", "lam dong"] },
  { code: "BP", name: "Bình Phước", rank: 46, aliases: ["bp", "binh phuoc"] },
  { code: "BDU", name: "Bình Dương", rank: 47, aliases: ["bdu", "bduong", "binh duong"] },
  { code: "DNI", name: "Đồng Nai", rank: 48, aliases: ["dni", "don", "dong nai"] },
  { code: "BRVT", name: "Bà Rịa - Vũng Tàu", rank: 49, aliases: ["brvt", "vt", "ba ria vung tau", "vung tau"] },
  { code: "TNI", name: "Tây Ninh", rank: 50, aliases: ["tni", "tyn", "tay ninh"] },
  { code: "LA", name: "Long An", rank: 51, aliases: ["la", "long an"] },
  { code: "TG", name: "Tiền Giang", rank: 52, aliases: ["tg", "tien giang"] },
  { code: "BTR", name: "Bến Tre", rank: 53, aliases: ["btr", "ben tre"] },
  { code: "TV", name: "Trà Vinh", rank: 54, aliases: ["tv", "tra vinh"] },
  { code: "VL", name: "Vĩnh Long", rank: 55, aliases: ["vl", "vinh long"] },
  { code: "DT", name: "Đồng Tháp", rank: 56, aliases: ["dt", "dong thap"] },
  { code: "AG", name: "An Giang", rank: 57, aliases: ["ag", "an giang"] },
  { code: "KG", name: "Kiên Giang", rank: 58, aliases: ["kg", "kien giang"] },
  { code: "CT", name: "Cần Thơ", rank: 59, aliases: ["ct", "can tho"] },
  { code: "HAU", name: "Hậu Giang", rank: 60, aliases: ["hau", "haug", "haugiang", "hau giang"] },
  { code: "ST", name: "Sóc Trăng", rank: 61, aliases: ["st", "soc trang"] },
  { code: "BL", name: "Bạc Liêu", rank: 62, aliases: ["bl", "bac lieu"] },
  { code: "CM", name: "Cà Mau", rank: 63, aliases: ["cm", "ca mau"] },
];

export function findProvinceByCodeOrAlias(token: string): ProvinceEntry | null {
  const clean = token
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return null;
  for (const p of PROVINCES) {
    if (p.code.toLowerCase() === clean || p.aliases.includes(clean)) {
      return p;
    }
  }
  return null;
}

export function findProvinceInNormalizedText(normText: string): ProvinceEntry | null {
  // Prefer longer multi-word aliases first so "tp ho chi minh" beats shorter tokens.
  const entries: Array<{ alias: string; province: ProvinceEntry }> = [];
  for (const p of PROVINCES) {
    for (const a of p.aliases) {
      if (a.length >= 3 || a.includes(" ")) {
        entries.push({ alias: a, province: p });
      }
    }
  }
  entries.sort((a, b) => b.alias.length - a.alias.length);
  for (const { alias, province } of entries) {
    const re = new RegExp(`\\b${alias.replace(/\s+/g, "\\s+")}\\b`);
    if (re.test(normText)) return province;
  }
  return null;
}
