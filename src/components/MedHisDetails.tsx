import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, ExternalLink, AlertTriangle, FileText } from "lucide-react";
import { cn } from "../lib/utils";
import { isMedicationInactive, type Medication, type MedicationStatus } from "../services/medicationService";
import {
  formatTaiwanLicenseNo,
  getTfdaLeafletUrl,
  NHI_DRUG_SEARCH_URL,
  TFDA_LIC_SEARCH_URL,
} from "../lib/leafletLinks";

const STATUS_META: Record<MedicationStatus, { label: string; dark: string; light: string }> = {
  active: {
    label: "使用中",
    dark: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    light: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  discontinued: {
    label: "已停用",
    dark: "bg-red-500/15 text-red-300 border-red-500/30",
    light: "bg-red-50 text-red-700 border-red-200",
  },
  suspended: {
    label: "暫停使用",
    dark: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    light: "bg-amber-50 text-amber-700 border-amber-200",
  },
  archived: {
    label: "歷史品項",
    dark: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
    light: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

const isFlagTrue = (v?: string): boolean => {
  if (!v) return false;
  const s = v.trim().toUpperCase();
  return s !== "" && s !== "N" && s !== "0" && s !== "FALSE" && s !== "*" && s !== "無";
};

export function MedStatusBadge({
  med,
  theme,
  compact = false,
}: {
  med: Pick<Medication, "status">;
  theme: "dark" | "light";
  compact?: boolean;
}) {
  if (!isMedicationInactive(med) || !med.status) return null;
  const meta = STATUS_META[med.status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border font-bold shrink-0",
        compact ? "px-1.5 py-[0.5px] text-[9px] tracking-wider" : "px-2 py-0.5 text-[11px]",
        theme === "dark" ? meta.dark : meta.light,
      )}
    >
      {meta.label}
    </span>
  );
}

/** 學名／複方成分呈現：單一成分單行顯示，多成分依 + 拆成逐行條列，超過 3 種預設摺疊 */
export function MedIngredientList({
  medId,
  genericName,
  accentClass,
  theme,
  compact = false,
}: {
  medId: string;
  genericName?: string;
  accentClass: string;
  theme: "dark" | "light";
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    setExpanded(false);
  }, [medId]);

  const raw = (genericName || "").trim();
  if (!raw) return null;

  const parts = raw
    .split(/\s*\+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length <= 1) {
    return (
      <p className={cn(compact ? "text-sm" : "text-base", "font-medium", accentClass)}>
        {raw}
      </p>
    );
  }

  const MAX_PREVIEW = 3;
  const shown = expanded ? parts : parts.slice(0, MAX_PREVIEW);
  const hiddenCount = parts.length - MAX_PREVIEW;
  const dark = theme === "dark";

  return (
    <div className="mt-1">
      <ul className={cn("space-y-0.5", compact ? "text-[13px]" : "text-sm")}>
        {shown.map((part, idx) => (
          <li key={`${idx}-${part}`} className={cn("flex items-start gap-1.5 font-medium leading-snug", accentClass)}>
            <span className="opacity-50 select-none shrink-0">·</span>
            <span className="min-w-0 break-words">{part}</span>
          </li>
        ))}
      </ul>
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className={cn(
            "mt-1 inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer",
            dark ? "text-zinc-400 hover:text-zinc-200" : "text-slate-500 hover:text-slate-700",
          )}
        >
          <span>{expanded ? "收合成分" : `展開全部 ${parts.length} 種成分`}</span>
          <ChevronDown className={cn("w-3 h-3 transition-transform", expanded && "rotate-180")} />
        </button>
      )}
    </div>
  );
}

/** 藥品詳情面板：院內 HIS 擴充欄位（section="clinical" 放臨床警示/服法/腎功能於前；section="meta" 放外觀/保存/藥廠/異動/證號於後） */
export function MedHisDetails({
  med,
  allMeds,
  theme,
  compact = false,
  section = "all",
  onSelectMed,
  onSearchCode,
  onCopyCode,
}: {
  med: Medication;
  allMeds: Medication[];
  theme: "dark" | "light";
  compact?: boolean;
  section?: "all" | "clinical" | "meta";
  onSelectMed: (target: Medication) => void;
  onSearchCode: (code: string) => void;
  onCopyCode: (text: string) => void;
}) {
  const showClinical = section === "all" || section === "clinical";
  const showMeta = section === "all" || section === "meta";
  const dark = theme === "dark";
  const [metaOpen, setMetaOpen] = useState(false);
  useEffect(() => {
    setMetaOpen(false);
  }, [med.id]);
  const inactive = isMedicationInactive(med);
  const subCode = (med.substituteCode || "").trim();
  const subMed = subCode
    ? allMeds.find((m) => m.code.toUpperCase() === subCode.toUpperCase())
    : undefined;

  const safetyPills: { label: string; tone: "red" | "amber" | "blue" | "purple" | "zinc"; title?: string }[] = [];
  if (isFlagTrue(med.highAlert)) safetyPills.push({ label: "高警訊", tone: "red" });
  if (isFlagTrue(med.controlled)) {
    const lvl = /^[1-4]$/.test(med.controlled!.trim()) ? `管${med.controlled!.trim()}` : `管制藥`;
    safetyPills.push({ label: lvl, tone: "purple" });
  }
  if (med.tdmRequired) safetyPills.push({ label: "需 TDM 監測", tone: "blue" });
  if (med.skinTestRequired) safetyPills.push({ label: "需皮試", tone: "amber" });
  if (isFlagTrue(med.cannotCrush)) safetyPills.push({ label: "不可磨粉", tone: "amber" });
  if (isFlagTrue(med.ngCompatible)) safetyPills.push({ label: "管灌可用", tone: "blue" });
  if (isFlagTrue(med.pediatricLiquid)) safetyPills.push({ label: "兒科液劑", tone: "blue" });
  if (isFlagTrue(med.beersCriteria)) {
    safetyPills.push({
      label: "高齡慎用 (Beers)",
      tone: "amber",
      title: "AGS Beers Criteria：65 歲以上高齡病人潛在不適當用藥，開立前請評估適應症與療程",
    });
  }
  if (isFlagTrue(med.avoidG6pd)) safetyPills.push({ label: "避蠶豆症", tone: "red" });
  if (isFlagTrue(med.avoidAsthma)) safetyPills.push({ label: "避氣喘", tone: "red" });
  if (isFlagTrue(med.avoidMyasthenia)) safetyPills.push({ label: "避重症肌無力", tone: "red" });
  if (med.pregnancySafety && /^[ABCDX]$/i.test(med.pregnancySafety.trim())) {
    const p = med.pregnancySafety.trim().toUpperCase();
    safetyPills.push({ label: `孕婦 ${p} 級`, tone: p === "X" || p === "D" ? "red" : "zinc" });
  }

  const pillToneClass = (tone: "red" | "amber" | "blue" | "purple" | "zinc") => {
    switch (tone) {
      case "red":
        return dark ? "bg-rose-500/12 text-rose-300/90 border-rose-500/25" : "bg-rose-50 text-rose-700 border-rose-200";
      case "amber":
        return dark ? "bg-amber-400/10 text-amber-300/85 border-amber-400/20" : "bg-amber-50/80 text-amber-700 border-amber-200/80";
      case "blue":
        return dark ? "bg-white/[0.05] text-zinc-300 border-white/10" : "bg-slate-100/90 text-slate-600 border-slate-200";
      case "purple":
        return dark ? "bg-purple-400/10 text-purple-300/85 border-purple-400/20" : "bg-purple-50/80 text-purple-700 border-purple-200/80";
      default:
        return dark ? "bg-white/[0.05] text-zinc-300 border-white/10" : "bg-slate-100 text-slate-600 border-slate-200";
    }
  };

  const renalEntries = med.renalDosing
    ? Object.entries(med.renalDosing).sort(([a], [b]) => a.localeCompare(b))
    : [];

  const labelW = compact ? "w-12" : "w-14";
  const rowGap = compact ? "gap-3 py-2.5" : "gap-4 py-3";
  const sectionPad = compact ? "mt-5 pt-4" : "mt-6 pt-5";
  const headingText = compact ? "text-[11px]" : "text-xs";
  const borderCol = dark ? "border-white/[0.07]" : "border-slate-100";
  const labelCol = dark ? "text-zinc-500" : "text-slate-400";
  const valCol = dark ? "text-zinc-200" : "text-slate-700";

  const clinicalInfoRows: { label: string; value: ReactNode }[] = [];
  if (med.dosage || med.dailyMax) {
    clinicalInfoRows.push({
      label: "服法",
      value: [med.dosage, med.dailyMax ? `日最大量 ${med.dailyMax}` : ""].filter(Boolean).join(" · "),
    });
  }

  const metaInfoRows: { label: string; value: ReactNode }[] = [];
  if (med.nhiCode) {
    metaInfoRows.push({
      label: "健保碼",
      value: (
        <div className="flex items-center flex-wrap gap-2">
          <button
            onClick={() => onCopyCode(med.nhiCode!)}
            className="font-mono hover:text-brand-accent cursor-pointer"
            title="點擊複製健保代碼"
          >
            {med.nhiCode}
          </button>
          <a
            href={NHI_DRUG_SEARCH_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onCopyCode(med.nhiCode!)}
            className={cn(
              "inline-flex items-center gap-1 text-[11px] underline underline-offset-2",
              dark ? "text-emerald-400/85 hover:text-emerald-300" : "text-emerald-700 hover:text-emerald-800",
            )}
            title="複製健保代碼並前往健保署用藥品項查詢（若逢健保署夜間維護，可改用下方官方仿單）"
          >
            健保查詢 <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      ),
    });
  }
  const formattedLicense = formatTaiwanLicenseNo(med.licenseNo, med.nhiCode);
  const leafletUrl = getTfdaLeafletUrl(med.licenseNo, med.nhiCode);
  if (med.licenseNo || formattedLicense) {
    const copyLic = formattedLicense || med.licenseNo!;
    metaInfoRows.push({
      label: "仿單證號",
      value: (
        <div className="flex items-center flex-wrap gap-2">
          <button
            onClick={() => onCopyCode(copyLic)}
            className="font-mono hover:text-brand-accent cursor-pointer"
            title="點擊複製許可證字號"
          >
            {formattedLicense || med.licenseNo}
          </button>
          {leafletUrl && (
            <a
              href={leafletUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold",
                dark
                  ? "bg-sky-500/15 border-sky-500/30 text-sky-300 hover:bg-sky-500/25"
                  : "bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100",
              )}
              title="直接開啟衛福部食藥署官方電子仿單"
            >
              <FileText className="w-3 h-3" />
              官方仿單 <ExternalLink className="w-3 h-3" />
            </a>
          )}
          <a
            href={TFDA_LIC_SEARCH_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onCopyCode(copyLic)}
            className={cn(
              "inline-flex items-center gap-1 text-[11px] underline underline-offset-2",
              dark ? "text-zinc-400 hover:text-zinc-200" : "text-slate-500 hover:text-slate-700",
            )}
            title="複製證號並前往食藥署許可證查詢系統"
          >
            TFDA 搜尋 <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      ),
    });
  }
  if (med.appearance) metaInfoRows.push({ label: "外觀", value: med.appearance });
  if (med.storage) metaInfoRows.push({ label: "保存", value: med.storage });
  if (med.manufacturer) metaInfoRows.push({ label: "藥廠", value: med.manufacturer });
  if (med.changeNote || med.hisUpdatedAt) {
    metaInfoRows.push({
      label: "異動",
      value: [med.changeNote, med.hisUpdatedAt ? `主檔更新 ${med.hisUpdatedAt}` : ""].filter(Boolean).join(" · "),
    });
  }

  return (
    <>
      {/* ── 臨床重點（停用/替代、安全標記、服法、警示、注意事項、腎功能） ── */}
      {showClinical && (inactive || subCode) && (
        <div
          className={cn(
            "mb-4 rounded-xl border p-3 text-xs flex flex-col gap-2",
            inactive
              ? dark
                ? "bg-red-500/10 border-red-500/25 text-red-200"
                : "bg-red-50/90 border-red-200 text-red-800"
              : dark
                ? "bg-sky-500/10 border-sky-500/25 text-sky-200"
                : "bg-sky-50 border-sky-200 text-sky-800",
          )}
        >
          {inactive && (
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                此藥品目前為「{STATUS_META[med.status || "discontinued"].label}」狀態
                {med.hisUpdatedAt ? `（${med.hisUpdatedAt}）` : ""}
              </span>
            </div>
          )}
          {subCode && (
            <button
              onClick={() => (subMed ? onSelectMed(subMed) : onSearchCode(subCode))}
              className={cn(
                "inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-lg border font-bold cursor-pointer",
                dark
                  ? "bg-white/[0.08] border-white/15 text-white hover:bg-white/[0.14]"
                  : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50",
              )}
            >
              <span>院內替代藥：{subCode}</span>
              {subMed?.component && (
                <span className="font-normal opacity-80 truncate max-w-[160px]">{subMed.component}</span>
              )}
              <ArrowRight className="w-3 h-3 shrink-0" />
            </button>
          )}
        </div>
      )}

      {showClinical && safetyPills.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-4">
          {safetyPills.map((p) => (
            <span
              key={p.label}
              title={p.title}
              className={cn(
                "px-2 py-0.5 rounded-md border text-[11px] font-bold tracking-wide",
                pillToneClass(p.tone),
              )}
            >
              {p.label}
            </span>
          ))}
        </div>
      )}

      {showClinical && clinicalInfoRows.length > 0 && (
        <div className={cn("divide-y text-sm border-t", dark ? "divide-white/[0.07]" : "divide-slate-100", borderCol)}>
          {clinicalInfoRows.map((row) => (
            <div key={row.label} className={cn("flex", rowGap)}>
              <span className={cn(labelW, "shrink-0 text-xs pt-0.5", labelCol)}>{row.label}</span>
              <div className={cn("flex-1 leading-relaxed break-words", valCol)}>{row.value}</div>
            </div>
          ))}
        </div>
      )}

      {showClinical && med.warning && !/^[A-Za-z0-9]{1,2}$/.test(med.warning.trim()) && (
        <div className={cn("border-t", sectionPad, borderCol)}>
          <p className={cn(headingText, "uppercase tracking-wider mb-2", dark ? "text-amber-400/80" : "text-amber-600")}>
            警示標語
          </p>
          <p className={cn("text-sm leading-relaxed", dark ? "text-amber-200/90" : "text-amber-800")}>{med.warning}</p>
        </div>
      )}

      {showClinical && med.contraindications && (
        <div className={cn("border-t", sectionPad, borderCol)}>
          <p className={cn(headingText, "uppercase tracking-wider mb-2", labelCol)}>注意事項</p>
          <p className={cn("text-sm leading-relaxed whitespace-pre-line", dark ? "text-zinc-300" : "text-slate-600")}>
            {med.contraindications}
          </p>
        </div>
      )}

      {showClinical && renalEntries.length > 0 && (() => {
        const needsAdjust = renalEntries.some(([, factor]) => factor < 1);
        return (
          <div className={cn("border-t", sectionPad, borderCol)}>
            <p className={cn(headingText, "uppercase tracking-wider mb-2", labelCol)}>
              腎功能劑量調整（院內 H1–HD）
            </p>
            {needsAdjust ? (
              <div className="flex flex-wrap gap-1.5">
                {renalEntries.map(([tier, factor]) => (
                  <span
                    key={tier}
                    className={cn(
                      "px-2 py-0.5 rounded border text-[11px] font-mono",
                      factor < 1
                        ? dark
                          ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                          : "bg-amber-50 border-amber-200 text-amber-700"
                        : dark
                          ? "bg-white/[0.04] border-white/10 text-zinc-400"
                          : "bg-slate-50 border-slate-200 text-slate-600",
                    )}
                  >
                    {tier}: {factor}×
                  </span>
                ))}
              </div>
            ) : (
              <p className={cn("text-xs", dark ? "text-zinc-400" : "text-slate-500")}>
                一般劑量（各分級皆為 1×，無需調量）
              </p>
            )}
          </div>
        );
      })()}

      {/* ── 次要行政與外觀資訊（預設收合，保留官方仿單快捷連結） ── */}
      {showMeta && metaInfoRows.length > 0 && (
        <div className={cn("border-t", sectionPad, borderCol)}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMetaOpen((v) => !v)}
              aria-expanded={metaOpen}
              className={cn(
                "flex items-center gap-1.5 py-1 text-left cursor-pointer",
                headingText,
                "font-medium uppercase tracking-wider",
                dark ? "text-zinc-400 hover:text-zinc-200" : "text-slate-500 hover:text-slate-700",
              )}
            >
              <span>外觀與仿單資訊</span>
              <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", metaOpen && "rotate-180")} />
            </button>
            {leafletUrl && (
              <a
                href={leafletUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-bold shrink-0",
                  dark
                    ? "bg-sky-500/15 border-sky-500/30 text-sky-300 hover:bg-sky-500/25"
                    : "bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100",
                )}
                title="直接開啟衛福部食藥署官方電子仿單"
              >
                <FileText className="w-3 h-3" />
                官方仿單 <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          {metaOpen && (
            <div className={cn("mt-2 divide-y text-sm", dark ? "divide-white/[0.07]" : "divide-slate-100")}>
              {metaInfoRows.map((row) => (
                <div key={row.label} className={cn("flex", rowGap)}>
                  <span className={cn(labelW, "shrink-0 text-xs pt-0.5", labelCol)}>{row.label}</span>
                  <div className={cn("flex-1 leading-relaxed break-words", valCol)}>{row.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
