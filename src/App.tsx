/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback,
  useRef,
  useDeferredValue,
  FormEvent,
} from "react";
import Fuse from "fuse.js";
import { motion, AnimatePresence, useMotionValue, useTransform, animate as animateMotion } from "motion/react";
import * as anim from "./motion";
import {
  Search,
  Pill,
  Filter,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  X,
  CheckCircle2,
  Database,
  Settings,
  Sparkles,
  ClipboardList,
  Package,
  Scissors,
  ArrowRight,
  History,
  User,
  Smartphone,
  Copy,
  Check,
  HelpCircle,
  Monitor,
  Server,
  AlertTriangle,
  Plus,
  MessageSquare,
  Menu,
} from "lucide-react";
import UnlockScreen, { PinForm } from "./components/UnlockScreen";
import Feedback from "./components/Feedback";
import FavoritesPage from "./components/FavoritesPage";
import Tour, { type TourStep } from "./components/Tour";
import BrandMark from "./components/BrandMark";
import BrandName from "./components/BrandName";
import ControlTile from "./components/ControlTile";
import SettingsCommon from "./components/SettingsCommon";
import VoiceMicButton from "./components/VoiceMicButton";
import SurgeryView from "./components/SurgeryView";
import OrderView from "./components/OrderView";
import SelfPayView from "./components/SelfPayView";
import { isSpeechLabEnabled } from "./lib/speechLab";
import { CHANGELOG } from "./changelog";
import HomeIconGuide from "./components/HomeIconGuide";
import InstallPrompt, { InstallGuideModal, InstallIconPicker } from "./components/InstallPrompt";
import { installPlatform, JUST_MOVED, MOVED_PLATFORM, type IconStyle } from "./lib/homeIcon";
import { isInstallOff, useInstalled } from "./lib/installState";
import { EMPTY_FOLDERS, mergeFolders, normalizeFolders, type FavoriteFolders } from "./lib/folders";
import {
  GMR_PIN_SCREEN,
  GmrPinError,
  clearGmrPin,
  formatNodeLabel,
  isGmrPinKept,
  verifyGmrConnection,
  gmrChat,
  loadGmrPin,
  saveGmrPin,
} from "./lib/gmr";

const getDosageColor = (code: string) => {
  const firstChar = code?.charAt(0)?.toUpperCase();
  const base = "border-l";
  switch (firstChar) {
    case "E":
      return { border: `${base} border-l-blue-500`, glow: "bg-blue-500", text: "text-blue-500", accent: "text-blue-400", bg: "bg-blue-500/10", borderMain: "border-blue-500/20", gradientRgb: "59,130,246" }; // 外用
    case "T":
      return { border: `${base} border-l-orange-500`, glow: "bg-orange-500", text: "text-orange-500", accent: "text-orange-400", bg: "bg-orange-500/10", borderMain: "border-orange-500/20", gradientRgb: "249,115,22" }; // 錠劑
    case "I":
      return { border: `${base} border-l-red-500`, glow: "bg-red-500", text: "text-red-500", accent: "text-red-400", bg: "bg-red-500/10", borderMain: "border-red-500/20", gradientRgb: "239,68,68" }; // 針劑
    case "L":
      return { border: `${base} border-l-teal-500`, glow: "bg-teal-500", text: "text-teal-500", accent: "text-teal-400", bg: "bg-teal-500/10", borderMain: "border-teal-500/20", gradientRgb: "20,184,166" }; // 藥水
    case "O":
      return { border: `${base} border-l-emerald-500`, glow: "bg-emerald-500", text: "text-emerald-500", accent: "text-emerald-400", bg: "bg-emerald-500/10", borderMain: "border-emerald-500/20", gradientRgb: "16,185,129" }; // 眼用
    case "S":
      return { border: `${base} border-l-amber-500`, glow: "bg-amber-500", text: "text-amber-500", accent: "text-amber-400", bg: "bg-amber-500/10", borderMain: "border-amber-500/20", gradientRgb: "245,158,11" }; // 噴劑
    case "Z":
      return { border: `${base} border-l-zinc-500`, glow: "bg-zinc-500", text: "text-zinc-500", accent: "text-zinc-400", bg: "bg-zinc-500/10", borderMain: "border-zinc-500/20", gradientRgb: "113,113,122" }; // 試驗
    case "V":
      return { border: `${base} border-l-violet-500`, glow: "bg-violet-500", text: "text-violet-500", accent: "text-violet-400", bg: "bg-violet-500/10", borderMain: "border-violet-500/20", gradientRgb: "139,92,246" }; // 塞劑
    default:
      return { border: `${base} border-l-brand-accent`, glow: "bg-brand-accent", text: "text-brand-accent", accent: "text-brand-accent/80", bg: "bg-brand-accent/10", borderMain: "border-brand-accent/20", gradientRgb: "13,148,136" };
  }
};

const DOSAGE_FORM_MAP: Record<string, string> = {
  T: "錠劑",
  B: "膠囊",
  C: "顆粒",
  D: "粉末",
  E: "外用藥",
  F: "膜衣錠",
  G: "腸溶錠",
  H: "軟膠囊",
  I: "針劑",
  K: "膏劑/乳膏",
  L: "內服液/藥水",
  O: "眼用藥",
  P: "貼片",
  R: "栓劑",
  S: "噴劑/吸入",
  V: "塞劑",
  W: "洗劑",
  Y: "糖漿",
  X: "核醫藥品",
  Z: "其他/試驗",
  A: "錠劑",
};

const getDosageName = (code: string) => {
  const char = code?.charAt(0)?.toUpperCase();
  return char && DOSAGE_FORM_MAP[char]
    ? `${char} - ${DOSAGE_FORM_MAP[char]}`
    : char || "?";
};

// 給藥途徑 → 對應的劑型代碼字母（藥品碼首字母）。
// 用於 AI 建議成分後，本地依「臨床途徑」挑選正確劑型（避免全身性疾病誤配外用劑型）。
const ROUTE_FORM_LETTERS: Record<string, string[]> = {
  // 順序＝臨床常用偏好：錠劑/膜衣錠/腸溶錠 → 膠囊 → 顆粒/粉末 → 藥水/糖漿（液體最後）。
  口服: ["T", "A", "F", "G", "B", "H", "C", "D", "L", "Y"],
  針劑: ["I"],
  外用: ["E", "K", "W"],
  眼用: ["O"],
  耳用: ["S"],
  吸入: ["S"],
  栓劑: ["R", "V"],
  貼片: ["P"],
};
// 全身性給藥途徑（口服 + 針劑）；全身性疾病不可用外用/局部劑型。
const SYSTEMIC_FORM_LETTERS = new Set([
  ...ROUTE_FORM_LETTERS["口服"],
  ...ROUTE_FORM_LETTERS["針劑"],
]);

// 劑型常用度分數：體現臨床「全身性給藥(口服/針劑)優先於其他局部劑型」原則。
// 口服固體(錠/膜衣/腸溶/膠囊) > 口服液體(顆粒/粉末/藥水/糖漿) ≈ 針劑 > 外用/眼用/吸入等。
// 用於搜尋排序與「AI 未指定途徑」時的劑型挑選。
const FORM_PREFERENCE_SCORE: Record<string, number> = {
  T: 400, A: 400, F: 400, G: 400, B: 400, H: 400, // 口服固體
  C: 250, D: 250, L: 250, Y: 250,                 // 口服液體/顆粒/粉末
  I: 250,                                         // 針劑
};
const formPrefScore = (code?: string): number =>
  FORM_PREFERENCE_SCORE[(code?.charAt(0) || "").toUpperCase()] ?? 0;

// 口服液劑：L=內服液/藥水、Y=糖漿。除兒科外不主動推薦（有其他劑型時降級剔除）。
const LIQUID_FORM_LETTERS = new Set(["L", "Y"]);

// 將 AI 寫的各種途徑用語正規化為標準途徑鍵。無法辨識回傳 ""。
const ROUTE_ALIASES: [RegExp, string][] = [
  [/針劑|注射|靜脈|靜注|肌肉?注射|肌注|點滴|輸注|IV|IM|injection/i, "針劑"],
  [/口服|內服|PO|oral|錠|膠囊|糖漿|口含/i, "口服"],
  [/外用|局部|塗抹|凝膠|軟膏|乳膏|藥膏|洗劑|gel|cream|ointment|topical/i, "外用"],
  [/耳用|耳滴|點耳|滴耳|\botic\b|\bear\b/i, "耳用"],
  [/眼用|眼|點眼|滴眼|\bophth|\beye\b/i, "眼用"],
  [/吸入|噴霧|噴劑|鼻噴|鼻用|inhal|spray|nebuli|nasal/i, "吸入"],
  [/栓劑|塞劑|肛門|陰道|直腸|suppos/i, "栓劑"],
  [/貼片|貼劑|穿皮|經皮|patch|transderm/i, "貼片"],
];
const normalizeRoute = (raw: string): string => {
  const s = (raw || "").trim();
  if (!s) return "";
  if (ROUTE_FORM_LETTERS[s]) return s; // 已是標準鍵
  for (const [re, key] of ROUTE_ALIASES) {
    if (re.test(s)) return key;
  }
  return "";
};


// 引導教學的步驟（target 對應畫面元素的 data-tour）
const TOUR_STEPS: TourStep[] = [
  { target: "search", title: "查藥", body: "打藥名、成分、代碼或症狀。現在先填「頭痛」當例子。" },
  { target: "kg", title: "用症狀找藥", body: "打的是症狀或病名時，按這裡找院內適合的藥。" },
  { target: "ai", title: "AI 建議", body: "按一下，輸入病人狀況，會透過院內 GMR 建議院內用藥。再按一次回到查藥。" },
  { target: "settings", title: "設定", body: "院內 GMR 連線、收藏、主題、圖示和更新紀錄都在這裡。" },
];

// 兩個模式還沒開始時的介紹：同一套排版（重點色細線、標題、一句說明、範例），只換內容與顏色。
// 刻意極簡：不用色塊圖示與圓形數字，靠字重、字距與細線分層。
function ModeIntro({ dark, ai, title, desc, examples, onExample, note }: {
  dark: boolean;
  ai: boolean;
  title: string;
  desc: string;
  examples: string[];
  onExample: (text: string) => void;
  note?: string;
}) {
  const accent = ai ? "from-violet-500 to-orange-400" : "from-teal-500 to-cyan-400";
  const muted = dark ? "text-zinc-400" : "text-slate-600";
  return (
    <div className="min-h-full flex flex-col items-center justify-center text-center px-2 py-10 max-w-xl mx-auto">
      <span className={cn("block w-10 h-[3px] rounded-full bg-gradient-to-r", accent)} aria-hidden="true" />
      <h3 className={cn("mt-5 text-[28px] md:text-[32px] font-light tracking-tight leading-tight", dark ? "text-white" : "text-slate-900")}>
        {title}
      </h3>
      <p className={cn("mt-3 text-sm leading-relaxed max-w-md text-balance", muted)}>{desc}</p>

      <div className="mt-7 flex flex-wrap justify-center gap-2">
        {examples.map((ex) => (
          <button
            key={ex}
            onClick={() => onExample(ex)}
            className={cn(
              "px-3.5 h-8 rounded-full border text-xs",
              dark ? "border-white/15 text-zinc-300 hover:border-white/40 hover:text-white" : "border-slate-300 text-slate-600 hover:border-slate-500 hover:text-slate-900",
            )}
          >
            {ex}
          </button>
        ))}
      </div>

      {note && <p className={cn("mt-8 text-[11px]", muted)}>{note}</p>}
    </div>
  );
}

// AI 輔助查詢按鈕：做成「用另一種方式查剛剛打的字」的搜尋建議樣式，標題直接帶出查詢字
// highlight：查詢看起來是症狀或病名時框線加深並說明原因，仍需使用者按下才查詢
function AiSearchButton({ query, dark, onClick, className, highlight = false }: {
  query: string;
  dark: boolean;
  onClick: () => void;
  className?: string;
  highlight?: boolean;
}) {
  return (
    <button
      data-tour="kg"
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 p-3 rounded-[28px] border bg-[var(--sheet)] text-left hover:border-brand-accent",
        highlight ? "border-brand-accent/70" : "border-brand-accent/30",
        className,
      )}
    >
      <span className="relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-brand-accent/10 text-brand-accent">
        <Search className="w-5 h-5" />
        <Sparkles className="absolute -top-1 -right-1 w-4 h-4 text-amber-400 fill-amber-300" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-bold truncate">
          AI 輔助查詢「<span className="text-brand-accent">{query}</span>」
        </span>
        <span className={cn("block text-[11px] truncate", dark ? "text-zinc-400" : "text-slate-500")}>
          {highlight ? "看起來是症狀或病名，建議用 AI 依院內藥品適應症找藥" : "依院內藥品的適應症，找出相關用藥"}
        </span>
      </span>
      <span className="btn-main flex items-center gap-0.5 px-3 h-8 rounded-full text-xs font-bold shrink-0">
        查詢
        <ChevronRight className="w-4 h-4" />
      </span>
    </button>
  );
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

// 登入二選一（選填，僅用於跨裝置同步收藏）。
function LoginChoice({ onPick }: { onPick: (remember: boolean) => void }) {
  return (
    <div className="w-full">
      <p className="flex items-center gap-2 px-1 mb-1 text-sm font-bold">
        <GoogleIcon className="w-5 h-5 shrink-0" />
        Google 帳號同步（選填）
      </p>
      <p className="px-1 mb-3 text-[11px] opacity-60">不登入就能查藥、收藏與使用院內 GMR AI；登入僅用於跨裝置同步收藏。</p>
      <div className="grid grid-cols-2 gap-2.5">
        <ControlTile kind="pill" icon={<Monitor size={18} />} tone="pink" label="公用電腦" sub="閒置自動登出" onClick={() => onPick(false)} />
        <ControlTile kind="pill" icon={<Smartphone size={18} />} tone="indigo" label="個人裝置" sub="保持登入" onClick={() => onPick(true)} />
      </div>
    </div>
  );
}

// 幫助視窗內容。寫法原則：一個功能一兩句，講按什麼、會發生什麼。完整的登入與資料說明在隱私權政策。
const HELP_SECTIONS: { title: string; body: string }[] = [
  { title: "查藥", body: "打成分、商品名、中文名或藥品代碼，打開頭幾個字最快。" },
  { title: "用症狀找藥", body: "打症狀或病名，再按「AI 輔助查詢」，會依院內藥品的適應症找藥。" },
  { title: "AI 建議", body: "按上方的「AI」按鈕，輸入病人狀況，直接透過院內 GMR 建議院內用藥。標示「同類替代」或「依 ATC 比對」的不是 AI 原本建議的成分，處方前請自己確認。" },
  { title: "收藏", body: "點藥品旁的星星即可收藏（存於本機），在右上角設定可整理資料夾；選填登入 Google 可跨裝置同步。" },
  { title: "院內 GMR", body: "院內網路或開啟 Tailscale 自動免密碼連線；院外未開 Tailscale 時可輸入院內存取 PIN。" },
];

const SharpStar = ({
  className,
  fill = "none",
}: {
  className?: string;
  fill?: string;
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill={fill}
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="square"
    strokeLinejoin="miter"
    strokeMiterlimit="10"
    className={className}
  >
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

import {
  localMedicationService,
  Medication,
  isMedicationInactive,
  searchKg,
  KgResult,
} from "./services/medicationService";
import { MedHisDetails, MedIngredientList, MedStatusBadge } from "./components/MedHisDetails";
import { consumeJustUpdated, subscribeAppUpdate, type PendingAppUpdate } from "./lib/appUpdate";
import { consumeStaleEphemeral, isDeviceRemembered } from "./lib/device";

// 開啟時判斷一次：上一位在公用電腦沒登出（關分頁／關瀏覽器）→ 不載入他留下的收藏與 AI 紀錄。
const STALE_EPHEMERAL = consumeStaleEphemeral();
import { cn } from "./lib/utils";
import { MEDICAL_ALIASES, MECHANISM_ATC, SYMPTOM_INDICATIONS, isSymptomQuery, mechanismKey } from "./lib/medicalKeywords";
import {
  atcMatches,
  diffMedications,
  inferMedRoutes,
  ingredientMatches,
  isClinicalTrialDrug,
  isPediatricContext,
  normalizeIngredient,
  parseRecommendation,
  type DrugRec,
} from "./lib/formulary";

import { aiRecommendCache, loadAiHistory, saveAiHistory } from "./lib/aiStore";
import {
  type User as AuthUser,
  fetchRemoteUserData,
  hasSyncedOnDevice,
  markSyncedOnDevice,
  mergeFavorites,
  onAuthChange,
  pushRemoteUserData,
  pushRemoteFolders,
  signInWithGoogle,
  signOut,
} from "./lib/account";

// AI 諮詢流程階段：拆解問題 → 勾選確認 → 產生建議 → 完成
type AiPhase = "decomposing" | "selecting" | "recommending" | "done";

// 病患安全資訊：產生建議前由使用者勾選/填寫，供 AI 避開禁忌與交互作用。
interface SafetyInfo {
  flags: string[];
  allergy: string;
  meds: string;
}
const SAFETY_FLAGS = ["65 歲以上", "兒童", "懷孕/哺乳", "腎功能不全", "肝功能不全"];
const EMPTY_SAFETY: SafetyInfo = { flags: [], allergy: "", meds: "" };
const formatSafety = (s: SafetyInfo): string => {
  const lines = [
    s.flags.length > 0 && `- 族群/器官功能：${s.flags.join("、")}`,
    s.allergy.trim() && `- 過敏史：${s.allergy.trim()}`,
    s.meds.trim() && `- 目前用藥：${s.meds.trim()}`,
  ].filter(Boolean);
  return lines.length > 0 ? lines.join("\n") : "未提供（請在總結中提醒確認過敏史與目前用藥）";
};

interface AiSession {
  id: string;
  title: string;
  updatedAt: number;
  items: AiHistoryItem[];
}

const AI_SESSIONS_KEY = "rix_ai_sessions_v1";
function loadAiSessions(): AiSession[] {
  try {
    const raw = localStorage.getItem(AI_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}
function saveAiSessions(sessions: AiSession[]) {
  try {
    localStorage.setItem(AI_SESSIONS_KEY, JSON.stringify(sessions.slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }
}

interface AiHistoryItem {
  query: string;
  response: string;
  timestamp: number;
  phase?: AiPhase;
  mainProblems?: string[];
  secondaryProblems?: string[];
  selectedSecondary?: string[];
  safety?: SafetyInfo;
  ddxResponse?: string;
  chosenDiagnosis?: string;
  extraQuestions?: string[];
}

// AI 建議藥物對到的院內品項，與比對依據（見 findFormularyMatches）。
type MatchKind = "code" | "name" | "atc" | "class" | "other_route";
interface FormularyMatch {
  med: Medication;
  kind: MatchKind;
}


export default function App() {
  const [loading, setLoading] = useState(true);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [displayLimit, setDisplayLimit] = useState(100);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const aiInputRef = useRef<HTMLInputElement>(null);
  const [aiNewTopic, setAiNewTopic] = useState(false);
  const [selectedSystem, setSelectedSystem] = useState("全部系統");
  const [selectedClass, setSelectedClass] = useState("全部藥理");
  const [selectedDosageForms, setSelectedDosageForms] = useState<string[]>([]);
  const [selectedMed, setSelectedMed] = useState<Medication | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
const [isSyncing, setIsSyncing] = useState(false);
  // 本機藥品資料已確認與雲端一致（背景比對或同步成功後），按鈕改顯示「已更新」
  const [isDataFresh, setIsDataFresh] = useState(false);
  const [isSystemOpen, setIsSystemOpen] = useState(false);
  const [isClassOpen, setIsClassOpen] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [isAiSymptomRequested, setIsAiSymptomRequested] = useState(false);
  // 知識圖向量搜尋：症狀查詢只走圖譜（院內適應症），不需要 Groq 金鑰。
  // 刻意拿掉舊的 Groq 分類/系統比對：按生理系統撈藥太廣（頭痛 → 整個神經系統）。
  const [kgResult, setKgResult] = useState<KgResult | null>(null);
  const [isKgSearching, setIsKgSearching] = useState(false);
  const [kgError, setKgError] = useState<string | null>(null);
  const kgCacheRef = useRef<Record<string, KgResult>>({});
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsScrollRef = useRef<HTMLDivElement | null>(null);
  const settingsDragY = useMotionValue(0);
  const settingsDragScale = useTransform(settingsDragY, [0, 260], [1, 0.94]);
  const settingsDragRadius = useTransform(settingsDragY, [0, 36], [0, 24]);
  const settingsDragBackdrop = useTransform(settingsDragY, [0, 220], [0.42, 0]);
  const settingsTouchRef = useRef({
    startX: 0,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    vy: 0,
    active: false,
    locked: false,
  });
  useEffect(() => {
    if (isSettingsOpen) settingsDragY.set(0);
  }, [isSettingsOpen, settingsDragY]);
  const [isFavoritesManagerOpen, setIsFavoritesManagerOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isModeMenuOpen, setIsModeMenuOpen] = useState(false); // top bar 左邊的功能下拉
  const [appMode, setAppMode] = useState<"meds" | "orders" | "surgery" | "selfpay">("meds");
  const [pendingUpdate, setPendingUpdate] = useState<PendingAppUpdate | null>(null);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  useEffect(() => subscribeAppUpdate((u) => {
    setPendingUpdate(u);
    if (u) setIsModeMenuOpen(false);
  }), []);
  const [showAllUpdates, setShowAllUpdates] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const tourPrevQueryRef = useRef("");
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [gmrPin, setGmrPin] = useState(loadGmrPin);
  const [gmrNodeLabel, setGmrNodeLabel] = useState("");
  const [isGmrSetupOpen, setIsGmrSetupOpen] = useState(false);

  const verifyGmrPin = async (pin: string, keep: boolean) => {
    const { nodeUrl } = await verifyGmrConnection(pin).catch((e) => {
      throw e instanceof GmrPinError ? e : new Error("連不上院內 GMR，請確認院內網路、Tailscale 或存取 PIN");
    });
    saveGmrPin(pin, keep);
    setGmrPin(pin);
    setGmrNodeLabel(formatNodeLabel(nodeUrl));
  };
  const forgetGmrPin = () => {
    clearGmrPin();
    setGmrPin("");
    setGmrNodeLabel("");
  };
  const askGmrPin = () => (GMR_PIN_SCREEN ? setIsGmrSetupOpen(true) : forgetGmrPin());
  const [deferredPrompt, setDeferredPrompt] = useState<any>(() => (window as any).__installPrompt ?? null);
  const [isInstallGuideOpen, setIsInstallGuideOpen] = useState(false);
  const [isInstallPickerOpen, setIsInstallPickerOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    if (typeof window !== "undefined" && !STALE_EPHEMERAL) {
      const saved = localStorage.getItem("favorites");
      return saved ? JSON.parse(saved) : [];
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem("favorites", JSON.stringify(favorites));
  }, [favorites]);

  // 收藏資料夾（見 lib/folders.ts）；和收藏一樣存本機、登入時同步到帳號
  const [favoriteFolders, setFavoriteFolders] = useState<FavoriteFolders>(() => {
    if (STALE_EPHEMERAL) return EMPTY_FOLDERS;
    try {
      return normalizeFolders(JSON.parse(localStorage.getItem("favorite_folders") || "null"));
    } catch {
      return EMPTY_FOLDERS;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("favorite_folders", JSON.stringify(favoriteFolders));
    } catch {}
  }, [favoriteFolders]);

  const toggleFavorite = (id: string) => {
    const removing = favorites.includes(id);
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id],
    );
    // 移出收藏時一併移出資料夾，免得之後重新收藏跑回舊資料夾
    if (removing && favoriteFolders.assign[id]) {
      const { [id]: _, ...assign } = favoriteFolders.assign;
      setFavoriteFolders({ ...favoriteFolders, assign });
    }
  };

  const isFavorite = (id: string) => favorites.includes(id);

  // --- Google 登入（選填）：跨裝置同步收藏 ---
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [accountSync, setAccountSync] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [accountPullTick, setAccountPullTick] = useState(0);
  const favoritesRef = useRef(favorites);
  favoritesRef.current = favorites;
  // 最近一次與雲端一致的收藏（JSON）；null＝尚未完成首次拉取，此時不推送。
  const lastSyncedFavRef = useRef<string | null>(null);
  const foldersRef = useRef(favoriteFolders);
  foldersRef.current = favoriteFolders;
  const lastSyncedFoldersRef = useRef<string | null>(null);

  useEffect(() => onAuthChange(setAuthUser), []);

  // 回到前景時重新拉取，取得其他裝置的變更。
  useEffect(() => {
    const onVisible = () =>
      document.visibilityState === "visible" && setAccountPullTick((t) => t + 1);
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // 拉取帳號資料（收藏與資料夾）：這台裝置首次同步時合併本機與雲端，之後以雲端為準。
  const authUserId = authUser?.id;
  useEffect(() => {
    if (!authUserId) {
      lastSyncedFavRef.current = null;
      lastSyncedFoldersRef.current = null;
      setAccountSync("idle");
      return;
    }
    let cancelled = false;
    (async () => {
      setAccountSync("syncing");
      try {
        const remote = await fetchRemoteUserData(authUserId);
        const firstSync = !hasSyncedOnDevice(authUserId);
        const localFav = favoritesRef.current;
        const nextFav =
          remote === null
            ? localFav
            : !firstSync
              ? remote.favorites
              : mergeFavorites(remote.favorites, localFav);
        // 資料夾同規則；帳號還沒存過資料夾（含資料表還沒加欄位）就沿用本機的
        const remoteFolders = remote?.favoriteFolders ?? null;
        const nextFolders = !remoteFolders
          ? foldersRef.current
          : firstSync
            ? mergeFolders(remoteFolders, foldersRef.current)
            : remoteFolders;

        if (JSON.stringify(nextFav) !== JSON.stringify(remote?.favorites ?? null)) {
          await pushRemoteUserData(authUserId, { favorites: nextFav });
        }
        const foldersJson = JSON.stringify(nextFolders);
        if (foldersJson !== JSON.stringify(remoteFolders) && (remoteFolders || nextFolders.folders.length > 0)) {
          await pushRemoteFolders(authUserId, nextFolders).catch((e) => console.warn("Folders push failed:", e));
        }
        if (cancelled) return;

        markSyncedOnDevice(authUserId);
        lastSyncedFavRef.current = JSON.stringify(nextFav);
        lastSyncedFoldersRef.current = foldersJson;
        setFavorites(nextFav);
        setFavoriteFolders(nextFolders);
        setAccountSync("synced");
      } catch (error) {
        console.error("Account sync failed:", error);
        if (!cancelled) setAccountSync("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authUserId, accountPullTick]);

  // 推送收藏：登入中且收藏有變動時，0.8 秒後寫回帳號。
  useEffect(() => {
    if (!authUserId || lastSyncedFavRef.current === null) return;
    const json = JSON.stringify(favorites);
    if (json === lastSyncedFavRef.current) return;
    const timer = setTimeout(async () => {
      setAccountSync("syncing");
      try {
        await pushRemoteUserData(authUserId, { favorites });
        lastSyncedFavRef.current = json;
        setAccountSync("synced");
      } catch (error) {
        console.error("Favorites push failed:", error);
        setAccountSync("error");
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [favorites, authUserId]);

  // 推送資料夾：與收藏分開寫，失敗只留紀錄（資料表還沒加欄位時不影響其他同步）
  useEffect(() => {
    if (!authUserId || lastSyncedFoldersRef.current === null) return;
    const json = JSON.stringify(favoriteFolders);
    if (json === lastSyncedFoldersRef.current) return;
    const timer = setTimeout(() => {
      pushRemoteFolders(authUserId, favoriteFolders)
        .then(() => (lastSyncedFoldersRef.current = json))
        .catch((error) => console.warn("Folders push failed:", error));
    }, 800);
    return () => clearTimeout(timer);
  }, [favoriteFolders, authUserId]);

  const handleGoogleSignIn = async (remember: boolean) => {
    try {
      await signInWithGoogle(remember);
    } catch (error: any) {
      setToast({ message: error?.message || "Google 登入失敗，請稍後再試", type: "error" });
    }
  };

  // 登出：清除本機帳號同步資料與諮詢紀錄（公用電腦不留資料）。
  const handleSignOut = async (reason?: string) => {
    lastSyncedFavRef.current = null; // 先停止推送，避免清空的收藏被寫回帳號
    lastSyncedFoldersRef.current = null;
    await signOut();
    setFavorites([]);
    setFavoriteFolders(EMPTY_FOLDERS);
    setIsFavoritesManagerOpen(false);
    forgetGmrPin();
    setAiHistory([]); // 諮詢內容可能含病人資訊，登出時一併清掉
    setAiSessions([]);
    setActiveSessionId(null);
    saveAiSessions([]);
    setOnlyFavorites(false);
    setToast({ message: reason || "已登出，收藏與諮詢紀錄已從這台裝置移除", type: "info", duration: 6000 });
  };

  // 公用電腦模式：閒置 30 分鐘自動登出（補「還原分頁」可能把登入狀態帶回來的漏洞）
  useEffect(() => {
    if (!authUser || isDeviceRemembered()) return;
    const IDLE_MS = 30 * 60 * 1000;
    let timer = window.setTimeout(() => handleSignOut("閒置 30 分鐘，已自動登出"), IDLE_MS);
    const reset = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => handleSignOut("閒置 30 分鐘，已自動登出"), IDLE_MS);
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [authUser]);

  const installed = useInstalled();

  const isIframe = useMemo(() => {
    try {
      return window.self !== window.top;
    } catch (e) {
      return true;
    }
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () =>
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
  }, []);

  const handleInstallApp = () => {
    if (isIframe) {
      alert(
        "請點擊右上方『在分頁中開啟』圖示，進入正式網址後即可看到安裝按鈕。",
      );
      return;
    }

    if (!deferredPrompt) {
      setIsInstallGuideOpen(true);
      return;
    }
    deferredPrompt.prompt();
    // 安裝視窗一次只能開一次，取消後要等瀏覽器再給
    setDeferredPrompt(null);
  };

  // AI Mode States
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info"; duration?: number } | null>(null);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, toast.duration ?? 2500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setToast({ message: "已複製", type: "success" });
    } catch (err) {
      const textArea = document.createElement("textarea");
      textArea.value = code;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      textArea.style.top = "-999999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        document.execCommand('copy');
        setToast({ message: "已複製", type: "success" });
      } catch (error) {
        console.error("Copy failed", error);
        setToast({ message: "複製失敗，請手動複製", type: "error" });
      }
      document.body.removeChild(textArea);
    }
  };

  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressRef = useRef(false);

  const startLongPress = (code: string) => {
    isLongPressRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      handleCopyCode(code);
    }, 600); // 600ms threshold for long press
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const [isAiMode, setIsAiMode] = useState(false);
  const [aiBubblePulse, setAiBubblePulse] = useState(0);
  const [aiQuery, setAiQuery] = useState("");
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiHistory, setAiHistory] = useState<AiHistoryItem[]>([]);
  const [aiSessions, setAiSessions] = useState<AiSession[]>(() => (STALE_EPHEMERAL ? [] : loadAiSessions()));
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [isAiHistoryOpen, setIsAiHistoryOpen] = useState(false);
  // 諮詢紀錄存於 IndexedDB + 多對話紀錄：啟動時載入（中斷的請求退回可重送的狀態），之後每次變動即儲存。
  const aiHistoryLoadedRef = useRef(false);
  useEffect(() => {
    if (STALE_EPHEMERAL) {
      // 上一位在公用電腦沒登出：不載入他的諮詢紀錄，直接清空
      aiHistoryLoadedRef.current = true;
      saveAiHistory([]);
      saveAiSessions([]);
      return;
    }
    loadAiHistory<AiHistoryItem>().then((stored) => {
      const restored = stored
        .filter((it) => it.phase !== "decomposing" && !(it.phase === "recommending" && !it.response.trim()))
        .map((it) =>
          it.phase === "recommending" ? { ...it, phase: "done" as const } : it,
        )
        .slice(0, 20);
      // 若尚無多對話紀錄，將舊單一對話遷移為一筆歷史紀錄，免得遺失
      if (restored.length > 0) {
        setAiSessions((prev) => {
          if (prev.length > 0) return prev;
          const first = restored[restored.length - 1] || restored[0];
          const title = (first.chosenDiagnosis || first.query || "諮詢對話").slice(0, 28);
          const migrated: AiSession[] = [{ id: `s-${first.timestamp}`, title, updatedAt: restored[0].timestamp, items: restored }];
          saveAiSessions(migrated);
          return migrated;
        });
      }
      aiHistoryLoadedRef.current = true;
    });
  }, []);
  useEffect(() => {
    if (!aiHistoryLoadedRef.current) return;
    saveAiHistory(aiHistory);
    if (aiHistory.length === 0) return;
    const sid = activeSessionId || `s-${aiHistory[aiHistory.length - 1].timestamp}`;
    if (!activeSessionId) setActiveSessionId(sid);
    const first = aiHistory[aiHistory.length - 1];
    const latest = aiHistory[0];
    const title = (latest.chosenDiagnosis || first.chosenDiagnosis || first.query || "新對話").slice(0, 30);
    setAiSessions((prev) => {
      const next: AiSession[] = [
        { id: sid, title, updatedAt: latest.timestamp || Date.now(), items: aiHistory },
        ...prev.filter((s) => s.id !== sid),
      ].slice(0, 20);
      saveAiSessions(next);
      return next;
    });
  }, [aiHistory]);

  const startNewAiSession = () => {
    setActiveSessionId(null);
    setAiHistory([]);
    setAiQuery("");
    setAiNewTopic(false);
    setIsAiHistoryOpen(false);
  };

  const openAiSession = (session: AiSession) => {
    setActiveSessionId(session.id);
    setAiHistory(session.items);
    setAiNewTopic(false);
    setIsAiHistoryOpen(false);
  };

  const deleteAiSession = (id: string) => {
    setAiSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveAiSessions(next);
      return next;
    });
    if (activeSessionId === id) {
      setActiveSessionId(null);
      setAiHistory([]);
    }
  };
  // 各筆對話的「其他伴隨症狀」自填輸入暫存、續問輸入暫存、安全條件展開狀態
  const [customSymptomInputs, setCustomSymptomInputs] = useState<Record<number, string>>({});
  const [followupInputs, setFollowupInputs] = useState<Record<number, string>>({});
  const [openSafetyFor, setOpenSafetyFor] = useState<Record<number, boolean>>({});
  const [aiWaitSeconds, setAiWaitSeconds] = useState(0);
  useEffect(() => {
    if (!isAiLoading) {
      setAiWaitSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setAiWaitSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isAiLoading]);
  const [aiVisibleLimits, setAiVisibleLimits] = useState<
    Record<string, number>
  >({});
  const [aiExpandedMeds, setAiExpandedMeds] = useState<Record<string, boolean>>(
    {},
  );
  // index.html 開頭已經決定好了
  const [theme, setTheme] = useState<"light" | "dark">(() => (document.documentElement.dataset.theme === "light" ? "light" : "dark"));

  const [iconStyle, setIconStyle] = useState<IconStyle>(() =>
    typeof window !== "undefined" && localStorage.getItem("hmss_icon_style") === "mascot"
      ? "mascot"
      : "pro",
  );
  const appIconSrc = iconStyle === "mascot" ? "./mascot-192.png?v=3" : "./icon-192.png?v=3";

  useEffect(() => {
    try {
      localStorage.setItem("hmss_icon_style", iconStyle);
    } catch {}
    const fav = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (fav) fav.href = iconStyle === "mascot" ? "./mascot-favicon.png?v=3" : "./favicon.png?v=3";
    const apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (apple) apple.href = iconStyle === "mascot" ? "./mascot-192.png?v=3" : "./apple-touch-icon.png?v=3";
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (manifest) manifest.href = iconStyle === "mascot" ? "./manifest-mascot.json?v=2" : "./manifest.json?v=7";
  }, [iconStyle]);

  // 已安裝的 app 圖示不會跟著變；切換時靜默更新 App 內圖示，需要換主畫面時由設定「更換圖示」進入步驟
  const [isIconGuideOpen, setIsIconGuideOpen] = useState(JUST_MOVED && !!MOVED_PLATFORM && !isInstallOff());
  const [isMovedGuide, setIsMovedGuide] = useState(isIconGuideOpen);
  const iconGuidePlatform = installed ? installPlatform(navigator.userAgent, navigator.maxTouchPoints) : null;
  // 設定的同一顆按鈕：裝好了是更換圖示，還沒裝是安裝；舊圖示開的視窗要到瀏覽器才裝得了
  const openInstall = () => {
    const guide = iconGuidePlatform ?? MOVED_PLATFORM;
    setIsMovedGuide(!iconGuidePlatform);
    if (guide) setIsIconGuideOpen(true);
    else if (isIframe) handleInstallApp();
    else setIsInstallPickerOpen(true);
  };
  const chooseIconStyle = (style: IconStyle) => {
    setIconStyle(style);
    setIsMovedGuide(false);
    // 拿掉專用連結的 ?icon=，不然重新整理會蓋掉剛選的
    if (new URLSearchParams(window.location.search).has("icon")) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  };

  // --- Browser Back Button & Navigation Sync ---
  const isNavigatingRef = useRef(false);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      isNavigatingRef.current = true;
      const state = event.state;

      // 收藏頁：狀態是 favorites，或從收藏頁打開的藥（fav）→ 收藏頁留著；其他狀態都關掉
      setIsFavoritesManagerOpen(!!state && (state.type === "favorites" || (state.type === "med" && !!state.fav)));

      if (!state) {
        // Initial state
        setSelectedMed(null);
        setIsAiMode(false);
      } else {
        // Navigation case
        if (state.type === "favorites") {
          setIsAiMode(false);
          setSelectedMed(null);
        } else if (state.type === "ai_with_med") {
          setIsAiMode(true);
          const med = medications.find((m) => m.id === state.medId);
          if (med) setSelectedMed(med); setMobileExpanded(true);
        } else if (state.type === "ai") {
          setIsAiMode(true);
          // If the state says it's just AI, but we came from a med selection,
          // we might want to stay in HMSS if that's what's logic dictates,
          // or just follow the state exactly.
          if (state.medId) {
            const med = medications.find((m) => m.id === state.medId);
            if (med) setSelectedMed(med); setMobileExpanded(true);
          } else {
            setSelectedMed(null);
          }
        } else if (state.type === "med") {
          setIsAiMode(false);
          const med = medications.find((m) => m.id === state.id);
          if (med) setSelectedMed(med); setMobileExpanded(true);
        } else if (state.type === "hmss") {
          setIsAiMode(false);
          setSelectedMed(null);
        }
      }

      setTimeout(() => {
        isNavigatingRef.current = false;
      }, 50);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [medications, selectedMed, isAiMode]);

  // Sync state changes to browser history with detailed state
  useEffect(() => {
    if (isNavigatingRef.current) return;

    if (isAiMode && selectedMed) {
      window.history.pushState(
        { type: "ai_with_med", medId: selectedMed.id },
        "",
      );
    } else if (isAiMode) {
      window.history.pushState({ type: "ai" }, "");
    } else if (selectedMed) {
      // fav：從收藏頁打開的，按上一頁要回到收藏頁
      window.history.pushState({ type: "med", id: selectedMed.id, fav: isFavoritesManagerOpen }, "");
    } else if (isFavoritesManagerOpen) {
      if (window.history.state?.type !== "favorites") window.history.pushState({ type: "favorites" }, "");
    } else {
      // Basic HMSS mode
      window.history.replaceState({ type: "hmss" }, "");
    }
  }, [selectedMed, isAiMode, isFavoritesManagerOpen]);

  // 切到 AI 建議就離開收藏頁（收藏頁蓋在主畫面上）
  useEffect(() => {
    if (isAiMode) setIsFavoritesManagerOpen(false);
  }, [isAiMode]);

  // 收藏頁的「返回」：是剛推進的收藏頁紀錄就退一步（跟按上一頁一樣），否則直接關
  const closeFavoritesPage = () => {
    if (window.history.state?.type === "favorites") window.history.back();
    else setIsFavoritesManagerOpen(false);
  };

  // Esc 關掉最上層的一個，設定在最底下
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isTourOpen) return; // 教學自己處理
      if (isFeedbackOpen) setIsFeedbackOpen(false);
      else if (isIconGuideOpen) setIsIconGuideOpen(false);
      else if (isInstallGuideOpen) setIsInstallGuideOpen(false);
      else if (isInstallPickerOpen) setIsInstallPickerOpen(false);
      else if (isHelpOpen) setIsHelpOpen(false);
      else if (isGmrSetupOpen) setIsGmrSetupOpen(false);
      else setIsSettingsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isTourOpen, isFeedbackOpen, isIconGuideOpen, isInstallGuideOpen, isInstallPickerOpen, isHelpOpen, isGmrSetupOpen]);

  const [mobileExpanded, setMobileExpanded] = useState(false);

  // Manual close handlers
  const closeDetail = () => {
    // 從收藏頁打開的詳情：關閉＝退一步回收藏頁，免得之後按上一頁又把剛關掉的藥打開
    if (window.history.state?.type === "med" && window.history.state.fav) return window.history.back();
    setSelectedMed(null);
    setMobileExpanded(false);
  };

  // 引導教學：先填入範例「頭痛」讓畫面上有藥品卡片和圖譜按鈕可以介紹，結束後還原原本的搜尋
  const startTour = () => {
    setIsSettingsOpen(false);
    setIsHelpOpen(false);
    setIsAiMode(false);
    setIsFavoritesManagerOpen(false);
    setShowFilters(false);
    setSelectedMed(null);
    tourPrevQueryRef.current = searchQuery;
    setSearchQuery("頭痛");
    setTimeout(() => setIsTourOpen(true), 600); // 等搜尋結果畫出來
  };
  const endTour = () => {
    setIsTourOpen(false);
    setSearchQuery(tourPrevQueryRef.current);
  };
  // -----------------------------------

  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    anim.tintBrowser();
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-mode",
      isAiMode ? "ai" : appMode === "meds" ? "hmss" : appMode,
    );
  }, [isAiMode, appMode]);

  // 現行可用且非臨床試驗的院內藥品清單（供 AI 比對與 Grounded RAG 候選檢索共用）
  const activeFormularyMeds = useMemo(
    () => medications.filter((m) => !isMedicationInactive(m) && !isClinicalTrialDrug(m)),
    [medications],
  );

  // 依藥品碼、成分名與 ATC 碼比對院內藥庫（不使用模糊相似度，避免配到名稱相近的別種藥）。
  // 每筆結果標示比對依據：
  //   code        — AI 直接從院內候選清單選出的確切藥品碼（經成分/ATC 雙重確認）
  //   name        — 成分名確認相同（含同藥異名、鹽類/酯類/水合物/複方順序差異）
  //   other_route — 院內有同成分但無 AI 指定途徑（明確標示其他劑型，而非誤報「院內無此品項」）
  //   atc         — 僅 ATC 7 碼相同、成分名對不上（多為命名差異，須確認）
  //   class       — 院內無此成分，改列同類（ATC 前 5 碼）品項，屬替代而非原建議
  // 再依多特徵給藥途徑推導（ATC + 藥名關鍵字 + 首字母）篩選劑型、排序、去重，上限 FORMULARY_MATCH_CAP 筆。
  const FORMULARY_MATCH_CAP = 8;
  const findFormularyMatches = (
    atcCode: string,
    ingredient: string,
    route: string | undefined,
    allowLiquid: boolean,
    preferredCode?: string,
  ): FormularyMatch[] => {
    const letterOf = (m: Medication) => (m.code?.charAt(0) || "").toUpperCase();
    const nameHit = (m: Medication) =>
      ingredientMatches([m.component, m.genericName, m.chineseName, m.brandName, m.bagLabelName], ingredient);

    const activeMeds = activeFormularyMeds;
    const atc = (atcCode || "").trim().toUpperCase();
    const r = normalizeRoute(route || "");
    const isSystemic = r === "口服" || r === "針劑";

    // 非兒科 → 有非液劑替代時，剔除藥水/糖漿（液劑為唯一選擇時仍保留）。
    const demoteLiquid = (list: Medication[]): Medication[] => {
      if (allowLiquid) return list;
      const nonLiquid = list.filter((m) => !LIQUID_FORM_LETTERS.has(letterOf(m)));
      return nonLiquid.length > 0 ? nonLiquid : list;
    };

    const routeRank = (m: Medication, targetRoute: string): number => {
      const inferred = inferMedRoutes(m);
      const wantLetters = ROUTE_FORM_LETTERS[targetRoute] || [];
      const letterIdx = wantLetters.indexOf(letterOf(m));
      const exactRoute = inferred.includes(targetRoute);
      if (exactRoute) return letterIdx >= 0 ? letterIdx : 50;
      if (isSystemic && (inferred.includes("口服") || inferred.includes("針劑"))) return 100 + (letterIdx >= 0 ? letterIdx : 50);
      return 999;
    };

    const filterByRoute = (list: Medication[], targetRoute: string): Medication[] => {
      if (!targetRoute) {
        return [...list].sort((a, b) => formPrefScore(b.code) - formPrefScore(a.code));
      }
      const matched = list.filter((m) => {
        const inferred = inferMedRoutes(m);
        if (targetRoute === "口服" || targetRoute === "針劑") {
          return inferred.includes("口服") || inferred.includes("針劑");
        }
        return inferred.includes(targetRoute);
      });
      return matched.sort((a, b) => routeRank(a, targetRoute) - routeRank(b, targetRoute));
    };

    const finalize = (list: Medication[], kind: MatchKind): FormularyMatch[] => {
      const seen = new Set<string>();
      const out: FormularyMatch[] = [];
      for (const m of list) {
        const key = m.code || m.id;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ med: m, kind });
        }
        if (out.length >= FORMULARY_MATCH_CAP) break;
      }
      return out;
    };

    const atcPool = atc.length >= 7 ? activeMeds.filter((m) => atcMatches(m.atcCode, atc)) : [];
    const namePool = activeMeds.filter(nameHit);
    const both = atcPool.filter(nameHit);

    // 0. Grounded RAG 精確藥品碼：須為院內現行非試驗藥，且與成分名或 ATC 至少其一相符（防止幻覺代碼）
    if (preferredCode) {
      const pc = preferredCode.trim().toUpperCase();
      const exactMed = activeMeds.find((m) => (m.code || "").trim().toUpperCase() === pc);
      if (exactMed && (!ingredient || nameHit(exactMed) || (atc.length >= 5 && atcMatches(exactMed.atcCode, atc)))) {
        const extras = filterByRoute(namePool, r).filter((m) => m.code !== exactMed.code);
        return finalize(demoteLiquid([exactMed, ...extras]), "code");
      }
    }

    // 1. 優先順序（每層先過途徑篩選，both 篩空時退回 namePool，不直接丟棄 namePool！）
    const bothRouted = filterByRoute(both, r);
    if (bothRouted.length > 0) return finalize(demoteLiquid(bothRouted), "name");

    const nameRouted = filterByRoute(namePool, r);
    if (nameRouted.length > 0) return finalize(demoteLiquid(nameRouted), "name");

    const atcRouted = filterByRoute(atcPool, r);
    if (atcRouted.length > 0) return finalize(demoteLiquid(atcRouted), "atc");

    // 院內確實有此成分，但沒有 AI 指定的給藥途徑 → 顯示「院內同成分其他劑型」而非誤報無此品項
    if (namePool.length > 0) {
      const sorted = [...namePool].sort((a, b) => formPrefScore(b.code) - formPrefScore(a.code));
      return finalize(demoteLiquid(sorted), "other_route");
    }

    if (atc.length >= 5) {
      const classPool = activeMeds.filter((m) => atcMatches(m.atcCode, atc.slice(0, 5)));
      const classRouted = filterByRoute(classPool, r);
      if (classRouted.length > 0) return finalize(demoteLiquid(classRouted), "class");
    }

    return [];
  };

  // Grounded RAG 本地候選藥檢索：在送進 AI 前，先從院內現行藥庫撈出最相關的 25–35 筆品項供 AI 優先選用。
  const retrieveFormularyCandidates = useCallback(
    (queryText: string, maxCount = 30): Medication[] => {
      const q = (queryText || "").trim();
      if (!q || activeFormularyMeds.length === 0) return [];
      const qLower = q.toLowerCase();

      // 常見臨床診斷/症狀 → 相關 ATC 前綴與關鍵字（確保常見門診與值班情境一定能帶出院內主力藥）
      const CLINICAL_HINTS: [RegExp, string[], string[]][] = [
        [/鼻竇炎|中耳炎|扁桃腺|咽喉炎|呼吸道感染|牙痛|牙周/i, ["J01CR", "J01DC", "J01FA", "J01MA", "R01AD", "M01A", "N02BE"], ["amoxicillin", "clavulanate", "cefuroxime", "azithromycin", "mometasone"]],
        [/外耳炎|耳痛|耳滴|耳朵/i, ["S02AA", "S02CA", "J01CR", "M01A", "N02BE"], ["ofloxacin", "ciprofloxacin", "ear", "otic", "耳"]],
        [/肺炎|cap|下呼吸道|支氣管/i, ["J01CR", "J01DD", "J01FA", "J01MA", "J01AA", "R05C"], ["amoxicillin", "ceftriaxone", "levofloxacin", "moxifloxacin", "azithromycin", "doxycycline"]],
        [/泌尿道|膀胱炎|腎盂腎炎|uti|頻尿|解尿痛/i, ["J01DB", "J01DD", "J01EE", "J01MA", "J01XE", "G04BD"], ["cefazolin", "cefalexin", "ciprofloxacin", "levofloxacin", "sulfamethoxazole", "fosfomycin"]],
        [/蜂窩性組織炎|傷口感染|皮膚感染|膿瘍/i, ["J01DB", "J01CF", "J01CR", "J01FF", "J01XA"], ["cefazolin", "cefalexin", "oxacillin", "clindamycin", "vancomycin", "amoxicillin"]],
        [/過敏性鼻炎|鼻塞|流鼻水|打噴嚏|蕁麻疹|皮膚癢|過敏/i, ["R06AE", "R06AX", "R01AD", "R03DC", "R01BA"], ["cetirizine", "levocetirizine", "fexofenadine", "loratadine", "mometasone", "fluticasone", "montelukast"]],
        [/氣喘|哮喘|copd|肺阻塞|喘|支氣管痙攣/i, ["R03AC", "R03AK", "R03AL", "R03BA", "R03BB", "H02AB"], ["salbutamol", "budesonide", "formoterol", "tiotropium", "prednisolone", "methylprednisolone"]],
        [/咳嗽|有痰|化痰|乾咳/i, ["R05CB", "R05DA", "R05DB", "R05FA"], ["acetylcysteine", "ambroxol", "bromhexine", "dextromethorphan", "codeine"]],
        [/胃食道逆流|gerd|胃潰瘍|胃痛|火燒心|胃酸|消化不良/i, ["A02BC", "A02BA", "A02BX", "A03FA"], ["omeprazole", "esomeprazole", "pantoprazole", "lansoprazole", "famotidine", "sucralfate", "mosapride"]],
        [/噁心|嘔吐|想吐|頭暈|眩暈|暈眩|梅尼爾|bppv/i, ["A04AA", "A03FA", "N07CA", "R06AA", "R06AE"], ["metoclopramide", "ondansetron", "betahistine", "diphenidol", "meclizine", "cinnarizine", "dimenhydrinate"]],
        [/腹瀉|拉肚子|腸胃炎/i, ["A07DA", "A07BC", "A07FA", "A03BB"], ["loperamide", "diosmectite", "kaolin", "hyoscine"]],
        [/便秘|解便困難/i, ["A06AB", "A06AD", "A06AG"], ["sennoside", "magnesium oxide", "lactulose", "bisacodyl"]],
        [/痛風|高尿酸|尿酸/i, ["M04AA", "M04AB", "M04AC", "M01A", "H02AB"], ["colchicine", "allopurinol", "febuxostat", "benzbromarone", "etoricoxib", "naproxen"]],
        [/高血壓|血壓高|htn/i, ["C08CA", "C09CA", "C09AA", "C07AB", "C03AA"], ["amlodipine", "valsartan", "losartan", "bisoprolol", "hydrochlorothiazide"]],
        [/糖尿病|高血糖|血糖高|dm/i, ["A10BA", "A10BH", "A10BK", "A10BJ", "A10BB"], ["metformin", "empagliflozin", "dapagliflozin", "sitagliptin", "linagliptin", "glimepiride"]],
        [/高血脂|膽固醇|三酸甘油酯/i, ["C10AA", "C10AX", "C10AB"], ["atorvastatin", "rosuvastatin", "pitavastatin", "ezetimibe", "fenofibrate"]],
        [/發燒|退燒|止痛|頭痛|偏頭痛|肌肉痛|關節痛|疼痛|牙痛/i, ["N02BE", "M01AE", "M01AH", "M01AB", "N02AX", "N02CC"], ["acetaminophen", "ibuprofen", "naproxen", "celecoxib", "etoricoxib", "diclofenac", "tramadol", "sumatriptan"]],
        [/失眠|睡不著|焦慮/i, ["N05CF", "N05CD", "N05BA", "N06AX"], ["zolpidem", "zopiclone", "eszopiclone", "lorazepam", "alprazolam", "trazodone"]],
        [/帶狀皰疹|皰疹|水痘|唇皰疹/i, ["J05AB", "N03AX", "N02BE"], ["valacyclovir", "acyclovir", "famciclovir", "pregabalin", "gabapentin"]],
        [/香港腳|足癬|黴菌|念珠菌|陰道炎/i, ["D01AC", "D01AE", "J02AC", "G01AF"], ["clotrimazole", "ketoconazole", "terbinafine", "fluconazole", "nystatin"]],
        [/濕疹|皮膚炎|異位性|汗皰疹/i, ["D07AA", "D07AB", "D07AC", "R06AE"], ["hydrocortisone", "betamethasone", "mometasone", "clobetasol", "fluticasone"]],
        [/結膜炎|乾眼|紅眼|眼睛/i, ["S01AA", "S01AE", "S01GX", "S01XA"], ["levofloxacin", "ofloxacin", "tobramycin", "olopatadine", "hyaluronate"]],
      ];

      const atcPrefixes = new Set<string>();
      const terms = new Set<string>();

      // 1. 臨床條件對照
      for (const [re, prefixes, words] of CLINICAL_HINTS) {
        if (re.test(q)) {
          prefixes.forEach((p) => atcPrefixes.add(p));
          words.forEach((w) => terms.add(w.toLowerCase()));
        }
      }
      // 2. 既有醫療縮寫與症狀適應症表
      for (const [k, vals] of Object.entries(SYMPTOM_INDICATIONS)) {
        if (q.includes(k)) vals.forEach((v) => terms.add(v.toLowerCase()));
      }
      for (const [k, vals] of Object.entries(MEDICAL_ALIASES)) {
        if (new RegExp(`\\b${k}\\b`, "i").test(qLower)) vals.forEach((v) => terms.add(v.toLowerCase()));
      }
      for (const [k, prefixes] of Object.entries(MECHANISM_ATC)) {
        if (new RegExp(`\\b${k}\\b`, "i").test(qLower)) prefixes.forEach((p) => atcPrefixes.add(p));
      }
      // 3. 切出查詢詞（英文單字 >= 3 字元、中文 2–4 字詞段）
      for (const part of q.split(/[\s,，。；;、()（）/:：+＋]+/)) {
        const p = part.trim();
        if (!p) continue;
        if (/^[a-z0-9-]+$/i.test(p)) {
          if (p.length >= 3) terms.add(p.toLowerCase());
        } else if (p.length >= 2) {
          terms.add(p.toLowerCase());
          // 擷取常見 2–3 字中文子詞以命中適應症文字
          if (p.length > 4) {
            for (let i = 0; i <= p.length - 2 && terms.size < 40; i++) {
              const sub2 = p.slice(i, i + 2);
              if (/^[\u4e00-\u9fff]{2}$/.test(sub2)) terms.add(sub2);
            }
          }
        }
      }

      const termList = Array.from(terms);
      const prefixList = Array.from(atcPrefixes);

      const scored: { med: Medication; score: number }[] = [];
      for (const m of activeFormularyMeds) {
        let score = 0;
        const atc = (m.atcCode || "").toUpperCase();
        for (const p of prefixList) {
          if (atc.startsWith(p)) score += p.length >= 5 ? 12 : 8;
        }
        const ind = (m.indications || "").toLowerCase();
        const names = [m.genericName, m.component, m.brandName, m.chineseName, m.pharmacologicalClass]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        for (const t of termList) {
          if (names.includes(t)) score += t.length >= 4 ? 10 : 5;
          else if (ind.includes(t)) score += t.length >= 3 ? 6 : 3;
        }
        if (score > 0) {
          score += formPrefScore(m.code) / 200; // 同分時優先常用口服/針劑
          scored.push({ med: m, score });
        }
      }
      scored.sort((a, b) => b.score - a.score);

      // 依成分去重（同一成分最多留 2 種劑型，避免 10 種劑量的同一顆藥塞滿候選清單）
      const out: Medication[] = [];
      const ingCount = new Map<string, number>();
      for (const { med } of scored) {
        const key = normalizeIngredient(med.genericName || med.component || med.brandName || med.code) || med.code;
        const c = ingCount.get(key) || 0;
        if (c >= 2) continue;
        ingCount.set(key, c + 1);
        out.push(med);
        if (out.length >= maxCount) break;
      }
      return out;
    },
    [activeFormularyMeds],
  );

  const medicationCodeSet = useMemo(
    () => new Set(medications.map((m) => m.code?.trim().toUpperCase()).filter(Boolean)),
    [medications],
  );

  const isQueryValidForAi = useMemo(() => {
    const query = searchQuery.trim();
    if (!query || query.length < 2) return false;
    // 完全吻合已知藥品碼 → 不顯示 AI 按鈕；其他一律顯示
    return !medicationCodeSet.has(query.toUpperCase());
  }, [searchQuery, medicationCodeSet]);

  // 查詢分流（只決定 AI 輔助查詢按鈕是否醒目，不自動查詢）：
  // 含症狀/病名詞（SYMPTOM_TERMS）→ 症狀查詢；否則藥名/成分/代碼/機轉縮寫查得到 → 藥名查詢；
  // 都查不到 → 也視為症狀或病名。
  const isNameQuery = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    if (isSymptomQuery(query)) return false;
    if (MECHANISM_ATC[query] || MECHANISM_ATC[mechanismKey(query)]) return true;
    const terms = [query, ...(MEDICAL_ALIASES[query] || []).map((s) => s.toLowerCase())];
    return medications.some((m) =>
      [m.code, m.component, m.brandName, m.genericName, m.chineseName, m.bagLabelName].some((f) => {
        const v = (f || "").toLowerCase();
        return v && terms.some((t) => v.includes(t));
      }),
    );
  }, [searchQuery, medications]);
  const isSymptomLike = isQueryValidForAi && !isNameQuery;

  // Reset AI request when search query changes
  useEffect(() => {
    setIsAiSymptomRequested(false);
  }, [searchQuery]);

  useEffect(() => {
    const query = searchQuery.trim();
    setKgResult(null);
    setKgError(null);
    if (!isAiSymptomRequested || query.length < 2 || medicationCodeSet.has(query.toUpperCase())) {
      setIsKgSearching(false);
      return;
    }
    if (kgCacheRef.current[query]) {
      setKgResult(kgCacheRef.current[query]);
      return;
    }
    let cancelled = false;
    setIsKgSearching(true);
    searchKg(query)
      .then((r) => {
        kgCacheRef.current[query] = r;
        if (!cancelled) setKgResult(r);
      })
      .catch((e) => !cancelled && setKgError(e?.message || "AI 輔助查詢失敗"))
      .finally(() => !cancelled && setIsKgSearching(false));
    return () => {
      cancelled = true;
    };
  }, [isAiSymptomRequested, searchQuery, medicationCodeSet]);

  // Remove global click listener in favor of local onBlur for better focus management
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        !target.closest(".dropdown-container") &&
        !target.closest(".filter-popover-container")
      ) {
        setIsSystemOpen(false);
        setIsClassOpen(false);
        setShowFilters(false);
      }
    };
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, []);

  const handleSync = async () => {
    setIsSyncing(true);
    setImportStatus("正在連線至 Supabase 資料庫...");
    try {
      const { meds, hash } = await localMedicationService.fetchFromSupabase();
      setImportStatus(`正在存儲 ${meds.length} 筆資料至本地庫...`);
      await localMedicationService.saveAll(meds, hash);
      setMedications(meds);
      setImportStatus(`同步成功！已更新 ${meds.length} 筆資料`);
      setIsDataFresh(true);
    } catch (error) {
      setImportStatus("同步失敗，請檢查網路連線");
      console.error(error);
    } finally {
      setIsSyncing(false);
      setTimeout(() => setImportStatus(null), 3000);
    }
  };

  const refreshIfChanged = async (stored: Medication[]) => {
    const [{ meds, hash }, oldHash] = await Promise.all([
      localMedicationService.fetchFromSupabase(),
      localMedicationService.getStoredHash(),
    ]);
    if (meds.length === 0) return;
    setIsDataFresh(true);
    if (hash === oldHash) return;
    await localMedicationService.saveAll(meds, hash);
    setMedications(meds);
    const { added, changed, removed } = diffMedications(stored, meds);
    if (added + changed + removed === 0) return; // 只是快取格式不同，內容沒變就不打擾
    const parts = [added && `新增 ${added}`, changed && `修改 ${changed}`, removed && `刪除 ${removed}`].filter(Boolean);
    setToast({ message: `藥品資料已更新：${parts.join("、")} 筆`, type: "info", duration: 6000 });
  };

  useEffect(() => {
    if (consumeJustUpdated()) {
      setToast({ message: `網站已更新到 v${__APP_VERSION__}`, type: "info", duration: 6000 });
    }
  }, []);

  // 開場畫面在 index.html；藥品資料備妥就收掉
  useEffect(() => {
    if (!loading) (window as any).__hideSplash?.();
  }, [loading]);

  useEffect(() => {
    const initData = async () => {
      setLoading(true);
      try {
        const stored = await localMedicationService.getAll();
        if (stored.length > 0) {
          setMedications(stored);
          // 背景抓完整清單比對內容（約 360 KB gzip）。刻意不只比筆數：改學名這類修改筆數不變也要更新。
          refreshIfChanged(stored).catch(() => {});
        } else {
          const { meds, hash } = await localMedicationService.fetchFromSupabase();
          await localMedicationService.saveAll(meds, hash);
          setMedications(meds);
          setIsDataFresh(true);
        }
      } catch (error) {
        console.error("Failed to load local database:", error);
      } finally {
        setLoading(false);
      }
    };
    initData();
  }, []);

  // 支援網址參數 ?q=代碼或藥名（供 Synaphis / Vitas 直接跳轉開啟院內藥品詳情）
  const urlQueryAppliedRef = useRef(false);
  useEffect(() => {
    if (urlQueryAppliedRef.current || medications.length === 0) return;
    const q = new URLSearchParams(window.location.search).get("q")?.trim();
    if (!q) {
      urlQueryAppliedRef.current = true;
      return;
    }
    urlQueryAppliedRef.current = true;
    setSearchQuery(q);
    setIsAiMode(false);
    const upper = q.toUpperCase();
    const exactCode = medications.find((m) => (m.code || "").trim().toUpperCase() === upper);
    if (exactCode) {
      setSelectedMed(exactCode);
      setMobileExpanded(true);
      return;
    }
    const lower = q.toLowerCase();
    const exactName = medications.filter((m) =>
      [m.brandName, m.genericName, m.chineseName, m.component].some((f) => (f || "").trim().toLowerCase() === lower),
    );
    if (exactName.length === 1) {
      setSelectedMed(exactName[0]);
      setMobileExpanded(true);
    }
  }, [medications]);

  // 單次自適應 AI 臨床建議 + 鑑別診斷（Grounded RAG：預先附上院內相關現行藥品候選清單）
  const runAdaptiveConsult = async (
    timestamp: number,
    query: string,
    opts?: {
      selectedSymptoms?: string[];
      safety?: SafetyInfo;
      forceRecommend?: boolean;
      chosenDiagnosis?: string;
      followupNote?: string;
      preserveDdx?: string;
    },
  ) => {
    const selectedSymptoms = opts?.selectedSymptoms || [];
    const safety = opts?.safety || EMPTY_SAFETY;
    const forceRecommend = !!opts?.forceRecommend;
    const chosenDiagnosis = (opts?.chosenDiagnosis || "").trim();
    const followupNote = (opts?.followupNote || "").trim();

    setIsAiLoading(true);
    const setResponse = (response: string, phase: AiPhase) =>
      setAiHistory((prev) =>
        prev.map((it) =>
          it.timestamp === timestamp
            ? {
                ...it,
                response,
                phase,
                ...(opts?.preserveDdx ? { ddxResponse: opts.preserveDdx } : {}),
                ...(chosenDiagnosis ? { chosenDiagnosis } : {}),
              }
            : it,
        ),
      );
    setResponse("", "recommending");

    try {
      const safetyText = formatSafety(safety);
      const ragSearchText = [query, chosenDiagnosis, ...selectedSymptoms, followupNote].filter(Boolean).join(" ");
      const localCandidates = retrieveFormularyCandidates(ragSearchText, 24);

      // 接通藥物知識圖譜（kg-search）：補捉 22 條本地規則以外的症狀／病名，逾時 2.5 秒自動退回純本地候選
      let kgHits: Record<string, number> = {};
      const kgQuery = ragSearchText.slice(0, 180).trim();
      if (kgQuery.length >= 2) {
        try {
          const cachedKg = kgCacheRef.current[kgQuery];
          if (cachedKg) {
            kgHits = cachedKg.hits;
          } else {
            const res = await Promise.race([
              searchKg(kgQuery),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
            ]);
            if (res) {
              kgCacheRef.current[kgQuery] = res;
              kgHits = res.hits;
            }
          }
        } catch {
          // 知識圖暫時不可用時靜默退回本地候選
        }
      }

      // 合併本地候選與圖譜命中：兩邊都中排最前，同分優先院內健保給付品項，同成分最多留 2 劑型（擴至 40 筆）
      const activeByCode = new Map<string, Medication>(activeFormularyMeds.map((m) => [m.code.trim().toUpperCase(), m]));
      const nhiBonus = (m: Medication) => (m.priceNhi && m.priceNhi > 0 ? 0.12 : 0);
      const mergedScore = new Map<string, { med: Medication; score: number }>();
      localCandidates.forEach((m, idx) => {
        const k = m.code.trim().toUpperCase();
        mergedScore.set(k, { med: m, score: 1.0 - idx * 0.015 + nhiBonus(m) });
      });
      for (const [code, kgScore] of Object.entries(kgHits)) {
        const m = activeByCode.get(code);
        if (!m) continue;
        const prev = mergedScore.get(code);
        if (prev) prev.score += kgScore + 0.35; // 雙重命中加分
        else mergedScore.set(code, { med: m, score: kgScore + nhiBonus(m) + formPrefScore(m.code) / 2000 });
      }
      const candidates: Medication[] = [];
      const ingCount = new Map<string, number>();
      for (const { med } of Array.from(mergedScore.values()).sort((a, b) => b.score - a.score)) {
        const ingKey = normalizeIngredient(med.genericName || med.component || med.brandName || med.code) || med.code;
        const c = ingCount.get(ingKey) || 0;
        if (c >= 2) continue;
        ingCount.set(ingKey, c + 1);
        candidates.push(med);
        if (candidates.length >= 40) break;
      }

      const candidateLines =
        candidates.length > 0
          ? candidates
              .map((m) => {
                const routes = inferMedRoutes(m).join("/") || "?";
                const generic = m.genericName || m.component || "";
                const name = m.brandName || m.chineseName || "";
                const atc = m.atcCode || "";
                const payTag =
                  m.priceNhi && m.priceNhi > 0
                    ? "健保"
                    : m.priceRegular && m.priceRegular > 0
                      ? `純自費($${Math.round(m.priceRegular)})`
                      : "未標價";
                return `${m.code} | ${generic} | ${name} | ${routes}${atc ? ` | ${atc}` : ""} | ${payTag}`;
              })
              .join("\n")
          : "（無預檢索候選，請依標準學名與 ATC 推薦）";

      const cacheKey = [
        "v3",
        query,
        chosenDiagnosis,
        followupNote,
        forceRecommend ? "R" : "A",
        [...selectedSymptoms].sort().join("\x01"),
        safetyText,
      ].join("\x00");
      const cached = aiRecommendCache.get(cacheKey);
      if (cached) {
        setResponse(cached, "done");
        return;
      }

      const modeInstruction = forceRecommend
        ? `# 模式指示\n使用者已確認治療方向或要求直接給用藥建議，請**直接執行模式 A（輸出用藥建議）**，不要再回傳 ddx/question。`
        : `# 模式自動判定（二選一，絕不混用）
- **模式 A（直接給用藥建議）**：輸入已含明確診斷、疾病名、檢驗異常或具體治療目標（例如：急性鼻竇炎、CAP、痛風、高血壓、糖尿病、中耳炎、過敏性鼻炎、胃食道逆流、失眠、帶狀皰疹、止痛退燒等），直接輸出 summary + problem + drug + followup！
- **模式 B（鑑別診斷引導）**：僅當輸入為「未確立診斷的單純主訴/症狀」，且不同病因會導致截然不同的處方（例如：右耳痛三天、頭暈想吐、急性腹痛、胸痛、單側眼紅痛、發燒伴皮疹），先輸出 summary + ddx + redflag + question，協助醫師快速鑑別診斷後再給藥。`;

      const prompt = `你是精通臨床診斷與藥理的主治醫師。系統會將你給的藥物比對院內現行藥庫。

${modeInstruction}

# 院內現行相關藥品參考（優先選用，若選用清單品項請在 drug 中填入對應 code；清單沒有時仍可依臨床指引填標準學名與 ATC，code 留空，絕不編造不存在的 code）
${candidateLines}

# 模式 A 規則（用藥建議）
1. 每個主要臨床問題開一組 problem；可同時簡要納入必要的症狀輔助治療，但同一成分只列一次。
2. 每組列「首選」2–4 種、「替代」1–3 種（給予更完整的臨床選擇，涵蓋不同機轉或輔助症狀藥），依臨床指引與實證排序。
3. **台灣健保給付優先原則**：優先選用上方清單中標示「健保」的院內藥品，以不需自費為原則；若該藥在台灣健保有給付條件限制（例如 PPI 須胃鏡證實消化性潰瘍或逆流性食道炎、抗病毒藥／高階抗生素／標靶／特定鼻噴劑限適應症或事前審查），或院內為「純自費」品項，**務必在 nhi 欄位簡明註記健保給付條件與自費提醒**。
4. 無特定藥物可治療的問題改給 advice（檢查、生活調整、轉診）。
5. drug 欄位：code（僅限上方清單中確切存在的代碼，否則留空 ""）、name（通用英文學名）、zh（中文學名）、route（擇一：口服、針劑、外用、眼用、耳用、吸入、栓劑、貼片）、atc（WHO ATC 7 碼或前 5 碼，不確定填空）、tier（首選/替代）、nhi（簡短標註健保／自費狀態與給付條件，如「健保」「健保（限胃鏡證實潰瘍/GERD）」「自費（健保限特定條件，未符合須自費）」）、reason（35–70 字連貫臨床理由與注意事項）。非兒科不建議口服液劑。
6. 最後給 3–4 個高臨床價值 followup（短句 6–18 字），例如「若對 Penicillin 過敏怎麼換？」「加上止痛退燒／症狀治療」「腎功能不全怎麼調整？」「有自費但效果更好的選擇嗎？」。

# 模式 B 規則（鑑別診斷引導）
1. summary：30–60 字點出核心鑑別方向。
2. ddx：2–4 個最常見且處方差異大的可能診斷（name 寫診斷名，clue 寫 12–28 字關鍵區分特徵）。
3. redflag：1–3 條需立即警覺或轉診的危險徵象。
4. question：4–7 個最能拉開上述鑑別診斷的症狀/病史線索（每項 2–12 字，供醫師點選）。

# 輸出格式（嚴格遵守）
只輸出 NDJSON：每行一個 JSON 物件，不要 Markdown、不要任何其他文字。
模式 A 範例：
{"type":"summary","text":"診斷重點、治療策略與關鍵安全提醒（60–120 字）"}
{"type":"problem","name":"急性細菌性鼻竇炎"}
{"type":"drug","code":"TAUG","name":"Amoxicillin/Clavulanate","zh":"阿莫西林/克拉維酸","route":"口服","atc":"J01CR02","tier":"首選","nhi":"健保","reason":"……"}
{"type":"advice","text":"必要時的非藥物/追蹤建議"}
{"type":"followup","text":"若對 Penicillin 過敏怎麼換？"}

模式 B 範例：
{"type":"summary","text":"耳痛首要區分外耳道與中耳病灶，處方方向截然不同。"}
{"type":"ddx","name":"急性外耳炎","clue":"牽拉耳廓或壓耳珠劇痛、耳道紅腫分泌物"}
{"type":"redflag","text":"乳突紅腫壓痛、顏面神經麻痺或免疫不全併劇痛"}
{"type":"question","text":"拉耳殼或壓耳珠更痛"}

# 病患描述
${query}${chosenDiagnosis ? `\n\n# 醫師選定診斷\n${chosenDiagnosis}` : ""}${selectedSymptoms.length > 0 ? `\n\n# 已勾選伴隨線索\n${selectedSymptoms.map((s) => `- ${s}`).join("\n")}` : ""}${followupNote ? `\n\n# 醫師續問／調整需求\n${followupNote}` : ""}

# 病患安全資訊
${safetyText}`;

      let fullResponse = "";
      const gmrContext = `# 病患描述\n${query}${chosenDiagnosis ? `\n# 選定診斷\n${chosenDiagnosis}` : ""}${selectedSymptoms.length > 0 ? `\n# 已勾選線索\n${selectedSymptoms.join("、")}` : ""}${followupNote ? `\n# 續問需求\n${followupNote}` : ""}\n# 安全資訊\n${safetyText}`;
      try {
        fullResponse = await gmrChat(prompt, gmrContext, gmrPin);
      } catch (err) {
        if (err instanceof GmrPinError) askGmrPin();
        throw err;
      }
      const rec = parseRecommendation(fullResponse);
      if (rec.summary.length === 0 && rec.groups.length === 0 && rec.ddx.length === 0) {
        throw new Error("AI 回傳格式無法解析，請重試");
      }
      aiRecommendCache.set(cacheKey, fullResponse);
      setResponse(fullResponse, "done");
    } catch (error: any) {
      console.error("AI consultation error:", error);
      setResponse(`⚠️ 錯誤：${error?.message || "AI 搜尋發生錯誤，請稍後再試。"}`, "done");
    } finally {
      setIsAiLoading(false);
    }
  };

  // 切換鑑別線索 / 伴隨症狀勾選狀態
  const toggleSecondaryProblem = (timestamp: number, problem: string) => {
    setAiHistory((prev) =>
      prev.map((it) => {
        if (it.timestamp !== timestamp) return it;
        const sel = it.selectedSecondary || [];
        return {
          ...it,
          selectedSecondary: sel.includes(problem)
            ? sel.filter((p) => p !== problem)
            : [...sel, problem],
        };
      }),
    );
  };

  // 新增自填的伴隨線索（加入清單並預設勾選）
  const addCustomSymptom = (timestamp: number) => {
    const raw = (customSymptomInputs[timestamp] || "").trim();
    if (!raw) return;
    setAiHistory((prev) =>
      prev.map((it) => {
        if (it.timestamp !== timestamp) return it;
        const extra = it.extraQuestions || [];
        const secondary = it.secondaryProblems || [];
        const already = extra.includes(raw) || secondary.includes(raw);
        return {
          ...it,
          extraQuestions: already ? extra : [...extra, raw],
          secondaryProblems: already ? secondary : [...secondary, raw],
          selectedSecondary: (it.selectedSecondary || []).includes(raw)
            ? it.selectedSecondary
            : [...(it.selectedSecondary || []), raw],
        };
      }),
    );
    setCustomSymptomInputs((prev) => ({ ...prev, [timestamp]: "" }));
  };

  // 從建議結果退回鑑別診斷卡（或舊版問題勾選）
  const handleBackToDdx = (timestamp: number) => {
    setAiHistory((prev) =>
      prev.map((it) => {
        if (it.timestamp !== timestamp) return it;
        if (it.ddxResponse) {
          return { ...it, phase: "done", response: it.ddxResponse };
        }
        return { ...it, phase: "selecting", response: "" };
      }),
    );
  };

  // 使用者勾選完線索或點選 DDx / 經驗用藥 → 產生用藥建議
  const handleGenerateRecommendation = (
    timestamp: number,
    extraOpts?: { chosenDiagnosis?: string; followupNote?: string },
  ) => {
    if (isAiLoading) return;
    const item = aiHistory.find((it) => it.timestamp === timestamp);
    if (!item) return;
    const currentRec = parseRecommendation(item.response);
    const preserveDdx =
      currentRec.ddx.length > 0 && currentRec.groups.length === 0 ? item.response : item.ddxResponse;
    const resolvedDiagnosis = extraOpts?.chosenDiagnosis ?? item.chosenDiagnosis;
    runAdaptiveConsult(timestamp, item.query, {
      selectedSymptoms: item.selectedSecondary || [],
      safety: item.safety,
      forceRecommend: true,
      chosenDiagnosis: resolvedDiagnosis,
      followupNote: extraOpts?.followupNote,
      preserveDdx,
    });
  };

  // 續問調整：在原有建議上追加條件（過敏/腎功能/症狀治療/改劑型）並立即重新建議
  const handleFollowupConsult = (timestamp: number, followupText: string) => {
    const note = followupText.trim();
    if (!note || isAiLoading) return;
    const item = aiHistory.find((it) => it.timestamp === timestamp);
    if (!item) return;
    setFollowupInputs((prev) => ({ ...prev, [timestamp]: "" }));
    const nextTimestamp = Date.now();
    const baseLabel = item.chosenDiagnosis ? `${item.query} → ${item.chosenDiagnosis}` : item.query;
    const combinedQuery = `${baseLabel}（續問：${note}）`;
    setAiHistory((prev) =>
      [
        {
          query: combinedQuery,
          response: "",
          timestamp: nextTimestamp,
          phase: "recommending" as const,
          selectedSecondary: item.selectedSecondary || [],
          safety: item.safety,
          chosenDiagnosis: item.chosenDiagnosis,
        },
        ...prev,
      ].slice(0, 20),
    );
    runAdaptiveConsult(nextTimestamp, item.query, {
      selectedSymptoms: item.selectedSecondary || [],
      safety: item.safety,
      forceRecommend: true,
      chosenDiagnosis: item.chosenDiagnosis,
      followupNote: note,
    });
  };

  // 更新某筆諮詢的病患安全資訊
  const updateSafety = (timestamp: number, patch: Partial<SafetyInfo>) =>
    setAiHistory((prev) =>
      prev.map((it) =>
        it.timestamp === timestamp
          ? { ...it, safety: { ...EMPTY_SAFETY, ...it.safety, ...patch } }
          : it,
      ),
    );
  const toggleSafetyFlag = (timestamp: number, flag: string) => {
    const item = aiHistory.find((it) => it.timestamp === timestamp);
    const flags = item?.safety?.flags || [];
    updateSafety(timestamp, {
      flags: flags.includes(flag) ? flags.filter((f) => f !== flag) : [...flags, flag],
    });
  };

  // 入口：單次自適應 AI 查詢（診斷明確直接給藥，診斷不明先出鑑別診斷引導）
  const handleAiSearch = async (e?: FormEvent, directQuery?: string) => {
    if (e) e.preventDefault();
    const targetQuery = (directQuery !== undefined ? directQuery : aiQuery).trim();
    if (!targetQuery || isAiLoading) return;

    const currentTimestamp = Date.now();
    setAiHistory((prev) => {
      const list = prev.filter(
        (item) => !(item.query === targetQuery && item.response.includes("⚠️ 錯誤：")),
      );
      return [
        {
          query: targetQuery,
          response: "",
          timestamp: currentTimestamp,
          phase: "recommending" as const,
          mainProblems: [],
          secondaryProblems: [],
          selectedSecondary: [],
        },
        ...list,
      ].slice(0, 20);
    });

    if (directQuery === undefined) {
      setAiQuery("");
    }
    setAiNewTopic(false);

    await runAdaptiveConsult(currentTimestamp, targetQuery, {
      forceRecommend: false,
    });
  };

  const anatomicalSystems = useMemo(() => {
    const systems = new Set(medications.map((m) => m.anatomicalSystem));
    return ["全部系統", ...Array.from(systems).sort()];
  }, [medications]);

  const pharmacologicalClasses = useMemo(() => {
    // 根據選取的系統過濾藥理分類
    const filteredMeds =
      selectedSystem === "全部系統"
        ? medications
        : medications.filter((m) => m.anatomicalSystem === selectedSystem);

    const classes = new Set(filteredMeds.map((m) => m.pharmacologicalClass));
    return ["全部藥理", ...Array.from(classes).sort()];
  }, [medications, selectedSystem]);

  const dosageForms = useMemo(() => {
    const forms = new Set(
      medications
        .map((m) => m.dosageForm || m.code?.charAt(0)?.toUpperCase() || "?")
        .filter((f) => /^[A-Z]$/.test(f)), // 數字開頭是空白佔位代碼，不是劑型
    );
    return ["全部劑型", ...Array.from(forms).sort()];
  }, [medications]);

  // Reset display limit when filters change
  useEffect(() => {
    setDisplayLimit(100);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [deferredSearchQuery, selectedSystem, selectedClass, selectedDosageForms]);

  const isSearchingOrFiltering = useMemo(() => {
    return (
      deferredSearchQuery.trim() !== "" ||
      selectedSystem !== "全部系統" ||
      selectedClass !== "全部藥理" ||
      selectedDosageForms.length > 0 ||
      onlyFavorites
    );
  }, [
    deferredSearchQuery,
    selectedSystem,
    selectedClass,
    selectedDosageForms,
    onlyFavorites,
  ]);

  const filteredMedications = useMemo(() => {
    if (!isSearchingOrFiltering) {
      return [];
    }

    const query = deferredSearchQuery.toLowerCase().trim();
    const synonyms = MEDICAL_ALIASES[query] || [];
    const atcPrefixes = MECHANISM_ATC[query] || MECHANISM_ATC[mechanismKey(query)] || [];

    let baseMeds = medications;

    if (query) {
      const minPrefixLength = 3;
      const queryLen = query.length;

      const fuse = new Fuse(baseMeds, {
        keys: ["code", "component", "brandName", "genericName", "chineseName", "bagLabelName", "indications", "searchKeywords"],
        threshold: 0.45,
      });

      // 1. 完全或縮寫匹配 (最優先)
      const exactMatches = medications.filter((m) => {
        const mCode = m.code?.toLowerCase();
        const mComp = m.component?.toLowerCase();
        const mBrand = m.brandName?.toLowerCase();

        // 直接完全匹配
        const isExact = mCode === query || mComp === query || mBrand === query;
        if (isExact) return true;

        // 縮寫/別名匹配 (例如打 NS 找到 Normal Saline)
        if (synonyms.length > 0) {
          const searchable = `${mCode} ${mComp} ${mBrand} ${m.genericName?.toLowerCase()} ${m.chineseName?.toLowerCase()} ${m.pharmacologicalClass?.toLowerCase()}`;
          return synonyms.some((s) => searchable.includes(s.toLowerCase()));
        }
        return false;
      });

      // 1.05 機轉 ATC 前綴匹配：打 acei/statin/ppi 等縮寫時，用 ATC 碼撈到該類在庫每一顆藥
      // （比自訂學名清單窮盡，且可到 5~7 碼細粒度隔出如 statin C10AA）
      const atcClassMatches = atcPrefixes.length > 0
        ? medications.filter((m) => {
            const atc = (m.atcCode || "").toUpperCase();
            return atc.length > 0 && atcPrefixes.some((p) => p && atc.startsWith(p));
          })
        : [];

      // 1.1 醫學屬性匹配 (機轉、分類等)
      const medicalIntentMatches = medications.filter((m) => {
        if (exactMatches.some((em) => em.id === m.id)) return false;

        const pharmacological = m.pharmacologicalClass?.toLowerCase() || "";
        const system = m.anatomicalSystem?.toLowerCase() || "";
        const indications = m.indications?.toLowerCase() || "";
        // 刻意不比對 sideEffects：症狀查詢應撈「治療該症狀」的藥，而非「會引起該症狀」的藥。
        if (pharmacological.includes(query) || system.includes(query) || indications.includes(query))
          return true;

        if (synonyms.length > 0) {
          return synonyms.some(
            (s) =>
              pharmacological.includes(s.toLowerCase()) ||
              system.includes(s.toLowerCase()) ||
              indications.includes(s.toLowerCase()),
          );
        }
        return false;
      });

      // 輔助函式：取得從第一個英文字母開始的字串部分
      const getAlphaStart = (str: string) => {
        if (!str) return "";
        const m = str.match(/[a-zA-Z].*/);
        return m ? m[0].toLowerCase() : str.toLowerCase();
      };

      // 第二層： 字串絕對開頭匹配 (String Start - 字首精準匹配)
      const stringStartMatches = medications.filter((m) => {
        if (exactMatches.some((em) => em.id === m.id)) return false;
        if (medicalIntentMatches.some((mm) => mm.id === m.id)) return false;
        const targets = [m.code, m.component, m.brandName, m.genericName, m.chineseName, m.bagLabelName];
        return targets.some((t) => t?.toLowerCase().startsWith(query));
      });

      // 第三層： 第一個「字母/中文字」單字開頭匹配 (例如解決 "10% Dextrose" 的 "Dextrose" 開頭，或中文開頭)
      const firstAlphaStartMatches = medications.filter((m) => {
        if (exactMatches.some((em) => em.id === m.id)) return false;
        if (medicalIntentMatches.some((mm) => mm.id === m.id)) return false;
        if (stringStartMatches.some((sm) => sm.id === m.id)) return false;
        const targets = [m.component, m.brandName, m.genericName, m.chineseName, m.bagLabelName];
        return targets.some((t) => {
          if (!t) return false;
          const alphaT = getAlphaStart(t);
          return alphaT.startsWith(query);
        });
      });

      // 第四層： 其他單字開頭 (Word Boundary Match - 單字字首開頭)
      const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const wordBoundaryRegex = new RegExp(`\\b${escapedQuery}`, "i");
      const wordBoundaryMatches = medications.filter((m) => {
        if (exactMatches.some((em) => em.id === m.id)) return false;
        if (medicalIntentMatches.some((mm) => mm.id === m.id)) return false;
        if (stringStartMatches.some((sm) => sm.id === m.id)) return false;
        if (firstAlphaStartMatches.some((am) => am.id === m.id)) return false;

        const searchPool = `${m.component} ${m.brandName} ${m.genericName} ${m.chineseName} ${m.bagLabelName || ""} ${m.searchKeywords || ""}`;
        return wordBoundaryRegex.test(searchPool);
      });

      // 第五層： 字串包含（含字尾匹配）
      const containsMatches = queryLen >= minPrefixLength ? medications.filter((m) => {
        if (exactMatches.some((em) => em.id === m.id)) return false;
        if (medicalIntentMatches.some((mm) => mm.id === m.id)) return false;
        if (stringStartMatches.some((sm) => sm.id === m.id)) return false;
        if (firstAlphaStartMatches.some((am) => am.id === m.id)) return false;
        if (wordBoundaryMatches.some((wm) => wm.id === m.id)) return false;
        const targets = [m.component, m.brandName, m.genericName, m.chineseName, m.bagLabelName, m.code];
        return targets.some((t) => t?.toLowerCase().includes(query));
      }) : [];

      // 第五層： 全域模糊搜尋 (Global Fuzzy Match) - 僅在符合特定條件時顯示
      const fuzzyResults = fuse.search(query);

      // 過濾與限制模糊搜尋結果
      const constrainedFuzzy = fuzzyResults
        .filter((result) => {
          const item = result.item as any;
          if (exactMatches.some((em) => em.id === item.id)) return false;
          if (medicalIntentMatches.some((mm) => mm.id === item.id))
            return false;
          if (stringStartMatches.some((sm) => sm.id === item.id)) return false;
          if (firstAlphaStartMatches.some((am) => am.id === item.id))
            return false;
          if (wordBoundaryMatches.some((wm) => wm.id === item.id)) return false;

          // 核心限制：避免短關鍵字（如 3 碼以下）匹配到單字中間
          if (queryLen < minPrefixLength) return false;

          // 動態閾值調整：短關鍵字需更精準，長關鍵字容許較多模糊
          let dynamicThreshold = 0.4;
          if (queryLen === 3) dynamicThreshold = 0.18;
          else if (queryLen === 4) dynamicThreshold = 0.25;
          else if (queryLen <= 6) dynamicThreshold = 0.32;

          if (result.score === undefined || result.score > dynamicThreshold)
            return false;

          // 避免長度差異過大造成的誤判
          const primaryName = item.component || item.brandName || "";
          if (result.score > 0.2 && primaryName.length > queryLen + 10) {
            return false;
          }

          return true;
        })
        .map((r) => r.item as any);

      // 知識圖命中：適應症（臨床用途）經 LLM 拆解＋同義詞合併＋上下位擴散後對到的藥
      const kgScoreOf = (m: Medication) => kgResult?.hits[(m.code || "").trim().toUpperCase()] || 0;
      const kgMatches = kgResult ? medications.filter((m) => kgScoreOf(m) > 0) : [];

      // 整合與去重，保持基礎匹配類別 (使用 Set 保證完全無重複 key)
      const combinedMeds: typeof medications = [];
      const seenMeds = new Set<string>();

      const addUniqueMeds = (list: typeof medications) => {
        for (const m of list) {
          if (!seenMeds.has(m.id)) {
            seenMeds.add(m.id);
            combinedMeds.push(m);
          }
        }
      };

      addUniqueMeds(exactMatches);
      addUniqueMeds(atcClassMatches);
      addUniqueMeds(medicalIntentMatches);
      addUniqueMeds(kgMatches);
      addUniqueMeds(stringStartMatches);
      addUniqueMeds(firstAlphaStartMatches);
      addUniqueMeds(wordBoundaryMatches);
      addUniqueMeds(containsMatches);

      // 合併模糊匹配結果 (去重)
      constrainedFuzzy.forEach((fm: any) => {
        if (!seenMeds.has(fm.id)) {
          seenMeds.add(fm.id);
          combinedMeds.push(fm);
        }
      });

      // 建立通用高頻臨床首選常用西藥英文成分與拼音對照表，在無 AI 反映或一般搜尋時優先置前
      const GENERAL_COMMON_INGREDIENTS = [
        "acetaminophen", "ibuprofen", "diclofenac", "mefenamic", "aspirin", // 止痛消炎
        "cetirizine", "loratadine", "fexofenadine", "chlorpheniramine", "levocetirizine", // 抗敏
        "dextromethorphan", "codeine", "acetylcysteine", "medicon", "ambroxol", "cough", "levodropropizine", // 咳嗽
        "metformin", "glipizide", "gliclazide", "empagliflozin", // 血糖
        "atorvastatin", "rosuvastatin", "simvastatin", // 血脂
        "amlodipine", "valsartan", "propranolol", "atenolol", "losartan", "bisoprolol", // 血壓
        "famotidine", "pantoprazole", "lansoprazole", "magnesium oxide", "rabeprazole", // 腸胃
        "amoxicillin", "cephalexin", "azithromycin", "ciprofloxacin", // 感染抗生素
        "salbutamol", "albuterol", "budesonide", "fluticasone", "terbutaline", // 呼吸喘
        "prednisolone", "dexamethasone" // 類固醇
      ];

      // 計算藥物契合程度之評分演算法 (優先考量主治適應症與臨床首選頻率，而非劑型字母 A, B, C 等順序)
      const getSortingScore = (m: Medication) => {
        let score = 0;

        const indicationsLower = (m.indications || "").toLowerCase();
        const chineseNameLower = (m.chineseName || "").toLowerCase();
        const componentLower = (m.component || "").toLowerCase();
        const brandNameLower = (m.brandName || "").toLowerCase();
        const pharmacologicalLower = (m.pharmacologicalClass || "").toLowerCase();
        const genericLower = (m.genericName || "").toLowerCase();

        // 1. 各層級之基礎匹配權重
        if (exactMatches.some((em) => em.id === m.id)) {
          score += 12000;
        } else if (atcClassMatches.some((am) => am.id === m.id)) {
          // 明確機轉縮寫 → 該類藥為主要結果，僅次於精確名稱/代碼匹配
          score += 9500;
        } else if (stringStartMatches.some((sm) => sm.id === m.id)) {
          score += 10000;
        } else if (firstAlphaStartMatches.some((am) => am.id === m.id)) {
          score += 9000;
        } else if (wordBoundaryMatches.some((wm) => wm.id === m.id)) {
          score += 8000;
        } else if (medicalIntentMatches.some((mm) => mm.id === m.id)) {
          score += 7000;
        } else if (kgScoreOf(m) > 0) {
          // 圖譜命中 = 院內適應症有寫到（語意比對），排在字面適應症(7000)之後、contains(5000)之前
          score += 6500;
        } else if (containsMatches.some((cm) => cm.id === m.id)) {
          score += 5000;
        } else {
          score += 1000;
        }

        // 2. 適應症(Indications)之精確契合度優選分數 (解決「最符合使用 indication 的藥物作排序」)

        // 2.1 主治適應症欄位包含搜尋關鍵字，大幅度提升其排序
        if (indicationsLower.includes(query)) {
          score += 2000; // 賦予極高權重使之突出
        }
        if (chineseNameLower.includes(query) || componentLower.includes(query) || brandNameLower.includes(query)) {
          score += 1000;
        }
        if (pharmacologicalLower.includes(query)) {
          score += 800;
        }

        // 2.2 同義詞/關聯詞之契合加分
        synonyms.forEach((syn) => {
          const s = syn.toLowerCase();
          if (indicationsLower.includes(s)) score += 800;
          if (chineseNameLower.includes(s)) score += 500;
          if (componentLower.includes(s)) score += 500;
        });

        // 2.3 字首與首字匹配追加超高加權 (Emphasis on Prefix/Word boundary start matching)
        const checkPrefix = (str?: string) => {
          if (!str) return false;
          const s = str.toLowerCase();
          return s.startsWith(query) || s.split(/[\s+\-_/()]+/).some(w => w.startsWith(query));
        };

        if (checkPrefix(m.component) || checkPrefix(m.brandName) || checkPrefix(m.chineseName) || checkPrefix(m.genericName) || checkPrefix(m.code)) {
          score += 1000;
        }

        // 4. 對臨床常見/常用成分常數加分 (保障基線常用度排序)
        const isCommonComponent = GENERAL_COMMON_INGREDIENTS.some((gci) => {
          return componentLower.includes(gci) || genericLower.includes(gci);
        });
        // 圖譜命中的藥照圖譜分數排：常用成分與劑型只拿來打破同分（/1000 後不到 1 分），
        // 否則 +500、+400 會壓過圖譜分數 0.1 的差距（=200），變成按劑型排。
        const kg = kgScoreOf(m);
        const tieOnly = kg > 0 ? 1000 : 1;
        if (isCommonComponent) {
          score += 500 / tieOnly;
        }

        // 4.5 圖譜分數（約 0.3–1.1）：同層內語意越貼近越前面，量級與適應症字面命中(+2000)相當
        score += Math.round(kg * 2000);

        // 5. 劑型常用度微調：全身性(口服/針劑)優先於局部劑型，口服固體又優先於液體。
        //    分數刻意小，僅打破同分，不影響臨床匹配大權重。
        score += formPrefScore(m.code) / tieOnly;

        // 6. 停用／暫停／歷史品項降權，讓現行啟用藥優先顯示（但精確輸入代碼仍可查到並跳轉替代藥）
        if (isMedicationInactive(m)) {
          score -= 3500;
        }

        return score;
      };

      // 弱關聯門檻：純 Fuse 模糊雜訊（~1000）低於此值即剔除；
      // 字串包含（含字尾）5000、詞邊界 8000 以上均可通過。
      const MIN_RELEVANCE_SCORE = 3000;

      // 計算一次分數、剔除弱關聯、再排序（同時避免排序時重複計分）
      baseMeds = combinedMeds
        .map((m) => ({ m, score: getSortingScore(m) }))
        .filter((x) => x.score >= MIN_RELEVANCE_SCORE)
        .sort((a, b) => {
          if (b.score !== a.score) {
            return b.score - a.score;
          }
          // 分數相同時，將品牌藥名長度短的、或者常用藥名排在前面，以防偏僻特殊物料卡在首位
          return (a.m.brandName || "").length - (b.m.brandName || "").length;
        })
        .map((x) => x.m);
    }

    return baseMeds.filter((med) => {
      const matchesFavorite = !onlyFavorites || isFavorite(med.id);

      const matchesSystem =
        selectedSystem === "全部系統" ||
        med.anatomicalSystem === selectedSystem;

      const matchesClass =
        selectedClass === "全部藥理" ||
        med.pharmacologicalClass === selectedClass;

      const matchesDosageForm =
        selectedDosageForms.length === 0 ||
        selectedDosageForms.includes(
          med.dosageForm || med.code?.charAt(0)?.toUpperCase() || "?",
        );

      return (
        matchesFavorite && matchesSystem && matchesClass && matchesDosageForm
      );
    });
  }, [
    medications,
    deferredSearchQuery,
    selectedSystem,
    selectedClass,
    selectedDosageForms,
    onlyFavorites,
    favorites,
    kgResult,
  ]);

  const displayedMedications = useMemo(() => {
    return filteredMedications.slice(0, displayLimit);
  }, [filteredMedications, displayLimit]);

  const inFavorites = isFavoritesManagerOpen && !!authUser;
  const inSheet = !!selectedMed && mobileExpanded; // 手機的藥品詳情開著
  const barRef = useRef<HTMLDivElement>(null);
  anim.useTurn(barRef, inSheet && window.innerWidth < 768 ? 2 : inFavorites ? 1 : 0);

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
      >
        <Loader2 className="w-8 h-8 text-brand-accent animate-spin" />
      </div>
    );
  }

  // 圖譜查詢按鈕：實心、白字，比一般結果更顯眼
  const kgButtonClass =
    "w-full mb-3.5 px-4 py-3 rounded-2xl flex items-center gap-3 text-white shadow-lg shadow-brand-accent/20 bg-gradient-to-r from-brand-accent to-teal-500 hover:brightness-110";

  // 設定頁的玻璃材質（半透明 + 背後模糊由外層提供）
  const glass = theme === "dark" ? "bg-white/5 border-white/10" : "bg-white/60 border-slate-200";
  const glassHover = theme === "dark" ? "hover:bg-white/10" : "hover:bg-white/80";
  const muted = theme === "dark" ? "text-zinc-400" : "text-slate-600";
  const backButton = (label: string, onClick: () => void, className?: string | false) => (
    <button
      onClick={onClick}
      title="返回"
      aria-label={`返回${label}`}
      className={cn(
        "flex items-center gap-1 h-9 pl-1 pr-2.5 rounded-full text-[13px] font-medium whitespace-nowrap",
        theme === "dark" ? "text-zinc-200" : "text-slate-700",
        className,
      )}
    >
      <ChevronLeft className="w-4 h-4 shrink-0" />
      {label}
    </button>
  );
  const barIcon = cn(
    "relative w-8 h-8 flex items-center justify-center rounded-full",
    theme === "dark" ? "text-zinc-400 hover:bg-white/10 hover:text-white" : "text-slate-500 hover:bg-black/[0.04] hover:text-slate-800",
  );
  // 手機詳情（藥丸和詳情頁）在深色模式僅留極淡劑型微光，不搶內文
  const medTint = selectedMed && theme === "dark"
    ? { backgroundImage: `linear-gradient(160deg, rgba(${getDosageColor(selectedMed.code).gradientRgb},0.07) 0%, transparent 36%)` }
    : undefined;
  // 手機開系統分享選單，電腦直接複製；只給首頁網址，不帶目前的查詢
  const shareApp = async () => {
    const url = new URL("./", window.location.href).href;
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: "Rixvia 藥典", url }).catch(() => {}); // 使用者自己取消
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setToast({ message: "已複製網址", type: "success" });
    } catch {
      setToast({ message: `複製失敗，請手動複製：${url}`, type: "error" });
    }
  };
  return (
    <div className="h-dvh font-sans flex flex-col overflow-hidden relative [--bar:calc(3.5rem+env(safe-area-inset-top))]">
      {/* 設定：全頁，從右上設定鈕彈性展開，並支援頂部或捲頂下拉跟手關閉 */}
      <AnimatePresence>
        {isSettingsOpen && (
          <motion.div
            key="control-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="control-center-title"
            initial={anim.still() ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -14 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: anim.still()
                ? { duration: 0.14 }
                : { type: "spring", stiffness: 460, damping: 36, mass: 0.78, opacity: { duration: 0.18, ease: "easeOut" } },
            }}
            exit={
              anim.still()
                ? { opacity: 0, transition: { duration: 0.12 } }
                : { opacity: 0, scale: 0.92, y: -10, transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }
            }
            style={{ transformOrigin: "calc(100% - 24px) calc(24px + env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[110] flex flex-col"
          >
            <motion.div
              aria-hidden="true"
              style={{ opacity: settingsDragBackdrop }}
              className="fixed inset-0 bg-black pointer-events-none"
            />
            <motion.div
              style={{
                y: settingsDragY,
                scale: settingsDragScale,
                borderRadius: settingsDragRadius,
                transformOrigin: "50% 0%",
              }}
              onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                const target = e.target as Element | null;
                if (target?.closest('input[type="range"]')) return;
                const t = e.touches[0];
                settingsTouchRef.current = {
                  startX: t.clientX,
                  startY: t.clientY,
                  lastY: t.clientY,
                  lastTime: performance.now(),
                  vy: 0,
                  active: false,
                  locked: false,
                };
              }}
              onTouchMove={(e) => {
                if (e.touches.length !== 1) return;
                const st = settingsTouchRef.current;
                const t = e.touches[0];
                const dx = t.clientX - st.startX;
                const dy = t.clientY - st.startY;
                if (!st.locked) {
                  if (Math.hypot(dx, dy) < 8) return;
                  const target = e.target as Element | null;
                  const onHeader = !!target?.closest("[data-settings-header]");
                  const atTop = (settingsScrollRef.current?.scrollTop ?? 0) <= 1;
                  if (dy > 0 && Math.abs(dy) > Math.abs(dx) && (onHeader || atTop)) {
                    st.active = true;
                    st.startY = t.clientY;
                    st.lastY = t.clientY;
                    st.lastTime = performance.now();
                  }
                  st.locked = true;
                }
                if (!st.active) return;
                const now = performance.now();
                const dt = Math.max(1, now - st.lastTime);
                st.vy = (t.clientY - st.lastY) / dt;
                st.lastY = t.clientY;
                st.lastTime = now;
                settingsDragY.set(Math.max(0, t.clientY - st.startY));
              }}
              onTouchEnd={() => {
                const st = settingsTouchRef.current;
                if (!st.active) return;
                st.active = false;
                if (settingsDragY.get() > 88 || st.vy > 0.55) {
                  setIsSettingsOpen(false);
                } else {
                  animateMotion(settingsDragY, 0, { type: "spring", stiffness: 520, damping: 36 });
                }
              }}
              onTouchCancel={() => {
                const st = settingsTouchRef.current;
                if (!st.active) return;
                st.active = false;
                animateMotion(settingsDragY, 0, { type: "spring", stiffness: 520, damping: 36 });
              }}
              className={cn(
                "page-wash relative flex-1 flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
                theme === "dark" ? "text-white" : "text-slate-900",
              )}
            >
            <div data-settings-header className={cn("shrink-0 border-b", theme === "dark" ? "border-white/10" : "border-slate-200")}>
              <div className="max-w-md mx-auto px-4 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <BrandMark mascot={iconStyle === "mascot"} className="w-9 h-9 shrink-0" />
                  <div>
                    <h2 id="control-center-title" className="text-base font-bold leading-tight">設定</h2>
                    <p className={cn("text-[11px]", muted)}>Rixvia</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  aria-label="關閉設定"
                  className={cn("p-2 rounded-full", theme === "dark" ? "hover:bg-white/10 text-zinc-400" : "hover:bg-slate-200 text-slate-500")}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div ref={settingsScrollRef} className="flex-1 overflow-y-auto custom-scrollbar">
              <div className="max-w-md mx-auto px-4 py-5 space-y-6">
                {/* 帳號：直接一列，不包卡片 */}
                {authUser ? (
                  <div className="flex items-center gap-3 px-1">
                    {authUser.user_metadata?.avatar_url ? (
                      <img src={authUser.user_metadata.avatar_url} alt="" referrerPolicy="no-referrer" className="w-10 h-10 rounded-full shrink-0" />
                    ) : (
                      <User className="w-5 h-5 shrink-0 opacity-60" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold truncate">{authUser.user_metadata?.full_name || authUser.email}</p>
                      <p className={cn("flex items-center gap-1.5 text-[11px]", muted)}>
                        <span
                          className={cn(
                            "w-1.5 h-1.5 rounded-full shrink-0",
                            accountSync === "synced" && "bg-emerald-500",
                            accountSync === "syncing" && "bg-amber-500 animate-pulse",
                            accountSync === "error" && "bg-rose-500",
                            accountSync === "idle" && "bg-slate-400",
                          )}
                        />
                        {accountSync === "error" ? "同步失敗，請檢查網路" : accountSync === "syncing" ? "同步中…" : "已同步"}
                        {!isDeviceRemembered() && " · 閒置 30 分鐘自動登出"}
                      </p>
                    </div>
                    <button onClick={() => handleSignOut()} className="text-xs font-bold text-rose-500 hover:underline shrink-0">
                      登出
                    </button>
                  </div>
                ) : (
                  <LoginChoice onPick={handleGoogleSignIn} />
                )}

                {/* Rix 自己的功能：院內 GMR、收藏、藥品資料 */}
                <div className="grid grid-cols-2 gap-2.5">
                  <ControlTile
                    kind="pill"
                    icon={<Server size={18} />}
                    tone="teal"
                    label="院內 GMR"
                    sub={gmrNodeLabel || (gmrPin ? "已設 PIN" : "自動連線")}
                    onClick={() => setIsGmrSetupOpen(true)}
                  />
                  <ControlTile
                    kind="pill"
                    icon={<SharpStar className={cn("w-[18px] h-[18px]", favorites.length > 0 && "fill-current")} />}
                    tone="gold"
                    label="收藏"
                    sub={`${favorites.length} 項`}
                    onClick={() => { setIsFavoritesManagerOpen(true); setIsSettingsOpen(false); }}
                  />
                  <div className="col-span-2 grid">
                    <ControlTile
                      kind="pill"
                      icon={isSyncing ? <Loader2 size={18} className="animate-spin" /> : isDataFresh ? <Check size={18} /> : <Database size={18} />}
                      tone="lime"
                      label="藥品資料"
                      sub={importStatus || `${medications.length} 筆`}
                      title="同步藥品資料"
                      disabled={isSyncing}
                      onClick={handleSync}
                    />
                  </div>
                </div>

                {/* 四個 app 都相同 */}
                <SettingsCommon
                  dark={theme === "dark"}
                  onDark={(dark) => setTheme(dark ? "dark" : "light")}
                  mascot={iconStyle === "mascot"}
                  onMascot={(mascot) => chooseIconStyle(mascot ? "mascot" : "pro")}
                  onShare={shareApp}
                  installed={!!iconGuidePlatform}
                  onInstall={openInstall}
                  onTour={startTour}
                  onChangelog={() => setIsHelpOpen(true)}
                  onFeedback={() => setIsFeedbackOpen(true)}
                />

                {/* 關於 */}
                <div className={cn("pt-1 text-center text-[11px]", muted)}>
                  <p className="flex items-center justify-center gap-1.5">
                    <span className={cn("text-xs font-bold", theme === "dark" ? "text-white" : "text-slate-900")}><BrandName /> 藥典</span>
                    v{__APP_VERSION__}
                  </p>
                  <p className="mt-1">
                    僅供醫療專業人員參考 ·{" "}
                    <a href="https://mux1r.github.io/privacy.html#rixvia" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-brand-accent">
                      隱私權政策
                    </a>
                  </p>
                </div>
              </div>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <HomeIconGuide
        open={isIconGuideOpen}
        platform={isMovedGuide ? MOVED_PLATFORM : iconGuidePlatform}
        moved={isMovedGuide}
        hasDeferredPrompt={!!deferredPrompt}
        onInstall={() => { setIsIconGuideOpen(false); setIsInstallPickerOpen(true); }}
        iconStyle={iconStyle}
        iconSrc={appIconSrc}
        theme={theme}
        onClose={() => setIsIconGuideOpen(false)}
      />

      <AnimatePresence>
        {isTourOpen && <Tour steps={TOUR_STEPS} className={theme === "dark" ? "text-white" : "text-slate-900"} onClose={endTour} />}
      </AnimatePresence>
      <InstallPrompt
        appName="Rixvia"
        theme={theme}
        installed={installed}
        isIframe={isIframe}
        hasDeferredPrompt={!!deferredPrompt}
        onInstall={() => setIsInstallPickerOpen(true)}
        onPickIcon={() => setIsInstallPickerOpen(true)}
      />
      <AnimatePresence>
        {isInstallPickerOpen && (
          <InstallIconPicker
            appName="Rixvia"
            theme={theme}
            iconStyle={iconStyle}
            icons={{ pro: "./icon-192.png?v=3", mascot: "./mascot-192.png?v=3" }}
            hasDeferredPrompt={!!deferredPrompt}
            onInstall={handleInstallApp}
            onClose={() => setIsInstallPickerOpen(false)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isInstallGuideOpen && (
          <InstallGuideModal
            appName="Rixvia"
            theme={theme}
            onClose={() => setIsInstallGuideOpen(false)}
          />
        )}
      </AnimatePresence>

      <Feedback
        open={isFeedbackOpen}
        theme={theme}
        email={authUser?.email}
        onClose={() => setIsFeedbackOpen(false)}
        onSent={() => {
          setIsFeedbackOpen(false);
          setToast({ message: "已送出，謝謝你的回報", type: "success" });
        }}
      />

      {/* AI 對話紀錄左側懸浮透明圓角側欄（不佔滿全視窗，懸浮於畫面內） */}
      <AnimatePresence>
        {isAiMode && isAiHistoryOpen && (
          <>
            <motion.div
              key="ai-sidebar-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setIsAiHistoryOpen(false)}
              className="fixed inset-0 z-[90] bg-black/35"
            />
            <motion.aside
              key="ai-sidebar"
              initial={{ opacity: 0, x: -24, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -20, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
              className={cn(
                "fixed left-3 top-[calc(var(--bar)+0.6rem)] bottom-[calc(1.25rem+env(safe-area-inset-bottom))] max-h-[72dvh] z-[95] w-[272px] max-w-[calc(100vw-24px)] rounded-3xl glass-modal flex flex-col overflow-hidden shadow-2xl",
                theme === "dark" ? "text-zinc-100" : "text-slate-900",
              )}
            >
              <div className={cn("flex items-center justify-between px-4 py-3 border-b", theme === "dark" ? "border-white/[0.08]" : "border-slate-200/80")}>
                <span className="text-sm font-bold tracking-wide">對話紀錄</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={startNewAiSession}
                    aria-label="新對話"
                    title="開新對話"
                    className={cn("w-8 h-8 rounded-full inline-flex items-center justify-center", theme === "dark" ? "hover:bg-white/10 text-zinc-300" : "hover:bg-slate-900/5 text-slate-600")}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAiHistoryOpen(false)}
                    aria-label="關閉側欄"
                    className={cn("w-8 h-8 rounded-full inline-flex items-center justify-center", theme === "dark" ? "hover:bg-white/10 text-zinc-400" : "hover:bg-slate-900/5 text-slate-500")}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-1 custom-scrollbar">
                {aiSessions.length === 0 ? (
                  <p className={cn("text-xs py-10 text-center", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>
                    目前還沒有對話紀錄
                  </p>
                ) : (
                  aiSessions.map((s) => {
                    const isCur = activeSessionId === s.id;
                    return (
                      <div
                        key={s.id}
                        onClick={() => openAiSession(s)}
                        className={cn(
                          "flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-colors text-xs",
                          isCur
                            ? theme === "dark"
                              ? "bg-white/[0.10] text-white font-semibold"
                              : "bg-slate-900/[0.08] text-slate-900 font-semibold"
                            : theme === "dark"
                              ? "hover:bg-white/[0.05] text-zinc-300"
                              : "hover:bg-slate-900/[0.04] text-slate-700",
                        )}
                      >
                        <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-55" />
                        <span className="flex-1 truncate">{s.title}</span>
                        <span className={cn("font-mono text-[10px] shrink-0", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>
                          {new Date(s.updatedAt).toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" })}
                        </span>
                        <button
                          type="button"
                          aria-label="刪除對話"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteAiSession(s.id);
                          }}
                          className="p-1 rounded-full opacity-45 hover:opacity-100 hover:bg-white/10"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {aiSessions.length > 0 && (
                <div className={cn("px-4 pt-3 border-t", theme === "dark" ? "border-white/[0.08]" : "border-slate-200/80")}>
                  <button
                    type="button"
                    onClick={() => {
                      setAiSessions([]);
                      saveAiSessions([]);
                      startNewAiSession();
                    }}
                    className="w-full py-2 rounded-xl text-xs font-semibold text-rose-400/80 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    清除全部紀錄
                  </button>
                </div>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* AI 建議模式：背景換成紫橘，切換時淡入淡出 */}
      <div
        aria-hidden="true"
        className={cn("page-wash page-ai absolute inset-0 pointer-events-none z-0 transition-opacity duration-200", isAiMode ? "opacity-100" : "opacity-0")}
      />

      {/* 懸浮的 top bar：標誌＋全名、功能下拉、AI 建議按鈕，最右邊設定，與 Pheluna、Vitas 同一套 */}
      <header
        className="glass-bar h-12 mx-2 md:mx-4 mt-[calc(0.5rem+env(safe-area-inset-top))] px-2 rounded-full flex items-center justify-between shrink-0 z-[70]"
      >
        {/* 收藏頁、手機的藥品詳情：名稱讓位給返回，寫的是會回到哪裡 */}
        <div ref={barRef} className="flex items-center shrink-0">
          {inSheet && backButton(inFavorites ? "我的收藏" : isAiMode ? "AI 建議" : "藥品查詢", closeDetail, "md:hidden")}
          {inFavorites && backButton("藥品查詢", closeFavoritesPage, inSheet && "max-md:hidden")}
          {!inFavorites && (
            <div className={cn("flex items-center shrink-0", inSheet && "max-md:hidden")}>
              <span className={cn("flex items-center gap-1.5 pl-1.5 text-sm font-semibold", theme === "dark" ? "text-white" : "text-slate-900")}>
                <BrandMark mascot={iconStyle === "mascot"} className="w-7 h-7 -m-0.5 shrink-0 max-[350px]:hidden" />
                <BrandName />
              </span>
              {/* 動態島融合膠囊：模式切換 ↔ 立即更新（同一顆容器彈性變形、微彈動＋掃光） */}
              <div className="relative ml-2.5" onKeyDown={(e) => { if (e.key === "Escape") setIsModeMenuOpen(false); }}>
                <motion.div
                  layout
                  animate={
                    pendingUpdate
                      ? { scale: [1, 1.07, 0.97, 1] }
                      : { scale: 1 }
                  }
                  transition={{
                    layout: { type: "spring", stiffness: 520, damping: 28, mass: 0.72 },
                    scale: { duration: 0.46, ease: [0.22, 1.28, 0.36, 1] },
                  }}
                  role={pendingUpdate ? "status" : undefined}
                  aria-live={pendingUpdate ? "polite" : undefined}
                  className={cn(
                    "relative overflow-hidden h-8 rounded-full inline-flex items-center whitespace-nowrap",
                    pendingUpdate
                      ? theme === "dark"
                        ? "bg-emerald-400/15 border border-emerald-400/40 backdrop-blur-md text-emerald-50 pl-2.5 pr-1 gap-1.5 shadow-[0_4px_18px_-4px_rgba(52,211,153,0.28)]"
                        : "bg-emerald-500/15 border border-emerald-600/35 backdrop-blur-md text-emerald-950 pl-2.5 pr-1 gap-1.5 shadow-[0_4px_16px_-4px_rgba(16,185,129,0.2)]"
                      : cn("bar-btn", theme === "dark" ? "text-zinc-200" : "text-slate-700"),
                  )}
                >
                  {pendingUpdate && <span className="island-sheen" aria-hidden="true" />}
                  {pendingUpdate ? (
                    <>
                      <motion.button
                        layout="position"
                        type="button"
                        disabled={isApplyingUpdate}
                        initial={{ opacity: 0, filter: "blur(4px)" }}
                        animate={{ opacity: 1, filter: "blur(0px)" }}
                        transition={{ duration: 0.22 }}
                        onClick={async () => {
                          if (isApplyingUpdate) return;
                          setIsApplyingUpdate(true);
                          await pendingUpdate.apply();
                        }}
                        className="relative z-10 inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wide disabled:opacity-75 cursor-pointer"
                      >
                        {isApplyingUpdate ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-300 shrink-0" />
                        ) : (
                          <span className="island-radar-dot" aria-hidden="true" />
                        )}
                        <span>{isApplyingUpdate ? "更新中…" : "立即更新"}</span>
                      </motion.button>
                      {!isApplyingUpdate && (
                        <motion.button
                          layout="position"
                          type="button"
                          initial={{ opacity: 0, scale: 0.5 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ type: "spring", stiffness: 500, damping: 24, delay: 0.08 }}
                          onClick={() => pendingUpdate.dismiss()}
                          aria-label="稍後更新"
                          title="稍後更新（變回功能選單）"
                          className="relative z-10 w-6 h-6 rounded-full inline-flex items-center justify-center hover:bg-white/15 opacity-75 hover:opacity-100 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </motion.button>
                      )}
                    </>
                  ) : (
                    <motion.button
                      layout="position"
                      type="button"
                      onClick={() => setIsModeMenuOpen((v) => !v)}
                      title="切換功能"
                      aria-haspopup="menu"
                      aria-expanded={isModeMenuOpen}
                      className="flex items-center gap-1.5 pl-3 pr-2 h-full text-[13px] font-medium whitespace-nowrap"
                    >
                      <motion.span
                        key={`label-${appMode}`}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18 }}
                      >
                        {appMode === "surgery"
                          ? "健保手術代碼"
                          : appMode === "orders"
                            ? "醫囑代碼"
                            : appMode === "selfpay"
                              ? "自費材料"
                              : "藥品查詢"}
                      </motion.span>
                      <ChevronDown className={cn("w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-200", isModeMenuOpen && "rotate-180")} />
                    </motion.button>
                  )}
                </motion.div>
                <AnimatePresence>
                  {isModeMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsModeMenuOpen(false)} />
                      <motion.div {...anim.menu}
                        role="menu"
                        className="absolute top-full left-0 mt-3 p-1.5 min-w-[200px] max-h-[70vh] overflow-y-auto no-scrollbar glass rounded-[22px] z-50"
                      >
                        <button
                          role="menuitem"
                          aria-current={appMode === "meds" ? "page" : undefined}
                          onClick={() => {
                            setIsModeMenuOpen(false);
                            setAppMode("meds");
                            setIsAiMode(false);
                          }}
                          className={cn("w-full flex items-center gap-2.5 px-2.5 h-[38px] rounded-full text-[13px] text-left font-medium", theme === "dark" ? "text-white hover:bg-white/5" : "text-slate-900 hover:bg-black/[0.04]")}
                        >
                          <Pill className="w-4 h-4 shrink-0 text-[#0D9488]" />
                          <span className="flex-1">藥品查詢</span>
                          {appMode === "meds" && <Check className="w-3.5 h-3.5 shrink-0 text-[#0D9488]" />}
                        </button>
                        <button
                          role="menuitem"
                          aria-current={appMode === "orders" ? "page" : undefined}
                          onClick={() => {
                            setIsModeMenuOpen(false);
                            setAppMode("orders");
                            setIsAiMode(false);
                            setSelectedMed(null);
                          }}
                          className={cn("w-full flex items-center gap-2.5 px-2.5 h-[38px] rounded-full text-[13px] text-left font-medium", theme === "dark" ? "text-white hover:bg-white/5" : "text-slate-900 hover:bg-black/[0.04]")}
                        >
                          <ClipboardList className={cn("w-4 h-4 shrink-0", theme === "dark" ? "text-[#6ea3cc]" : "text-[#3b78a8]")} />
                          <span className="flex-1">醫囑代碼</span>
                          {appMode === "orders" && <Check className={cn("w-3.5 h-3.5 shrink-0", theme === "dark" ? "text-[#6ea3cc]" : "text-[#3b78a8]")} />}
                        </button>
                        <button
                          role="menuitem"
                          aria-current={appMode === "surgery" ? "page" : undefined}
                          onClick={() => {
                            setIsModeMenuOpen(false);
                            setAppMode("surgery");
                            setIsAiMode(false);
                            setSelectedMed(null);
                          }}
                          className={cn("w-full flex items-center gap-2.5 px-2.5 h-[38px] rounded-full text-[13px] text-left font-medium", theme === "dark" ? "text-white hover:bg-white/5" : "text-slate-900 hover:bg-black/[0.04]")}
                        >
                          <Scissors className={cn("w-4 h-4 shrink-0", theme === "dark" ? "text-[#d47b8c]" : "text-[#b34a60]")} />
                          <span className="flex-1">健保手術代碼</span>
                          {appMode === "surgery" && <Check className={cn("w-3.5 h-3.5 shrink-0", theme === "dark" ? "text-[#d47b8c]" : "text-[#b34a60]")} />}
                        </button>
                        <button
                          role="menuitem"
                          aria-current={appMode === "selfpay" ? "page" : undefined}
                          onClick={() => {
                            setIsModeMenuOpen(false);
                            setAppMode("selfpay");
                            setIsAiMode(false);
                            setSelectedMed(null);
                          }}
                          className={cn("w-full flex items-center gap-2.5 px-2.5 h-[38px] rounded-full text-[13px] text-left font-medium", theme === "dark" ? "text-white hover:bg-white/5" : "text-slate-900 hover:bg-black/[0.04]")}
                        >
                          <Package className={cn("w-4 h-4 shrink-0", theme === "dark" ? "text-[#d4ad6a]" : "text-[#a6782e]")} />
                          <span className="flex-1">自費材料</span>
                          {appMode === "selfpay" && <Check className={cn("w-3.5 h-3.5 shrink-0", theme === "dark" ? "text-[#d4ad6a]" : "text-[#a6782e]")} />}
                        </button>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 ml-auto">
          {importStatus && (
            <div className="hidden lg:flex items-center gap-2 text-[9px] text-brand-accent font-bold bg-brand-accent/5 px-3 py-1.5 rounded-full border border-brand-accent/20 animate-pulse">
              <CheckCircle2 className="w-3 h-3" /> {importStatus}
            </div>
          )}
          {/* AI 泡泡按鈕：點擊彈出光環泡泡並展開獨立 AI 對話空間（每次進入自動開新對話，歷史可從左上紀錄切換） */}
          {!inFavorites && appMode === "meds" && (
            <motion.button
              whileTap={{ scale: 0.9 }}
              aria-pressed={isAiMode}
              aria-label="AI 建議"
              data-tour="ai"
              onClick={() => {
                if (!isAiMode) {
                  setAiBubblePulse((n) => n + 1);
                  startNewAiSession();
                  setIsAiMode(true);
                } else {
                  setIsAiHistoryOpen(false);
                  setIsAiMode(false);
                }
              }}
              className={cn(
                "ai-btn flex items-center gap-1 h-8 px-2.5 mr-0.5 rounded-full text-xs font-bold tracking-wide",
                inSheet && "max-md:hidden",
                theme === "dark" ? "text-violet-200" : "text-violet-700",
              )}
            >
              {aiBubblePulse > 0 && <span key={aiBubblePulse} className="ai-bubble-ring" aria-hidden="true" />}
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>AI</span>
            </motion.button>
          )}
          <button data-tour="settings" onClick={() => setIsSettingsOpen(true)} title="設定" aria-label={authUser ? "設定" : "設定（尚未登入）"} className={barIcon}>
            <Settings className="w-4 h-4" />
            {/* 沒登入：閃爍的點，提醒可以登入 */}
            {!authUser && (
              <span className="absolute top-0.5 right-0.5 flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 animate-ping motion-reduce:animate-none" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
              </span>
            )}
          </button>
        </div>
      </header>

      <div aria-hidden="true" className="page-fade absolute inset-x-0 top-0 h-[calc(0.5rem+env(safe-area-inset-top))] z-30" />
      {/* 往上墊到 top bar 後面，清單才會從玻璃底下捲過 */}
      <div className="flex flex-1 overflow-hidden relative -mt-[var(--bar)]">
        {appMode === "orders" && !inFavorites ? (
          <div className="flex-1 flex flex-col overflow-hidden relative">
            <OrderView theme={theme} onCopyCode={(code) => handleCopyCode(code)} />
          </div>
        ) : appMode === "surgery" && !inFavorites ? (
          <div className="flex-1 flex flex-col overflow-hidden relative">
            <SurgeryView theme={theme} onCopyCode={(code) => handleCopyCode(code)} />
          </div>
        ) : appMode === "selfpay" && !inFavorites ? (
          <div className="flex-1 flex flex-col overflow-hidden relative">
            <SelfPayView theme={theme} onCopyCode={(code) => handleCopyCode(code)} />
          </div>
        ) : (
        <>
        {/* Main Area */}
        <main className="flex-1 flex flex-col bg-transparent overflow-hidden relative">
          {/* 收藏頁：蓋在主畫面區上，右側詳情欄照常顯示；點藥或返回都不會離開 */}
          <AnimatePresence>
            {inFavorites && (
              <FavoritesPage
                theme={theme}
                meds={favorites.map((id) => medications.find((m) => m.id === id)).filter((m): m is Medication => !!m)}
                folders={favoriteFolders}
                selectedId={selectedMed?.id}
                onOpen={(med) => { setSelectedMed(med); setMobileExpanded(true); }}
                onRemove={toggleFavorite}
                onChangeFolders={setFavoriteFolders}
                codeStyle={getDosageColor}
              />
            )}
          </AnimatePresence>
                {/* 藥品搜尋列（AI 模式改為下方聊天輸入列，故此處僅於藥品查詢顯示） */}
                {!isAiMode && (
                <div className="absolute top-[var(--bar)] inset-x-0 z-40 px-2 md:px-4 pt-2 pointer-events-none">
                  <div className="flex items-center gap-3 pointer-events-auto">
                    {/* Global Search */}
                    <form data-tour="search"
                      id="main-search-form"
                      onSubmit={(e) => {
                        if (isAiMode) return handleAiSearch(e);
                        e.preventDefault();
                        const input = e.currentTarget.querySelector("input");
                        if (input) input.blur();
                      }}
                      className="relative flex-1 group dropdown-container rounded-full border border-brand-accent/40 focus-within:border-brand-accent transition-colors field [--field:var(--glass-pop)] backdrop-blur-md"
                    >
                      {isAiMode ? (
                        <Sparkles className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 z-10 text-purple-400" />
                      ) : (
                      <Search
                        className={cn(
                          "absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 z-10",
                          theme === "dark"
                            ? "text-zinc-500 group-focus-within:text-brand-accent"
                            : "text-slate-400 group-focus-within:text-brand-accent",
                        )}
                      />
                      )}
                      <input
                        ref={searchInputRef}
                        type="text"
                        enterKeyHint={isAiMode ? "send" : "search"}
                        placeholder={isAiMode ? "例如：58 歲女性，飯後血糖高" : "搜尋藥名、成分、代碼或症狀"}
                        data-autosave="live"
                        value={isAiMode ? aiQuery : searchQuery}
                        onChange={(e) => {
                          if (isAiMode) setAiQuery(e.target.value);
                          else setSearchQuery(e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !isAiMode) {
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className={cn(
                          "relative w-full rounded-full pl-11 py-3 text-sm focus:outline-none focus:ring-0 font-medium",
                          isSpeechLabEnabled()
                            ? ((isAiMode ? aiQuery : searchQuery) ? "pr-28 md:pr-20" : "pr-12 md:pr-12")
                            : ((isAiMode ? aiQuery : searchQuery) ? "pr-20 md:pr-12" : "pr-4 md:pr-4"),
                          theme === "dark"
                            ? "text-white placeholder:text-zinc-500"
                            : "text-slate-800 placeholder:text-slate-400",
                        )}
                      />

                      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {(isAiMode ? aiQuery : searchQuery) && (
                          <button
                            type="button"
                            aria-label="清除"
                            onClick={() => (isAiMode ? setAiQuery("") : setSearchQuery(""))}
                            className="p-1.5 text-zinc-500 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                        <VoiceMicButton
                          dark={theme === "dark"}
                          onTranscript={(text) => {
                            if (isAiMode) {
                              setAiQuery((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
                            } else {
                              setSearchQuery(text);
                            }
                            searchInputRef.current?.focus();
                          }}
                        />
                        {searchQuery && !isAiMode && (
                          <button
                            type="submit"
                            className="md:hidden p-1.5 text-brand-accent hover:text-brand-secondary-accent"
                          >
                            <ArrowRight className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                    </form>

                    {/* Compact Filter Toggle */}
                    {/* 右邊的位置固定：藥品查詢是「篩選」，AI 建議換成同大小的「送出」 */}
                    {!isAiMode ? (
                    <div className="relative filter-popover-container">
                      <button
                        aria-label="篩選"
                        title="篩選"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowFilters(!showFilters);
                        }}
                        className={cn(
                          "relative h-[46px] w-[46px] rounded-full border flex items-center justify-center backdrop-blur-md",
                          showFilters ||
                            selectedSystem !== "全部系統" ||
                            selectedClass !== "全部藥理" ||
                            selectedDosageForms.length > 0
                            ? "bg-brand-accent/20 border-brand-accent/40 text-brand-accent"
                            : cn(
                                "bg-[var(--glass-pop)] border-[var(--glass-line)]",
                                theme === "dark" ? "text-brand-muted hover:text-white" : "text-slate-500 hover:text-slate-700",
                              ),
                        )}
                      >
                        <Filter className="w-4 h-4" />
                        {(selectedSystem !== "全部系統" ||
                          selectedClass !== "全部藥理" ||
                          selectedDosageForms.length > 0 ||
                          onlyFavorites) && (
                          <span
                            className={cn(
                              "w-2 h-2 rounded-full bg-brand-accent absolute -top-1 -right-1 shadow-lg border",
                              theme === "dark"
                                ? "shadow-brand-accent/50 border-brand-bg"
                                : "shadow-brand-accent/30 border-white",
                            )}
                          />
                        )}
                      </button>

                      <AnimatePresence>
                        {showFilters && (
                          <motion.div {...anim.menu}
                            key="filter-popover"
                            className={cn(
                              "absolute top-full right-0 mt-3 w-[22rem] max-w-[calc(100vw-2rem)] glass-modal rounded-2xl z-[100] p-4 flex flex-col gap-4",
                            )}
                          >
                            <div className="flex items-center justify-between px-1">
                              <span className="text-xs font-bold text-brand-accent tracking-[0.2em]">
                                分類篩選
                              </span>
                              <button
                                onClick={() => setShowFilters(false)}
                                className={cn(
                                  "",
                                  theme === "dark"
                                    ? "text-zinc-500 hover:text-white"
                                    : "text-slate-400 hover:text-slate-600",
                                )}
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="space-y-4">
                              <div className="space-y-3">
                                {/* Compact Favorites Toggle */}
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={onlyFavorites}
                                  onClick={() => setOnlyFavorites(!onlyFavorites)}
                                  className="w-full flex items-center gap-2 p-2 pl-3 rounded-lg border border-[var(--glass-line)] bg-[var(--glass-in)]"
                                >
                                  <SharpStar className={cn("w-3 h-3", onlyFavorites ? "fill-amber-500 text-amber-500" : theme === "dark" ? "text-zinc-600" : "text-slate-300")} />
                                  <span className={cn("flex-1 text-left text-xs font-bold", theme === "dark" ? "text-zinc-300" : "text-slate-700")}>
                                    僅顯示收藏
                                  </span>
                                  <span className="switch" />
                                </button>

                                {/* System & Class combined in a grid */}
                                <div className="grid grid-cols-2 gap-2">
                                  {/* Anatomical System Filter */}
                                  <div className="space-y-1 overflow-visible dropdown-container">
                                    <label
                                      className={cn(
                                        "text-[11px] font-bold pl-1",
                                        theme === "dark"
                                          ? "text-zinc-500"
                                          : "text-slate-400",
                                      )}
                                    >
                                      ① 系統
                                    </label>
                                    <div
                                      className="relative"
                                      onBlur={(e) => {
                                        if (
                                          !e.currentTarget.contains(
                                            e.relatedTarget as Node,
                                          )
                                        ) {
                                          setIsSystemOpen(false);
                                        }
                                      }}
                                    >
                                      <button
                                        aria-expanded={isSystemOpen}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setIsSystemOpen(!isSystemOpen);
                                          setIsClassOpen(false);
                                        }}
                                        className={cn(
                                          "w-full border rounded-lg pl-3 pr-2 py-2.5 text-xs flex items-center justify-between cursor-pointer focus:border-brand-accent/40 shadow-sm group disabled:cursor-not-allowed disabled:opacity-50",
                                          theme === "dark"
                                            ? "bg-white/5 border-white/10 text-zinc-200"
                                            : "bg-slate-50 border-slate-200 text-slate-700",
                                        )}
                                      >
                                        <span className="truncate font-medium">
                                          {selectedSystem === "全部系統"
                                            ? "全部系統"
                                            : selectedSystem}
                                        </span>
                                        <ChevronDown className="w-3 h-3 text-brand-muted shrink-0" />
                                      </button>

                                      <AnimatePresence>
                                        {isSystemOpen && (
                                          <motion.div {...anim.menu}
                                            key="system-dropdown"
                                            className="absolute top-full left-0 right-0 mt-1 glass [--tone:var(--glass-nested)] rounded-xl z-[110] max-h-60 overflow-y-auto p-1"
                                          >
                                            {anatomicalSystems.map((s) => (
                                              <button
                                                key={s}
                                                onClick={() => {
                                                  setSelectedSystem(s);
                                                  setSelectedClass("全部藥理");
                                                  setIsSystemOpen(false);
                                                  // 引導下一步：選好系統就直接展開藥理
                                                  setIsClassOpen(s !== "全部系統");
                                                }}
                                                className={cn(
                                                  "w-full text-left px-2.5 py-2 rounded-md text-xs flex items-center justify-between",
                                                  selectedSystem === s
                                                    ? "bg-brand-accent/20 text-brand-accent font-bold"
                                                    : theme === "dark"
                                                      ? "text-zinc-400 hover:bg-white/5 hover:text-white"
                                                      : "text-slate-600 hover:bg-slate-50 hover:text-brand-accent",
                                                )}
                                              >
                                                {s}
                                              </button>
                                            ))}
                                          </motion.div>
                                        )}
                                      </AnimatePresence>
                                    </div>
                                  </div>

                                  {/* Pharmacological Class Filter */}
                                  <div className="space-y-1 overflow-visible dropdown-container">
                                    <label
                                      className={cn(
                                        "text-[11px] font-bold pl-1",
                                        theme === "dark"
                                          ? "text-zinc-500"
                                          : "text-slate-400",
                                      )}
                                    >
                                      ② 藥理
                                    </label>
                                    <div
                                      className="relative"
                                      onBlur={(e) => {
                                        if (
                                          !e.currentTarget.contains(
                                            e.relatedTarget as Node,
                                          )
                                        ) {
                                          setIsClassOpen(false);
                                        }
                                      }}
                                    >
                                      <button
                                        // 刻意要求先選系統：藥理清單上百項，沒縮小範圍很難找
                                        disabled={selectedSystem === "全部系統"}
                                        aria-expanded={isClassOpen}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setIsClassOpen(!isClassOpen);
                                          setIsSystemOpen(false);
                                        }}
                                        className={cn(
                                          "w-full border rounded-lg pl-3 pr-2 py-2.5 text-xs flex items-center justify-between cursor-pointer focus:border-brand-accent/40 shadow-sm group disabled:cursor-not-allowed disabled:opacity-50",
                                          theme === "dark"
                                            ? "bg-white/5 border-white/10 text-zinc-200"
                                            : "bg-slate-50 border-slate-200 text-slate-700",
                                        )}
                                      >
                                        <span className="truncate font-medium">
                                          {selectedSystem === "全部系統"
                                            ? "先選系統"
                                            : selectedClass}
                                        </span>
                                        <ChevronDown className="w-3 h-3 text-brand-muted shrink-0" />
                                      </button>

                                      <AnimatePresence>
                                        {isClassOpen && (
                                          <motion.div {...anim.menu}
                                            key="class-dropdown"
                                            className="absolute top-full left-0 right-0 mt-1 glass [--tone:var(--glass-nested)] rounded-xl z-[110] max-h-60 overflow-y-auto p-1"
                                          >
                                            {pharmacologicalClasses.map((c) => (
                                              <button
                                                key={c}
                                                onClick={() => {
                                                  setSelectedClass(c);
                                                  setIsClassOpen(false);
                                                }}
                                                className={cn(
                                                  "w-full text-left px-2.5 py-2 rounded-md text-xs flex items-center justify-between",
                                                  selectedClass === c
                                                    ? "bg-brand-accent/20 text-brand-accent font-bold"
                                                    : theme === "dark"
                                                      ? "text-zinc-400 hover:bg-white/5 hover:text-white"
                                                      : "text-slate-600 hover:bg-slate-50 hover:text-brand-accent",
                                                )}
                                              >
                                                {c}
                                              </button>
                                            ))}
                                          </motion.div>
                                        )}
                                      </AnimatePresence>
                                    </div>
                                  </div>
                                </div>

                                {/* Dosage Form Filter - Multi-select Tags */}
                                <div className="space-y-2 overflow-visible">
                                  <div className="flex items-center justify-between px-1">
                                    <label
                                      className={cn(
                                        "text-[11px] font-bold",
                                        theme === "dark"
                                          ? "text-zinc-500"
                                          : "text-slate-400",
                                      )}
                                    >
                                      劑型（可多選）
                                    </label>
                                    {selectedDosageForms.length > 0 && (
                                      <button
                                        onClick={() =>
                                          setSelectedDosageForms([])
                                        }
                                        className="text-[11px] text-brand-accent font-bold hover:underline"
                                      >
                                        重設
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-1.5 p-0.5 max-h-48 overflow-y-auto custom-scrollbar">
                                    {dosageForms
                                      .filter((f) => f !== "全部劑型")
                                      .map((f) => {
                                        const isSelected =
                                          selectedDosageForms.includes(f);
                                        const dosageStyle = getDosageColor(f);
                                        return (
                                          <button
                                            key={f}
                                            onClick={() => {
                                              setSelectedDosageForms((prev) =>
                                                prev.includes(f)
                                                  ? prev.filter(
                                                      (item) => item !== f,
                                                    )
                                                  : [...prev, f],
                                              );
                                            }}
                                            className={cn(
                                              "px-2.5 py-1.5 rounded-md text-[11px] font-bold border flex items-center gap-1.5",
                                              isSelected
                                                ? cn(
                                                    dosageStyle.bg,
                                                    dosageStyle.text,
                                                    "border-transparent",
                                                  )
                                                : theme === "dark"
                                                  ? "bg-white/5 border-white/5 text-zinc-500 hover:text-zinc-300 hover:bg-white/10"
                                                  : "bg-slate-100/50 border-slate-100 text-slate-400 hover:text-slate-600 hover:bg-slate-100",
                                            )}
                                          >
                                            <span
                                              className={cn(
                                                "w-1.5 h-1.5 rounded-full",
                                                isSelected
                                                  ? dosageStyle.glow
                                                  : "bg-zinc-700",
                                              )}
                                            />
                                            {getDosageName(f)}
                                          </button>
                                        );
                                      })}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-white/5">
                              <button
                                onClick={() => {
                                  setSelectedSystem("全部系統");
                                  setSelectedClass("全部藥理");
                                  setSelectedDosageForms([]);
                                  setShowFilters(false);
                                }}
                                className="w-full py-2 text-[10px] text-zinc-500 hover:text-brand-accent font-bold uppercase tracking-[0.2em]"
                              >
                                重設篩選條件
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    ) : (
                      <button
                        type="submit"
                        form="main-search-form"
                        disabled={isAiLoading || !aiQuery.trim()}
                        aria-label="送出"
                        className="btn-main h-[46px] w-[46px] shrink-0 rounded-full grid place-items-center disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {isAiLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
                      </button>
                    )}
                  </div>
                </div>
                )}
              {/* 查藥畫面一直都在；AI 建議打開時完全淡出，避免背後字透出干擾透明對話空間 */}
              <div inert={isAiMode} className={cn("flex-1 flex flex-col overflow-hidden transition-opacity duration-200", isAiMode && "opacity-0 pointer-events-none")}>

                <div
                  ref={scrollContainerRef}
                  className={cn(
                    "flex-1 pt-[calc(68px+var(--bar))] px-2 md:px-4 overflow-y-auto custom-scrollbar",
                    selectedMed ? "pb-[40vh] md:pb-5" : "pb-5",
                  )}
                  onScroll={(e) => {
                    const target = e.currentTarget;
                    if (
                      target.scrollHeight -
                        target.scrollTop -
                        target.clientHeight <
                      200
                    ) {
                      if (displayLimit < filteredMedications.length) {
                        setDisplayLimit((prev) => prev + 100);
                      }
                    }
                  }}
                >
                  {/* 症狀查詢按鈕（由使用者點選開啟，只走知識圖譜；無論有無一般搜尋結果皆固定在頂部） */}
                  {isQueryValidForAi && !isAiSymptomRequested && (
                    <motion.div {...anim.menu} className="mb-3.5">
                      <AiSearchButton
                        query={searchQuery.trim()}
                        dark={theme === "dark"}
                        highlight={isSymptomLike}
                        onClick={() => setIsAiSymptomRequested(true)}
                      />
                    </motion.div>
                  )}

                  {isAiSymptomRequested && (isKgSearching || kgResult || kgError) && (
                    <div
                      className={cn(
                        "mb-3.5 px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center gap-2 text-xs",
                        theme === "dark"
                          ? "bg-brand-accent/[0.03] border-brand-accent/20 text-zinc-300"
                          : "bg-brand-accent/[0.015] border-brand-accent/15 text-slate-700",
                      )}
                    >
                      <span className="shrink-0 font-bold text-brand-accent">AI 找到的相關概念：</span>
                      {isKgSearching ? (
                        <span className="text-[11px] text-brand-accent/70 animate-pulse font-medium">搜尋中...</span>
                      ) : kgError ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-red-400 font-medium">{kgError}</span>
                          <button
                            onClick={() => { setIsAiSymptomRequested(false); setTimeout(() => setIsAiSymptomRequested(true), 0); }}
                            className="text-[10px] font-bold text-brand-accent underline underline-offset-2"
                          >重試</button>
                        </div>
                      ) : kgResult && kgResult.concepts.length > 0 ? (
                        kgResult.concepts.slice(0, 10).map((c) => (
                          <span
                            key={c.label}
                            title={c.via ? `經上下位關聯自「${c.via}」` : undefined}
                            className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-brand-accent/10 text-brand-accent border border-brand-accent/25"
                          >
                            {c.label}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-zinc-400 font-medium">院內藥品適應症中未找到相關概念</span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col md:flex-row md:items-end justify-end gap-3 mb-2 md:mb-2.5">
                    {(searchQuery ||
                      selectedSystem !== "全部系統" ||
                      selectedClass !== "全部藥理" ||
                      selectedDosageForms.length > 0) && (
                      <button
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedSystem("全部系統");
                          setSelectedClass("全部藥理");
                          setSelectedDosageForms([]);
                        }}
                        className="flex items-center gap-2 text-[10px] font-black text-brand-muted hover:text-brand-accent uppercase tracking-[0.2em] self-start px-3 py-1.5 rounded-lg hover:bg-brand-accent/5"
                      >
                        重設所有篩選 <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {displayedMedications.length > 0 ? (
                    <div
                      className={cn(
                        "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 max-sm:divide-y sm:gap-2",
                        theme === "dark" ? "max-sm:divide-white/[0.06]" : "max-sm:divide-slate-900/[0.07]",
                      )}
                    >
                      {displayedMedications.map((med) => {
                        const dosageStyle = getDosageColor(med.code);
                        return (
                          <div
                            key={med.id}
                            onClick={() => {
                              if (isLongPressRef.current) {
                                isLongPressRef.current = false;
                                return;
                              }
                              setSelectedMed(med); setMobileExpanded(true);
                            }}
                            onMouseDown={() => startLongPress(med.code)}
                            onMouseUp={cancelLongPress}
                            onMouseLeave={cancelLongPress}
                            onTouchStart={() => startLongPress(med.code)}
                            onTouchEnd={cancelLongPress}
                            onTouchMove={cancelLongPress}
                            className={cn(
                              "medication-card tap group py-2.5 px-2 sm:px-3 sm:rounded-xl sm:border flex flex-col gap-0.5 relative select-none transition-colors cursor-pointer",
                              theme === "dark"
                                ? "sm:border-white/[0.07] hover:bg-white/[0.035] active:bg-white/[0.05]"
                                : "sm:border-slate-900/[0.08] hover:bg-slate-900/[0.03] active:bg-slate-900/[0.05]",
                              isMedicationInactive(med) && "opacity-55",
                            )}
                            title="點擊開啟藥物詳情，長按亦可直接複製代碼"
                          >
                            {/* 第一行：等寬代碼（無框微色）+ 藥品主名 + 收藏星 */}
                            <div className="flex items-center gap-2 min-w-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyCode(med.code);
                                }}
                                className={cn(
                                  "copy font-mono text-[11px] font-bold tracking-wider uppercase shrink-0 rounded px-1 -ml-1 py-0.5 transition-colors cursor-pointer selection:bg-transparent",
                                  theme === "dark" ? "hover:bg-white/[0.08]" : "hover:bg-slate-900/[0.06]",
                                  dosageStyle.text,
                                )}
                                title="點擊直接複製藥物代碼"
                              >
                                {med.code}
                              </button>
                              <h3
                                className={cn(
                                  "text-[14px] font-semibold transition-colors truncate flex-1 leading-snug",
                                  theme === "dark"
                                    ? "text-zinc-100 group-hover:text-white"
                                    : "text-slate-900",
                                )}
                              >
                                {med.component}
                              </h3>
                              <MedStatusBadge med={med} theme={theme} compact />
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavorite(med.id);
                                }}
                                aria-label={isFavorite(med.id) ? `把 ${med.code} 移出收藏` : `把 ${med.code} 加入收藏`}
                                title={isFavorite(med.id) ? "移出收藏" : "加入收藏"}
                                className="p-1.5 -mr-1.5 rounded-lg group/fav cursor-pointer shrink-0"
                              >
                                <SharpStar
                                  className={cn(
                                    "w-4 h-4 transition-colors",
                                    isFavorite(med.id)
                                      ? "fill-amber-400 text-amber-400"
                                      : theme === "dark"
                                        ? "text-zinc-600 group-hover/fav:text-amber-400"
                                        : "text-slate-300 group-hover/fav:text-amber-500",
                                  )}
                                />
                              </button>
                            </div>

                            {/* 第二行：學名／中文名 + 藥理分類 */}
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={cn(
                                  "text-[11px] truncate flex-1",
                                  theme === "dark" ? "text-zinc-500" : "text-slate-500",
                                )}
                              >
                                {med.genericName}
                                {med.chineseName && ` · ${med.chineseName}`}
                              </span>
                              {med.pharmacologicalClass && (
                                <span
                                  className={cn(
                                    "text-[10px] shrink-0 truncate max-w-[40%]",
                                    theme === "dark" ? "text-zinc-500" : "text-slate-400",
                                  )}
                                >
                                  {med.pharmacologicalClass}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {displayLimit < filteredMedications.length && (
                        <div className="col-span-full py-8 flex flex-col items-center gap-4">
                          <div className="h-px w-24 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                          <button
                            onClick={() =>
                              setDisplayLimit((prev) => prev + 100)
                            }
                            className="flex items-center gap-2 text-[10px] font-black text-brand-muted hover:text-brand-accent uppercase tracking-[0.2em] px-6 py-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/[0.08]"
                          >
                            顯示更多（還有 {filteredMedications.length - displayLimit} 筆）
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : isSearchingOrFiltering ? (
                    <div className="flex flex-col items-center justify-center text-center py-14">
                      <Search className="w-14 h-14 text-brand-muted mb-4 stroke-[0.5]" />
                      <h3
                        className={cn(
                          "text-xl font-medium mb-2",
                          theme === "dark" ? "text-white" : "text-slate-700",
                        )}
                      >
                        找不到相符的藥
                      </h3>
                      {isQueryValidForAi && !isAiSymptomRequested ? (
                        <p className="text-brand-muted text-sm max-w-sm">
                          一般搜尋沒有找到。如果你打的是症狀或病名，可直接點擊上方「AI 輔助查詢」。
                        </p>
                      ) : (
                        <p className="text-brand-muted text-sm mb-8">
                          {isKgSearching ? "AI 輔助查詢中…" : "換個說法試試，例如成分學名或商品名"}
                        </p>
                      )}
                    </div>
                  ) : (
                    <ModeIntro
                      dark={theme === "dark"}
                      ai={false}
                      title="藥品查詢"
                      desc="打藥名、成分、代碼、症狀或病名"
                      examples={["Panadol", "頭痛", "PPI"]}
                      onExample={(ex) => setSearchQuery(ex)}
                    />
                  )}
                </div>
              </div>
          <AnimatePresence>
            {isAiMode && (
              <motion.div
                key="ai-mode"
                initial={{ opacity: 0, scale: 0.96, y: -10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: -8 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 z-30 flex flex-col overflow-hidden bg-transparent origin-top-right"
              >
                {/* 懸浮透明圓圈按鈕（透明度與 top bar 完全一致；左：三條橫線開側欄；右：加號開新對話） */}
                <div className="pointer-events-none absolute inset-x-0 top-[calc(var(--bar)+0.6rem)] z-20 px-3 md:px-4">
                  <div className="max-w-4xl mx-auto flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setIsAiHistoryOpen(true)}
                      aria-label="對話紀錄"
                      title="對話紀錄"
                      className={cn(
                        "pointer-events-auto relative w-11 h-11 rounded-full [--tone:var(--glass-bar)] [--frost:7px] glass inline-flex items-center justify-center",
                        theme === "dark" ? "text-zinc-200 hover:text-white" : "text-slate-700 hover:text-slate-900",
                      )}
                    >
                      <Menu className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={startNewAiSession}
                      aria-label="新對話"
                      title="開新對話"
                      className={cn(
                        "pointer-events-auto w-11 h-11 rounded-full [--tone:var(--glass-bar)] [--frost:7px] glass inline-flex items-center justify-center",
                        theme === "dark" ? "text-zinc-200 hover:text-white" : "text-slate-700 hover:text-slate-900",
                      )}
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="max-w-4xl mx-auto w-full flex flex-col h-full">
                  <div className="flex-1 min-h-0 flex flex-col relative">
                    <div className="flex-1 min-h-0 flex flex-col">
                      <div className="h-full w-full flex flex-col relative">

                        {/* Content Area：滿版無卡片框，上下留白讓對話從頂部玻璃列／圓圈鈕與底部透明輸入列底下滑過 */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar pt-[calc(var(--bar)+4rem)] pb-[calc(8rem+env(safe-area-inset-bottom))] px-3 md:px-4">
                          {aiHistory.length === 0 && !isAiLoading && (
                            <div className="flex flex-col items-center justify-center text-center pt-20 pb-8 px-4 select-none">
                              <Sparkles className={cn("w-7 h-7 mb-3 opacity-75", theme === "dark" ? "text-violet-300" : "text-violet-600")} />
                              <h2 className={cn("text-lg font-bold tracking-tight", theme === "dark" ? "text-zinc-100" : "text-slate-900")}>
                                AI 建議
                              </h2>
                              <p className={cn("text-xs mt-1.5", theme === "dark" ? "text-zinc-400" : "text-slate-500")}>
                                輸入症狀或診斷開始對話
                              </p>
                            </div>
                          )}

                          <div className="space-y-12">
                            {/* Conversation History (Include current results) */}
                            {aiHistory.length > 0 && (
                              <div className="space-y-6">
                                <div className="space-y-8">
                                  {aiHistory.map((item, hIdx) => (
                                    <motion.div {...anim.rise}
                                      key={`history-${item.timestamp}`}
                                      className="space-y-3"
                                    >
                                      {/* User Question */}
                                      <div className="flex items-start gap-3">
                                        <div
                                          className={cn(
                                            "w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 border overflow-hidden",
                                            theme === "dark"
                                              ? "bg-white/10 border-white/10"
                                              : "bg-slate-100 border-slate-200",
                                          )}
                                        >
                                          {authUser?.user_metadata?.avatar_url ? (
                                            <img
                                              src={authUser.user_metadata.avatar_url}
                                              alt=""
                                              referrerPolicy="no-referrer"
                                              className="w-full h-full object-cover"
                                            />
                                          ) : (
                                            <User
                                              className={cn(
                                                "w-3.5 h-3.5",
                                                theme === "dark"
                                                  ? "text-zinc-400"
                                                  : "text-slate-500",
                                              )}
                                            />
                                          )}
                                        </div>
                                        <div
                                          className={cn(
                                            "px-4 py-2.5 rounded-2xl rounded-tl-none border text-sm md:text-base font-medium shadow-xl max-w-[85%]",
                                            theme === "dark"
                                              ? "bg-white/5 border-white/5 text-zinc-300"
                                              : "bg-white border-slate-100 text-slate-700 shadow-slate-200",
                                          )}
                                        >
                                          {item.query}
                                        </div>
                                      </div>

                                      {/* AI Response */}
                                      <div className="flex flex-col gap-2">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="text-xs font-black bg-gradient-to-r from-blue-400/60 via-purple-400/60 to-orange-400/60 bg-clip-text text-transparent uppercase tracking-widest">
                                            AI 建議
                                          </span>
                                          <div className="h-[1px] flex-1 min-w-[20px] bg-gradient-to-r from-blue-500/10 via-purple-500/10 to-orange-500/10" />
                                        </div>

                                        {item.phase === "decomposing" && (
                                          <div className="flex items-center gap-2 text-sm text-brand-accent/80 px-1 py-2">
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            <span className="animate-pulse font-medium">
                                              正在分析臨床問題…
                                            </span>
                                          </div>
                                        )}

                                        {item.phase === "selecting" && (
                                          <div className="w-full space-y-3.5">
                                            {(item.mainProblems?.length ?? 0) > 0 && (
                                              <div className="flex flex-col gap-1.5">
                                                <span className="text-xs font-bold uppercase tracking-wider text-brand-accent">
                                                  主要問題（將自動提供建議）
                                                </span>
                                                <div className="flex flex-wrap gap-1.5">
                                                  {item.mainProblems?.map((p) => (
                                                    <span
                                                      key={p}
                                                      className="px-2 py-0.5 rounded-md text-[13px] font-bold bg-brand-accent/10 text-brand-accent border border-brand-accent/25"
                                                    >
                                                      {p}
                                                    </span>
                                                  ))}
                                                </div>
                                              </div>
                                            )}
                                            <div className="flex flex-col gap-1.5">
                                              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                                伴隨症狀（勾選有的，協助判斷病因）
                                              </span>
                                              <div className="flex flex-col gap-1.5">
                                                {item.secondaryProblems?.map((p) => {
                                                  const checked = item.selectedSecondary?.includes(p);
                                                  return (
                                                    <button
                                                      key={p}
                                                      onClick={() => toggleSecondaryProblem(item.timestamp, p)}
                                                      className={cn(
                                                        "flex items-center gap-2 px-3 py-2 rounded-lg border text-sm text-left",
                                                        checked
                                                          ? "bg-brand-accent/10 border-brand-accent/40 text-brand-accent font-bold"
                                                          : theme === "dark"
                                                            ? "bg-white/[0.02] border-white/10 text-zinc-300 hover:bg-white/[0.05]"
                                                            : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-white",
                                                      )}
                                                    >
                                                      <span
                                                        className={cn(
                                                          "w-4 h-4 rounded border flex items-center justify-center shrink-0",
                                                          checked
                                                            ? "bg-brand-accent border-brand-accent"
                                                            : "border-current opacity-40",
                                                        )}
                                                      >
                                                        {checked && <CheckCircle2 className="w-3 h-3 text-white" />}
                                                      </span>
                                                      <span>{p}</span>
                                                    </button>
                                                  );
                                                })}
                                              </div>
                                              {/* 其他：自填伴隨症狀 */}
                                              <div className="flex items-center gap-2 mt-0.5">
                                                <input
                                                  type="text"
                                                  value={customSymptomInputs[item.timestamp] || ""}
                                                  onChange={(e) =>
                                                    setCustomSymptomInputs((prev) => ({
                                                      ...prev,
                                                      [item.timestamp]: e.target.value,
                                                    }))
                                                  }
                                                  onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                      e.preventDefault();
                                                      addCustomSymptom(item.timestamp);
                                                    }
                                                  }}
                                                  placeholder="其他：自行輸入伴隨症狀…"
                                                  className={cn(
                                                    "flex-1 min-w-0 px-3 py-2 rounded-lg border text-sm outline-none focus:border-brand-accent/50",
                                                    theme === "dark"
                                                      ? "text-zinc-200 placeholder:text-zinc-500"
                                                      : "text-slate-700 placeholder:text-slate-400",
                                                  )}
                                                />
                                                <button
                                                  type="button"
                                                  onClick={() => addCustomSymptom(item.timestamp)}
                                                  disabled={!(customSymptomInputs[item.timestamp] || "").trim()}
                                                  className="shrink-0 px-3 py-2 rounded-lg text-sm font-bold border border-brand-accent/30 text-brand-accent hover:bg-brand-accent/10 disabled:opacity-40"
                                                >
                                                  新增
                                                </button>
                                              </div>
                                            </div>
                                            {/* 病患安全資訊（選填）：供 AI 避開禁忌與交互作用 */}
                                            <div className="flex flex-col gap-1.5">
                                              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                                病患安全資訊（選填，建議填寫）
                                              </span>
                                              <div className="flex flex-wrap gap-1.5">
                                                {SAFETY_FLAGS.map((flag) => {
                                                  const on = item.safety?.flags.includes(flag);
                                                  return (
                                                    <button
                                                      key={flag}
                                                      type="button"
                                                      onClick={() => toggleSafetyFlag(item.timestamp, flag)}
                                                      className={cn(
                                                        "px-2.5 py-1 rounded-lg border text-[13px] font-bold",
                                                        on
                                                          ? "bg-rose-500/10 border-rose-500/40 text-rose-500"
                                                          : theme === "dark"
                                                            ? "bg-white/[0.02] border-white/10 text-zinc-400 hover:bg-white/[0.05]"
                                                            : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-white",
                                                      )}
                                                    >
                                                      {flag}
                                                    </button>
                                                  );
                                                })}
                                              </div>
                                              {(
                                                [
                                                  ["allergy", "過敏史（例如：Penicillin、NSAIDs）"],
                                                  ["meds", "目前用藥（例如：Warfarin、Metformin）"],
                                                ] as const
                                              ).map(([field, placeholder]) => (
                                                <input
                                                  key={field}
                                                  type="text"
                                                  value={item.safety?.[field] || ""}
                                                  onChange={(e) => updateSafety(item.timestamp, { [field]: e.target.value })}
                                                  placeholder={placeholder}
                                                  className={cn(
                                                    "w-full px-3 py-2 rounded-lg border text-sm outline-none focus:border-brand-accent/50",
                                                    theme === "dark"
                                                      ? "text-zinc-200 placeholder:text-zinc-500"
                                                      : "text-slate-700 placeholder:text-slate-400",
                                                  )}
                                                />
                                              ))}
                                            </div>
                                            <button
                                              onClick={() => handleGenerateRecommendation(item.timestamp)}
                                              disabled={isAiLoading}
                                              className="w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 bg-gradient-to-r from-blue-500 via-purple-500 to-orange-500 text-white shadow-lg hover:opacity-90 disabled:opacity-50"
                                            >
                                              <Sparkles className="w-3.5 h-3.5" />
                                              產生用藥建議
                                            </button>
                                          </div>
                                        )}

                                        {(item.phase === "recommending" ||
                                          item.phase === "done" ||
                                          !item.phase) && (
                                        <div className="w-full space-y-4">
                                          {(() => {
                                            if (item.response.startsWith("⚠️ 錯誤：")) {
                                              return (
                                                <div className="p-3 rounded-xl border border-red-400/30 bg-red-400/5 text-sm text-red-400 leading-relaxed break-words">
                                                  {item.response}
                                                </div>
                                              );
                                            }
                                            const rec = parseRecommendation(item.response);
                                            const allowLiquid =
                                              isPediatricContext(item.query) ||
                                              !!item.safety?.flags.includes("兒童");

                                            const tierBadge = (tier: DrugRec["tier"]) => (
                                              <span
                                                className={cn(
                                                  "text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0",
                                                  tier === "首選"
                                                    ? theme === "dark"
                                                      ? "bg-emerald-400/12 text-emerald-300/90"
                                                      : "bg-emerald-50 text-emerald-700"
                                                    : theme === "dark"
                                                      ? "bg-white/[0.06] text-zinc-400"
                                                      : "bg-slate-100 text-slate-500",
                                                )}
                                              >
                                                {tier}
                                              </span>
                                            );

                                            // 院內品項卡片：左半開啟藥物詳情，右半展開/收合理由，長按或右鍵複製藥品碼。
                                            const renderMedCard = (
                                              med: Medication,
                                              reason: string,
                                              tier: DrugRec["tier"],
                                              itemKey: string,
                                              nhiNote?: string,
                                            ) => {
                                              const code = med.code;
                                              const name = med.component || med.brandName || med.genericName;
                                              const isExpanded = !!aiExpandedMeds[itemKey];
                                              const isSelfPayOnly = !(med.priceNhi && med.priceNhi > 0) && !!(med.priceRegular && med.priceRegular > 0);
                                              const isNhiCovered = !!(med.priceNhi && med.priceNhi > 0);
                                              const showNhiCondition = !!(nhiNote && nhiNote !== "健保");
                                              return (
                                                <div
                                                  key={itemKey}
                                                  onMouseDown={() => startLongPress(code)}
                                                  onMouseUp={cancelLongPress}
                                                  onMouseLeave={cancelLongPress}
                                                  onTouchStart={() => startLongPress(code)}
                                                  onTouchEnd={cancelLongPress}
                                                  onTouchMove={cancelLongPress}
                                                  onContextMenu={(e) => {
                                                    e.preventDefault();
                                                    handleCopyCode(code);
                                                  }}
                                                  className={cn(
                                                    "w-full max-w-full min-w-0 text-sm p-3.5 rounded-xl transition-colors group border text-left overflow-hidden box-border select-none",
                                                    theme === "dark"
                                                      ? "bg-white/[0.02] hover:bg-white/[0.05] border-white/5 hover:border-white/10"
                                                      : "bg-slate-50 hover:bg-white border-slate-100/50 hover:border-slate-200 shadow-sm shadow-slate-100",
                                                  )}
                                                  title="點擊左半部開啟藥物詳情，點擊右半部展開或收合理由，長按或滑鼠右鍵可複製藥品碼"
                                                >
                                                  <div className="flex items-center justify-between w-full gap-2">
                                                    <div
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        setSelectedMed(med); setMobileExpanded(true);
                                                      }}
                                                      className="tap flex items-center gap-2.5 flex-1 min-w-0 hover:opacity-80"
                                                    >
                                                      <div
                                                        className={cn(
                                                          "font-mono font-bold shrink-0 text-xs tracking-wider",
                                                          getDosageColor(code).text,
                                                        )}
                                                      >
                                                        {code}
                                                      </div>
                                                      <span
                                                        className={cn(
                                                          "font-semibold truncate text-sm md:text-base flex-1 min-w-0",
                                                          theme === "dark" ? "text-zinc-100" : "text-slate-900",
                                                        )}
                                                      >
                                                        {name}
                                                      </span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                      {tier === "首選" && (
                                                        <span
                                                          title="首選用藥"
                                                          className={cn(
                                                            "text-xs leading-none select-none",
                                                            theme === "dark" ? "text-emerald-400/90" : "text-emerald-600",
                                                          )}
                                                        >
                                                          ★
                                                        </span>
                                                      )}
                                                      {isSelfPayOnly && (
                                                        <span
                                                          title={med.priceRegular ? `自費 $${Math.round(med.priceRegular)}` : "自費品項"}
                                                          className={cn(
                                                            "font-mono text-xs font-bold leading-none select-none",
                                                            theme === "dark" ? "text-amber-400/90" : "text-amber-600",
                                                          )}
                                                        >
                                                          $
                                                        </span>
                                                      )}
                                                      <button
                                                        type="button"
                                                        aria-expanded={isExpanded}
                                                        aria-label={isExpanded ? "收合說明" : "展開說明"}
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          setAiExpandedMeds((prev) => ({ ...prev, [itemKey]: !prev[itemKey] }));
                                                        }}
                                                        className="p-1.5 -mr-1.5 rounded-lg hover:bg-zinc-500/10 dark:hover:bg-white/5"
                                                      >
                                                        <ChevronDown className={cn("w-4 h-4 shrink-0 text-zinc-400 transition-transform", isExpanded && "rotate-180")} />
                                                      </button>
                                                    </div>
                                                  </div>
                                                  <AnimatePresence initial={false}>
                                                    {isExpanded && (
                                                      <motion.div {...anim.fold}>
                                                        <div className={cn("border-t pt-2.5 mt-2.5 space-y-2", theme === "dark" ? "border-white/[0.06]" : "border-slate-100")}>
                                                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                                            {tierBadge(tier)}
                                                            {isSelfPayOnly ? (
                                                              <span className={cn("px-1.5 py-0.5 rounded font-semibold", theme === "dark" ? "bg-amber-400/12 text-amber-300/90" : "bg-amber-50 text-amber-700")}>
                                                                自費{med.priceRegular ? ` $${Math.round(med.priceRegular)}` : ""}
                                                              </span>
                                                            ) : isNhiCovered ? (
                                                              <span className={cn("px-1.5 py-0.5 rounded font-medium", theme === "dark" ? "bg-white/[0.06] text-zinc-400" : "bg-slate-100 text-slate-500")}>
                                                                健保{med.priceNhi ? ` $${med.priceNhi.toFixed(1)}` : ""}
                                                              </span>
                                                            ) : null}
                                                          </div>
                                                          {showNhiCondition && (
                                                            <div
                                                              className={cn(
                                                                "px-2.5 py-1.5 rounded-lg text-[11px] leading-snug border",
                                                                isSelfPayOnly || /自費/.test(nhiNote || "")
                                                                  ? theme === "dark"
                                                                    ? "bg-amber-500/10 border-amber-500/25 text-amber-300"
                                                                    : "bg-amber-50 border-amber-200 text-amber-800"
                                                                  : theme === "dark"
                                                                    ? "bg-white/[0.04] border-white/10 text-zinc-300"
                                                                    : "bg-slate-50 border-slate-200 text-slate-700",
                                                              )}
                                                            >
                                                              健保規範：{nhiNote}
                                                            </div>
                                                          )}
                                                          {reason && (
                                                            <div className={cn("text-[13px] leading-relaxed break-words", theme === "dark" ? "text-zinc-400" : "text-slate-600")}>
                                                              {reason}
                                                            </div>
                                                          )}
                                                        </div>
                                                      </motion.div>
                                                    )}
                                                  </AnimatePresence>
                                                </div>
                                              );
                                            };

                                            // 一個 AI 建議成分 → 院內相符品項（或「院內無此品項」）。
                                            const renderDrug = (drug: DrugRec, drugKey: string) => {
                                              const route = normalizeRoute(drug.route);
                                              const displayName = drug.zh ? `${drug.name}（${drug.zh}）` : drug.name;
                                              const matches = findFormularyMatches(
                                                drug.atc,
                                                drug.name,
                                                drug.route,
                                                allowLiquid,
                                                drug.code,
                                              );

                                              if (matches.length === 0) {
                                                return (
                                                  <div
                                                    key={drugKey}
                                                    className={cn(
                                                      "w-full max-w-full min-w-0 flex flex-col gap-1 text-sm p-3 rounded-xl border border-dashed overflow-hidden box-border",
                                                      theme === "dark"
                                                        ? "bg-white/[0.01] border-white/10 text-zinc-400"
                                                        : "bg-slate-50/50 border-slate-200 text-slate-500",
                                                    )}
                                                  >
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                      <span className="font-bold text-sm md:text-base break-words">{displayName}</span>
                                                      {tierBadge(drug.tier)}
                                                      {route && (
                                                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-500/15 shrink-0">
                                                          {route}
                                                        </span>
                                                      )}
                                                      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 shrink-0">
                                                        院內無此品項
                                                      </span>
                                                    </div>
                                                    {drug.reason && (
                                                      <span className="text-[13px] leading-relaxed break-words opacity-80">
                                                        {drug.reason}
                                                      </span>
                                                    )}
                                                  </div>
                                                );
                                              }

                                              // 非精確代碼/成分名+途徑確認的比對：標示依據並顯示 AI 原建議，避免誤認為直接推薦。
                                              const kind = matches[0].kind;
                                              const classAtc = drug.atc.slice(0, 5);
                                              const reason =
                                                kind === "class"
                                                  ? `院內無 ${drug.name}，此為同類（ATC ${classAtc}）品項，請確認是否適用。原建議（${drug.name}）的理由：${drug.reason}`
                                                  : kind === "other_route"
                                                    ? `院內有 ${drug.name} 但無「${route || drug.route}」劑型，以下為院內其他劑型請確認是否適用。${drug.reason}`
                                                    : drug.reason;
                                              const badgeLabel =
                                                kind === "class"
                                                  ? "同類替代"
                                                  : kind === "other_route"
                                                    ? "院內同成分其他劑型"
                                                    : "依 ATC 比對・成分名待確認";
                                              return (
                                                <div key={drugKey} className="flex flex-col gap-1.5 w-full min-w-0">
                                                  {kind !== "name" && kind !== "code" && (
                                                    <div className="flex items-center gap-1.5 flex-wrap px-1 text-xs">
                                                      <span className="font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 shrink-0">
                                                        {badgeLabel}
                                                      </span>
                                                      <span className="opacity-70 break-words">
                                                        AI 建議：{displayName}{route ? `（${route}）` : ""}
                                                      </span>
                                                    </div>
                                                  )}
                                                  {matches.map(({ med }) =>
                                                    renderMedCard(med, reason, drug.tier, `${drugKey}-${med.code}`, drug.nhi),
                                                  )}
                                                </div>
                                              );
                                            };

                                            // 模式 B：鑑別診斷引導卡（當輸入不足以確立診斷時呈現）
                                            const isDdxMode = rec.ddx.length > 0 && rec.groups.length === 0;
                                            const allQuestions = [
                                              ...rec.questions,
                                              ...(item.extraQuestions || []).filter((q) => !rec.questions.includes(q)),
                                            ];
                                            const safetyCount =
                                              (item.safety?.flags.length || 0) +
                                              (item.safety?.allergy.trim() ? 1 : 0) +
                                              (item.safety?.meds.trim() ? 1 : 0);
                                            const isSafetyOpen = !!openSafetyFor[item.timestamp];

                                            const renderSafetyCollapsible = (triggerLabel: string) => (
                                              <div className="space-y-2">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setOpenSafetyFor((prev) => ({
                                                      ...prev,
                                                      [item.timestamp]: !prev[item.timestamp],
                                                    }))
                                                  }
                                                  className={cn(
                                                    "inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border",
                                                    safetyCount > 0
                                                      ? "bg-rose-500/10 border-rose-500/30 text-rose-500"
                                                      : theme === "dark"
                                                        ? "border-white/10 text-zinc-400 hover:text-zinc-200"
                                                        : "border-slate-200 text-slate-500 hover:text-slate-700",
                                                  )}
                                                >
                                                  <span>{triggerLabel}{safetyCount > 0 ? `（已設 ${safetyCount} 項）` : ""}</span>
                                                  {isSafetyOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                                </button>
                                                {isSafetyOpen && (
                                                  <div
                                                    className={cn(
                                                      "p-3 rounded-xl border space-y-2.5",
                                                      theme === "dark" ? "bg-white/[0.02] border-white/10" : "bg-slate-50/70 border-slate-200",
                                                    )}
                                                  >
                                                    <div className="flex flex-wrap gap-1.5">
                                                      {SAFETY_FLAGS.map((flag) => {
                                                        const on = item.safety?.flags.includes(flag);
                                                        return (
                                                          <button
                                                            key={flag}
                                                            type="button"
                                                            onClick={() => toggleSafetyFlag(item.timestamp, flag)}
                                                            className={cn(
                                                              "px-2.5 py-1 rounded-lg border text-xs font-bold",
                                                              on
                                                                ? "bg-rose-500/10 border-rose-500/40 text-rose-500"
                                                                : theme === "dark"
                                                                  ? "bg-white/[0.02] border-white/10 text-zinc-400 hover:bg-white/[0.05]"
                                                                  : "bg-white border-slate-200 text-slate-500 hover:border-slate-300",
                                                            )}
                                                          >
                                                            {flag}
                                                          </button>
                                                        );
                                                      })}
                                                    </div>
                                                    <div className="grid sm:grid-cols-2 gap-2">
                                                      {(
                                                        [
                                                          ["allergy", "過敏史（如：Penicillin、NSAIDs）"],
                                                          ["meds", "目前用藥（如：Warfarin、Metformin）"],
                                                        ] as const
                                                      ).map(([field, placeholder]) => (
                                                        <input
                                                          key={field}
                                                          type="text"
                                                          value={item.safety?.[field] || ""}
                                                          onChange={(e) => updateSafety(item.timestamp, { [field]: e.target.value })}
                                                          placeholder={placeholder}
                                                          className={cn(
                                                            "w-full px-3 py-1.5 rounded-lg border text-xs outline-none focus:border-brand-accent/50",
                                                            theme === "dark"
                                                              ? "bg-black/20 border-white/10 text-zinc-200 placeholder:text-zinc-500"
                                                              : "bg-white border-slate-200 text-slate-700 placeholder:text-slate-400",
                                                          )}
                                                        />
                                                      ))}
                                                    </div>
                                                    {rec.groups.length > 0 && item.phase === "done" && (
                                                      <button
                                                        type="button"
                                                        disabled={isAiLoading}
                                                        onClick={() => handleGenerateRecommendation(item.timestamp)}
                                                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-accent text-white hover:opacity-90 disabled:opacity-40"
                                                      >
                                                        套用安全條件重新建議
                                                      </button>
                                                    )}
                                                  </div>
                                                )}
                                              </div>
                                            );

                                            if (isDdxMode) {
                                              return (
                                                <div className="space-y-4">
                                                  {rec.summary.length > 0 && (
                                                    <div
                                                      className={cn(
                                                        "p-3.5 rounded-xl border text-sm leading-relaxed",
                                                        theme === "dark"
                                                          ? "bg-gradient-to-br from-blue-500/10 via-purple-500/10 to-orange-500/5 border-white/10 text-zinc-200"
                                                          : "bg-gradient-to-br from-blue-50 via-purple-50/50 to-orange-50/40 border-slate-200/80 text-slate-700",
                                                      )}
                                                    >
                                                      {rec.summary.join("\n")}
                                                    </div>
                                                  )}

                                                  {rec.redFlags.length > 0 && (
                                                    <div
                                                      className={cn(
                                                        "p-3 rounded-xl border flex items-start gap-2.5 text-xs md:text-[13px] leading-relaxed",
                                                        theme === "dark"
                                                          ? "bg-rose-500/10 border-rose-500/30 text-rose-200"
                                                          : "bg-rose-50 border-rose-200 text-rose-800",
                                                      )}
                                                    >
                                                      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                                                      <div className="space-y-0.5">
                                                        <div className="font-bold text-rose-500">警訊（Red Flags）</div>
                                                        {rec.redFlags.map((rf, i) => (
                                                          <div key={i}>• {rf}</div>
                                                        ))}
                                                      </div>
                                                    </div>
                                                  )}

                                                  {/* 鑑別診斷選項：點一下直接針對該診斷給藥（柔和中性色，不刺眼紫） */}
                                                  <div className="space-y-2">
                                                    <div className={cn("text-xs font-semibold tracking-wider px-0.5", theme === "dark" ? "text-zinc-400" : "text-slate-500")}>
                                                      可能鑑別診斷（點選看用藥）
                                                    </div>
                                                    <div className="grid sm:grid-cols-2 gap-2">
                                                      {rec.ddx.map((d) => (
                                                        <button
                                                          key={d.name}
                                                          type="button"
                                                          disabled={isAiLoading}
                                                          onClick={() =>
                                                            handleGenerateRecommendation(item.timestamp, {
                                                              chosenDiagnosis: d.name,
                                                            })
                                                          }
                                                          className={cn(
                                                            "group flex items-start justify-between gap-2 p-3 rounded-xl border text-left transition-colors disabled:opacity-50",
                                                            theme === "dark"
                                                              ? "bg-white/[0.03] border-white/[0.09] hover:border-white/25 hover:bg-white/[0.06]"
                                                              : "bg-white border-slate-200 hover:border-slate-400 hover:bg-slate-50/80 shadow-sm",
                                                          )}
                                                        >
                                                          <div className="min-w-0 space-y-0.5">
                                                            <div className={cn("font-bold text-sm", theme === "dark" ? "text-zinc-100" : "text-slate-900")}>{d.name}</div>
                                                            {d.clue && (
                                                              <div className={cn("text-xs leading-snug", theme === "dark" ? "text-zinc-400" : "text-slate-600")}>
                                                                {d.clue}
                                                              </div>
                                                            )}
                                                          </div>
                                                          <ArrowRight className={cn("w-4 h-4 shrink-0 mt-0.5 opacity-45 group-hover:opacity-90 group-hover:translate-x-0.5 transition-all", theme === "dark" ? "text-zinc-300" : "text-slate-500")} />
                                                        </button>
                                                      ))}
                                                    </div>
                                                  </div>

                                                  {/* 勾選鑑別線索 */}
                                                  {allQuestions.length > 0 && (
                                                    <div className="space-y-2">
                                                      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 px-0.5">
                                                        或勾選符合的臨床線索，交由 AI 綜合判斷
                                                      </div>
                                                      <div className="flex flex-wrap gap-1.5">
                                                        {allQuestions.map((qText) => {
                                                          const checked = item.selectedSecondary?.includes(qText);
                                                          return (
                                                            <button
                                                              key={qText}
                                                              type="button"
                                                              onClick={() => toggleSecondaryProblem(item.timestamp, qText)}
                                                              className={cn(
                                                                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs md:text-[13px] transition-colors",
                                                                checked
                                                                  ? "bg-brand-accent/15 border-brand-accent/50 text-brand-accent font-bold"
                                                                  : theme === "dark"
                                                                    ? "bg-white/[0.02] border-white/10 text-zinc-300 hover:bg-white/[0.06]"
                                                                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-white",
                                                              )}
                                                            >
                                                              {checked && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                                              <span>{qText}</span>
                                                            </button>
                                                          );
                                                        })}
                                                      </div>
                                                      <div className="flex items-center gap-2">
                                                        <input
                                                          type="text"
                                                          value={customSymptomInputs[item.timestamp] || ""}
                                                          onChange={(e) =>
                                                            setCustomSymptomInputs((prev) => ({
                                                              ...prev,
                                                              [item.timestamp]: e.target.value,
                                                            }))
                                                          }
                                                          onKeyDown={(e) => {
                                                            if (e.key === "Enter") {
                                                              e.preventDefault();
                                                              addCustomSymptom(item.timestamp);
                                                            }
                                                          }}
                                                          placeholder="補充其他症狀、理學發現或病史…"
                                                          className={cn(
                                                            "flex-1 min-w-0 px-3 py-1.5 rounded-lg border text-xs md:text-sm outline-none focus:border-brand-accent/50",
                                                            theme === "dark"
                                                              ? "bg-black/20 border-white/10 text-zinc-200 placeholder:text-zinc-500"
                                                              : "bg-white border-slate-200 text-slate-700 placeholder:text-slate-400",
                                                          )}
                                                        />
                                                        <button
                                                          type="button"
                                                          onClick={() => addCustomSymptom(item.timestamp)}
                                                          disabled={!(customSymptomInputs[item.timestamp] || "").trim()}
                                                          className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold border border-brand-accent/30 text-brand-accent hover:bg-brand-accent/10 disabled:opacity-40"
                                                        >
                                                          加入
                                                        </button>
                                                      </div>
                                                    </div>
                                                  )}

                                                  {renderSafetyCollapsible("病患安全資訊（過敏／肝腎／懷孕／兒童）")}

                                                  <div className="flex flex-col sm:flex-row gap-2">
                                                    <button
                                                      type="button"
                                                      onClick={() => handleGenerateRecommendation(item.timestamp)}
                                                      disabled={isAiLoading}
                                                      className="flex-1 py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 bg-gradient-to-r from-blue-500 via-purple-500 to-orange-500 text-white shadow-lg hover:opacity-90 disabled:opacity-50"
                                                    >
                                                      <Sparkles className="w-3.5 h-3.5" />
                                                      依勾選條件判斷並建議用藥
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        handleGenerateRecommendation(item.timestamp, {
                                                          followupNote: "診斷尚未完全確認，請先提供經驗性或症狀緩解用藥與需追蹤事項",
                                                        })
                                                      }
                                                      disabled={isAiLoading}
                                                      className={cn(
                                                        "sm:w-auto py-2.5 px-4 rounded-xl font-bold text-xs md:text-sm border disabled:opacity-50",
                                                        theme === "dark"
                                                          ? "border-white/15 text-zinc-300 hover:bg-white/5"
                                                          : "border-slate-300 text-slate-600 hover:bg-slate-50",
                                                      )}
                                                    >
                                                      先給經驗／症狀用藥
                                                    </button>
                                                  </div>
                                                </div>
                                              );
                                            }

                                            const groupsSection = rec.groups.map((group, gIdx) => {
                                              const limitKey = `${item.timestamp}-${gIdx}`;
                                              const limit = aiVisibleLimits[limitKey] || 5;
                                              const visibleDrugs = group.drugs.slice(0, limit);
                                              const hiddenCount = group.drugs.length - visibleDrugs.length;
                                              return (
                                                <div
                                                  key={`group-${limitKey}`}
                                                  className="space-y-3 w-full max-w-full min-w-0 overflow-hidden"
                                                >
                                                  <div className="flex items-center gap-2 px-1 w-full max-w-full min-w-0 overflow-hidden">
                                                    <div className="w-[3px] h-3.5 bg-purple-400/70 rounded-full shrink-0" />
                                                    <span
                                                      className={cn(
                                                        "text-[13px] font-bold tracking-wider truncate flex-1 min-w-0",
                                                        theme === "dark" ? "text-zinc-100" : "text-slate-900",
                                                      )}
                                                    >
                                                      {group.problem}
                                                    </span>
                                                  </div>
                                                  <div className="grid gap-2 w-full max-w-full min-w-0 overflow-hidden box-border">
                                                    {group.advice.map((text, aIdx) => (
                                                      <div
                                                        key={`advice-${aIdx}`}
                                                        className={cn(
                                                          "w-full max-w-full min-w-0 flex items-start gap-2 text-[13px] p-3 rounded-xl border overflow-hidden box-border break-words",
                                                          theme === "dark"
                                                            ? "bg-white/[0.02] border-white/[0.07] text-zinc-300"
                                                            : "bg-slate-50/80 border-slate-200/80 text-slate-600",
                                                        )}
                                                      >
                                                        <span className={cn("shrink-0 font-semibold", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>※</span>
                                                        <span className="leading-relaxed">{text}</span>
                                                      </div>
                                                    ))}
                                                    {visibleDrugs.map((drug, dIdx) => renderDrug(drug, `${limitKey}-${dIdx}`))}
                                                  </div>
                                                  {hiddenCount > 0 && (
                                                    <button
                                                      onClick={() =>
                                                        setAiVisibleLimits((prev) => ({ ...prev, [limitKey]: limit + 5 }))
                                                      }
                                                      className="w-full mt-2 py-3 text-xs font-black text-brand-accent hover:text-white bg-brand-accent/10 hover:bg-brand-accent/20 uppercase tracking-widest flex items-center justify-center gap-2 rounded-xl border border-brand-accent/20 shadow-lg shadow-brand-accent/5 backdrop-blur-sm"
                                                    >
                                                      查看更多建議 ({hiddenCount} 筆)
                                                      <ChevronDown className="w-3 h-3" />
                                                    </button>
                                                  )}
                                                </div>
                                              );
                                            });

                                            return (
                                              <div className="space-y-6">
                                                {rec.summary.length > 0 && (
                                                  <div
                                                    className={cn(
                                                      "p-4 rounded-2xl border leading-relaxed font-normal text-justify space-y-2",
                                                      theme === "dark"
                                                        ? "bg-white/[0.03] border-white/[0.08] text-zinc-200"
                                                        : "bg-white/85 border-slate-200/80 text-slate-800",
                                                    )}
                                                  >
                                                    {rec.summary.map((text, sIdx) => (
                                                      <p key={sIdx} className="text-sm md:text-base leading-relaxed whitespace-pre-line">
                                                        {text}
                                                      </p>
                                                    ))}
                                                    <p
                                                      className={cn(
                                                        "text-[11px] leading-relaxed pt-2 border-t",
                                                        theme === "dark"
                                                          ? "border-white/[0.06] text-zinc-500"
                                                          : "border-slate-100 text-slate-400",
                                                      )}
                                                    >
                                                      AI 建議僅供醫療專業人員參考，處方前請依臨床判斷、仿單及院內規範確認。
                                                    </p>
                                                  </div>
                                                )}
                                                {groupsSection}

                                                {/* 續問與條件微調區（完成建議後出現，不阻擋首輪查詢） */}
                                                {item.phase === "done" && rec.groups.length > 0 && (
                                                  <div
                                                    className={cn(
                                                      "pt-3 border-t space-y-3",
                                                      theme === "dark" ? "border-white/10" : "border-slate-200/80",
                                                    )}
                                                  >
                                                    {rec.followups.length > 0 && (
                                                      <div className="flex flex-wrap gap-1.5">
                                                        {rec.followups.map((fText) => (
                                                          <button
                                                            key={fText}
                                                            type="button"
                                                            disabled={isAiLoading}
                                                            onClick={() => handleFollowupConsult(item.timestamp, fText)}
                                                            className={cn(
                                                              "px-3 py-1.5 rounded-full border text-xs font-medium transition-colors disabled:opacity-40",
                                                              theme === "dark"
                                                                ? "bg-white/[0.03] border-white/10 text-zinc-300 hover:border-brand-accent/60 hover:text-brand-accent"
                                                                : "bg-slate-50 border-slate-200 text-slate-600 hover:border-brand-accent/60 hover:text-brand-accent",
                                                            )}
                                                          >
                                                            + {fText}
                                                          </button>
                                                        ))}
                                                      </div>
                                                    )}

                                                    {renderSafetyCollapsible("補充過敏／肝腎／懷孕／兒童條件")}

                                                    <div className="flex items-center gap-2">
                                                      <input
                                                        type="text"
                                                        value={followupInputs[item.timestamp] || ""}
                                                        onChange={(e) =>
                                                          setFollowupInputs((prev) => ({
                                                            ...prev,
                                                            [item.timestamp]: e.target.value,
                                                          }))
                                                        }
                                                        onKeyDown={(e) => {
                                                          if (e.key === "Enter") {
                                                            e.preventDefault();
                                                            handleFollowupConsult(item.timestamp, followupInputs[item.timestamp] || "");
                                                          }
                                                        }}
                                                        placeholder="續問或調整（如：改針劑、Penicillin 過敏、加止痛退燒）…"
                                                        className={cn(
                                                          "flex-1 min-w-0 px-3 py-2 rounded-xl border text-xs md:text-sm outline-none focus:border-brand-accent/50",
                                                          theme === "dark"
                                                            ? "bg-white/[0.02] border-white/10 text-zinc-200 placeholder:text-zinc-500"
                                                            : "bg-white border-slate-200 text-slate-700 placeholder:text-slate-400",
                                                        )}
                                                      />
                                                      <button
                                                        type="button"
                                                        disabled={isAiLoading || !(followupInputs[item.timestamp] || "").trim()}
                                                        onClick={() => handleFollowupConsult(item.timestamp, followupInputs[item.timestamp] || "")}
                                                        className="shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold bg-brand-accent/15 border border-brand-accent/30 text-brand-accent hover:bg-brand-accent/25 disabled:opacity-40"
                                                      >
                                                        續問
                                                      </button>
                                                    </div>
                                                  </div>
                                                )}
                                              </div>
                                            );
                                          })()}
                                          {item.phase === "done" && item.response.startsWith("⚠️ 錯誤：") && (
                                            <button
                                              onClick={() => handleAiSearch(undefined, item.query)}
                                              disabled={isAiLoading}
                                              className="w-full py-2 rounded-xl font-bold text-xs border border-red-400/30 text-red-400 hover:bg-red-400/10 disabled:opacity-50"
                                            >
                                              重試
                                            </button>
                                          )}
                                          {item.phase === "done" && !item.response.startsWith("⚠️ 錯誤：") && (item.ddxResponse || (item.mainProblems?.length ?? 0) > 0) && (
                                            <button
                                              onClick={() => handleBackToDdx(item.timestamp)}
                                              disabled={isAiLoading}
                                              className={cn(
                                                "w-full py-2 rounded-xl font-bold text-xs border disabled:opacity-50",
                                                theme === "dark"
                                                  ? "border-white/10 text-zinc-400 hover:bg-white/5"
                                                  : "border-slate-200 text-slate-400 hover:bg-slate-50",
                                              )}
                                            >
                                              {item.ddxResponse ? "↩ 回到鑑別診斷" : "↩ 重新選擇問題"}
                                            </button>
                                          )}
                                          {hIdx === 0 && isAiLoading && (
                                            <div
                                              className={cn(
                                                "flex flex-col gap-2 text-brand-accent font-semibold text-xs px-3.5 py-2.5 rounded-xl border mt-1.5",
                                                theme === "dark"
                                                  ? "bg-white/[0.03] border-white/5"
                                                  : "bg-slate-50 border-slate-100 shadow-sm",
                                              )}
                                            >
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="inline-flex items-center gap-1.5">
                                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                                  <span>
                                                    {aiWaitSeconds >= 6
                                                      ? "正在向院內 GMR 查詢並比對現行藥庫…"
                                                      : "正在查詢院內 GMR 並比對藥庫…"}
                                                  </span>
                                                </span>
                                                {aiWaitSeconds >= 2 && (
                                                  <span className="font-mono text-[11px] opacity-65 tabular-nums shrink-0">
                                                    {aiWaitSeconds}s
                                                  </span>
                                                )}
                                              </div>
                                              <div
                                                className={cn(
                                                  "w-full h-1 rounded-full overflow-hidden",
                                                  theme === "dark"
                                                    ? "bg-white/5"
                                                    : "bg-slate-200",
                                                )}
                                              >
                                                <motion.div
                                                  className="h-full bg-gradient-to-r from-blue-500 via-purple-500 to-orange-500"
                                                  initial={{ x: "-100%" }}
                                                  animate={{ x: 0 }}
                                                  transition={{
                                                    duration: 2,
                                                    repeat: Infinity,
                                                    ease: "linear",
                                                  }}
                                                />
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                        )}
                                      </div>
                                    </motion.div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* AI 模式底部聊天輸入列：像一般 AI 聊天介面，預設直接續問最新個案，可一鍵切回新諮詢 */}
                        {(() => {
                          const latest = aiHistory[0];
                          const canFollowup =
                            !aiNewTopic &&
                            !!latest &&
                            latest.phase === "done" &&
                            !latest.response.startsWith("⚠️ 錯誤：");
                          const submitBottomAi = (e: FormEvent) => {
                            e.preventDefault();
                            const text = aiQuery.trim();
                            if (!text || isAiLoading) return;
                            if (canFollowup && latest) {
                              setAiQuery("");
                              handleFollowupConsult(latest.timestamp, text);
                            } else {
                              handleAiSearch(undefined, text);
                              setAiQuery("");
                            }
                          };
                          return (
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 md:px-4 pb-[calc(0.9rem+env(safe-area-inset-bottom))]">
                              <form onSubmit={submitBottomAi} className="pointer-events-auto flex items-center gap-2">
                                <div className="relative flex-1 rounded-full [--tone:var(--glass-bar)] [--frost:7px] glass focus-within:border-brand-accent/70 transition-colors">
                                  <Sparkles className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-400" />
                                  <input
                                    ref={aiInputRef}
                                    type="text"
                                    enterKeyHint="send"
                                    data-autosave="live"
                                    value={aiQuery}
                                    onChange={(e) => setAiQuery(e.target.value)}
                                    placeholder={canFollowup ? "繼續追問…" : "輸入症狀或問題…"}
                                    className={cn(
                                      "w-full rounded-full bg-transparent pl-11 pr-20 py-3.5 text-[15px] focus:outline-none font-medium",
                                      theme === "dark"
                                        ? "text-white placeholder:text-zinc-400/80"
                                        : "text-slate-800 placeholder:text-slate-400",
                                    )}
                                  />
                                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                                    {aiQuery && (
                                      <button
                                        type="button"
                                        aria-label="清除"
                                        onClick={() => setAiQuery("")}
                                        className="p-1.5 text-zinc-500 hover:text-white"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <VoiceMicButton
                                      dark={theme === "dark"}
                                      onTranscript={(text) => {
                                        setAiQuery((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
                                        aiInputRef.current?.focus();
                                      }}
                                    />
                                  </div>
                                </div>
                                <button
                                  type="submit"
                                  disabled={isAiLoading || !aiQuery.trim()}
                                  aria-label="送出"
                                  className="btn-main h-[42px] w-[42px] shrink-0 rounded-full grid place-items-center disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  {isAiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                                </button>
                              </form>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Side Detail Panel (Desktop) */}
        <AnimatePresence>
          {selectedMed && (
            <motion.aside {...anim.drawer}
              key="detail-panel"
              className={cn(
                "hidden md:flex flex-col border-l relative z-[60] overflow-hidden shadow-2xl shrink-0 w-[400px] lg:w-[480px] pt-[calc(var(--bar)+0.25rem)]",
                theme === "dark" ? "border-white/10" : "border-slate-200 bg-white",
              )}
              style={theme === "dark" && selectedMed ? {
                background: `linear-gradient(160deg, rgba(${getDosageColor(selectedMed.code).gradientRgb},0.13) 0%, rgba(18,18,20,1) 50%)`,
              } : undefined}
            >
              <div
                className={cn(
                  "py-2 px-6 border-b flex items-center justify-between shrink-0",
                  theme === "dark"
                    ? "border-white/5 bg-white/[0.02]"
                    : "border-slate-100 bg-slate-50",
                )}
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <h2
                    className={cn(
                      "text-[10px] font-bold tracking-[0.15em] truncate uppercase",
                      theme === "dark" ? "text-zinc-400" : "text-slate-500",
                    )}
                  >
                    Data Sheet{" "}
                    <span
                      className={
                        theme === "dark"
                          ? "text-zinc-700"
                          : "text-slate-300 mx-1 font-normal"
                      }
                    >
                      /
                    </span>{" "}
                    <span
                      className={cn(
                        "transition-colors",
                        getDosageColor(selectedMed.code).text,
                      )}
                    >
                      藥物詳情
                    </span>
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleFavorite(selectedMed.id)}
                    className="p-1.5 rounded-full group relative cursor-pointer"
                    title={isFavorite(selectedMed.id) ? "移除收藏" : "加入收藏"}
                  >
                    <SharpStar
                      className={cn(
                        "w-4 h-4",
                        isFavorite(selectedMed.id)
                          ? "fill-amber-400 text-amber-500"
                          : theme === "dark"
                            ? "text-zinc-600 group-hover:text-amber-400"
                            : "text-slate-300 group-hover:text-amber-400",
                      )}
                    />
                  </button>
                  <button
                    onClick={closeDetail}
                    className={cn(
                      "p-1 px-2 rounded-md border flex items-center gap-2",
                      theme === "dark"
                        ? "hover:bg-white/5 text-brand-muted hover:text-white border-transparent hover:border-white/10"
                        : "hover:bg-slate-100 text-slate-400 hover:text-slate-700 border-transparent hover:border-slate-200",
                    )}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-widest hidden sm:inline">
                      Close
                    </span>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                className={cn(
                  "flex-1 overflow-y-auto px-6 md:px-8 pt-6 pb-16 scrollbar-thin",
                  theme === "dark"
                    ? "bg-transparent scrollbar-thumb-white/10"
                    : "bg-white scrollbar-thumb-slate-200",
                )}
              >
                {/* ── Hero ── */}
                <div className="mb-6">
                  <button
                    onClick={() => handleCopyCode(selectedMed.code)}
                    className={cn(
                      "copy inline-flex items-center gap-1.5 px-1.5 -ml-1.5 py-0.5 rounded-md mb-2 group/code transition-colors",
                      theme === "dark" ? "hover:bg-white/[0.06]" : "hover:bg-slate-900/[0.05]",
                    )}
                    title="點擊複製"
                  >
                    <span className={cn("font-mono font-bold text-sm tracking-widest", getDosageColor(selectedMed.code).text)}>{selectedMed.code}</span>
                    <Copy className="w-3 h-3 opacity-35 group-hover/code:opacity-80 text-brand-muted" />
                  </button>
                  <h1 className={cn("text-2xl font-bold leading-tight mb-1", theme === "dark" ? "text-white" : "text-slate-900")}>
                    {selectedMed.component}
                  </h1>
                  <MedIngredientList
                    medId={selectedMed.id}
                    genericName={selectedMed.genericName}
                    accentClass={getDosageColor(selectedMed.code).accent}
                    theme={theme}
                  />
                  {(() => {
                    const comp = (selectedMed.component || "").trim().toLowerCase();
                    const brand = (selectedMed.brandName || "").trim();
                    const subParts = [brand && brand.toLowerCase() !== comp ? brand : "", selectedMed.chineseName || ""].filter(Boolean);
                    return subParts.length > 0 ? (
                      <p className={cn("text-sm mt-1", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>
                        {subParts.join(" · ")}
                      </p>
                    ) : null;
                  })()}
                </div>

                {/* ── 資訊列 ── */}
                <div className={cn("divide-y text-sm", theme === "dark" ? "divide-white/[0.07]" : "divide-slate-100")}>
                  {selectedMed.content && (
                    <div className="flex gap-4 py-3">
                      <span className={cn("w-14 shrink-0 text-xs pt-0.5", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>含量</span>
                      <span className={cn("flex-1 leading-relaxed", theme === "dark" ? "text-zinc-200" : "text-slate-700")}>{selectedMed.content}</span>
                    </div>
                  )}
                  <div className="flex gap-4 py-3">
                    <span className={cn("w-14 shrink-0 text-xs pt-0.5", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>系統</span>
                    <button onClick={() => setSearchQuery(selectedMed.anatomicalSystem)} className={cn("flex-1 text-left leading-relaxed hover:text-brand-accent", theme === "dark" ? "text-zinc-200" : "text-slate-700")}>
                      {selectedMed.anatomicalSystem}
                    </button>
                  </div>
                  <div className="flex gap-4 py-3">
                    <span className={cn("w-14 shrink-0 text-xs pt-0.5", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>藥理</span>
                    <button onClick={() => setSearchQuery(selectedMed.pharmacologicalClass)} className={cn("flex-1 text-left leading-relaxed hover:text-brand-accent", theme === "dark" ? "text-zinc-200" : "text-slate-700")}>
                      {selectedMed.pharmacologicalClass}
                    </button>
                  </div>
                </div>

                {/* ── 院內 HIS 臨床重點（狀態／替代藥／臨床安全／服法／警示／腎功能） ── */}
                <div className="mt-4">
                  <MedHisDetails
                    med={selectedMed}
                    allMeds={medications}
                    theme={theme}
                    section="clinical"
                    onSelectMed={(target) => setSelectedMed(target)}
                    onSearchCode={(code) => setSearchQuery(code)}
                    onCopyCode={handleCopyCode}
                  />
                </div>

                {/* ── 適應症 ── */}
                {selectedMed.indications && (
                  <div className={cn("border-t mt-6 pt-5", theme === "dark" ? "border-white/[0.07]" : "border-slate-100")}>
                    <p className={cn("text-xs uppercase tracking-wider mb-2", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>適應症</p>
                    <p className={cn("text-sm leading-relaxed", theme === "dark" ? "text-zinc-300" : "text-slate-600")}>{selectedMed.indications}</p>
                  </div>
                )}

                {/* ── 不良反應 ── */}
                {selectedMed.sideEffects && (
                  <div className={cn("border-t mt-6 pt-5", theme === "dark" ? "border-white/[0.07]" : "border-slate-100")}>
                    <p className={cn("text-xs uppercase tracking-wider mb-2", theme === "dark" ? "text-rose-400/75" : "text-rose-600/80")}>不良反應</p>
                    <p className={cn("text-sm leading-relaxed", theme === "dark" ? "text-zinc-300" : "text-slate-600")}>{selectedMed.sideEffects}</p>
                  </div>
                )}

                {/* ── 價格 ── */}
                {(selectedMed.priceNhi || selectedMed.priceRegular) && (
                  <div className={cn("border-t mt-6 pt-5", theme === "dark" ? "border-white/[0.07]" : "border-slate-100")}>
                    <p className={cn("text-xs uppercase tracking-wider mb-3", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>價格</p>
                    <div className="flex gap-8">
                      {selectedMed.priceNhi ? (
                        <div>
                          <p className={cn("text-xs mb-1", theme === "dark" ? "text-zinc-400" : "text-slate-500")}>健保</p>
                          <p className={cn("font-mono text-2xl font-bold", theme === "dark" ? "text-zinc-100" : "text-slate-800")}>${selectedMed.priceNhi.toFixed(1)}</p>
                        </div>
                      ) : null}
                      {selectedMed.priceRegular ? (
                        <div>
                          <p className={cn("text-xs mb-1", theme === "dark" ? "text-zinc-400" : "text-slate-500")}>自費</p>
                          <p className={cn("font-mono text-2xl font-bold", theme === "dark" ? "text-zinc-100" : "text-slate-800")}>${selectedMed.priceRegular.toFixed(1)}</p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* ── 外觀、仿單證號、藥廠、異動等次要資訊（預設收合） ── */}
                <MedHisDetails
                  med={selectedMed}
                  allMeds={medications}
                  theme={theme}
                  section="meta"
                  onSelectMed={(target) => setSelectedMed(target)}
                  onSearchCode={(code) => setSearchQuery(code)}
                  onCopyCode={handleCopyCode}
                />
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* 手機：滿版獨立藥品詳情頁（右滑進入，內容從頂部透明玻璃列底下捲過，點「< 藥品查詢」返回） */}
          <AnimatePresence>
            {selectedMed && mobileExpanded && (
              <motion.div
                {...anim.drawer}
                key="med-sheet"
                style={medTint}
                className="md:hidden fixed inset-0 z-[60] flex flex-col overflow-hidden bg-[var(--page)]"
              >
                <div aria-hidden="true" className="page-fade absolute inset-x-0 top-0 h-[calc(0.5rem+env(safe-area-inset-top))] z-10 pointer-events-none" />
                <div className="flex-1 overflow-y-auto px-5 pt-[calc(var(--bar)+0.75rem)] pb-[calc(2.5rem+env(safe-area-inset-bottom))] scrollbar-none">
                  {/* 代碼＋收藏列 */}
                  <div className="flex items-center justify-between mb-2">
                    <button
                      onClick={() => handleCopyCode(selectedMed.code)}
                      className={cn(
                        "copy flex items-center gap-1.5 px-1.5 -ml-1.5 py-0.5 rounded-md font-mono font-bold text-sm tracking-widest group/mc transition-colors",
                        theme === "dark" ? "hover:bg-white/[0.06]" : "hover:bg-slate-900/[0.05]",
                        getDosageColor(selectedMed.code).text,
                      )}
                      title="複製"
                    >
                      <span>{selectedMed.code}</span>
                      <Copy className="w-3 h-3 opacity-35 group-hover/mc:opacity-80 text-brand-muted" />
                    </button>
                    <button onClick={() => toggleFavorite(selectedMed.id)} className="p-1.5 -mr-1.5 cursor-pointer group" aria-label="收藏">
                      <SharpStar className={cn("w-4 h-4", isFavorite(selectedMed.id) ? "fill-amber-400 text-amber-500" : theme === "dark" ? "text-zinc-600 group-hover:text-amber-400" : "text-slate-300 group-hover:text-amber-400")} />
                    </button>
                  </div>

                {/* Hero */}
                <div className="mb-5">
                  <h1 className={cn("text-xl font-bold leading-tight mb-1", theme === "dark" ? "text-white" : "text-slate-900")}>{selectedMed.component}</h1>
                  <MedIngredientList
                    medId={selectedMed.id}
                    genericName={selectedMed.genericName}
                    accentClass={getDosageColor(selectedMed.code).accent}
                    theme={theme}
                    compact
                  />
                  {(() => {
                    const comp = (selectedMed.component || "").trim().toLowerCase();
                    const brand = (selectedMed.brandName || "").trim();
                    const subParts = [brand && brand.toLowerCase() !== comp ? brand : "", selectedMed.chineseName || ""].filter(Boolean);
                    return subParts.length > 0 ? (
                      <p className={cn("text-xs mt-1", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>
                        {subParts.join(" · ")}
                      </p>
                    ) : null;
                  })()}
                </div>

                {/* 資訊列 */}
                <div className={cn("divide-y text-sm", theme === "dark" ? "divide-white/[0.07]" : "divide-slate-100")}>
                  {selectedMed.content && (
                    <div className="flex gap-3 py-2.5">
                      <span className={cn("w-12 shrink-0 text-xs pt-0.5", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>含量</span>
                      <span className={cn("flex-1 leading-relaxed", theme === "dark" ? "text-zinc-200" : "text-slate-700")}>{selectedMed.content}</span>
                    </div>
                  )}
                  <div className="flex gap-3 py-2.5">
                    <span className={cn("w-12 shrink-0 text-xs pt-0.5", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>系統</span>
                    <button onClick={() => setSearchQuery(selectedMed.anatomicalSystem)} className={cn("flex-1 text-left leading-relaxed hover:text-brand-accent", theme === "dark" ? "text-zinc-200" : "text-slate-700")}>{selectedMed.anatomicalSystem}</button>
                  </div>
                  <div className="flex gap-3 py-2.5">
                    <span className={cn("w-12 shrink-0 text-xs pt-0.5", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>藥理</span>
                    <button onClick={() => setSearchQuery(selectedMed.pharmacologicalClass)} className={cn("flex-1 text-left leading-relaxed hover:text-brand-accent", theme === "dark" ? "text-zinc-200" : "text-slate-700")}>{selectedMed.pharmacologicalClass}</button>
                  </div>
                </div>

                {/* 院內 HIS 臨床重點 */}
                <div className="mt-3">
                  <MedHisDetails
                    med={selectedMed}
                    allMeds={medications}
                    theme={theme}
                    compact
                    section="clinical"
                    onSelectMed={(target) => {
                      setSelectedMed(target);
                      setMobileExpanded(true);
                    }}
                    onSearchCode={(code) => {
                      setSearchQuery(code);
                      closeDetail();
                    }}
                    onCopyCode={handleCopyCode}
                  />
                </div>

                {/* 適應症 */}
                {selectedMed.indications && (
                  <div className={cn("border-t mt-5 pt-4", theme === "dark" ? "border-white/[0.07]" : "border-slate-100")}>
                    <p className={cn("text-[11px] uppercase tracking-wider mb-2", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>適應症</p>
                    <p className={cn("text-sm leading-relaxed", theme === "dark" ? "text-zinc-300" : "text-slate-600")}>{selectedMed.indications}</p>
                  </div>
                )}

                {/* 不良反應 */}
                {selectedMed.sideEffects && (
                  <div className={cn("border-t mt-5 pt-4", theme === "dark" ? "border-white/[0.07]" : "border-slate-100")}>
                    <p className={cn("text-[11px] uppercase tracking-wider mb-2", theme === "dark" ? "text-rose-400/75" : "text-rose-600/80")}>不良反應</p>
                    <p className={cn("text-sm leading-relaxed", theme === "dark" ? "text-zinc-300" : "text-slate-600")}>{selectedMed.sideEffects}</p>
                  </div>
                )}

                {/* 價格 */}
                {(selectedMed.priceNhi || selectedMed.priceRegular) && (
                  <div className={cn("border-t mt-5 pt-4", theme === "dark" ? "border-white/[0.07]" : "border-slate-100")}>
                    <p className={cn("text-[11px] uppercase tracking-wider mb-3", theme === "dark" ? "text-zinc-500" : "text-slate-400")}>價格</p>
                    <div className="flex gap-8">
                      {selectedMed.priceNhi ? (
                        <div>
                          <p className={cn("text-xs mb-0.5", theme === "dark" ? "text-zinc-400" : "text-slate-500")}>健保</p>
                          <p className={cn("font-mono text-xl font-bold", theme === "dark" ? "text-zinc-100" : "text-slate-800")}>${selectedMed.priceNhi.toFixed(1)}</p>
                        </div>
                      ) : null}
                      {selectedMed.priceRegular ? (
                        <div>
                          <p className={cn("text-xs mb-0.5", theme === "dark" ? "text-zinc-400" : "text-slate-500")}>自費</p>
                          <p className={cn("font-mono text-xl font-bold", theme === "dark" ? "text-zinc-100" : "text-slate-800")}>${selectedMed.priceRegular.toFixed(1)}</p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* 外觀、仿單證號、藥廠、異動等次要資訊（預設收合） */}
                <MedHisDetails
                  med={selectedMed}
                  allMeds={medications}
                  theme={theme}
                  compact
                  section="meta"
                  onSelectMed={(target) => {
                    setSelectedMed(target);
                    setMobileExpanded(true);
                  }}
                  onSearchCode={(code) => {
                    setSearchQuery(code);
                    closeDetail();
                  }}
                  onCopyCode={handleCopyCode}
                />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
        )}
      </div>


      {/* 院內 GMR 的 PIN：院外未開 Tailscale 被要求時，或從設定的「院內 GMR」打開 */}
      <AnimatePresence>
        {isGmrSetupOpen && (
          <UnlockScreen key="pin" mascot={iconStyle === "mascot"} title={<><BrandName /><small>院內 GMR</small></>}>
            <PinForm probe={!gmrPin} kept={isGmrPinKept()} verify={verifyGmrPin} onDone={() => setIsGmrSetupOpen(false)}>
              <div className="flex">
                <button type="button" className="pin-skip" onClick={() => setIsGmrSetupOpen(false)}>先不要</button>
                {gmrPin && <button type="button" className="pin-skip" onClick={() => { forgetGmrPin(); setIsGmrSetupOpen(false); }}>清除 PIN</button>}
              </div>
            </PinForm>
          </UnlockScreen>
        )}
      </AnimatePresence>

      {/* Help & Operation Guide Modal */}
      <AnimatePresence>
        {isHelpOpen && (
          <>
            {/* Backdrop overlay */}
            <motion.div {...anim.scrim}
              key="help-backdrop"
              onClick={() => setIsHelpOpen(false)}
              className="fixed inset-0 scrim z-[150]"
            />

            {/* Modal Dialog */}
            <motion.div {...anim.modal}
              key="help-modal"
              className={cn(
                "fixed inset-x-4 top-[12%] bottom-[12%] md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[500px] md:h-[480px] glass-modal rounded-3xl flex flex-col overflow-hidden z-[160]",
                theme === "dark" ? "text-white" : "text-slate-900",
              )}
            >
              {/* Header */}
              <div
                className={cn(
                  "p-5 border-b shrink-0 flex items-center justify-between",
                  theme === "dark" ? "border-white/10" : "border-black/5",
                )}
              >
                <div className="flex items-center gap-2.5">
                  <div className={cn(
                    "p-1.5 rounded-xl flex items-center justify-center shrink-0",
                    theme === "dark" ? "bg-brand-accent/15 text-brand-accent" : "bg-brand-accent/10 text-brand-accent"
                  )}>
                    <HelpCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold tracking-tight">
                      更新紀錄與說明
                    </h3>
                  </div>
                </div>
                <button
                  onClick={() => setIsHelpOpen(false)}
                  aria-label="關閉"
                  className={cn(
                    "p-1.5 rounded-full",
                    theme === "dark"
                      ? "hover:bg-white/10 text-zinc-400 hover:text-white"
                      : "hover:bg-slate-100 text-slate-500 hover:text-slate-800",
                  )}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar text-xs">
                <button onClick={startTour} className={kgButtonClass}>
                  <Sparkles className="w-5 h-5 shrink-0" />
                  <span className="flex-1 text-left text-sm font-bold">使用教學</span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
                <section className="space-y-3">
                  <h4 className="text-sm font-bold">更新項目</h4>
                  {CHANGELOG.slice(0, showAllUpdates ? undefined : 2).map(({ version, date, items }) => (
                    <div key={version}>
                      <p className="flex items-baseline gap-2">
                        <span className="font-bold text-brand-accent">v{version}</span>
                        <span className="opacity-60 text-[11px]">{date.replaceAll("-", "/")}</span>
                      </p>
                      <ul className="mt-1 space-y-1 pl-4 list-disc leading-relaxed opacity-80">
                        {items.map((item) => <li key={item}>{item}</li>)}
                      </ul>
                    </div>
                  ))}
                  {!showAllUpdates && CHANGELOG.length > 2 && (
                    <button onClick={() => setShowAllUpdates(true)} className="font-bold text-brand-accent">看更早的更新</button>
                  )}
                </section>
                <section className="space-y-3 pt-1">
                  <h4 className="text-sm font-bold">使用說明</h4>
                  {HELP_SECTIONS.map(({ title, body }) => (
                    <div key={title}>
                      <h5 className="font-bold text-brand-accent">{title}</h5>
                      <p className="opacity-80 leading-relaxed">{body}</p>
                    </div>
                  ))}
                  <a href="https://mux1r.github.io/privacy.html#rixvia" target="_blank" rel="noopener" className="inline-block underline underline-offset-2 opacity-80">登入和資料怎麼保存</a>
                </section>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Detail Overlay Removed */}
      <AnimatePresence>
        {toast && (
          <motion.div {...anim.rise}
            className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-4 py-2.5 rounded-xl glass-modal text-xs font-medium select-none"
          >
            <div className="flex items-center gap-2">
              {toast.type === "error" ? (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500/10 text-rose-500 shrink-0">
                  <X className="shake w-3.5 h-3.5" />
                </span>
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500 shrink-0">
                  <Check className="draw w-3.5 h-3.5" />
                </span>
              )}
              <span>{toast.message}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
