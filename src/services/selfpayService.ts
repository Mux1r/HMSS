import { supabase } from "../lib/supabase";

export interface SelfPayMaterial {
  code: string;
  name: string;
  group: string;
  groupsFull?: string;
  price?: number;
  nhiPrice?: number;
  unit?: string;
  chineseName?: string;
  englishName?: string;
  shortName?: string;
  brand?: string;
  model?: string;
  spec?: string;
  material?: string;
  manufacturer?: string;
  selfPayReason?: string;
  features?: string;
  usage?: string;
  precautions?: string;
  sideEffects?: string;
  contraindications?: string;
  nhiRule?: string;
  comment?: string;
  aliases: string[];
}

interface RawSelfPayRow {
  c: string;
  n: string;
  g: string;
  gs?: string;
  p?: number;
  np?: number;
  u?: string;
  cn?: string;
  en?: string;
  sn?: string;
  bd?: string;
  md?: string;
  sp?: string;
  mt?: string;
  mf?: string;
  rs?: string;
  ft?: string;
  us?: string;
  pr?: string;
  se?: string;
  ci?: string;
  nr?: string;
  cm?: string;
  al?: string[];
}

let cachedMaterials: SelfPayMaterial[] | null = null;

export async function loadSelfPayMaterials(): Promise<SelfPayMaterial[]> {
  if (cachedMaterials) return cachedMaterials;
  const res = await fetch("./selfpay-materials.json");
  if (!res.ok) throw new Error(`載入自費材料失敗 (${res.status})`);
  const raw = (await res.json()) as { items: RawSelfPayRow[] };
  cachedMaterials = (raw.items || []).map((r) => ({
    code: r.c,
    name: r.n,
    group: r.g || "其他自費材料",
    groupsFull: r.gs,
    price: r.p,
    nhiPrice: r.np,
    unit: r.u,
    chineseName: r.cn,
    englishName: r.en,
    shortName: r.sn,
    brand: r.bd,
    model: r.md,
    spec: r.sp,
    material: r.mt,
    manufacturer: r.mf,
    selfPayReason: r.rs,
    features: r.ft,
    usage: r.us,
    precautions: r.pr,
    sideEffects: r.se,
    contraindications: r.ci,
    nhiRule: r.nr,
    comment: r.cm,
    aliases: r.al || [],
  }));
  return cachedMaterials;
}

/** 0ms 本地即時搜尋（代碼、品名、中英文仿單名、俗稱、廠牌、型號、功能群組、備註） */
export function searchSelfPayLocal(
  items: SelfPayMaterial[],
  query: string,
  group: string,
): SelfPayMaterial[] {
  const pool = group === "全部自費材料" ? items : items.filter((it) => it.group === group);
  const q = query.trim().toLowerCase();
  if (!q) return pool;

  const tokens = q.split(/[\s,，、/+＋]+/).filter(Boolean);
  const scored: { item: SelfPayMaterial; score: number }[] = [];

  for (const it of pool) {
    let score = 0;
    const codeL = it.code.toLowerCase();
    const nameL = it.name.toLowerCase();
    const meta = [
      it.chineseName,
      it.shortName,
      it.brand,
      it.model,
      it.englishName,
      it.groupsFull || it.group,
      ...it.aliases,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (codeL === q) score += 1000;
    else if (codeL.startsWith(q)) score += 700;

    if (nameL === q) score += 900;
    else if (nameL.includes(q)) score += 500;

    if (meta.includes(q)) score += 420;

    if (score === 0 && tokens.length > 1) {
      const hay = `${codeL} ${nameL} ${meta} ${(it.spec || "").toLowerCase()} ${(it.selfPayReason || "").toLowerCase()}`;
      if (tokens.every((t) => hay.includes(t))) score += 350;
    }

    if (score > 0) scored.push({ item: it, score });
  }

  scored.sort((a, b) => b.score - a.score || a.item.code.localeCompare(b.item.code));
  return scored.map((s) => s.item);
}

/** 按需呼叫 Supabase selfpay-search Edge Function（qwen3-embedding-8b 1536d HNSW） */
export async function searchSelfPaySemantic(query: string): Promise<Record<string, number>> {
  const q = query.trim().slice(0, 200);
  if (q.length < 2) return {};
  const { data, error } = await supabase.functions.invoke("selfpay-search", { body: { q } });
  if (error) throw new Error(error.message || "AI 語意查詢失敗");
  const out: Record<string, number> = {};
  const hits = Array.isArray((data as { hits?: unknown })?.hits)
    ? ((data as { hits: { code?: string; score?: number }[] }).hits)
    : Array.isArray(data)
      ? (data as { code?: string; score?: number }[])
      : [];
  for (const row of hits) {
    if (row?.code && typeof row.score === "number") out[row.code.toUpperCase()] = row.score;
  }
  return out;
}
