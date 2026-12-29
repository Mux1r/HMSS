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

  const copyStep = (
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
          {copied ? <Check className="draw w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span aria-live="polite">{copied ? "已複製" : "複製"}</span>
        </button>
      </span>
    </>
  );

  // 舊 app 的視窗通常叫不出安裝，要到瀏覽器裝；瀏覽器給得出安裝視窗時就直接裝
  const reinstall = moved && platform !== "ios";
  const steps: ReactNode[] =
    reinstall
      ? [
          hasDeferredPrompt ? "按下面的「安裝 Rixvia」，再按「用這個圖示安裝」" : "按下面的「用瀏覽器安裝」，再按「用這個圖示安裝」",
          "打開新的 Rixvia，確認沒問題",
          platform === "windows" ? "在「開始」選單對舊的 Rixvia 按右鍵，選「解除安裝」" : "長按舊的 Rixvia 圖示，選「解除安裝」",
        ]
      : platform === "ios"
      ? [copyStep, "用 Safari 打開連結，點「分享」→「加入主畫面」", "打開新的 Rixvia 登入，確認沒問題再刪掉舊的"]
      : [
          copyStep,
          platform === "windows" ? "在「開始」選單對 Rixvia 按右鍵，選「解除安裝」" : "長按主畫面上的 Rixvia，選「解除安裝」",
          "用原本的瀏覽器打開連結，到設定點「安裝 App」",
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
            <p className={cn("text-xs leading-relaxed", muted)}>
              {platform === "ios"
                ? "AI 諮詢紀錄和未登入時的收藏不會帶過去。"
                : "解除安裝時不要勾選清除資料，才會保持登入。"}
            </p>
            {reinstall && (hasDeferredPrompt ? (
              <button type="button" onClick={onInstall} className="w-full h-10 rounded-full cursor-pointer btn-main">
                <span className="text-xs font-bold">安裝 Rixvia</span>
              </button>
            ) : (
              <div className="space-y-2 text-center">
                <a href="./?moved=install" target="_blank" rel="noopener" className="w-full h-10 rounded-full flex items-center justify-center btn-main">
                  <span className="text-xs font-bold">用瀏覽器安裝</span>
                </a>
                {platform === "android" && <p className="text-xs opacity-70">沒有跳到瀏覽器的話，按右上角「⋮」→「在 Chrome 中開啟」</p>}
              </div>
            ))}
            {moved && <OffCheck offKey={INSTALL_OFF_KEY} />}
            <button
              onClick={onClose}
              className={cn(
                "w-full h-10 rounded-full border text-xs font-bold",
                dark ? "bg-white/5 border-white/10 hover:bg-white/10" : "bg-white/60 border-slate-200 hover:bg-slate-50",
              )}
            >
              {moved ? "之後再說" : "關閉"}
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
