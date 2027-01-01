/**
 * 院內 HIS 靜態快取（O:\runtime\EXE\os99_* + Cg_drug.data + dg.MDB）→ HMSS Supabase medications 欄位轉換與 Diff 引擎。
 * 純函式模組，便於直接執行單元測試。
 */

export const ATC_SYSTEM = {
  A: '消化道及代謝', B: '血液及造血器官', C: '心臟血管系統',
  D: '皮膚科製劑',   G: '泌尿生殖系統及性荷爾蒙', H: '全身性荷爾蒙',
  J: '全身性感染用藥', L: '抗腫瘤及免疫調節劑', M: '肌肉骨骼系統',
  N: '神經系統',    P: '抗寄生蟲藥', R: '呼吸系統', S: '感覺器官', V: '雜項',
};

// 來自院內 dg.MDB.eattyp（21 種官方服法指示代碼）
export const EATTYP_MAP = {
  '8': '小於八歲避免使用',
  A: '不可與含酒精之飲料併用',
  B: '勿併用葡萄柚紅麴燕麥',
  C: '避免與咖啡或茶併服',
  D: '勿併用西洋菜',
  E: '勿併用五味子',
  F: '避免與高含鐵量食物併服',
  G: '不可與葡萄柚汁併服',
  H: '勿併用含鈣鎂鐵',
  I: '孕婦禁用',
  J: '請溶於冷開水或果汁中服用',
  K: '勿併用蔓越莓',
  L: '勿併用含鈣食物飲料',
  M: '不可與牛奶、果汁、礦泉水併用',
  N: '勿併用含酒葡萄柚',
  O: '勿併用柳橙飲料',
  P: '孕婦、重症肌無力者禁用',
  R: '孕婦及腎機能不全者禁用',
  T: '勿併用含酪胺酸',
  W: '併服大量開水',
};

export const AC_PC_MAP = {
  A: '飯前服用',
  P: '飯後服用',
  E: '隨餐服用',
};

export const cleanStr = (v) => {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' || s === '*' ? null : s;
};

/** 院內 os99_dgdesc.tc → HMSS 語意狀態 */
export function mapHisStatus(tc) {
  const c = (tc || '').trim().toUpperCase();
  if (c === 'D') return 'discontinued';
  if (c === 'S') return 'suspended';
  if (c === 'A') return 'archived';
  return 'active';
}

/** 組合院內原始碼與名稱前綴標籤（例：U [臨][釋出]） */
export function buildStatusCode(tc, nam) {
  const parts = [];
  const c = (tc || '').trim().toUpperCase();
  if (c) parts.push(c);
  const tags = String(nam || '').match(/\[(臨|釋出|公|旅|申報)\]/g);
  if (tags) parts.push(...new Set(tags));
  return parts.length > 0 ? parts.join(' ') : null;
}

/** 清理外觀字串外層全形括號『...』 */
export function cleanAppearance(raw) {
  const s = cleanStr(raw);
  if (!s) return null;
  return s.replace(/^『/, '').replace(/』$/, '').trim() || null;
}

/** 解析管制等級（優先看 cpsiupp/Cg_drug 的 opiate 1~4，其次看名稱 [管1~4] / (4級)） */
export function extractControlled(opiate, nam) {
  const op = (opiate || '').trim();
  if (/^[1-4]$/.test(op)) return op;
  const m = String(nam || '').match(/\[管([1-4])\]|\(([1-4])級\)/);
  if (m) return m[1] || m[2];
  return null;
}

/** 清理許可證字號（去掉無意義的 '0' 或純空白） */
export function cleanLicenseNo(raw) {
  const s = cleanStr(raw);
  if (!s || s === '0' || s === '01') return null;
  return s;
}

/** 清理不合理的歷史日期（如 1899-12-31 或空白） */
export function cleanIsoDate(raw) {
  if (!raw || typeof raw !== 'string') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const yr = Number(raw.slice(0, 4));
  if (yr < 1990 || yr > 2100) return null;
  return raw;
}

/** 數字解析（0 或非數字轉 null，用於健保價/自費價） */
export function cleanPrice(raw) {
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

/**
 * 從現有 Supabase 資料反推單碼欄位對照表（例如 storage / notice 代碼 → 中文敘述），
 * 讓靜態同步免連 DCOM 也能解碼院內代碼。
 */
export function learnCodeLookup(existingRows, descRows, rawKey, targetField) {
  const counts = new Map(); // code -> Map(text -> count)
  const descByCode = new Map(descRows.map((r) => [cleanStr(r.drug_cod), r]));
  for (const ex of existingRows) {
    const code = cleanStr(ex.code || ex.id);
    const val = cleanStr(ex[targetField]);
    if (!code || !val) continue;
    const d = descByCode.get(code);
    const rawCode = cleanStr(d?.[rawKey]);
    if (!rawCode || rawCode === '0') continue;
    if (!counts.has(rawCode)) counts.set(rawCode, new Map());
    const m = counts.get(rawCode);
    m.set(val, (m.get(val) || 0) + 1);
  }
  const learned = {};
  for (const [rawCode, freqMap] of counts.entries()) {
    let bestText = null;
    let bestCnt = 0;
    for (const [txt, cnt] of freqMap.entries()) {
      if (cnt > bestCnt) { bestCnt = cnt; bestText = txt; }
    }
    if (bestText && bestCnt >= 2) learned[rawCode] = bestText;
  }
  return learned;
}

/**
 * 合併多個 HIS 靜態資料表成 HMSS medications 紀錄陣列
 */
export function buildMedicationsFromHis({
  dgdesc = [],
  dgnam = [],
  dgfomula = [],
  dgdbd3 = [],
  osdrugsqV2 = [],
  nhtncic = [],
  cpsiupp = [],
  cgDrug = [],
  dgMdbDetails = [],
  storageLookup = {},
  noticeLookup = {},
  existingByCode = new Map(),
  includeAll = false,
  activeOnly = false,
}) {
  // 1. 索引 os99_Dgnam
  const namByDrug = new Map();
  for (const r of dgnam) {
    const code = cleanStr(r.drug_cod);
    if (!code) continue;
    if (!namByDrug.has(code)) namByDrug.set(code, {});
    const seq = (r.seq_no || '').trim();
    const val = cleanStr(r.nam);
    if (seq && val) namByDrug.get(code)[seq] = val;
  }

  // 2. 索引 os99_Dgfomula（含 typ='0' 藥理分類樹）
  const classTree = new Map();
  const fomByDrug = new Map();
  for (const r of dgfomula) {
    const code = cleanStr(r.drug_cod);
    const typ = (r.typ || '').trim();
    const desc = cleanStr(r.description);
    if (!code || !typ || !desc) continue;
    if (typ === '0') {
      if (!classTree.has(code)) classTree.set(code, []);
      classTree.get(code).push({ seq: r.seq_no ?? 0, desc });
      continue;
    }
    if (!fomByDrug.has(code)) fomByDrug.set(code, {});
    const bucket = fomByDrug.get(code);
    if (!bucket[typ]) bucket[typ] = [];
    bucket[typ].push({ seq: r.seq_no ?? 0, desc });
  }
  const joinFomLines = (arr) => {
    if (!arr || arr.length === 0) return null;
    return arr
      .slice()
      .sort((a, b) => a.seq - b.seq)
      .map((x) => x.desc)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim() || null;
  };
  const resolvePharmClass = (pCode) => {
    if (!pCode) return null;
    const candidates = [pCode, pCode.slice(0, 4), pCode.slice(0, 3), pCode.slice(0, 2)];
    for (const key of candidates) {
      if (classTree.has(key)) {
        return joinFomLines(classTree.get(key));
      }
    }
    return pCode;
  };

  // 3. 索引 os99_Dgdbd3（安全旗標、日最大量、腎功能調整 H1~HD）
  const dbdByDrug = new Map();
  for (const r of dgdbd3) {
    const code = cleanStr(r.drg_cod);
    const typ = (r.typ || '').trim().toUpperCase();
    if (!code || !typ) continue;
    if (!dbdByDrug.has(code)) dbdByDrug.set(code, new Map());
    dbdByDrug.get(code).set(typ, r.val);
  }

  // 4. 索引 os99_OsdrugsqV2（現行有效藥＋雙價格）
  const sq2ByDrug = new Map();
  for (const r of osdrugsqV2) {
    const code = cleanStr(r.drug_cod);
    if (!code || sq2ByDrug.has(code)) continue;
    sq2ByDrug.set(code, r);
  }

  // 5. 索引 os99_Nhtncic（取最新現行健保代碼與健保價）
  const nhiByDrug = new Map();
  for (const r of nhtncic) {
    const code = cleanStr(r.itm_cod);
    const nhiCod = cleanStr(r.nhi_cod);
    if (!code || !nhiCod) continue;
    const prev = nhiByDrug.get(code);
    const datT = r.dat_t || '';
    const datF = r.dat_f || '';
    const isCurrent = datT === '2999-12-31';
    if (!prev) {
      nhiByDrug.set(code, { nhiCod, nhiUp: r.nhi_up, datF, datT, isCurrent });
    } else if (isCurrent && !prev.isCurrent) {
      nhiByDrug.set(code, { nhiCod, nhiUp: r.nhi_up, datF, datT, isCurrent });
    } else if (isCurrent === prev.isCurrent && datF > prev.datF) {
      nhiByDrug.set(code, { nhiCod, nhiUp: r.nhi_up, datF, datT, isCurrent });
    }
  }

  // 6. 索引 os99_cpsiupp（管制等級與備援價格）
  const cpsiByDrug = new Map();
  for (const r of cpsiupp) {
    const code = cleanStr(r.item_cod);
    if (!code) continue;
    const prev = cpsiByDrug.get(code);
    if (!prev || (r.eff_dat || '') > (prev.eff_dat || '')) {
      cpsiByDrug.set(code, r);
    }
  }

  // 7. 索引 Cg_drug.data（藥袋學名 ds_txt、opiate）
  const cgByDrug = new Map();
  for (const r of cgDrug) {
    const code = cleanStr(r.drug_cod);
    if (code) cgByDrug.set(code, r);
  }

  // 8. 索引 dg.MDB.dgdetails（中文不良反應 sid_eff 與備援臨床用途）
  const mdbByDrug = new Map();
  for (const r of dgMdbDetails) {
    const code = cleanStr(r.drug_cod);
    if (code) mdbByDrug.set(code, r);
  }

  const results = [];
  const seen = new Set();

  for (const d of dgdesc) {
    const code = cleanStr(d.drug_cod);
    if (!code || code.startsWith('-') || seen.has(code)) continue;
    seen.add(code);

    const status = mapHisStatus(d.tc);
    const inSq2 = sq2ByDrug.has(code);
    const subCode = cleanStr(d.sub_cod);
    const inExisting = existingByCode.has(code);

    // 篩選模式：
    // - activeOnly: 僅現行啟用藥
    // - smart（預設）: 現行啟用藥 + Supabase 既有藥（可偵測停用）+ 具替代藥品碼的停用藥
    // - includeAll: 全部 3,538 筆
    if (activeOnly && status !== 'active') continue;
    if (!includeAll && !activeOnly && status !== 'active' && !inSq2 && !inExisting && !subCode) {
      continue;
    }

    const nm = namByDrug.get(code) || {};
    const fom = fomByDrug.get(code) || {};
    const dbd = dbdByDrug.get(code) || new Map();
    const sq2 = sq2ByDrug.get(code);
    const nhi = nhiByDrug.get(code);
    const cpsi = cpsiByDrug.get(code);
    const cg = cgByDrug.get(code);
    const mdb = mdbByDrug.get(code);

    const atc = cleanStr(joinFomLines(fom.A))?.toUpperCase() || null;
    const atcDi = cleanStr(joinFomLines(fom.I))?.toUpperCase() || null;
    const firstAtc = atc?.[0] || '';
    const pCode = cleanStr(joinFomLines(fom.P));

    // 組合服法指示（eat_typ_1 / eat_typ_2 / ac_pc）
    const dosageParts = [];
    const acpc = AC_PC_MAP[(d.ac_pc || '').trim().toUpperCase()];
    if (acpc) dosageParts.push(acpc);
    for (const ek of [d.eat_typ_1, d.eat_typ_2]) {
      const k = (ek || '').trim().toUpperCase();
      if (k && EATTYP_MAP[k] && !dosageParts.includes(EATTYP_MAP[k])) {
        dosageParts.push(EATTYP_MAP[k]);
      }
    }
    const dosage = dosageParts.length > 0 ? dosageParts.join('；') : null;

    // 腎功能調整係數 H1..HD
    const renalDosing = {};
    for (const [k, v] of dbd.entries()) {
      if (/^H[1-9A-D]$/.test(k)) {
        const num = Number(v);
        if (Number.isFinite(num)) renalDosing[k] = num;
      }
    }

    // 日最大量 DM
    const dmRaw = dbd.get('DM');
    const dailyMax = dmRaw != null && Number(dmRaw) > 0
      ? `${Number(dmRaw)}${cleanStr(d.dose_unit) ? ' ' + cleanStr(d.dose_unit) : ''}`
      : null;

    // 保存條件與警語：先查學習對照表，再用 dgfomula 英文備援
    const storageRaw = cleanStr(d.storage);
    const storage =
      (storageRaw && storageLookup[storageRaw]) ||
      joinFomLines(fom['7']) ||
      null;

    const noticeRaw = cleanStr(d.notice);
    const warningCandidate =
      (noticeRaw && noticeLookup[noticeRaw]) ||
      joinFomLines(fom['8']) ||
      null;
    const warning =
      warningCandidate && !/^[A-Za-z0-9]{1,2}$/.test(warningCandidate.trim())
        ? warningCandidate
        : null;

    const contraParts = [joinFomLines(fom['4']), joinFomLines(fom['6'])].filter(Boolean);
    const contraindications = contraParts.length > 0 ? contraParts.join('\n') : null;

    const preg = cleanStr(d.ap_safe_typ);
    const pregnancySafety = preg && /^[ABCDX]$/i.test(preg) ? preg.toUpperCase() : null;

    const beersFlag = dbd.has('C1') || dbd.has('C2') || dbd.has('C3') || dbd.has('BC') ? 'Y' : null;

    const rawRecord = {
      id: code,
      code,
      dosage_form: code.charAt(0).toUpperCase() || '?',
      generic_name: nm.S || cleanStr(sq2?.nam3) || cleanStr(cg?.s_nam) || null,
      component: nm['0'] || cleanStr(sq2?.nam) || cleanStr(d.nam) || null,
      brand_name: nm['1'] || cleanStr(sq2?.nam2) || cleanStr(cg?.p_nam) || null,
      bag_label_name: cleanStr(cg?.ds_txt) || null,
      chinese_name: nm.C || cleanStr(sq2?.nam_ch) || cleanStr(cg?.c_nam) || cleanStr(mdb?.chi_nam) || null,
      atc_code: atc,
      atc_di: atcDi,
      pharmacological_class: resolvePharmClass(pCode),
      anatomical_system: ATC_SYSTEM[firstAtc] ?? '未分類系統',
      content: cleanStr(d.content) || cleanStr(sq2?.content) || null,
      nhi_code: nhi?.isCurrent ? nhi.nhiCod : (nhi?.nhiCod || null),
      pregnancy_safety: pregnancySafety,
      controlled: extractControlled(cpsi?.opiate || cg?.opiate, d.nam),
      high_alert: (d.hgh_alt || '').trim().toUpperCase() === 'Y' ? 'Y' : null,
      dosage,
      daily_max: dailyMax,
      indications: cleanStr(d.cln_way) || cleanStr(mdb?.cln_way) || joinFomLines(fom['2']) || null,
      side_effects: cleanStr(mdb?.sid_eff) || null,
      contraindications,
      warning,
      storage,
      cannot_crush: dbd.has('NP') ? 'Y' : null,
      ng_compatible: dbd.has('TB') ? 'Y' : null,
      pediatric_liquid: dbd.has('PL') ? 'Y' : null,
      beers_criteria: beersFlag,
      avoid_g6pd: dbd.has('FD') ? 'Y' : null,
      avoid_asthma: null, // os99_* 無獨立二碼旗標，合併時保留 Supabase 既有值
      avoid_myasthenia: dbd.has('GW') ? 'Y' : null,
      price_nhi: cleanPrice(sq2?.up_lau) ?? cleanPrice(nhi?.isCurrent ? nhi.nhiUp : null) ?? cleanPrice(cpsi?.up_lau),
      price_regular: cleanPrice(sq2?.up_gen) ?? cleanPrice(cpsi?.up_gen),
      // ── 擴充欄位（Group A + Group B） ──
      status,
      status_code: buildStatusCode(d.tc, d.nam),
      substitute_code: subCode,
      appearance: cleanAppearance(nm.O || cg?.o_nam),
      change_note: cleanStr(nm.D),
      his_updated_at: cleanIsoDate(d.rtd),
      renal_dosing: Object.keys(renalDosing).length > 0 ? renalDosing : null,
      tdm_required: dbd.has('TD'),
      skin_test_required: dbd.has('ST'),
      manufacturer: cleanStr(d.orig_place),
      license_no: cleanLicenseNo(d.license_no),
    };

    const existing = existingByCode.get(code);
    results.push(existing ? mergeWithExisting(existing, rawRecord) : rawRecord);
  }

  results.sort((a, b) => a.code.localeCompare(b.code));
  return results;
}

// 這些欄位在 os99_* 靜態檔中未完整提供或可能較舊，若新值為 null 時保留 Supabase 既有值
const PRESERVE_IF_NULL_FIELDS = [
  'bag_label_name',
  'side_effects',
  'contraindications',
  'warning',
  'storage',
  'avoid_asthma',
  'dosage',
  'indications',
];

/**
 * 智慧合併：以最新院內資料為主，但不把 os99_* 缺乏的欄位洗成 null。
 */
export function mergeWithExisting(existing, incoming) {
  const merged = { ...incoming };
  for (const field of PRESERVE_IF_NULL_FIELDS) {
    if (merged[field] == null && existing[field] != null && String(existing[field]).trim() !== '') {
      merged[field] = existing[field];
    }
  }
  return merged;
}

/**
 * 比對既有 Supabase 資料與新同步資料，產出臨床異動摘要與 KG 更新建議
 */
export function computeSyncDiff(existingRows, nextRows) {
  const oldMap = new Map(existingRows.map((r) => [r.code || r.id, r]));
  const diff = {
    added: [],
    statusChanged: [],
    priceChanged: [],
    changeNoteChanged: [],
    safetyChanged: [],
    indicationsChanged: [],
    otherChanged: 0,
    unchanged: 0,
    needsKgUpdate: false,
    kgReasons: [],
  };

  const safetyFields = [
    'high_alert', 'controlled', 'pregnancy_safety', 'warning',
    'cannot_crush', 'ng_compatible', 'beers_criteria', 'avoid_g6pd',
    'avoid_myasthenia', 'tdm_required', 'skin_test_required',
  ];

  for (const next of nextRows) {
    const prev = oldMap.get(next.code);
    if (!prev) {
      diff.added.push({ code: next.code, name: next.component || next.chinese_name || '', status: next.status });
      continue;
    }

    let changed = false;
    const prevStatus = prev.status || 'active';
    if (prevStatus !== next.status) {
      diff.statusChanged.push({
        code: next.code,
        name: next.component || '',
        from: prevStatus,
        to: next.status,
        substitute: next.substitute_code || null,
      });
      changed = true;
    }

    if ((prev.price_nhi ?? null) !== (next.price_nhi ?? null) || (prev.price_regular ?? null) !== (next.price_regular ?? null)) {
      diff.priceChanged.push({
        code: next.code,
        name: next.component || '',
        nhi: [prev.price_nhi ?? null, next.price_nhi ?? null],
        regular: [prev.price_regular ?? null, next.price_regular ?? null],
      });
      changed = true;
    }

    if ((prev.change_note || null) !== (next.change_note || null) && next.change_note) {
      diff.changeNoteChanged.push({
        code: next.code,
        name: next.component || '',
        note: next.change_note,
      });
      changed = true;
    }

    const changedSafety = safetyFields.filter((f) => (prev[f] ?? null) !== (next[f] ?? null));
    if (changedSafety.length > 0) {
      diff.safetyChanged.push({ code: next.code, name: next.component || '', fields: changedSafety });
      changed = true;
    }

    if ((prev.indications || null) !== (next.indications || null)) {
      diff.indicationsChanged.push({
        code: next.code,
        name: next.component || '',
        from: prev.indications || '',
        to: next.indications || '',
      });
      changed = true;
    }

    if (!changed) {
      // 檢查其餘欄位是否變動
      const allKeys = Object.keys(next);
      const anyDiff = allKeys.some((k) => JSON.stringify(prev[k] ?? null) !== JSON.stringify(next[k] ?? null));
      if (anyDiff) diff.otherChanged++;
      else diff.unchanged++;
    }
  }

  const activeAdded = diff.added.filter((x) => x.status === 'active').length;
  if (activeAdded > 0) diff.kgReasons.push(`新增 ${activeAdded} 筆啟用藥品`);
  if (diff.statusChanged.length > 0) diff.kgReasons.push(`${diff.statusChanged.length} 筆藥品停用／恢復狀態異動`);
  if (diff.indicationsChanged.length > 0) diff.kgReasons.push(`${diff.indicationsChanged.length} 筆藥品臨床用途（適應症）文字更新`);
  diff.needsKgUpdate = diff.kgReasons.length > 0;

  return diff;
}

/** 產生 Markdown 異動報告 */
export function formatDiffMarkdown(diff, meta) {
  const lines = [
    `# HMSS 院內藥典同步異動報告`,
    ``,
    `- **執行時間**：${meta.timestamp}`,
    `- **資料來源**：\`${meta.exeDir}\`（${meta.cgTime ? `os99_Cgtime=${meta.cgTime}` : '靜態快取'}）`,
    `- **模式**：${meta.dryRun ? 'Dry-Run（僅預覽，未寫入 Supabase）' : '正式同步（已寫入 Supabase）'}`,
    `- **總處理筆數**：${meta.totalRows} 筆（啟用 ${meta.activeCount} / 停用與歷史 ${meta.totalRows - meta.activeCount}）`,
    ``,
    `## 異動總覽`,
    `- 新增藥品：**${diff.added.length}** 筆`,
    `- 狀態變更（停用／暫停／恢復）：**${diff.statusChanged.length}** 筆`,
    `- 換廠／包裝異動：**${diff.changeNoteChanged.length}** 筆`,
    `- 價格調整：**${diff.priceChanged.length}** 筆`,
    `- 安全標記／警語變更：**${diff.safetyChanged.length}** 筆`,
    `- 臨床用途異動：**${diff.indicationsChanged.length}** 筆`,
    `- 其他欄位更新：**${diff.otherChanged}** 筆 / 無變動：${diff.unchanged} 筆`,
    ``,
    diff.needsKgUpdate
      ? `> ⚠️ **KG 知識圖更新提醒**：偵測到 ${diff.kgReasons.join('、')}，建議視情況重新更新知識圖（\`kg-search\`）。`
      : `> ✅ **KG 知識圖狀態**：無新增啟用藥或適應症異動，本次不需重跑知識圖。`,
    ``,
  ];

  if (diff.statusChanged.length > 0) {
    lines.push(`## 停用／狀態變更（前 50 筆）`);
    for (const x of diff.statusChanged.slice(0, 50)) {
      lines.push(`- \`${x.code}\` ${x.name}：\`${x.from}\` → \`${x.to}\`${x.substitute ? `（替代藥：\`${x.substitute}\`）` : ''}`);
    }
    lines.push('');
  }
  if (diff.added.length > 0) {
    lines.push(`## 新增藥品（前 50 筆）`);
    for (const x of diff.added.slice(0, 50)) {
      lines.push(`- \`${x.code}\` ${x.name}（${x.status}）`);
    }
    lines.push('');
  }
  if (diff.changeNoteChanged.length > 0) {
    lines.push(`## 換廠／包裝異動（前 30 筆）`);
    for (const x of diff.changeNoteChanged.slice(0, 30)) {
      lines.push(`- \`${x.code}\` ${x.name}：${x.note}`);
    }
    lines.push('');
  }
  if (diff.priceChanged.length > 0) {
    lines.push(`## 價格調整（前 30 筆）`);
    for (const x of diff.priceChanged.slice(0, 30)) {
      lines.push(`- \`${x.code}\` ${x.name}：健保 ${x.nhi[0] ?? '-'} → ${x.nhi[1] ?? '-'}；自費 ${x.regular[0] ?? '-'} → ${x.regular[1] ?? '-'}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

/** 解析同步用 Supabase 連線環境變數（相容 SERVICE_ROLE_KEY / SUPABASE_SERVICE_ROLE_KEY 與 VITE_SUPABASE_URL） */
export function resolveSyncCredentials(env = {}) {
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const serviceRoleKey = (env.SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { supabaseUrl, serviceRoleKey };
}
