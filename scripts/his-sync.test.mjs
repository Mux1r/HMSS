/**
 * 院內 HIS 靜態同步（MIDAS 解析 + 欄位轉換 + 合併 + Diff）單元測試
 * 執行：node scripts/his-sync.test.mjs
 */

import assert from 'node:assert/strict';
import {
  buildMedicationsFromHis,
  buildStatusCode,
  cleanAppearance,
  cleanLicenseNo,
  computeSyncDiff,
  extractControlled,
  learnCodeLookup,
  mapHisStatus,
  mergeWithExisting,
  resolveSyncCredentials,
} from './lib/his-mapper.mjs';

// 1. 狀態與代碼輔助函式
assert.equal(mapHisStatus('U'), 'active');
assert.equal(mapHisStatus('I'), 'active');
assert.equal(mapHisStatus('D'), 'discontinued');
assert.equal(mapHisStatus('S'), 'suspended');
assert.equal(mapHisStatus('A'), 'archived');

assert.equal(buildStatusCode('U', '[臨][警]TestDrug'), 'U [臨]');
assert.equal(buildStatusCode('S', '[釋出][警]NovoRapid'), 'S [釋出]');
assert.equal(cleanAppearance('『黃色橢圓形錠,07|07,PURZER』'), '黃色橢圓形錠,07|07,PURZER');
assert.equal(extractControlled('4', 'Ativan'), '4');
assert.equal(extractControlled('N', '[管2]Fentanyl'), '2');
assert.equal(extractControlled('N', 'Ativan(4級)'), '4');
assert.equal(extractControlled('N', 'Panadol'), null);
assert.equal(cleanLicenseNo('0'), null);
assert.equal(cleanLicenseNo('01032320'), '01032320');

// 2. 完整映射（含全部 11 個新欄位）
const built = buildMedicationsFromHis({
  dgdesc: [
    {
      drug_cod: 'TPND', tc: 'U', nam: 'Panadol', content: '500mg/tab',
      dose_unit: 'tab', ac_pc: 'P', eat_typ_1: '*', eat_typ_2: 'A',
      storage: '*', notice: '*', ap_safe_typ: 'C', hgh_alt: 'N',
      cln_way: '退燒、止痛。', license_no: '01032320', orig_place: '瑞安大藥廠',
      sub_cod: '', rtd: '2026-09-22',
    },
    {
      drug_cod: 'TATV1', tc: 'D', nam: 'Ativan(4級)', content: '1mg/tab',
      dose_unit: 'tab', ac_pc: '*', eat_typ_1: '*', eat_typ_2: '*',
      storage: 'G', notice: 'H', ap_safe_typ: 'D', hgh_alt: 'Y',
      cln_way: '焦慮失眠。', license_no: '02018752', orig_place: '惠氏藥廠',
      sub_cod: 'TATV5', rtd: '2025-01-10',
    },
  ],
  dgnam: [
    { drug_cod: 'TPND', seq_no: '0', nam: 'Panadol' },
    { drug_cod: 'TPND', seq_no: '1', nam: 'Acetal' },
    { drug_cod: 'TPND', seq_no: 'S', nam: 'Acetaminophen' },
    { drug_cod: 'TPND', seq_no: 'C', nam: '愛舒疼錠' },
    { drug_cod: 'TPND', seq_no: 'O', nam: '『黃色橢圓形錠,07|07,PURZER』' },
    { drug_cod: 'TPND', seq_no: 'D', nam: '2024/07/03 換廠' },
  ],
  dgfomula: [
    { drug_cod: '03B', typ: '0', seq_no: 1, description: 'Non-narcotic Analgesics' },
    { drug_cod: 'TPND', typ: 'A', seq_no: 1, description: 'N02BE01' },
    { drug_cod: 'TPND', typ: 'I', seq_no: 1, description: 'N02BE01' },
    { drug_cod: 'TPND', typ: 'P', seq_no: 1, description: '03B00' },
  ],
  dgdbd3: [
    { drg_cod: 'TPND', typ: 'DM', val: '8.00' },
    { drg_cod: 'TPND', typ: 'H1', val: '1.00' },
    { drg_cod: 'TPND', typ: 'H3', val: '0.50' },
    { drg_cod: 'TPND', typ: 'FD', val: '1.00' },
    { drg_cod: 'TATV1', typ: 'NP', val: '1.00' },
    { drg_cod: 'TATV1', typ: 'C1', val: '1.00' },
    { drg_cod: 'TATV1', typ: 'TD', val: '1.00' },
    { drg_cod: 'TATV1', typ: 'ST', val: '1.00' },
    { drg_cod: 'TATV1', typ: 'GW', val: '1.00' },
  ],
  osdrugsqV2: [
    { drug_cod: 'TPND', up_gen: '1.00', up_lau: '0.39' },
  ],
  nhtncic: [
    { itm_cod: 'TPND', dat_f: '2020-01-01', dat_t: '2024-07-02', nhi_cod: 'OLD1', nhi_up: '0.41' },
    { itm_cod: 'TPND', dat_f: '2024-07-03', dat_t: '2999-12-31', nhi_cod: 'A032320100', nhi_up: '0.39' },
  ],
  cgDrug: [
    { drug_cod: 'TPND', ds_txt: 'Acetaminophen', opiate: 'N' },
  ],
  dgMdbDetails: [
    { drug_cod: 'TPND', sid_eff: '偶有皮膚過敏反應。' },
  ],
  storageLookup: { G: '室溫乾燥處保存' },
  noticeLookup: { H: '可能引起嗜睡，請勿開車' },
});

assert.equal(built.length, 2, '應包含啟用藥 TPND 與具替代藥的停用藥 TATV1');
const tpnd = built.find((m) => m.code === 'TPND');
assert.equal(tpnd.status, 'active');
assert.equal(tpnd.generic_name, 'Acetaminophen');
assert.equal(tpnd.nhi_code, 'A032320100');
assert.equal(tpnd.price_nhi, 0.39);
assert.equal(tpnd.price_regular, 1);
assert.equal(tpnd.daily_max, '8 tab');
assert.equal(tpnd.dosage, '飯後服用；不可與含酒精之飲料併用');
assert.equal(tpnd.appearance, '黃色橢圓形錠,07|07,PURZER');
assert.equal(tpnd.change_note, '2024/07/03 換廠');
assert.equal(tpnd.his_updated_at, '2026-09-22');
assert.equal(tpnd.manufacturer, '瑞安大藥廠');
assert.equal(tpnd.license_no, '01032320');
assert.equal(tpnd.side_effects, '偶有皮膚過敏反應。');
assert.equal(tpnd.avoid_g6pd, 'Y');
assert.deepEqual(tpnd.renal_dosing, { H1: 1, H3: 0.5 });

const tatv = built.find((m) => m.code === 'TATV1');
assert.equal(tatv.status, 'discontinued');
assert.equal(tatv.substitute_code, 'TATV5');
assert.equal(tatv.controlled, '4');
assert.equal(tatv.high_alert, 'Y');
assert.equal(tatv.cannot_crush, 'Y');
assert.equal(tatv.beers_criteria, 'Y');
assert.equal(tatv.avoid_myasthenia, 'Y');
assert.equal(tatv.tdm_required, true);
assert.equal(tatv.skin_test_required, true);
assert.equal(tatv.storage, '室溫乾燥處保存');
assert.equal(tatv.warning, '可能引起嗜睡，請勿開車');

// 3. 智慧合併保留既有 avoid_asthma
const merged = mergeWithExisting(
  { code: 'TPND', avoid_asthma: 'Y', side_effects: '既有副作用' },
  { code: 'TPND', avoid_asthma: null, side_effects: null, price_nhi: 0.5 },
);
assert.equal(merged.avoid_asthma, 'Y');
assert.equal(merged.side_effects, '既有副作用');
assert.equal(merged.price_nhi, 0.5);

// 4. 自動學習代碼對照表
const learned = learnCodeLookup(
  [
    { code: 'D1', storage: '冷藏 2-8°C' },
    { code: 'D2', storage: '冷藏 2-8°C' },
  ],
  [
    { drug_cod: 'D1', storage: 'C' },
    { drug_cod: 'D2', storage: 'C' },
  ],
  'storage',
  'storage',
);
assert.deepEqual(learned, { C: '冷藏 2-8°C' });

// 5. Diff 與 KG 提醒
const diff = computeSyncDiff(
  [{ code: 'TATV1', component: 'Ativan', status: 'active', price_nhi: 1.5, indications: '焦慮' }],
  built,
);
assert.equal(diff.added.length, 1);
assert.equal(diff.statusChanged.length, 1);
assert.equal(diff.needsKgUpdate, true);

// 6. 環境變數名稱相容（SERVICE_ROLE_KEY / SUPABASE_SERVICE_ROLE_KEY 與 VITE_SUPABASE_URL）
assert.deepEqual(
  resolveSyncCredentials({ VITE_SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'svc-1' }),
  { supabaseUrl: 'https://demo.supabase.co', serviceRoleKey: 'svc-1' },
);
assert.deepEqual(
  resolveSyncCredentials({
    SUPABASE_URL: 'https://primary.supabase.co',
    VITE_SUPABASE_URL: 'https://fallback.supabase.co',
    SERVICE_ROLE_KEY: 'svc-primary',
    SUPABASE_SERVICE_ROLE_KEY: 'svc-fallback',
  }),
  { supabaseUrl: 'https://primary.supabase.co', serviceRoleKey: 'svc-primary' },
);

console.log('his-sync helpers: all assertions passed ✓');
