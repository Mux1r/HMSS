import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Server,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Eye,
  EyeOff,
} from "lucide-react";
import { cn } from "../lib/utils";
import {
  GmrPinError,
  formatNodeLabel,
  verifyGmrConnection,
} from "../lib/gmr";

interface Props {
  open: boolean;
  theme: "light" | "dark";
  currentPin: string;
  onClose: () => void;
  onSave: (pin: string, nodeLabel: string) => void;
  onClear: () => void;
  onSwitchToGroq: () => void;
}

export default function GmrSetupModal({
  open,
  theme,
  currentPin,
  onClose,
  onSave,
  onClear,
  onSwitchToGroq,
}: Props) {
  const [input, setInput] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [status, setStatus] = useState<"idle" | "verifying" | "error" | "success">("idle");
  const [message, setMessage] = useState("");
  const dark = theme === "dark";
  const muted = dark ? "text-zinc-400" : "text-slate-500";

  useEffect(() => {
    if (open) {
      setInput(currentPin);
      setShowPin(false);
      setStatus("idle");
      setMessage("");
    }
  }, [open, currentPin]);

  const handleVerify = async () => {
    const pin = input.trim();
    setStatus("verifying");
    setMessage("");
    try {
      const res = await verifyGmrConnection(pin);
      const label = formatNodeLabel(res.nodeUrl);
      onSave(pin, label);
      setStatus("success");
      setMessage(
        res.isFunnel
          ? `已連線（${label}，院外 PIN 驗證通過）`
          : `已連線（${label}，院內／Tailscale 免密碼）`,
      );
      setTimeout(onClose, 1000);
    } catch (e: any) {
      setStatus("error");
      if (e instanceof GmrPinError) {
        setMessage(e.message);
      } else {
        setMessage("無法連上院內 HIS Bridge 節點，請確認院內伺服器狀態或改用 Groq。");
      }
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="gmr-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 scrim z-[150]"
          />
          <motion.div
            key="gmr-modal"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.2, 0.9, 0.3, 1] }}
            className={cn(
              "fixed inset-x-4 top-[10%] max-h-[82%] md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[460px] glass-modal rounded-3xl flex flex-col overflow-hidden z-[160]",
              dark ? "text-white" : "text-slate-900",
            )}
          >
            {/* Header */}
            <div
              className={cn(
                "p-5 border-b shrink-0 flex items-center justify-between",
                dark ? "border-white/10" : "border-black/5",
              )}
            >
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-xl flex items-center justify-center shrink-0 bg-emerald-500/15 text-emerald-500">
                  <Server className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black leading-tight">院內 GMR 連線設定</h3>
                  <p className={cn("text-[11px] mt-0.5", muted)}>
                    透過 HIS Bridge 使用院內 AI，免 Groq 金鑰、無額度限制
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="關閉"
                className={cn(
                  "p-1.5 rounded-xl transition-colors",
                  dark ? "hover:bg-white/10 text-zinc-400" : "hover:bg-black/5 text-slate-500",
                )}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              <div
                className={cn(
                  "p-3.5 rounded-2xl border text-xs leading-relaxed space-y-1",
                  dark ? "bg-white/[0.04] border-white/10 text-zinc-300" : "bg-slate-50 border-slate-200 text-slate-600",
                )}
              >
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  院內與院外皆可使用
                </p>
                <p>・院內電腦或開啟 Tailscale 時免密碼，直接按「測試連線」即可。</p>
                <p>・院外透過公開連線（Funnel）使用時，請輸入 HIS Bridge 存取密碼（PIN）。</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold block">存取密碼（PIN，院外 Funnel 必填）</label>
                <div className="relative">
                  <input
                    type={showPin ? "text" : "password"}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      if (status === "error") setStatus("idle");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && status !== "verifying") handleVerify();
                    }}
                    placeholder="院內／Tailscale 可留空，院外請輸入 PIN"
                    autoComplete="current-password"
                    className={cn(
                      "w-full pl-3.5 pr-10 py-2.5 rounded-xl border text-sm outline-none transition-colors",
                      dark
                        ? "bg-white/5 border-white/15 focus:border-emerald-500/60 placeholder:text-zinc-500"
                        : "bg-white border-slate-200 focus:border-emerald-500 placeholder:text-slate-400",
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? "隱藏密碼" : "顯示密碼"}
                    className={cn(
                      "absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg",
                      muted,
                    )}
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {status !== "idle" && message && (
                <div
                  className={cn(
                    "p-3 rounded-xl border text-xs flex items-start gap-2",
                    status === "success"
                      ? dark
                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                        : "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : status === "error"
                        ? dark
                          ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                          : "bg-rose-50 border-rose-200 text-rose-700"
                        : dark
                          ? "bg-white/5 border-white/10 text-zinc-300"
                          : "bg-slate-50 border-slate-200 text-slate-600",
                  )}
                >
                  {status === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-relaxed">{message}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleVerify}
                  disabled={status === "verifying"}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                >
                  {status === "verifying" && <Loader2 className="w-4 h-4 animate-spin" />}
                  {status === "verifying" ? "測試連線中…" : "測試連線並儲存"}
                </button>
                {currentPin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClear();
                      setInput("");
                      setStatus("idle");
                      setMessage("");
                    }}
                    className={cn(
                      "py-2.5 px-3.5 rounded-xl border text-xs font-bold transition-colors",
                      dark
                        ? "border-white/15 hover:bg-white/10 text-zinc-300"
                        : "border-slate-200 hover:bg-slate-100 text-slate-600",
                    )}
                  >
                    清除 PIN
                  </button>
                )}
              </div>

              <div className="pt-2 border-t flex items-center justify-between text-xs border-current/10">
                <span className={muted}>沒有存取密碼或院外暫時連不上？</span>
                <button
                  type="button"
                  onClick={() => {
                    onSwitchToGroq();
                    onClose();
                  }}
                  className="font-bold text-violet-500 hover:underline"
                >
                  改用 Groq AI →
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
