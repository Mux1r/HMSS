import { useEffect, useState } from "react";
import { MOVED_INSTALL, MOVED_PLATFORM, type IconStyle } from "../lib/homeIcon";
import { Download, Share, Smartphone, X } from "lucide-react";
import { cn } from "../lib/utils";
import { motion, AnimatePresence } from "motion/react";
import * as anim from "../motion";

const DISMISS_KEY = "rixvia_install_banner_dismissed_at";
const DISMISS_DAYS = 3;

export function detectInstallOs(): "ios" | "android" | "desktop" {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

export function isDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < DISMISS_DAYS * 86400 * 1000;
  } catch {
    return false;
  }
}

export function dismissInstallBanner(): void {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // ignore storage quota errors
  }
}

// 圖示在安裝時就固定了，所以安裝前先選。iPhone 只在頁面載入時讀圖示，換了要帶 ?icon= 重新載入再繼續。
// Rixvia、Pheluna、Vitas 同一份，Synaphis 是 his-bridge/web/index.html 的對應版本，要一起改。
const PICKED_KEY = "rixvia_install_icon_picked";
const CONTINUE_KEY = "rixvia_install_continue";

function readFlag(store: () => Storage, key: string): boolean {
  try { return store().getItem(key) !== null; } catch { return false; }
}

let movedInstallShown = false; // 從舊網址過來的只帶一次

/** 還沒選過、也不是從帶 ?icon= 的專用連結進來。 */
function needsIconPick(): boolean {
  return !readFlag(() => localStorage, PICKED_KEY) && !new URLSearchParams(window.location.search).has("icon");
}

interface PickerProps {
  appName: string;
  theme: "light" | "dark";
  iconStyle: IconStyle;
  icons: Record<IconStyle, string>;
  hasDeferredPrompt: boolean;
  onInstall: () => void;
  onClose: () => void;
}

export function InstallIconPicker({ appName, theme, iconStyle, icons, hasDeferredPrompt, onInstall, onClose }: PickerProps) {
  const [ready] = useState(() => readFlag(() => sessionStorage, CONTINUE_KEY)); // 選好圖示、重新載入後回來
  const [pick, setPick] = useState(iconStyle);

  useEffect(() => {
    try {
      sessionStorage.removeItem(CONTINUE_KEY);
      localStorage.setItem(PICKED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  const close = () => {
    dismissInstallBanner();
    onClose();
  };
  const next = () => {
    if (pick !== iconStyle) {
      try {
        sessionStorage.setItem(CONTINUE_KEY, "1");
      } catch {
        // 存不了就只換圖示，重新載入後由安裝提醒接手
      }
      window.location.replace(new URL(`./?icon=${pick}`, window.location.href).href);
      return;
    }
    close();
    onInstall();
  };

  return (
    <div
      className="fixed inset-0 z-[180] flex items-start justify-center px-4 pt-[calc(env(safe-area-inset-top)+9vh)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-icon-title"
    >
      <motion.div {...anim.scrim} className="absolute inset-0 scrim" onClick={close} />
      <motion.div {...anim.modal} className={`relative w-full max-w-sm rounded-3xl glass-modal p-5 space-y-4 text-center ${theme === "dark" ? "text-white" : "text-slate-900"}`}>
        <div>
          <h3 id="install-icon-title" className="text-base font-bold">{ready ? "圖示選好了" : "選桌面圖示"}</h3>
          <p className="text-xs mt-1 opacity-70">{ready ? `接著安裝 ${appName}` : "安裝後要換圖示，得重新安裝"}</p>
        </div>
        {ready ? (
          <img src={icons[iconStyle]} alt="" className="w-24 h-24 mx-auto rounded-[25%] shadow-sm" />
        ) : (
          <div role="radiogroup" aria-labelledby="install-icon-title" className="grid grid-cols-2 gap-3">
            {(["pro", "mascot"] as const).map((style) => (
              <button
                key={style}
                type="button"
                role="radio"
                aria-checked={pick === style}
                aria-label={style === "pro" ? "標誌圖示" : "角色圖示"}
                onClick={() => setPick(style)}
                className={`rounded-2xl p-3 flex justify-center cursor-pointer bg-black/5 dark:bg-white/5 ${pick === style ? "ring-2 ring-brand-accent" : ""}`}
              >
                <img src={icons[style]} alt="" className="w-24 h-24 rounded-[25%] shadow-sm" />{/* 角色圖四角有點糊，圓角不能小於 24% */}
              </button>
            ))}
          </div>
        )}
        <div className="space-y-2">
          <button type="button" onClick={next} className="w-full h-10 rounded-full cursor-pointer bg-brand-accent text-white hover:brightness-110">
            <span className="text-xs font-bold">{!ready ? "用這個圖示安裝" : hasDeferredPrompt ? "安裝" : "看安裝步驟"}</span>
          </button>
          <button type="button" onClick={close} className="w-full h-9 rounded-full cursor-pointer opacity-70">
            <span className="text-xs font-bold">先用網頁版</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}

interface BannerProps {
  onPickIcon: () => void;
  appName: string;
  theme: "light" | "dark";
  isStandalone: boolean;
  isIframe: boolean;
  hasDeferredPrompt: boolean;
  onInstall: () => void;
}

export default function InstallPrompt({
  onPickIcon,
  appName,
  theme,
  isStandalone,
  isIframe,
  hasDeferredPrompt,
  onInstall,
}: BannerProps) {
  const [visible, setVisible] = useState(false);
  const os = detectInstallOs();

  useEffect(() => {
    // 從舊網址過來的：舊 app 有自己的重新安裝步驟；其他人一定帶他安裝，之前關過提醒也一樣
    const skip = MOVED_INSTALL ? movedInstallShown : !!MOVED_PLATFORM || isStandalone || (isDismissedRecently() && !readFlag(() => sessionStorage, CONTINUE_KEY));
    if (isIframe || skip) {
      setVisible(false);
      return;
    }
    if (MOVED_INSTALL) {
      const t = window.setTimeout(() => {
        movedInstallShown = true;
        onPickIcon();
      }, 800);
      return () => window.clearTimeout(t);
    }
    if (os === "ios" || os === "android" || hasDeferredPrompt) {
      const t = window.setTimeout(() => (needsIconPick() || readFlag(() => sessionStorage, CONTINUE_KEY) ? onPickIcon() : setVisible(true)), os === "android" && !hasDeferredPrompt ? 4000 : 800); // Android 先等安裝視窗準備好，等不到才教手動步驟
      return () => window.clearTimeout(t);
    }
  }, [isStandalone, isIframe, os, hasDeferredPrompt]);

  const dark = theme === "dark";
  const subtitle =
    os === "ios"
      ? "點「分享」，再點「加入主畫面」"
      : "安裝到主畫面，像 App 一樣全螢幕使用";

  return (
    <AnimatePresence>
      {visible && (
        <motion.div {...anim.rise}
          role="region"
          aria-label="安裝提醒"
          className={cn(
            "fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] md:left-auto md:right-4 md:w-[360px] z-[90] glass-modal rounded-2xl p-3.5 flex items-center gap-3",
            dark ? "text-white" : "text-slate-900",
          )}
        >
          <div className="w-9 h-9 rounded-xl bg-brand-accent/15 text-brand-accent flex items-center justify-center shrink-0">
            {os === "ios" ? <Share className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold leading-tight">安裝 {appName}</p>
            <p className={cn("text-[11px] mt-0.5 leading-snug", dark ? "text-zinc-400" : "text-slate-500")}>
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setVisible(false);
              onInstall();
            }}
            className="shrink-0 h-8 px-3 rounded-full bg-brand-accent text-white text-xs font-bold flex items-center gap-1 cursor-pointer hover:brightness-110"
          >
            <Download className="w-3.5 h-3.5" />
            {hasDeferredPrompt ? "安裝" : "步驟"}
          </button>
          <button
            type="button"
            aria-label="關閉安裝提醒"
            onClick={() => {
              dismissInstallBanner();
              setVisible(false);
            }}
            className={cn(
              "p-1 rounded-full shrink-0 cursor-pointer",
              dark ? "text-zinc-400 hover:bg-white/10" : "text-slate-400 hover:bg-black/5",
            )}
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface GuideProps {
  appName: string;
  theme: "light" | "dark";
  onClose: () => void;
}

export function InstallGuideModal({ appName, theme, onClose }: GuideProps) {
  const os = detectInstallOs();
  const dark = theme === "dark";
  const muted = dark ? "text-zinc-400" : "text-slate-600";

  const steps =
    os === "ios"
      ? [
          "用 Safari 開啟此網頁，點「分享」（方框加向上箭頭）；沒看到的話先點「⋯」。",
          "往下滑動選單，點擊「加入主畫面」。",
          "點右上角「新增」，即可從主畫面全螢幕開啟 " + appName + "。",
        ]
      : os === "android"
      ? [
          "用 Chrome 開啟此網頁，點擊右上角「⋮」選單。",
          "選擇「安裝應用程式」或「加到主畫面」。",
          "確認安裝後，即可從主畫面全螢幕開啟 " + appName + "。",
        ]
      : [
          "使用 Chrome 或 Edge 開啟此網頁，點擊網址列右側的「安裝」圖示。",
          "或在瀏覽器右上角選單選擇「安裝 " + appName + "」。",
        ];

  return (
    <div
      className="fixed inset-0 z-[180] flex items-start justify-center px-4 pt-[calc(env(safe-area-inset-top)+9vh)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-guide-title"
    >
      <motion.div {...anim.scrim} className="absolute inset-0 scrim" onClick={onClose} />
      <motion.div {...anim.modal}
        className={cn(
          "relative w-full max-w-md rounded-3xl glass-modal p-5 space-y-4",
          dark ? "text-white" : "text-slate-900",
        )}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-accent/15 text-brand-accent flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h3 id="install-guide-title" className="text-base font-bold leading-tight">
                安裝 {appName}
              </h3>
              <p className={cn("text-[11px] mt-0.5", muted)}>
                {os === "ios" ? "iOS（Safari）" : os === "android" ? "Android（Chrome）" : "電腦瀏覽器"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className={cn(
              "p-1.5 -mr-1 rounded-full cursor-pointer",
              dark ? "text-zinc-400 hover:bg-white/10" : "text-slate-500 hover:bg-black/5",
            )}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-3 text-sm leading-relaxed">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span
                className={cn(
                  "w-6 h-6 shrink-0 rounded-full text-xs font-bold flex items-center justify-center",
                  dark ? "bg-white/10" : "bg-black/5",
                )}
              >
                {i + 1}
              </span>
              <span className="flex-1 min-w-0">{step}</span>
            </li>
          ))}
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-10 rounded-full bg-brand-accent text-white text-xs font-bold cursor-pointer hover:brightness-110"
        >
          知道了
        </button>
      </motion.div>
    </div>
  );
}
