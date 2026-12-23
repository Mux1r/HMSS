import { useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Check, Copy } from "lucide-react";
import { cn } from "../lib/utils";
import { homeIconLink, type IconStyle, type InstallPlatform } from "../lib/homeIcon";

interface Props {
  open: boolean;
  platform: InstallPlatform | null;
  iconStyle: IconStyle;
  iconSrc: string;
  theme: "light" | "dark";
  onClose: () => void;
  onLater: () => void;
}

// 圖示在安裝時就固定了，系統不允許網頁自己換，只能引導使用者重新安裝。
export default function HomeIconGuide({ open, platform, iconStyle, iconSrc, theme, onClose, onLater }: Props) {
  const [copied, setCopied] = useState(false);
  const dark = theme === "dark";
  const muted = dark ? "text-zinc-400" : "text-slate-500";
  const link = homeIconLink(window.location.href, iconStyle);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 複製被擋時，連結就顯示在旁邊，可以長按自己選取
    }
  };

  const steps: ReactNode[] =
    platform === "ios"
      ? [
          <>
            複製專用連結
            <span className="mt-1.5 flex items-center gap-2">
              <span className={cn("flex-1 min-w-0 break-all select-all rounded-lg px-2.5 py-2 text-[11px]", dark ? "bg-white/5" : "bg-slate-100")}>
                {link}
              </span>
              <button
                onClick={copy}
                className="shrink-0 h-9 px-3 rounded-full bg-brand-accent text-white text-xs font-bold flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span aria-live="polite">{copied ? "已複製" : "複製"}</span>
              </button>
            </span>
          </>,
          "打開 Safari，貼上連結並前往",
          "點「分享」（找不到就先點「⋯」），選「加入主畫面」，再按「加入」",
          "打開新的 Rixvia，重新登入",
          "確認沒問題後，再刪掉舊的圖示",
        ]
      : platform === "windows"
      ? [
          "在「開始」選單找到 Rixvia，按右鍵選「解除安裝」",
          "打開原本安裝時用的瀏覽器（Chrome 或 Edge），進入 Rixvia",
          "打開控制中心，點「安裝 App」",
          "如果之前有釘選在工作列，請重新釘選",
        ]
      : [
          "長按主畫面上的 Rixvia，選「解除安裝」或「移除」",
          "打開原本安裝時用的瀏覽器（通常是 Chrome），進入 Rixvia",
          "打開控制中心，點「安裝 App」",
        ];

  return (
    <AnimatePresence>
      {open && platform && (
        <>
          <motion.div
            key="home-icon-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-md z-[170]"
          />
          <motion.div
            key="home-icon-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-icon-title"
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: "spring", duration: 0.45, bounce: 0.15 }}
            className={cn(
              "fixed inset-x-4 top-[8%] max-h-[84%] overflow-y-auto md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[440px] rounded-3xl border shadow-2xl p-5 space-y-4 z-[180]",
              dark ? "bg-zinc-900/95 border-white/10 text-white" : "bg-white border-slate-200 text-slate-900",
            )}
          >
            <div className="flex items-center gap-3">
              <img src={iconSrc} alt="" className="w-14 h-14 rounded-[22%] shadow-sm shrink-0" />
              <div>
                <h3 id="home-icon-title" className="text-base font-bold">{platform === "windows" ? "更換 App 圖示" : "更換主畫面圖示"}</h3>
                <p className={cn("text-xs leading-relaxed mt-0.5", muted)}>
                  {platform === "windows"
                    ? "如果視窗上方出現 App 更新提示，按更新就會換好；沒有出現，再照下面的步驟重新安裝。"
                    : "主畫面的圖示要重新加入才會換成這一款。"}
                </p>
              </div>
            </div>
            <ol className="space-y-3 text-sm leading-relaxed">
              {steps.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className={cn("w-6 h-6 shrink-0 rounded-full text-xs font-bold flex items-center justify-center", dark ? "bg-white/10" : "bg-slate-100")}>
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">{step}</div>
                </li>
              ))}
            </ol>
            <p className={cn("text-xs leading-relaxed", muted)}>
              {platform === "ios"
                ? "AI 諮詢紀錄只存在舊的 app 裡，不會帶過去。未登入時的收藏也不會，請先登入同步。"
                : "如果移除時詢問是否一併清除資料，請不要勾選，登入狀態和紀錄才會保留。"}
            </p>
            <button
              onClick={onLater}
              className={cn(
                "w-full h-10 rounded-full border text-xs font-bold",
                dark ? "bg-white/5 border-white/10 hover:bg-white/10" : "bg-white/60 border-slate-200 hover:bg-slate-50",
              )}
            >
              之後再說
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
