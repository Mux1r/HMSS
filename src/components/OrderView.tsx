import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardList, Copy, Loader2, Search, Sparkles, X } from "lucide-react";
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
  const [selected, setSelected] = useState<OrderCode | null>(null);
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

  const renderDetail = (it: OrderCode) => (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          <button
            type="button"
            onClick={() => onCopyCode(it.code)}
            title="複製代碼"
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-mono font-black text-sm tracking-widest",
              it.selfPay
                ? "bg-amber-500/10 border-amber-500/30 text-amber-500"
                : "bg-brand-accent/10 border-brand-accent/30 text-brand-accent",
            )}
          >
            <span>{it.code}</span>
            <Copy className="w-3 h-3 opacity-60" />
          </button>
          {it.selfPay && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
              自費
            </span>
          )}
          {it.pt != null && (
            <span className="text-xs font-bold text-brand-accent ml-auto">
              {it.pt.toLocaleString()} 點
            </span>
          )}
        </div>
        <h2 className={cn("text-xl font-bold leading-snug break-words", dark ? "text-white" : "text-slate-900")}>
          {it.name}
        </h2>
      </div>

      <div className={cn("divide-y text-xs", dark ? "divide-white/[0.07]" : "divide-slate-100")}>
        <div className="flex gap-3 py-2.5">
          <span className={cn("w-16 shrink-0", muted)}>分類</span>
          <span className={dark ? "text-zinc-200" : "text-slate-700"}>{it.group}</span>
        </div>
        {it.pt != null && (
          <div className="flex gap-3 py-2.5">
            <span className={cn("w-16 shrink-0", muted)}>健保點數</span>
            <span className={cn("font-mono", dark ? "text-zinc-200" : "text-slate-700")}>
              {it.pt.toLocaleString()} 點
            </span>
          </div>
        )}
        {it.selfPay && (
          <div className="flex gap-3 py-2.5">
            <span className={cn("w-16 shrink-0", muted)}>給付性質</span>
            <span className="text-amber-500 font-medium">院內自費</span>
          </div>
        )}
      </div>
    </div>
  );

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

      {/* 主內容區 */}
      <div className="flex-1 flex overflow-hidden">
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
              <span>共 {results.length.toLocaleString()} 筆</span>
            </div>
          )}

          {/* 無框極簡細分隔線清單：點左邊代碼複製、點整列進詳情頁 */}
          <div className={cn("divide-y", divider)}>
            {results.slice(0, displayLimit).map((it) => {
              const isSel = selected?.code === it.code;
              return (
                <div
                  key={it.code}
                  onClick={() => setSelected(it)}
                  className={cn(
                    "py-2.5 px-2 rounded-lg cursor-pointer transition-colors flex flex-col gap-0.5",
                    isSel ? "bg-brand-accent/[0.10]" : rowHover,
                  )}
                >
                  <div className="flex items-start gap-2.5 min-w-0 w-full">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyCode(it.code);
                      }}
                      title="複製代碼"
                      className={cn(
                        "font-mono text-xs font-bold tracking-wider shrink-0 w-[68px] text-left rounded px-1 -ml-1 py-0.5 transition-colors leading-snug",
                        dark ? "hover:bg-white/[0.08]" : "hover:bg-slate-900/[0.06]",
                        it.selfPay ? "text-amber-400/90" : "text-brand-accent",
                      )}
                    >
                      {it.code}
                    </button>
                    <p className={cn("text-[14px] font-semibold leading-snug line-clamp-2 flex-1 min-w-0 break-words", dark ? "text-zinc-100" : "text-slate-900")}>
                      {it.name}
                    </p>
                    {it.pt != null && (
                      <span className={cn("font-mono text-xs font-medium shrink-0 pt-0.5", dark ? "text-zinc-300" : "text-slate-600")}>
                        {it.pt.toLocaleString()} 點
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pl-[74px] min-w-0 w-full">
                    <span className={cn("text-[11px] truncate", subtle)}>{it.group}</span>
                  </div>
                </div>
              );
            })}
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

        {/* 桌機右側詳情欄 */}
        {selected && (
          <aside
            className={cn(
              "hidden md:flex w-[400px] lg:w-[440px] shrink-0 border-l flex-col overflow-hidden pt-[var(--bar)]",
              borderSub,
              dark ? "bg-black/20" : "bg-white/80",
            )}
          >
            <div className={cn("px-5 py-3 border-b flex items-center justify-between shrink-0", borderSub)}>
              <span className={cn("text-xs font-bold", muted)}>醫囑代碼詳情</span>
              <button
                onClick={() => setSelected(null)}
                aria-label="關閉"
                className={cn("p-1 rounded-full", muted)}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">{renderDetail(selected)}</div>
          </aside>
        )}
      </div>

      {/* 手機滿版詳情頁（懸浮透明玻璃頂列，內容從玻璃底下捲過） */}
      {selected && (
        <div
          className={cn(
            "md:hidden fixed inset-0 z-[80] flex flex-col overflow-hidden bg-[var(--page)]",
            dark ? "text-white" : "text-slate-900",
          )}
        >
          <div aria-hidden="true" className="page-fade absolute inset-x-0 top-0 h-[calc(0.5rem+env(safe-area-inset-top))] z-30 pointer-events-none" />
          <header className="glass-bar h-12 mx-2 mt-[calc(0.5rem+env(safe-area-inset-top))] px-2 rounded-full flex items-center shrink-0 z-20">
            <button
              onClick={() => setSelected(null)}
              className={cn(
                "flex items-center gap-1 h-9 pl-1 pr-2.5 rounded-full text-[13px] font-medium whitespace-nowrap",
                dark ? "text-zinc-200" : "text-slate-700",
              )}
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              醫囑代碼
            </button>
          </header>
          <div className="flex-1 overflow-y-auto -mt-[var(--bar)] pt-[calc(var(--bar)+1rem)] px-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] custom-scrollbar">
            {renderDetail(selected)}
          </div>
        </div>
      )}
    </div>
  );
}
