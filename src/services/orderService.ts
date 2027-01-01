import { supabase } from "../lib/supabase";

export interface OrderCode {
  code: string;
  name: string;
  group: string;
  pt?: number;
  selfPay?: boolean;
  aliases: string[];
}

interface RawOrderRow {
  c: string;
  n: string;
  g: string;
  pt?: number;
  sp?: number;
  al?: string[];
}

let cachedOrders: OrderCode[] | null = null;

export async function loadOrderCodes(): Promise<OrderCode[]> {
  if (cachedOrders) return cachedOrders;
  const res = await fetch("./order-codes.json");
  if (!res.ok) throw new Error(`載入醫囑代碼失敗 (${res.status})`);
  const raw = (await res.json()) as { items: RawOrderRow[] };
  cachedOrders = (raw.items || []).map((r) => ({
    code: r.c,
    name: r.n,
    group: r.g || "其他醫囑",
    pt: r.pt,
    selfPay: Boolean(r.sp),
    aliases: r.al || [],
  }));
  return cachedOrders;
}

/** 0ms 本地即時搜尋（代碼、院內名稱、背景隱形別名；不顯示別名於畫面） */
export function searchOrdersLocal(items: OrderCode[], query: string, group: string): OrderCode[] {
  const pool = group === "全部醫囑" ? items : items.filter((it) => it.group === group);
  const q = query.trim().toLowerCase();
  if (!q) return pool;

  const tokens = q.split(/[\s,，、/+＋-]+/).filter(Boolean);
  const scored: { item: OrderCode; score: number }[] = [];

  for (const it of pool) {
    let score = 0;
    const codeL = it.code.toLowerCase();
    const nameL = it.name.toLowerCase();
    const als = it.aliases.map((a) => a.toLowerCase());

    if (codeL === q) score += 1000;
    else if (codeL.startsWith(q)) score += 700;

    if (als.some((a) => a === q)) score += 900;
    else if (als.some((a) => a.includes(q))) score += 520;

    if (nameL === q) score += 880;
    else if (nameL.includes(q)) score += 450;

    if (score === 0 && tokens.length > 1) {
      const hay = `${codeL} ${nameL} ${als.join(" ")}`;
      if (tokens.every((t) => hay.includes(t))) score += 380;
    }

    if (score > 0) scored.push({ item: it, score });
  }

  scored.sort((a, b) => b.score - a.score || a.item.code.localeCompare(b.item.code));
  return scored.map((s) => s.item);
}

/** 按需呼叫 Supabase order-search Edge Function（qwen3-embedding-8b 1536d HNSW） */
export async function searchOrdersSemantic(query: string): Promise<Record<string, number>> {
  const q = query.trim().slice(0, 200);
  if (q.length < 2) return {};
  const { data, error } = await supabase.functions.invoke("order-search", { body: { q } });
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
