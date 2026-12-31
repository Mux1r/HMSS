import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  Loader2,
  Scissors,
  Search,
  Sparkles,
  X,
  ChevronRight,
  Layers,
  FileText,
} from "lucide-react";
import {
  loadSurgeryCatalog,
  searchSurgeryLocal,
  searchSurgerySemantic,
  type SurgeryBundle,
  type SurgeryCode,
} from "../services/surgeryService";
import { cn } from "../lib/utils";

interface Props {
  theme: "light" | "dark";
  onCopyCode: (code: string) => void;
}

const PRIORITY_DEPTS = [
  "全部科別",
  "耳鼻喉科（含口腔／處置）",
  "耳鼻喉科",
  "耳鼻喉科／口腔",
  "耳鼻喉科／處置",
  "一般外科／內分泌",
  "消化／一般外科",
  "骨科／頭頸骨",
  "泌尿科",
  "眼科",
  "婦產科",
  "皮膚／整形",
  "神經外科",
  "心臟血管外科",
  "胸腔外科",
  "大腸直腸外科",
  "消化／大腸直腸",
  "一般外科",
  "乳房／一般外科",
  "處置／內視鏡",
];

export default function SurgeryView({ theme, onCopyCode }: Props) {
  const dark = theme === "dark";
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [items, setItems] = useState<SurgeryCode[]>([]);
  const [bundles, setBundles] = useState<SurgeryBundle[]>([]);
  const [query, setQuery] = useState("");
  const [dept, setDept] = useState("全部科別");
  const [selected, setSelected] = useState<SurgeryCode | null>(null);
  const [displayLimit, setDisplayLimit] = useState(80);

  // 輕量 1536d 向量語意查詢（按需觸發）
  const [semanticHits, setSemanticHits] = useState<Record<string, number> | null>(null);
  const [isSemanticLoading, setIsSemanticLoading] = useState(false);
  const [semanticErr, setSemanticErr] = useState<string | null>(null);
  const semanticCacheRef = useRef<Record<string, Record<string, number>>>({});

  useEffect(() => {
    let cancelled = false;
    loadSurgeryCatalog()
      .then((cat) => {
        if (cancelled) return;
        setItems(cat.items);
        setBundles(cat.bundles);
      })
      .catch((e) => !cancelled && setLoadErr(e?.message || "載入手術代碼失敗"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSemanticHits(null);
    setSemanticErr(null);
    setDisplayLimit(80);
  }, [query, dept]);

  const byCode = useMemo(() => new Map(items.map((it) => [it.code.toUpperCase(), it])), [items]);

  const depts = useMemo(() => {
    const existing = new Set<string>(items.map((it) => it.dept));
    const ordered = PRIORITY_DEPTS.filter(
      (d) => d === "全部科別" || d === "耳鼻喉科（含口腔／處置）" || existing.has(d),
    );
    for (const d of existing) {
      if (!ordered.includes(d)) ordered.push(d);
    }
    return ordered;
  }, [items]);

  const localResults = useMemo(() => searchSurgeryLocal(items, query, dept), [items, query, dept]);

  const results = useMemo(() => {
    if (!semanticHits) return localResults;
    const pool =
      dept === "全部科別"
        ? items
        : dept === "耳鼻喉科（含口腔／處置）"
          ? items.filter((it) => it.dept.startsWith("耳鼻喉科") || it.entCount > 0)
          : items.filter((it) => it.dept === dept);
    const poolSet = new Set(pool.map((p) => p.code.toUpperCase()));
    const merged = new Map<string, { item: SurgeryCode; score: number }>();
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
  }, [localResults, semanticHits, items, dept, byCode]);

  const siblings = useMemo(() => {
    if (!selected?.parent) return [];
    return items
      .filter((it) => it.parent === selected.parent && it.code !== selected.code)
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [selected, items]);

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
      const hits = await searchSurgerySemantic(q);
      semanticCacheRef.current[q] = hits;
      setSemanticHits(hits);
    } catch (e: any) {
      setSemanticErr(e?.message || "語意查詢失敗");
    } finally {
      setIsSemanticLoading(false);
    }
  };

  const muted = dark ? "text-zinc-400" : "text-slate-500";
  const borderSub = dark ? "border-white/10" : "border-slate-200";
  const cardBg = dark ? "bg-white/[0.03] hover:bg-white/[0.06]" : "bg-white/80 hover:bg-white";

  const renderDetail = (it: SurgeryCode) => (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          <button
            onClick={() => onCopyCode(it.code)}
            title="點擊複製代碼"
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-mono font-black text-sm tracking-widest",
              it.kind === "院內自費"
                ? "bg-amber-500/10 border-amber-500/30 text-amber-500"
                : "bg-rose-500/10 border-rose-500/30 text-rose-500",
            )}
          >
            <span>{it.code}</span>
            <Copy className="w-3 h-3 opacity-60" />
          </button>
          {it.codeFull !== it.code && (
            <span className={cn("text-xs font-mono", muted)}>({it.codeFull})</span>
          )}
          <span
            className={cn(
              "text-[11px] font-semibold px-2 py-0.5 rounded-full",
              it.kind === "院內自費"
                ? "bg-amber-500/15 text-amber-500"
                : "bg-rose-500/15 text-rose-500",
            )}
          >
            {it.kind}
          </span>
          {it.pt != null && (
            <span className="text-xs font-bold text-brand-accent ml-auto">
              {it.pt.toLocaleString()} 點
            </span>
          )}
        </div>
        <h2 className={cn("text-xl font-bold leading-snug", dark ? "text-white" : "text-slate-900")}>
          {it.zh}
        </h2>
        {it.en && <p className={cn("text-sm mt-1 leading-relaxed", muted)}>{it.en}</p>}
        {it.hisName && (
          <p className="text-xs mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-accent/10 text-brand-accent font-medium">
            院內 HIS 名稱：{it.hisName}
          </p>
        )}
      </div>

      <div className={cn("divide-y text-xs", dark ? "divide-white/[0.07]" : "divide-slate-100")}>
        <div className="flex gap-3 py-2.5">
          <span className={cn("w-16 shrink-0", muted)}>科別章節</span>
          <span className={dark ? "text-zinc-200" : "text-slate-700"}>
            {it.dept} · {it.section}
          </span>
        </div>
        {it.abbr.length > 0 && (
          <div className="flex gap-3 py-2.5">
            <span className={cn("w-16 shrink-0", muted)}>常用縮寫</span>
            <div className="flex flex-wrap gap-1.5">
              {it.abbr.map((a) => (
                <button
                  key={a}
                  onClick={() => setQuery(a)}
                  className={cn(
                    "px-2 py-0.5 rounded-md font-mono font-semibold text-[11px] border",
                    dark ? "border-white/15 bg-white/5 text-zinc-200" : "border-slate-200 bg-slate-50 text-slate-700",
                  )}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
        )}
        {it.colloquial.length > 0 && (
          <div className="flex gap-3 py-2.5">
            <span className={cn("w-16 shrink-0", muted)}>俗稱別名</span>
            <div className="flex flex-wrap gap-1.5">
              {it.colloquial.map((c) => (
                <button
                  key={c}
                  onClick={() => setQuery(c)}
                  className={cn(
                    "px-2 py-0.5 rounded-md text-[11px] border",
                    dark ? "border-white/10 text-zinc-300" : "border-slate-200 text-slate-600",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
        {it.entCount > 0 && (
          <div className="flex gap-3 py-2.5">
            <span className={cn("w-16 shrink-0", muted)}>ENT 實戰</span>
            <span className={dark ? "text-zinc-200" : "text-slate-700"}>
              近三個月科內開立 <b className="text-brand-accent">{it.entCount}</b> 次
            </span>
          </div>
        )}
        {it.realProcs.length > 0 && (
          <div className="flex gap-3 py-2.5">
            <span className={cn("w-16 shrink-0", muted)}>排程寫法</span>
            <div className="space-y-1">
              {it.realProcs.map((rp) => (
                <p key={rp} className={cn("font-mono text-[11px]", dark ? "text-zinc-300" : "text-slate-600")}>
                  · {rp}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>

      {it.note && (
        <div
          className={cn(
            "rounded-2xl border p-3.5 text-xs leading-relaxed",
            dark
              ? "border-amber-500/25 bg-amber-500/[0.06] text-amber-200/90"
              : "border-amber-300/70 bg-amber-50 text-amber-900",
          )}
        >
          <p className="font-bold flex items-center gap-1.5 mb-1">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            健保申報規範／備註
          </p>
          <p>{it.note}</p>
        </div>
      )}

      {siblings.length > 0 && (
        <div className={cn("border-t pt-4", borderSub)}>
          <p className={cn("text-xs font-bold mb-2 flex items-center gap-1.5", muted)}>
            <Layers className="w-3.5 h-3.5" />
            同術式家族比較（{it.parent}）
          </p>
          <div className="space-y-1.5">
            {siblings.map((sib) => (
              <button
                key={sib.code}
                onClick={() => setSelected(sib)}
                className={cn(
                  "w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors",
                  borderSub,
                  cardBg,
                )}
              >
                <span className="font-mono font-bold text-xs text-rose-500 shrink-0">{sib.code}</span>
                <span className={cn("flex-1 text-xs truncate", dark ? "text-zinc-200" : "text-slate-700")}>
                  {sib.zh}
                </span>
                {sib.pt != null && (
                  <span className="text-xs font-bold text-brand-accent shrink-0">
                    {sib.pt.toLocaleString()} 點
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative">
      {/* 搜尋列 */}
      <div className="pt-[calc(var(--bar)+0.5rem)] px-2 md:px-4 pb-2 shrink-0 z-20">
        <div className="relative rounded-full border border-rose-500/40 focus-within:border-rose-500 transition-colors field [--field:var(--glass-pop)] backdrop-blur-md">
          <Scissors className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-rose-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-autosave="live"
            placeholder="搜尋手術代碼、縮寫（SMP、VTI、FESS、UPPP、ORIF）或俗稱（裝耳管、高橋、氣切）"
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

        {/* 科別篩選 chips */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {depts.map((d) => {
            const on = dept === d;
            return (
              <button
                key={d}
                onClick={() => setDept(d)}
                className={cn(
                  "px-3 h-7 rounded-full text-xs font-medium whitespace-nowrap border transition-colors shrink-0",
                  on
                    ? "bg-rose-500 border-rose-500 text-white font-semibold"
                    : dark
                      ? "border-white/10 text-zinc-300 hover:border-white/30"
                      : "border-slate-200 text-slate-600 hover:border-slate-400 bg-white/60",
                )}
              >
                {d}
              </button>
            );
          })}
        </div>
      </div>

      {/* 主內容區 */}
      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 overflow-y-auto px-2 md:px-4 pb-20 custom-scrollbar space-y-3">
          {loading && (
            <div className="py-16 flex items-center justify-center gap-2 text-sm opacity-60">
              <Loader2 className="w-4 h-4 animate-spin" />
              載入手術代碼資料庫…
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
              onClick={triggerSemantic}
              disabled={isSemanticLoading}
              className={cn(
                "w-full flex items-center gap-3 p-3 rounded-[24px] border bg-[var(--sheet)] text-left transition-colors",
                semanticHits ? "border-emerald-500/40" : "border-rose-500/40 hover:border-rose-500",
              )}
            >
              <span className="relative w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-rose-500/10 text-rose-500">
                {isSemanticLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <Sparkles className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 text-amber-400 fill-amber-300" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-xs font-bold truncate">
                  {semanticHits
                    ? `已合併 AI 語意查詢「${query.trim()}」結果`
                    : `AI 語意查詢「${query.trim()}」`}
                </span>
                <span className={cn("block text-[11px] truncate", muted)}>
                  {semanticErr || "用 1536 維語意向量補強長句白話、跨語術式或冷門別名"}
                </span>
              </span>
              <ChevronRight className="w-4 h-4 shrink-0 opacity-60" />
            </button>
          )}

          {/* ENT 常見組合刀（無搜尋字且在全部或 ENT 篩選時顯示） */}
          {!loading && !query.trim() && (dept === "全部科別" || dept.startsWith("耳鼻喉科")) && bundles.length > 0 && (
            <div className="space-y-2">
              <p className={cn("text-xs font-bold px-1 flex items-center gap-1.5", muted)}>
                <Layers className="w-3.5 h-3.5 text-rose-500" />
                ENT 常見組合刀（點擊代碼直接查點數與規範）
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {bundles.map((b) => (
                  <div
                    key={b.name}
                    className={cn("p-3 rounded-2xl border space-y-1.5", borderSub, cardBg)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("text-xs font-bold", dark ? "text-white" : "text-slate-800")}>
                        {b.name}
                      </span>
                      <span className="text-[10px] font-mono text-rose-500 shrink-0">{b.abbr}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {b.codes.map((c) => {
                        const target = byCode.get(c.toUpperCase());
                        return (
                          <button
                            key={c}
                            onClick={() => (target ? setSelected(target) : onCopyCode(c))}
                            className={cn(
                              "px-2 py-0.5 rounded-md font-mono font-bold text-[11px] border transition-colors",
                              target?.kind === "院內自費"
                                ? "border-amber-500/30 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20"
                                : "border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20",
                            )}
                          >
                            {c}
                            {target?.pt != null ? ` · ${target.pt.toLocaleString()}` : ""}
                          </button>
                        );
                      })}
                    </div>
                    <p className={cn("text-[11px]", muted)}>{b.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 結果計數 */}
          {!loading && (
            <div className={cn("flex items-center justify-between px-1 text-[11px]", muted)}>
              <span>
                共 {results.length.toLocaleString()} 筆
                {query.trim() ? "" : dept.startsWith("耳鼻喉科") ? "（依近三個月 ENT 開立頻次排序）" : ""}
              </span>
            </div>
          )}

          {/* 手術碼清單 */}
          <div className="space-y-1.5">
            {results.slice(0, displayLimit).map((it) => {
              const isSel = selected?.code === it.code;
              return (
                <div
                  key={it.code}
                  onClick={() => setSelected(it)}
                  className={cn(
                    "p-3 rounded-2xl border cursor-pointer transition-colors flex items-start gap-3",
                    isSel
                      ? "border-rose-500 bg-rose-500/[0.08]"
                      : cn(borderSub, cardBg),
                  )}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCopyCode(it.code);
                    }}
                    title="複製代碼"
                    className={cn(
                      "px-2 py-1 rounded-lg border font-mono font-black text-xs tracking-wider shrink-0 mt-0.5",
                      it.kind === "院內自費"
                        ? "bg-amber-500/10 border-amber-500/30 text-amber-500"
                        : "bg-rose-500/10 border-rose-500/30 text-rose-500",
                    )}
                  >
                    {it.code}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <p className={cn("text-sm font-bold truncate", dark ? "text-white" : "text-slate-900")}>
                        {it.zh}
                      </p>
                      {it.pt != null && (
                        <span className="text-xs font-bold text-brand-accent shrink-0 ml-auto">
                          {it.pt.toLocaleString()} 點
                        </span>
                      )}
                    </div>
                    {it.en && <p className={cn("text-xs truncate mt-0.5", muted)}>{it.en}</p>}
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {it.hisName && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-accent/10 text-brand-accent font-medium">
                          院內：{it.hisName}
                        </span>
                      )}
                      {it.abbr.slice(0, 3).map((a) => (
                        <span
                          key={a}
                          className={cn(
                            "text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded",
                            dark ? "bg-white/10 text-zinc-200" : "bg-slate-100 text-slate-700",
                          )}
                        >
                          {a}
                        </span>
                      ))}
                      {it.entCount > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-400 font-medium">
                          ENT 3月 {it.entCount}次
                        </span>
                      )}
                      <span className={cn("text-[10px] ml-auto", muted)}>{it.dept}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {results.length > displayLimit && (
            <button
              onClick={() => setDisplayLimit((n) => n + 100)}
              className={cn(
                "w-full py-2.5 rounded-xl border text-xs font-semibold",
                borderSub,
                muted,
              )}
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
              <span className={cn("text-xs font-bold", muted)}>手術代碼詳情</span>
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
              <span className="text-xs font-bold opacity-70">手術代碼詳情</span>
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
