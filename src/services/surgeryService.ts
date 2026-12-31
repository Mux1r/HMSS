import { supabase } from "../lib/supabase";

export interface SurgeryCode {
  code: string;
  codeFull: string;
  kind: "健保" | "院內自費";
  zh: string;
  en: string;
  hisName?: string;
  abbr: string[];
  colloquial: string[];
  realProcs: string[];
  pt?: number;
  dept: string;
  section: string;
  parent?: string;
  note?: string;
  entCount: number;
}

export interface SurgeryBundle {
  name: string;
  abbr: string;
  codes: string[];
  note: string;
}

export interface SurgeryCatalog {
  version: string;
  items: SurgeryCode[];
  bundles: SurgeryBundle[];
}

interface RawSurgeryRow {
  c: string;
  cf: string;
  k: "健保" | "院內自費";
  zh: string;
  en: string;
  d: string;
  s: string;
  pt?: number;
  his?: string;
  ab?: string[];
  co?: string[];
  rp?: string[];
  p?: string;
  n?: string;
  ec?: number;
}

let cachedCatalog: SurgeryCatalog | null = null;

export async function loadSurgeryCatalog(): Promise<SurgeryCatalog> {
  if (cachedCatalog) return cachedCatalog;
  const res = await fetch("./surgery-codes.json");
  if (!res.ok) throw new Error(`載入手術代碼失敗 (${res.status})`);
  const raw = (await res.json()) as {
    version: string;
    items: RawSurgeryRow[];
    bundles: SurgeryBundle[];
  };
  const items: SurgeryCode[] = (raw.items || []).map((r) => ({
    code: r.c,
    codeFull: r.cf || r.c,
    kind: r.k || "健保",
    zh: r.zh || "",
    en: r.en || "",
    hisName: r.his,
    abbr: r.ab || [],
    colloquial: r.co || [],
    realProcs: r.rp || [],
    pt: r.pt,
    dept: r.d || "其他",
    section: r.s || "",
    parent: r.p,
    note: r.n,
    entCount: r.ec || 0,
  }));
  cachedCatalog = {
    version: raw.version || "",
    items,
    bundles: raw.bundles || [],
  };
  return cachedCatalog;
}

/** 本地 0ms 結構化搜尋（代碼、縮寫、俗稱、院內名稱、中英文名） */
export function searchSurgeryLocal(
  items: SurgeryCode[],
  query: string,
  dept: string,
): SurgeryCode[] {
  const pool =
    dept === "全部科別"
      ? items
      : dept === "耳鼻喉科（含口腔／處置）"
        ? items.filter((it) => it.dept.startsWith("耳鼻喉科") || it.entCount > 0)
        : items.filter((it) => it.dept === dept);

  const q = query.trim().toLowerCase();
  if (!q) {
    // 沒打字時：若選 ENT 依近三個月實戰頻次降冪排，其餘依代碼排
    return [...pool].sort((a, b) => {
      if (b.entCount !== a.entCount) return b.entCount - a.entCount;
      return a.code.localeCompare(b.code);
    });
  }

  const tokens = q.split(/[\s,，、/+＋]+/).filter(Boolean);
  const scored: { item: SurgeryCode; score: number }[] = [];

  for (const it of pool) {
    let score = 0;
    const codeL = it.code.toLowerCase();
    const cfL = it.codeFull.toLowerCase();
    const abbrs = it.abbr.map((a) => a.toLowerCase());
    const colls = it.colloquial.map((c) => c.toLowerCase());
    const hisL = (it.hisName || "").toLowerCase();
    const zhL = it.zh.toLowerCase();
    const enL = it.en.toLowerCase();
    const rpL = it.realProcs.join(" ").toLowerCase();

    if (codeL === q || cfL === q) score += 1000;
    else if (codeL.startsWith(q)) score += 700;

    if (abbrs.some((a) => a === q)) score += 900;
    else if (abbrs.some((a) => a.includes(q))) score += 500;

    if (colls.some((c) => c === q)) score += 850;
    else if (colls.some((c) => c.includes(q))) score += 480;

    if (hisL && hisL.includes(q)) score += 450;
    if (zhL.includes(q)) score += 400;
    if (enL.includes(q)) score += 320;
    if (rpL.includes(q)) score += 260;

    // 多詞組合查詢（例如 "鼻中膈 雙側"、"MLS laser"）
    if (score === 0 && tokens.length > 1) {
      const hay = `${codeL} ${abbrs.join(" ")} ${colls.join(" ")} ${hisL} ${zhL} ${enL} ${rpL}`;
      if (tokens.every((t) => hay.includes(t))) {
        score += 360;
      }
    }

    if (score > 0) {
      // ENT 實戰高頻微幅加權（同分時常用手術浮到上面）
      score += Math.min(40, Math.log1p(it.entCount) * 8);
      scored.push({ item: it, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.code.localeCompare(b.item.code));
  return scored.map((s) => s.item);
}

/** 輕量 1536d HNSW 向量語意搜尋（處理長句白話／跨語術式描述） */
export async function searchSurgerySemantic(q: string): Promise<Record<string, number>> {
  const { data, error } = await supabase.functions.invoke("surgery-search", {
    body: { q: q.trim().slice(0, 200) },
  });
  if (error) throw new Error(`語意查詢失敗: ${error.message}`);
  const out: Record<string, number> = {};
  for (const h of (data?.hits || []) as { code: string; score: number }[]) {
    if (h?.code) out[h.code.trim().toUpperCase()] = Number(h.score) || 0;
  }
  return out;
}
