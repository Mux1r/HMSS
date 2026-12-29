import { useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "motion/react";
import * as anim from "../motion";
import { Check, Copy } from "lucide-react";
import { cn } from "../lib/utils";
import OffCheck from "./OffCheck";
import { INSTALL_OFF_KEY } from "../lib/installState";
import { homeIconLink, type IconStyle, type InstallPlatform } from "../lib/homeIcon";

interface Props {
  open: boolean;
  platform: InstallPlatform | null;
  moved: boolean;
  iconStyle: IconStyle;
  iconSrc: string;
  theme: "light" | "dark";
  hasDeferredPrompt: boolean;
  onInstall: () => void;
  onClose: () => void;
}

// 圖示在安裝時就固定了，系統不允許網頁自己換，只能引導使用者重新安裝。
export default function HomeIconGuide({ open, platform, moved, iconStyle, iconSrc, theme, hasDeferredPrompt, onInstall, onClose }: Props) {
  const [copied, setCopied] = useState(false);
  const dark = theme === "dark";
  const muted = dark ? "text-zinc-400" : "text-slate-600";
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

  // Android 從舊圖示過來是 app 裡的 Chrome 視窗，連結跳不出去，但「⋮」裡就能裝，所以留在這裡先選圖示；Windows 才另開瀏覽器
  const installHere = hasDeferredPrompt || platform === "android";
  const reinstall = moved && platform !== "ios";
  const steps: ReactNode[] =
    reinstall
      ? [
          installHere ? "按下面的「安裝 Rixvia」，選好圖示後安裝" : "按下面的「用瀏覽器安裝」，選好圖示後安裝",
          "打開新的 Rixvia，確認沒問題",
          platform === "windows" ? "在「開始」選單對舊的 Rixvia 按右鍵，選「解除安裝」" : "長按舊的 Rixvia 圖示，選「解除安裝」",
        ]
      : platform === "ios"
      ? [
          "點下方「複製專用連結」，用 Safari 開啟",
          "點「分享」→「加入主畫面」，登入確認後再刪舊圖示",
        ]
      : [
          platform === "windows"
            ? "在開始選單對 Rixvia 按右鍵 →「解除安裝」（勿勾清除資料）"
            : "長按主畫面上的 Rixvia →「解除安裝」（勿勾清除資料）",
          "點下方「複製專用連結」用瀏覽器開啟，進設定點「安裝 App」",
        ];

  return (
    <AnimatePresence>
      {open && platform && (
        <>
          <motion.div {...anim.scrim}
            key="home-icon-backdrop"
            onClick={onClose}
            className="fixed inset-0 scrim z-[170]"
          />
          <motion.div {...anim.modal}
            key="home-icon-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-icon-title"
            className={cn(
              "fixed inset-x-4 top-[8%] max-h-[84%] overflow-y-auto md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[440px] glass-modal rounded-3xl p-5 space-y-4 z-[180]",
              dark ? "text-white" : "text-slate-900",
            )}
          >
            <div className="flex items-center gap-3">
              <img src={iconSrc} alt="" className="w-14 h-14 rounded-[22%] shadow-sm shrink-0" />
              <div>
                <h3 id="home-icon-title" className="text-base font-bold">{moved ? "網址換了，請重新安裝" : platform === "windows" ? "更換 App 圖示" : "更換主畫面圖示"}</h3>
                {moved ? (
                  <p className={cn("text-xs mt-0.5", muted)}>舊圖示每次都要多按一下，重新安裝後就能直接打開。</p>
                ) : (
                  platform === "windows" && <p className={cn("text-xs mt-0.5", muted)}>視窗上方有更新提示的話，按更新就好。</p>
                )}
              </div>
            </div>
            <ol className="space-y-3 text-sm leading-relaxed">
              {steps.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className={cn("w-6 h-6 shrink-0 rounded-full text-xs font-bold flex items-center justify-center", dark ? "bg-white/10" : "bg-black/5")}>
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">{step}</div>
                </li>
              ))}
            </ol>
            {!reinstall && (
              <div className={cn("break-all select-all rounded-xl px-3 py-2 text-[11px]", dark ? "bg-white/5 text-zinc-400" : "bg-slate-100 text-slate-600")}>
                {link}
              </div>
            )}
            {platform === "ios" && (
              <p className={cn("text-xs leading-relaxed", muted)}>
                AI 諮詢紀錄和未登入時的收藏不會帶過去。
              </p>
            )}
            {reinstall ? (
              installHere ? (
                <button type="button" onClick={onInstall} className="w-full h-10 rounded-full cursor-pointer btn-main">
                  <span className="text-xs font-bold">安裝 Rixvia</span>
                </button>
              ) : (
                <a href="./?moved=install" target="_blank" rel="noopener" className="w-full h-10 rounded-full flex items-center justify-center btn-main">
                  <span className="text-xs font-bold">用瀏覽器安裝</span>
                </a>
              )
            ) : (
              <button
                type="button"
                onClick={copy}
                className="w-full h-10 rounded-full bg-brand-accent text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110"
              >
                {copied ? <Check className="draw w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span aria-live="polite">{copied ? "已複製連結" : "複製專用連結"}</span>
              </button>
            )}
            {moved && <OffCheck offKey={INSTALL_OFF_KEY} />}
            <button
              onClick={onClose}
              className="w-full h-9 rounded-full text-xs font-bold opacity-70 cursor-pointer"
            >
              {moved ? "之後再說" : "關閉"}
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
