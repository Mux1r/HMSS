/**
 * 台灣衛福部食藥署 (TFDA) 仿單與健保署 (NHI) 用藥品項直連工具
 *
 * 院內 os99_dgdesc.license_no 格式為 8 碼數字：[2碼證別][6碼證號]
 *   01 = 衛署/衛部藥製（2013/07 改制衛福部，058000 起改「衛部」）
 *   02 = 衛署/衛部藥輸（026000 起改「衛部」）
 *   03 = 衛署/衛部成製、04 = 衛署/衛部成輸
 *   05 = 衛署/衛部菌疫製、06 = 衛署/衛部菌疫輸
 *   09 = 衛署/衛部罕藥輸、10 = 衛署/衛部罕藥製
 *
 * 健保 10 碼代碼格式：[A/B/K/J/X][產別碼][5碼證號][劑型][規格2碼]
 *   A = 藥製 (01)、B = 藥輸 (02)、J = 菌疫製 (05)、K = 菌疫輸 (06)、X = 罕藥輸 (09)
 */

export const NHI_DRUG_SEARCH_URL = "https://info.nhi.gov.tw/INAE3000/INAE3000S01";
export const TFDA_LIC_SEARCH_URL = "https://lmspiq.fda.gov.tw/web/DRPIQ/DRPIQLicSearch";

const LIC_PREFIX_MAP: Record<string, { suffix: string; mohwThreshold: number }> = {
  "01": { suffix: "藥製", mohwThreshold: 58000 },
  "02": { suffix: "藥輸", mohwThreshold: 26000 },
  "03": { suffix: "成製", mohwThreshold: 16500 },
  "04": { suffix: "成輸", mohwThreshold: 500 },
  "05": { suffix: "菌疫製", mohwThreshold: 100 },
  "06": { suffix: "菌疫輸", mohwThreshold: 940 },
  "09": { suffix: "罕藥輸", mohwThreshold: 30 },
  "10": { suffix: "罕藥製", mohwThreshold: 10 },
};

const NHI_FIRST_CHAR_TO_PREFIX: Record<string, string> = {
  A: "01",
  B: "02",
  J: "05",
  K: "06",
  X: "09",
};

function buildChineseLicense(prefix: string, sixDigits: string): string | null {
  const meta = LIC_PREFIX_MAP[prefix];
  if (!meta) return null;
  const num = parseInt(sixDigits, 10);
  if (!Number.isFinite(num) || num <= 0) return null;
  const padded = String(num).padStart(6, "0");
  const agency = num >= meta.mohwThreshold ? "衛部" : "衛署";
  return `${agency}${meta.suffix}字第${padded}號`;
}

/**
 * 將院內 8 碼許可證字號（或 10 碼健保代碼）轉換為食藥署標準中文許可證字號。
 * 例：'01032320' -> '衛署藥製字第032320號'、'02018752' -> '衛署藥輸字第018752號'
 */
export function formatTaiwanLicenseNo(licenseNo?: string | null, nhiCode?: string | null): string | null {
  const rawLic = (licenseNo || "").trim();
  if (rawLic) {
    // 已經是中文許可證字號（例如 衛署藥製字第032320號）
    if (/^衛[署部].+字第\d+號$/.test(rawLic)) return rawLic;

    // 8 碼純數字（os99_dgdesc.license_no 標準格式）
    const digits = rawLic.replace(/\D/g, "");
    if (digits.length === 8) {
      const formatted = buildChineseLicense(digits.slice(0, 2), digits.slice(2));
      if (formatted) return formatted;
    }
  }

  // Fallback：從 10 碼健保代碼推算（例：AC32320100 -> 01 + 032320 -> 衛署藥製字第032320號）
  const rawNhi = (nhiCode || "").trim().toUpperCase();
  if (/^[A-Z]{2}\d{5}[A-Z0-9]{3}$/.test(rawNhi)) {
    const prefix = NHI_FIRST_CHAR_TO_PREFIX[rawNhi[0]];
    if (prefix) {
      const fiveDigits = rawNhi.slice(2, 7);
      return buildChineseLicense(prefix, `0${fiveDigits}`);
    }
  }

  return null;
}

/**
 * 產生食藥署「藥品仿單查詢平台 (mcp.fda.gov.tw)」單一藥品電子仿單直連網址。
 */
export function getTfdaLeafletUrl(licenseNo?: string | null, nhiCode?: string | null): string | null {
  const formatted = formatTaiwanLicenseNo(licenseNo, nhiCode);
  if (!formatted) return null;
  return `https://mcp.fda.gov.tw/im_detail_1/${encodeURIComponent(formatted)}`;
}
