/**
 * 院內 HIS 靜態快取（O:\runtime\EXE\os99_*）→ Supabase medications 快速同步工具（免 DCOM）
 *
 * 用法：
 *   node scripts/sync-his.mjs                         # 預設讀 O:\runtime\EXE，正式同步進 Supabase
 *   node scripts/sync-his.mjs --dry-run               # 僅解析與比對，不寫入 Supabase
 *   node scripts/sync-his.mjs --dir "C:\path\EXE"     # 指定離線快照目錄
 *   node scripts/sync-his.mjs --all                   # 含所有歷史停用藥（全部 ~3,538 筆）
 *   node scripts/sync-his.mjs --active-only           # 僅同步啟用中藥品
 *   node scripts/sync-his.mjs --no-mdb                # 略過讀取 temp\local\dg.MDB
 *
 * 環境變數（勿寫死或提交至 Git，可放本機 .env.sync 或系統環境變數）：
 *   SUPABASE_URL（或沿用 .env 的 VITE_SUPABASE_URL）
 *   SERVICE_ROLE_KEY（或 SUPABASE_SERVICE_ROLE_KEY）
 */

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { parseMidasFile } from './lib/midas-parser.mjs';
import {
  buildMedicationsFromHis,
  computeSyncDiff,
  formatDiffMarkdown,
  learnCodeLookup,
  resolveSyncCredentials,
} from './lib/his-mapper.mjs';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

/** 讀取本機 .env.sync / .env（不覆蓋已設定之系統環境變數） */
async function loadEnvFiles() {
  for (const fn of ['.env.sync', '.env']) {
    const p = path.join(repoRoot, fn);
    if (!existsSync(p)) continue;
    const text = await readFile(p, 'utf8');
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

function parseArgs(argv) {
  const opts = {
    exeDir: process.env.HIS_EXE_DIR || 'O:\\runtime\\EXE',
    dryRun: false,
    includeAll: false,
    activeOnly: false,
    useMdb: true,
    writeJson: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--all') opts.includeAll = true;
    else if (a === '--active-only') opts.activeOnly = true;
    else if (a === '--no-mdb') opts.useMdb = false;
    else if (a === '--dir' && argv[i + 1]) opts.exeDir = argv[++i];
    else if (a === '--out-json' && argv[i + 1]) opts.writeJson = argv[++i];
  }
  return opts;
}

/** 選配唯讀：透過 Windows 32-bit PowerShell Jet OLEDB 讀取 dg.MDB.dgdetails（補齊中文不良反應） */
async function readDgMdbReadOnly(mdbPath) {
  if (process.platform !== 'win32' || !existsSync(mdbPath)) return [];
  const ps32 = 'C:\\Windows\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe';
  if (!existsSync(ps32)) return [];

  const safePath = mdbPath.replace(/'/g, "''");
  const script = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$c = New-Object -ComObject ADODB.Connection',
    `$c.Open("Provider=Microsoft.Jet.OLEDB.4.0;Data Source=${safePath};Mode=Read")`,
    '$r = $c.Execute("SELECT drug_cod, cln_way, sid_eff, chi_nam FROM dgdetails")',
    '$rows = [System.Collections.Generic.List[object]]::new()',
    'while (-not $r.EOF) {',
    '  $rows.Add([PSCustomObject]@{',
    '    drug_cod = [string]$r.Fields.Item(0).Value',
    '    cln_way  = [string]$r.Fields.Item(1).Value',
    '    sid_eff  = [string]$r.Fields.Item(2).Value',
    '    chi_nam  = [string]$r.Fields.Item(3).Value',
    '  })',
    '  $r.MoveNext()',
    '}',
    '$r.Close(); $c.Close()',
    '$rows | ConvertTo-Json -Compress',
  ].join('\n');

  try {
    const { stdout } = await execFileAsync(ps32, ['-NoProfile', '-Command', script], {
      maxBuffer: 20 * 1024 * 1024,
      timeout: 20000,
    });
    const trimmed = stdout.trim();
    if (!trimmed) return [];
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch (err) {
    console.warn(`⚠️  略過 dg.MDB（不影響主要同步）：${err.message}`);
    return [];
  }
}

async function fetchExistingMedications(supabase) {
  const PAGE = 1000;
  const all = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('medications')
      .select('*')
      .range(from, from + PAGE - 1)
      .order('code');
    if (error) throw new Error(`讀取 Supabase 既有資料失敗：${error.message}`);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < PAGE) break;
    from += PAGE;
  }
  return all;
}

async function safeParseMidas(filePath, required = false) {
  if (!existsSync(filePath)) {
    if (required) throw new Error(`找不到必要檔案：${filePath}`);
    return [];
  }
  const { rows } = await parseMidasFile(filePath);
  return rows;
}

async function main() {
  const t0 = Date.now();
  await loadEnvFiles();
  const opts = parseArgs(process.argv.slice(2));

  console.log(`📂 唯讀讀取院內藥典快取：${opts.exeDir}`);
  if (!existsSync(opts.exeDir)) {
    console.error(`❌ 找不到目錄：${opts.exeDir}（請確認已掛載 O:\\ 槽或以 --dir 指定路徑）`);
    process.exit(1);
  }

  const [
    dgdesc,
    dgnam,
    dgfomula,
    dgdbd3,
    osdrugsqV2,
    nhtncic,
    cpsiupp,
    cgTimeRows,
    cgDrug,
  ] = await Promise.all([
    safeParseMidas(path.join(opts.exeDir, 'os99_dgdesc'), true),
    safeParseMidas(path.join(opts.exeDir, 'os99_Dgnam'), true),
    safeParseMidas(path.join(opts.exeDir, 'os99_Dgfomula'), true),
    safeParseMidas(path.join(opts.exeDir, 'os99_Dgdbd3'), true),
    safeParseMidas(path.join(opts.exeDir, 'os99_OsdrugsqV2'), false),
    safeParseMidas(path.join(opts.exeDir, 'os99_Nhtncic'), false),
    safeParseMidas(path.join(opts.exeDir, 'os99_cpsiupp'), false),
    safeParseMidas(path.join(opts.exeDir, 'os99_Cgtime'), false),
    safeParseMidas(path.join(opts.exeDir, 'temp', 'local', 'Cg_drug.data'), false),
  ]);

  const cgTime = cgTimeRows[0]?.sat_val || null;
  let dgMdbDetails = [];
  if (opts.useMdb) {
    dgMdbDetails = await readDgMdbReadOnly(path.join(opts.exeDir, 'temp', 'local', 'dg.MDB'));
  }

  console.log(
    `✅ 靜態解析完成（${((Date.now() - t0) / 1000).toFixed(2)}s）：` +
    `dgdesc=${dgdesc.length}, dgnam=${dgnam.length}, dgfomula=${dgfomula.length}, ` +
    `dgdbd3=${dgdbd3.length}, sq2=${osdrugsqV2.length}, nhi=${nhtncic.length}, ` +
    `cgDrug=${cgDrug.length}, dgMdb=${dgMdbDetails.length}` +
    (cgTime ? ` (os99_Cgtime=${cgTime})` : ''),
  );

  // 連接 Supabase（正式模式必需；dry-run 若有設定環境變數也會拉取既有資料做真實 diff）
  const { supabaseUrl, serviceRoleKey } = resolveSyncCredentials(process.env);
  let supabase = null;
  let existingRows = [];

  if (supabaseUrl && serviceRoleKey) {
    supabase = createClient(supabaseUrl, serviceRoleKey);
    console.log('🔄 讀取 Supabase 現有 medications 以進行合併與差異比對...');
    existingRows = await fetchExistingMedications(supabase);
    console.log(`   Supabase 現有 ${existingRows.length} 筆`);
  } else if (!opts.dryRun) {
    console.error('❌ 正式同步需要環境變數 SUPABASE_URL（或 VITE_SUPABASE_URL）與 SERVICE_ROLE_KEY（或 SUPABASE_SERVICE_ROLE_KEY），可設於 .env.sync，切勿提交 Git');
    console.error('   若只想先離線預覽解析結果，請加上 --dry-run');
    process.exit(1);
  } else {
    console.log('ℹ️  未提供 SUPABASE_URL / SERVICE_ROLE_KEY，Dry-Run 將以純離線模式預覽');
  }

  // 從 Supabase 既有資料自動學習 storage / notice 代碼表（免 DCOM！）
  const storageLookup = learnCodeLookup(existingRows, dgdesc, 'storage', 'storage');
  const noticeLookup = learnCodeLookup(existingRows, dgdesc, 'notice', 'warning');
  if (Object.keys(storageLookup).length > 0 || Object.keys(noticeLookup).length > 0) {
    console.log(
      `🧠 已從現有資料自動學習代碼對照：storage=${Object.keys(storageLookup).length} 種、notice=${Object.keys(noticeLookup).length} 種`,
    );
  }

  const existingByCode = new Map(existingRows.map((r) => [r.code || r.id, r]));
  const mapped = buildMedicationsFromHis({
    dgdesc,
    dgnam,
    dgfomula,
    dgdbd3,
    osdrugsqV2,
    nhtncic,
    cpsiupp,
    cgDrug,
    dgMdbDetails,
    storageLookup,
    noticeLookup,
    existingByCode,
    includeAll: opts.includeAll,
    activeOnly: opts.activeOnly,
  });

  const activeCount = mapped.filter((m) => m.status === 'active').length;
  const diff = computeSyncDiff(existingRows, mapped);

  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const reportMd = formatDiffMarkdown(diff, {
    timestamp: now.toLocaleString('zh-TW', { hour12: false }),
    exeDir: opts.exeDir,
    cgTime,
    dryRun: opts.dryRun,
    totalRows: mapped.length,
    activeCount,
  });

  // 輸出報告至 logs/（已於 .gitignore 忽略）
  const logsDir = path.join(repoRoot, 'logs');
  await mkdir(logsDir, { recursive: true });
  const reportPath = path.join(logsDir, `his-sync-${stamp}.md`);
  await writeFile(reportPath, reportMd, 'utf8');

  if (opts.writeJson) {
    await writeFile(opts.writeJson, JSON.stringify(mapped, null, 2), 'utf8');
    console.log(`💾 已輸出預覽 JSON：${opts.writeJson}`);
  }

  // 印出精簡摘要
  console.log('\n────────── 同步摘要 ──────────');
  console.log(`總筆數：${mapped.length}（啟用 ${activeCount} / 停用與歷史 ${mapped.length - activeCount}）`);
  console.log(
    `新欄位覆蓋：appearance=${mapped.filter((m) => m.appearance).length}, ` +
    `substitute=${mapped.filter((m) => m.substitute_code).length}, ` +
    `change_note=${mapped.filter((m) => m.change_note).length}, ` +
    `renal_dosing=${mapped.filter((m) => m.renal_dosing).length}, ` +
    `tdm=${mapped.filter((m) => m.tdm_required).length}, ` +
    `skin_test=${mapped.filter((m) => m.skin_test_required).length}, ` +
    `manufacturer=${mapped.filter((m) => m.manufacturer).length}, ` +
    `license_no=${mapped.filter((m) => m.license_no).length}`,
  );
  if (existingRows.length > 0) {
    console.log(
      `差異：新增 ${diff.added.length} | 狀態變更 ${diff.statusChanged.length} | ` +
      `換廠 ${diff.changeNoteChanged.length} | 改價 ${diff.priceChanged.length} | ` +
      `安全/警語 ${diff.safetyChanged.length} | 適應症 ${diff.indicationsChanged.length} | ` +
      `無變動 ${diff.unchanged}`,
    );
    if (diff.needsKgUpdate) {
      console.log(`⚠️  KG 知識圖提醒：${diff.kgReasons.join('、')}`);
    } else {
      console.log('✅ KG 知識圖：本次無需更新');
    }
  }
  console.log(`📝 完整異動報告：${reportPath}`);

  if (opts.dryRun) {
    console.log('\n🏁 Dry-Run 完成（未寫入 Supabase）。');
    return;
  }

  // 分批 Upsert 至 Supabase
  const BATCH = 500;
  let done = 0;
  for (let i = 0; i < mapped.length; i += BATCH) {
    const chunk = mapped.slice(i, i + BATCH);
    const { error } = await supabase.from('medications').upsert(chunk, { onConflict: 'id' });
    if (error) {
      console.error(`❌ Upsert 失敗（第 ${i}~${i + chunk.length} 筆）：${error.message}`);
      console.error('   請確認已於 Supabase SQL Editor 執行 supabase/migrations/20261213_his_drug_fields.sql');
      process.exit(1);
    }
    done += chunk.length;
    console.log(`⬆️  已寫入 Supabase：${done}/${mapped.length}`);
  }

  console.log(`\n🎉 同步完成！共耗時 ${((Date.now() - t0) / 1000).toFixed(2)}s`);
}

main().catch((err) => {
  console.error('❌ 同步發生未預期錯誤：', err);
  process.exit(1);
});
