/**
 * AI 用藥建議的純函式：ATC 比對、成分名比對、建議輸出解析。
 * 抽到獨立檔案是為了可被 node 自我檢查腳本直接 import（不牽動 React）。
 */

/**
 * ATC 比對：院內 ATC 是否對應 AI 給的 ATC 碼。
 * 規則：相等，或 AI 碼 >=5 碼且為院內碼之子字串（涵蓋合併製劑的多碼儲存格）。
 * ponytail: 子字串/前綴比對，名稱後備涵蓋粒度誤差（3-4 碼群組層級）。
 */
export function atcMatches(formularyAtc: string | undefined, aiAtc: string): boolean {
  const f = (formularyAtc || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const a = (aiAtc || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!f || !a) return false;
  if (f === a) return true;
  // AI 碼是院內碼的前綴（AI 給群組碼），或院內碼是 AI 碼的前綴（院內存群組碼）
  return (a.length >= 5 && f.includes(a)) || (f.length >= 5 && a.includes(f));
}

/**
 * 病患描述是否為兒科情境（決定是否允許推薦口服液劑/藥水）。
 * ponytail: 關鍵字 + 簡單年齡解析（≤12 歲或以月大描述）；無結構化年齡時以關鍵字為準。
 */
export function isPediatricContext(text: string): boolean {
  const s = text || "";
  if (/兒科|小兒|小孩|孩童|兒童|嬰|幼兒|新生兒|學齡|p[ae]diatric|\bchild\b|\binfant\b|\bneonat/i.test(s)) {
    return true;
  }
  const yr = s.match(/(\d+)\s*歲/);
  if (yr && Number(yr[1]) <= 12) return true;
  if (/(\d+)\s*個?月大/.test(s)) return true;
  return false;
}

const ATC_RE = /^[A-Z]\d{2}[A-Z]{0,2}\d{0,2}$/;
/** 字串是否長得像 ATC 碼（用於樣式判斷欄位）。 */
export function looksLikeAtc(s: string): boolean {
  return ATC_RE.test((s || "").trim().toUpperCase());
}

// ---------------------------------------------------------------------------
// 成分名比對（AI 建議 → 院內藥庫）：只接受明確規則，不做模糊相似度猜測。
// ---------------------------------------------------------------------------

// 同藥異名（美國名 USAN ↔ 國際名 INN 等）。每組第一個為標準名；
// 名稱須為 normalizeIngredient 處理後的形式（小寫、已去鹽類、-ic acid 已轉 -ate）。
export const DRUG_SYNONYMS: string[][] = [
  ["acetaminophen", "paracetamol"],
  ["albuterol", "salbutamol"],
  ["levalbuterol", "levosalbutamol"],
  ["epinephrine", "adrenaline"],
  ["norepinephrine", "noradrenaline"],
  ["isoproterenol", "isoprenaline"],
  ["glyburide", "glibenclamide"],
  ["meperidine", "pethidine"],
  ["lidocaine", "lignocaine"],
  ["cyclosporine", "ciclosporin"],
  ["rifampin", "rifampicin"],
  ["acyclovir", "aciclovir"],
  ["valacyclovir", "valaciclovir"],
  ["cephalexin", "cefalexin"],
  ["mesalamine", "mesalazine"],
  ["furosemide", "frusemide"],
  ["torsemide", "torasemide"],
  ["nitroglycerin", "glyceryl trinitrate"],
  ["phytonadione", "phytomenadione", "vitamin k1"],
  ["chlorpheniramine", "chlorphenamine"],
  ["guaifenesin", "guaiphenesin"],
  ["beclomethasone", "beclometasone"],
  ["sulfasalazine", "sulphasalazine"],
  ["metamizole", "dipyrone"],
  ["tetracaine", "amethocaine"],
  ["cromolyn", "cromoglicate", "cromoglycate"],
  ["aspirin", "acetylsalicylate"],
  ["glucose", "dextrose"],
  ["amoxicillin clavulanate", "co amoxiclav"],
  ["acetylcysteine", "n acetylcysteine"],
  ["meclizine", "meclozine"],
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SYNONYM_RULES: [RegExp, string][] = DRUG_SYNONYMS.flatMap(([canonical, ...aliases]) =>
  aliases.map((alias) => [new RegExp(`\\b${escapeRe(alias)}\\b`, "g"), canonical] as [RegExp, string]),
);

const SALT_RE =
  /\s*\b(hydrochloride|dihydrochloride|hcl|sodium|disodium|potassium|calcium|magnesium|zinc|chloride|sulfate|sulphate|maleate|tartrate|fumarate|acetate|diacetate|phosphate|bromide|mesylate|mesilate|besylate|besilate|tosylate|citrate|succinate|ethylsuccinate|gluconate|lactate|nitrate|carbonate|bicarbonate|oxide|hydroxide|benzoate|salicylate|sebacate|tromethamine|trometamol|meglumine|furoate|propionate|dipropionate|acetonide|valerate|butyrate|axetil|pivoxil|medoxomil|cilexetil|proxetil|disoproxil|alafenamide|monohydrate|dihydrate|trihydrate|hemihydrate|anhydrous)\b/g;

/**
 * 成分名正規化：小寫、中英切分、去括號註記、複方分隔符轉空白、去劑量、-ic acid → -ate、
 * 常見英美拼法統一、去鹽類/酯類/水合物、同藥異名轉標準名。
 * 若去鹽後為空（如 Sodium Chloride），保留去鹽前的字串，兩側一致即可比對。
 */
export function normalizeIngredient(raw: string): string {
  const base = (raw || "")
    .toLowerCase()
    .replace(/[（(].*?[）)]/g, " ")
    .replace(/([\u4e00-\u9fff])([a-z])/g, "$1 $2")
    .replace(/([a-z])([\u4e00-\u9fff])/g, "$1 $2")
    .replace(/[/＋+,&;:]|\s-\s|(?<=[a-z])-(?=[a-z])/g, " ")
    .replace(/(?<![a-z])\d[\d.,]*\s*(%|mg|mcg|µg|ug|g|ml|iu|units?|meq|mmol)?(?![a-z])/g, " ")
    .replace(/\b([a-z]+)ic acid\b/g, "$1ate")
    .replace(/\bceph([a-z]+)/g, "cef$1")
    .replace(/\bsulph([a-z]+)/g, "sulf$1")
    .replace(/\s+/g, " ")
    .trim();
  const stripped = base.replace(SALT_RE, "").replace(/\s+/g, " ").trim() || base;
  let out = stripped;
  for (const [re, canonical] of SYNONYM_RULES) out = out.replace(re, canonical);
  // 確保 cefalexin / cephalexin 統一（先轉 cef-，再對齊既有同義詞規則）
  out = out.replace(/\bceph([a-z]+)/g, "cef$1").replace(/\s+/g, " ").trim();
  return out;
}

/**
 * 院內品項的任一名稱欄位是否與 AI 建議成分為同一成分（含複方順序顛倒與規格詞）。
 * 使用正規化後的 token 集合包含比對，避免誤配名稱相近的不同藥（如 Hydralazine vs Hydroxyzine）。
 */
export function ingredientMatches(fields: (string | undefined)[], ingredient: string): boolean {
  const q = normalizeIngredient(ingredient);
  if (!q) return false;
  const qTokens = q.split(" ").filter(Boolean);
  if (qTokens.length === 0) return false;
  return fields.some((raw) => {
    const f = normalizeIngredient(raw || "");
    if (!f) return false;
    if (f === q) return true;
    const fTokens = f.split(" ").filter(Boolean);
    const fSet = new Set(fTokens);
    // 所有查詢成分 token 都出現在院內品項中（涵蓋複方順序顛倒如 Clavulanate/Amoxicillin 與多餘劑型字）
    if (qTokens.every((t) => fSet.has(t))) return true;
    // 單成分查詢不得反過來被縮成複方中的某單一成分誤配，僅當院內欄位為複方且完整包含於查詢時才允許
    const qSet = new Set(qTokens);
    if (fTokens.length >= 2 && fTokens.every((t) => qSet.has(t))) return true;
    return false;
  });
}

// ---------------------------------------------------------------------------
// 院內藥品屬性推導：臨床試驗藥過濾、多特徵給藥途徑推導（ATC + 藥名關鍵字 + 首字母）
// ---------------------------------------------------------------------------

export interface FormularyMedLike {
  code?: string;
  atcCode?: string;
  brandName?: string;
  genericName?: string;
  chineseName?: string;
  component?: string;
  bagLabelName?: string;
  dosageForm?: string;
}

/** 是否為臨床試驗藥品（★[試]、Placebo 等），AI 推薦一律排除。 */
export function isClinicalTrialDrug(med: FormularyMedLike): boolean {
  const text = [med.brandName, med.genericName, med.chineseName, med.component, med.bagLabelName]
    .filter(Boolean)
    .join(" ");
  if (!text) return false;
  return /★\s*\[試\]|\[試\]|臨床試驗|\bplacebo\b/i.test(text);
}

/**
 * 依 ATC、藥品名稱關鍵字、代碼首字母共同推導此院內品項的臨床給藥途徑。
 * 修正只看首字母會漏掉 E* 貼片、E* 鼻噴、S* 耳滴劑、Z* 標靶/生物製劑的問題。
 */
export function inferMedRoutes(med: FormularyMedLike): string[] {
  const ch = (med.code || "").trim().charAt(0).toUpperCase();
  const atc = (med.atcCode || "").trim().toUpperCase();
  const text = [med.brandName, med.genericName, med.chineseName, med.bagLabelName, med.component]
    .filter(Boolean)
    .join(" ");

  const routes = new Set<string>();

  const isPatch = /貼片|貼劑|經皮|穿皮|\bpatch\b|\btds\b|transderm/i.test(text);
  const isOtic = /^S02/.test(atc) || /耳滴|耳用|點耳|滴耳|\botic\b|\bear\s*drop/i.test(text);
  const isOphth =
    /^S01/.test(atc) ||
    /眼用|眼藥|點眼|滴眼|眼膏|眼科|\bophth|\beye\s*(?:drop|oint|gel)/i.test(text);
  const isInhal =
    /^R01A|^R03[AB]/.test(atc) ||
    /鼻噴|鼻用|噴霧|噴鼻|吸入|霧化|\bnasal\b|\binhal|\bspray\b|\bnebuli|\bmdi\b|\bdpi\b|turbuhaler|accuhaler|ellipta|respimat/i.test(
      text,
    );
  const isSupp =
    /栓劑|塞劑|陰道錠|陰道塞|肛門塞|\bsupp|\bpessary|\bvaginal\s*(?:tab|cap|supp)/i.test(text);
  const isTopical =
    !isOphth &&
    !isOtic &&
    !isPatch &&
    /軟膏|乳膏|凝膠|藥膏|洗劑|擦劑|外用|漱口|\bcream\b|\boint|\bgel\b|\blotion\b|\btopical\b|\bshampoo\b/i.test(
      text,
    );
  const isInj =
    /注射|針劑|點滴|輸注|凍晶|\binj|\bvial\b|\bamp\b|\binfusion\b|\bprefilled\b|\bsyringe\b|\biv\b|\bim\b|\bsc\b/i.test(
      text,
    );
  const isOral =
    !isSupp &&
    /錠|膠囊|糖漿|內服|口服|顆粒|散劑|懸液|口含|咀嚼|\btab|\bcap|\bsyr|\boral\b|\bsusp|\bgranul|\bpowder\b/i.test(
      text,
    );

  if (isPatch) routes.add("貼片");
  if (isOtic) routes.add("耳用");
  if (isOphth) routes.add("眼用");
  if (isInhal) routes.add("吸入");
  if (isSupp) routes.add("栓劑");
  if (isTopical) routes.add("外用");
  if (isInj) routes.add("針劑");
  if (isOral) routes.add("口服");

  // 首字母補底（不覆蓋已判定的特殊局部途徑）
  if (["T", "A", "F", "G", "B", "H", "C", "D", "L", "Y"].includes(ch) && !isSupp) {
    routes.add("口服");
  } else if (ch === "I") {
    routes.add("針劑");
  } else if (["E", "K", "W"].includes(ch)) {
    if (!isPatch && !isInhal && !isOphth && !isOtic && !isSupp) routes.add("外用");
  } else if (ch === "O") {
    routes.add("眼用");
  } else if (ch === "S") {
    if (!isOtic) routes.add("吸入");
  } else if (["R", "V"].includes(ch)) {
    routes.add("栓劑");
  } else if (ch === "P") {
    routes.add("貼片");
  } else if (ch === "Z" && !isClinicalTrialDrug(med) && routes.size === 0) {
    // 院內 Z* 含正式標靶/生物製劑，名稱無劑型關鍵字時允許口服/針劑
    routes.add("口服");
    routes.add("針劑");
  }

  return Array.from(routes);
}

// ---------------------------------------------------------------------------
// AI 用藥建議輸出：每行一個 JSON 物件（NDJSON），可邊串流邊解析。
// ---------------------------------------------------------------------------

export type DrugTier = "首選" | "替代";

export interface DrugRec {
  code?: string;
  name: string;
  zh: string;
  route: string;
  atc: string;
  tier: DrugTier;
  reason: string;
  nhi?: string;
}

export interface DdxItem {
  name: string;
  clue: string;
}

export interface RecGroup {
  problem: string;
  drugs: DrugRec[];
  advice: string[];
}

export interface Recommendation {
  summary: string[];
  groups: RecGroup[];
  ddx: DdxItem[];
  redFlags: string[];
  questions: string[];
  followups: string[];
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/**
 * 解析 AI 回傳的 NDJSON。無法解析的行（未完成的串流行、```、說明文字）一律略過。
 * 藥物/建議若出現在任何「problem」之前，歸入「整體建議」群組。
 * 同一成分在後面的問題又出現時不重複列卡片，改成一行「見上方」提示（AI 常把止痛退燒藥每組都列一次）。
 */
export function parseRecommendation(text: string): Recommendation {
  const summary: string[] = [];
  const groups: RecGroup[] = [];
  const ddx: DdxItem[] = [];
  const redFlags: string[] = [];
  const questions: string[] = [];
  const followups: string[] = [];
  const firstGroup = new Map<string, RecGroup>(); // 成分名（小寫）→ 第一次出現的群組
  const repeats = new Map<RecGroup, string[]>();
  const current = (): RecGroup => {
    if (groups.length === 0) groups.push({ problem: "整體建議", drugs: [], advice: [] });
    return groups[groups.length - 1];
  };

  for (const rawLine of (text || "").split("\n")) {
    const line = rawLine.trim().replace(/,$/, "");
    if (!line.startsWith("{")) continue;
    let obj: any;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    switch (obj?.type) {
      case "summary": {
        const t = str(obj.text);
        if (t) summary.push(t);
        break;
      }
      case "ddx": {
        const name = str(obj.name);
        if (name) ddx.push({ name, clue: str(obj.clue) });
        break;
      }
      case "redflag": {
        const t = str(obj.text);
        if (t) redFlags.push(t);
        break;
      }
      case "question": {
        const t = str(obj.text);
        if (t && !questions.includes(t)) questions.push(t);
        break;
      }
      case "followup": {
        const t = str(obj.text);
        if (t && !followups.includes(t)) followups.push(t);
        break;
      }
      case "problem": {
        const name = str(obj.name);
        if (name) groups.push({ problem: name, drugs: [], advice: [] });
        break;
      }
      case "advice": {
        const t = str(obj.text);
        if (t) current().advice.push(t);
        break;
      }
      case "drug": {
        const name = str(obj.name);
        if (!name) break;
        const group = current();
        const first = firstGroup.get(name.toLowerCase());
        if (first) {
          if (first !== group) repeats.set(group, [...(repeats.get(group) || []), `${name}（見「${first.problem}」）`]);
          break;
        }
        firstGroup.set(name.toLowerCase(), group);
        const atc = str(obj.atc).toUpperCase();
        const rawCode = str(obj.code).toUpperCase().replace(/[^A-Z0-9]/g, "");
        group.drugs.push({
          code: rawCode.length >= 2 && rawCode.length <= 12 ? rawCode : undefined,
          name,
          zh: str(obj.zh),
          route: str(obj.route),
          atc: looksLikeAtc(atc) && atc.length >= 5 ? atc : "",
          tier: str(obj.tier) === "替代" ? "替代" : "首選",
          reason: str(obj.reason),
          nhi: str(obj.nhi) || undefined,
        });
        break;
      }
    }
  }
  for (const [group, names] of repeats) group.advice.push(`與上方相同的建議用藥：${names.join("、")}`);
  return { summary, groups, ddx, redFlags, questions, followups };
}

/** 比對新舊藥品清單（以 id 為鍵），回傳新增／修改／刪除筆數，給「資料已更新」提示用。 */
export function diffMedications<T extends { id: string }>(
  oldList: T[],
  newList: T[],
): { added: number; changed: number; removed: number } {
  const old = new Map(oldList.map((m) => [m.id, JSON.stringify(m)]));
  let added = 0;
  let changed = 0;
  for (const m of newList) {
    const prev = old.get(m.id);
    if (prev === undefined) added++;
    else if (prev !== JSON.stringify(m)) changed++;
    old.delete(m.id);
  }
  return { added, changed, removed: old.size };
}
