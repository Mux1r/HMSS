import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, ClipboardList, Copy, Loader2, Search, Sparkles, X } from "lucide-react";
import {
  loadOrderCodes,
  searchOrdersLocal,
  searchOrdersSemantic,
  type OrderCode,
} from "../services/orderService";
import { cn } from "../lib/utils";

interface Props {
  theme: "light" | "dark";
  onCopyCode: (code: string) => void;
}

const GROUPS: { label: string; raw: string | null }[] = [
  { label: "全部", raw: null },
  { label: "病房護理", raw: "病房／護理醫囑" },
  { label: "床邊處置", raw: "治療／床邊處置" },
  { label: "檢驗病理", raw: "檢驗／病理" },
  { label: "影像檢查", raw: "影像／檢查" },
  { label: "其他", raw: "其他醫囑" },
];

export default function OrderView({ theme, onCopyCode }: Props) {
  const dark = theme === "dark";
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [items, setItems] = useState<OrderCode[]>([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("全部醫囑");
  const [displayLimit, setDisplayLimit] = useState(100);

  // 輕量 1536d 向量語意查詢（按需觸發）
  const [semanticHits, setSemanticHits] = useState<Record<string, number> | null>(null);
  const [isSemanticLoading, setIsSemanticLoading] = useState(false);
  const [semanticErr, setSemanticErr] = useState<string | null>(null);
  const semanticCacheRef = useRef<Record<string, Record<string, number>>>({});

  useEffect(() => {
    let cancelled = false;
    loadOrderCodes()
      .then((list) => !cancelled && setItems(list))
      .catch((e) => !cancelled && setLoadErr(e?.message || "載入醫囑代碼失敗"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSemanticHits(null);
    setSemanticErr(null);
    setDisplayLimit(100);
  }, [query, group]);

  const byCode = useMemo(() => new Map(items.map((it) => [it.code.toUpperCase(), it])), [items]);

  const groups = useMemo(() => {
    const has = new Set(items.map((it) => it.group));
    return GROUPS.filter((g) => g.raw === null || has.has(g.raw));
  }, [items]);

  const localResults = useMemo(() => searchOrdersLocal(items, query, group), [items, query, group]);

  const results = useMemo(() => {
    if (!semanticHits) return localResults;
    const pool = group === "全部醫囑" ? items : items.filter((it) => it.group === group);
    const poolSet = new Set(pool.map((p) => p.code.toUpperCase()));
    const merged = new Map<string, { item: OrderCode; score: number }>();
    localResults.forEach((it, idx) => {
      merged.set(it.code.toUpperCase(), { item: it, score: 1.5 - idx * 0.01 });
    });
    for (const [code, sScore] of Object.entries(semanticHits) as [string, number][]) {
      if (!poolSet.has(code)) continue;
      const it = byCode.get(code);
      if (!it) continue;
      const prev = merged.get(code);
      if (prev) prev.score += sScore + 0.4;
      else merged.set(code, { item: it, score: sScore });
    }
    return Array.from(merged.values())
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);
  }, [localResults, semanticHits, items, group, byCode]);

  const triggerSemantic = async () => {
    const q = query.trim();
    if (q.length < 2 || isSemanticLoading) return;
    if (semanticCacheRef.current[q]) {
      setSemanticHits(semanticCacheRef.current[q]);
      return;
    }
    setIsSemanticLoading(true);
    setSemanticErr(null);
    try {
      const hits = await searchOrdersSemantic(q);
      semanticCacheRef.current[q] = hits;
      setSemanticHits(hits);
    } catch (e: any) {
      setSemanticErr(e?.message || "語意查詢失敗");
    } finally {
      setIsSemanticLoading(false);
    }
  };

  const muted = dark ? "text-zinc-400" : "text-slate-500";
  const subtle = dark ? "text-zinc-500" : "text-slate-400";
  const borderSub = dark ? "border-white/[0.08]" : "border-slate-200";
  const divider = dark ? "divide-white/[0.06]" : "divide-slate-900/[0.07]";
  const rowHover = dark ? "hover:bg-white/[0.035] active:bg-white/[0.055]" : "hover:bg-slate-900/[0.03] active:bg-slate-900/[0.05]";

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative">
      {/* 搜尋列 */}
      <div className="pt-[calc(var(--bar)+0.5rem)] px-2 md:px-4 pb-2 shrink-0 z-20">
        <div className="relative rounded-full border border-[var(--glass-line)] focus-within:border-brand-accent/70 transition-colors field [--field:var(--glass-pop)] backdrop-blur-md">
          <ClipboardList className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-accent" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-autosave="live"
            placeholder="搜尋醫囑／處置代碼（如：Change foley、on NG、氣切、0000128、47014）"
            className={cn(
              "w-full rounded-full pl-11 pr-10 py-3 text-sm focus:outline-none font-medium",
              dark ? "text-white placeholder:text-zinc-500" : "text-slate-800 placeholder:text-slate-400",
            )}
          />
          {query && (
            <button
              type="button"
              aria-label="清除"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-zinc-500 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 分類篩選 chips（高對比中性膠囊） */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {groups.map((g) => {
            const val = g.raw ?? "全部醫囑";
            const on = group === val;
            return (
              <button
                key={g.label}
                onClick={() => setGroup(val)}
                className={cn(
                  "px-3 h-7 rounded-full text-xs whitespace-nowrap border transition-colors shrink-0",
                  on
                    ? dark
                      ? "bg-white/95 border-transparent text-zinc-950 font-semibold"
                      : "bg-slate-900 border-transparent text-white font-semibold"
                    : dark
                      ? "border-white/10 text-zinc-400 hover:text-zinc-200 hover:border-white/25 font-medium"
                      : "border-slate-300/80 text-slate-600 hover:border-slate-400 bg-white/50 font-medium",
                )}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 無框極簡細分隔線清單：點擊整列直接複製代碼 */}
      <div className="flex-1 overflow-y-auto px-2 md:px-4 pb-20 custom-scrollbar space-y-2">
        {loading && (
          <div className="py-16 flex items-center justify-center gap-2 text-sm opacity-60">
            <Loader2 className="w-4 h-4 animate-spin" />
            載入院內醫囑代碼…
          </div>
        )}
        {loadErr && (
          <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs">
            {loadErr}
          </div>
        )}

        {/* 語意向量查詢按鈕（當輸入 >= 2 字時顯示） */}
        {!loading && query.trim().length >= 2 && (
          <button
            type="button"
            onClick={triggerSemantic}
            disabled={isSemanticLoading}
            className={cn(
              "w-full flex items-center gap-3 p-3 rounded-2xl border bg-[var(--sheet)] text-left transition-colors",
              semanticHits
                ? "border-brand-accent/60"
                : "border-[var(--glass-line)] hover:border-brand-accent/50",
            )}
          >
            <span className="relative w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-brand-accent/12 text-brand-accent">
              {isSemanticLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <Sparkles className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 text-amber-400/90 fill-amber-300/80" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-xs font-bold truncate">
                {semanticHits
                  ? `已合併 AI 語意查詢「${query.trim()}」結果`
                  : `AI 語意查詢「${query.trim()}」`}
              </span>
              <span className={cn("block text-[11px] truncate", muted)}>
                {semanticErr || "用 1536 維語意向量補強口語描述、縮寫或冷門醫囑"}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 shrink-0 opacity-60" />
          </button>
        )}

        {!loading && (
          <div className={cn("flex items-center justify-between px-1.5 text-[11px]", subtle)}>
            <span>共 {results.length.toLocaleString()} 筆 · 點擊即複製代碼</span>
          </div>
        )}

        <div className={cn("divide-y", divider)}>
          {results.slice(0, displayLimit).map((it) => (
            <button
              key={it.code}
              type="button"
              onClick={() => onCopyCode(it.code)}
              className={cn(
                "w-full py-2.5 px-2 text-left transition-colors flex flex-col gap-0.5 rounded-lg",
                rowHover,
              )}
            >
              <div className="flex items-baseline gap-2.5 min-w-0 w-full">
                <span
                  className={cn(
                    "font-mono text-xs font-bold tracking-wider shrink-0 w-[68px]",
                    it.selfPay ? "text-amber-400/90" : "text-brand-accent",
                  )}
                >
                  {it.code}
                </span>
                <span className={cn("text-[14px] font-semibold truncate flex-1", dark ? "text-zinc-100" : "text-slate-900")}>
                  {it.name}
                </span>
                {it.pt != null ? (
                  <span className={cn("font-mono text-xs font-medium shrink-0", dark ? "text-zinc-300" : "text-slate-600")}>
                    {it.pt.toLocaleString()} 點
                  </span>
                ) : (
                  <Copy className={cn("w-3 h-3 shrink-0 self-center opacity-30", muted)} />
                )}
              </div>
              <div className="flex items-center gap-2 pl-[78px] min-w-0 w-full">
                <span className={cn("text-[11px] truncate", subtle)}>{it.group}</span>
              </div>
            </button>
          ))}
        </div>

        {results.length > displayLimit && (
          <button
            onClick={() => setDisplayLimit((n) => n + 100)}
            className={cn("w-full py-2.5 rounded-xl border text-xs font-semibold", borderSub, muted)}
          >
            顯示更多（尚有 {results.length - displayLimit} 筆）
          </button>
        )}
      </div>
    </div>
  );
}
