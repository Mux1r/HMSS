import { useEffect, useMemo, useState } from "react";
import { ClipboardList, Copy, Loader2, X } from "lucide-react";
import { loadOrderCodes, searchOrdersLocal, type OrderCode } from "../services/orderService";
import { cn } from "../lib/utils";

interface Props {
  theme: "light" | "dark";
  onCopyCode: (code: string) => void;
}

const GROUPS = [
  "全部醫囑",
  "病房／護理醫囑",
  "治療／床邊處置",
  "檢驗／病理",
  "影像／檢查",
  "其他醫囑",
];

export default function OrderView({ theme, onCopyCode }: Props) {
  const dark = theme === "dark";
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [items, setItems] = useState<OrderCode[]>([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("全部醫囑");
  const [displayLimit, setDisplayLimit] = useState(100);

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
    setDisplayLimit(100);
  }, [query, group]);

  const groups = useMemo(() => {
    const has = new Set(items.map((it) => it.group));
    return GROUPS.filter((g) => g === "全部醫囑" || has.has(g));
  }, [items]);

  const results = useMemo(() => searchOrdersLocal(items, query, group), [items, query, group]);

  const muted = dark ? "text-zinc-400" : "text-slate-500";
  const borderSub = dark ? "border-white/10" : "border-slate-200";
  const cardBg = dark ? "bg-white/[0.03] hover:bg-white/[0.06]" : "bg-white/80 hover:bg-white";

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative">
      {/* 搜尋列 */}
      <div className="pt-[calc(var(--bar)+0.5rem)] px-2 md:px-4 pb-2 shrink-0 z-20">
        <div className="relative rounded-full border border-sky-500/40 focus-within:border-sky-500 transition-colors field [--field:var(--glass-pop)] backdrop-blur-md">
          <ClipboardList className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-sky-500" />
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

        {/* 分類篩選 chips */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {groups.map((g) => {
            const on = group === g;
            return (
              <button
                key={g}
                onClick={() => setGroup(g)}
                className={cn(
                  "px-3 h-7 rounded-full text-xs font-medium whitespace-nowrap border transition-colors shrink-0",
                  on
                    ? "bg-sky-500 border-sky-500 text-white font-semibold"
                    : dark
                      ? "border-white/10 text-zinc-300 hover:border-white/30"
                      : "border-slate-200 text-slate-600 hover:border-slate-400 bg-white/60",
                )}
              >
                {g}
              </button>
            );
          })}
        </div>
      </div>

      {/* 精簡清單：點擊整列直接複製代碼 */}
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
        {!loading && (
          <div className={cn("flex items-center justify-between px-1 text-[11px]", muted)}>
            <span>共 {results.length.toLocaleString()} 筆（點擊即可複製代碼）</span>
          </div>
        )}

        <div className="space-y-1.5">
          {results.slice(0, displayLimit).map((it) => (
            <button
              key={it.code}
              type="button"
              onClick={() => onCopyCode(it.code)}
              className={cn(
                "w-full px-3 py-2.5 rounded-2xl border text-left transition-colors flex items-center gap-3",
                borderSub,
                cardBg,
              )}
            >
              <span
                className={cn(
                  "px-2 py-1 rounded-lg border font-mono font-black text-xs tracking-wider shrink-0 inline-flex items-center gap-1",
                  it.selfPay
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-500"
                    : "bg-sky-500/10 border-sky-500/30 text-sky-500",
                )}
              >
                {it.code}
                <Copy className="w-2.5 h-2.5 opacity-50" />
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <p className={cn("text-sm font-bold truncate", dark ? "text-white" : "text-slate-900")}>
                    {it.name}
                  </p>
                  {it.pt != null && (
                    <span className="text-xs font-bold text-brand-accent shrink-0 ml-auto">
                      {it.pt.toLocaleString()} 點
                    </span>
                  )}
                </div>
                <p className={cn("text-[10px] mt-0.5", muted)}>{it.group}</p>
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
