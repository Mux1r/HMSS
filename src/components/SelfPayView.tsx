import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Copy, Loader2, Package, Search, Sparkles, X } from "lucide-react";
import {
  loadSelfPayMaterials,
  searchSelfPayLocal,
  searchSelfPaySemantic,
  type SelfPayMaterial,
} from "../services/selfpayService";
import { cn } from "../lib/utils";

interface Props {
  theme: "light" | "dark";
  onCopyCode: (code: string) => void;
}

export default function SelfPayView({ theme, onCopyCode }: Props) {
  const dark = theme === "dark";
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [items, setItems] = useState<SelfPayMaterial[]>([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("全部自費材料");
  const [selected, setSelected] = useState<SelfPayMaterial | null>(null);
  const [displayLimit, setDisplayLimit] = useState(100);

  // 輕量 1536d 向量語意查詢（按需觸發）
  const [semanticHits, setSemanticHits] = useState<Record<string, number> | null>(null);
  const [isSemanticLoading, setIsSemanticLoading] = useState(false);
  const [semanticErr, setSemanticErr] = useState<string | null>(null);
  const semanticCacheRef = useRef<Record<string, Record<string, number>>>({});

  useEffect(() => {
    let cancelled = false;
    loadSelfPayMaterials()
      .then((list) => !cancelled && setItems(list))
      .catch((e) => !cancelled && setLoadErr(e?.message || "載入自費材料失敗"))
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
    const counts = new Map<string, number>();
    for (const it of items) counts.set(it.group, (counts.get(it.group) || 0) + 1);
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([g]) => g);
    return ["全部自費材料", ...sorted];
  }, [items]);

  const localResults = useMemo(() => searchSelfPayLocal(items, query, group), [items, query, group]);

  const results = useMemo(() => {
    if (!semanticHits) return localResults;
    const pool = group === "全部自費材料" ? items : items.filter((it) => it.group === group);
    const poolSet = new Set(pool.map((p) => p.code.toUpperCase()));
    const merged = new Map<string, { item: SelfPayMaterial; score: number }>();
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
      const hits = await searchSelfPaySemantic(q);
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

  const renderDetail = (it: SelfPayMaterial) => {
    const rows: [string, string | undefined][] = [
      ["功能群組", it.groupsFull || it.group],
      ["中文品名", it.chineseName],
      ["英文品名", it.englishName],
      ["俗稱", it.shortName],
      ["廠牌／製造", [it.brand, it.manufacturer].filter(Boolean).join(" · ") || undefined],
      ["型號／規格", [it.model, it.spec].filter(Boolean).join(" · ") || undefined],
      ["材質", it.material],
      ["自費理由", it.selfPayReason],
      ["產品特色", it.features],
      ["用途／適應症", it.usage],
      ["健保給付條件", it.nhiRule],
      ["注意事項", it.precautions],
      ["副作用", it.sideEffects],
      ["禁忌症", it.contraindications],
      ["院內備註", it.comment],
      ["品名／廠牌與規格", it.aliases.length > 0 ? it.aliases.join("\n") : undefined],
    ].filter((r): r is [string, string] => Boolean(r[1]));

    return (
      <div className="space-y-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <button
              type="button"
              onClick={() => onCopyCode(it.code)}
              title="點擊複製代碼"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-mono font-black text-sm tracking-widest bg-amber-500/10 border-amber-500/30 text-amber-500"
            >
              <span>{it.code}</span>
              <Copy className="w-3 h-3 opacity-60" />
            </button>
            {it.price != null && (
              <span className="text-sm font-black text-amber-500 ml-auto">
                NT$ {it.price.toLocaleString()}
                {it.unit ? <span className={cn("text-[11px] font-medium ml-1", muted)}>/ {it.unit}</span> : null}
              </span>
            )}
          </div>
          <h2 className={cn("text-lg font-bold leading-snug", dark ? "text-white" : "text-slate-900")}>
            {it.name}
          </h2>
          {it.nhiPrice != null && (
            <p className={cn("text-xs mt-1", muted)}>健保參考價：NT$ {it.nhiPrice.toLocaleString()}</p>
          )}
        </div>

        <div className={cn("divide-y text-xs", dark ? "divide-white/[0.07]" : "divide-slate-100")}>
          {rows.map(([label, val]) => (
            <div key={label} className="flex gap-3 py-2.5">
              <span className={cn("w-20 shrink-0", muted)}>{label}</span>
              <span className={cn("whitespace-pre-wrap leading-relaxed", dark ? "text-zinc-200" : "text-slate-700")}>
                {val}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative">
      {/* 搜尋列 */}
      <div className="pt-[calc(var(--bar)+0.5rem)] px-2 md:px-4 pb-2 shrink-0 z-20">
        <div className="relative rounded-full border border-[var(--glass-line)] focus-within:border-brand-accent/70 transition-colors field [--field:var(--glass-pop)] backdrop-blur-md">
          <Package className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-accent" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-autosave="live"
            placeholder="搜尋自費材料、衛材名稱、廠牌或代碼（如：止血粉、射頻、耳管、防沾黏）"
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

        {/* 功能群組篩選 chips（高對比中性膠囊） */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {groups.map((g) => {
            const on = group === g;
            return (
              <button
                key={g}
                onClick={() => setGroup(g)}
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
                {g}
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
              載入院內自費材料…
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
                  {semanticErr || "用 1536 維語意向量補強口語用途、廠牌或特材別名"}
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

          {/* 無框極簡細分隔線清單：僅顯示代碼、名稱、自費價、群組；點擊開詳情、點代碼複製 */}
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
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyCode(it.code);
                      }}
                      title="複製代碼"
                      className={cn(
                        "font-mono text-xs font-bold tracking-wider shrink-0 min-w-[68px] text-left rounded px-1 -ml-1 py-0.5 transition-colors text-brand-accent",
                        dark ? "hover:bg-white/[0.08]" : "hover:bg-slate-900/[0.06]",
                      )}
                    >
                      {it.code}
                    </button>
                    <p className={cn("text-[14px] font-semibold truncate flex-1", dark ? "text-zinc-100" : "text-slate-900")}>
                      {it.name}
                    </p>
                    {it.price != null && (
                      <span className={cn("font-mono text-xs font-medium shrink-0", dark ? "text-zinc-200" : "text-slate-700")}>
                        NT$ {it.price.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pl-[74px] min-w-0">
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
              <span className={cn("text-xs font-bold", muted)}>自費材料詳情</span>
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

      {/* 手機底部詳情彈窗 */}
      {selected && (
        <div
          className="md:hidden fixed inset-0 z-[100] flex flex-col justify-end bg-black/50 backdrop-blur-[2px]"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "glass-modal rounded-t-3xl max-h-[82dvh] flex flex-col overflow-hidden",
              dark ? "text-white" : "text-slate-900",
            )}
          >
            <div className={cn("px-5 py-3.5 border-b flex items-center justify-between shrink-0", borderSub)}>
              <span className="text-xs font-bold opacity-70">自費材料詳情</span>
              <button onClick={() => setSelected(null)} aria-label="關閉" className="p-1 opacity-70">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 pb-10 custom-scrollbar">{renderDetail(selected)}</div>
          </div>
        </div>
      )}
    </div>
  );
}
