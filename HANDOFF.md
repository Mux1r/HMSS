# 交班：Rixvia 藥典同步現況、AI 查詢／建議架構診斷與 Vitas／Syn 藥物擴充欄位（2026-12-30）

處理完畢後請刪掉這個交班檔。以下為在院內電腦直接比對線上資料庫與院內即時 HIS 藥檔（`dgdesc`、`modsc`、`moitm`、`os99_*`）的完整實測紀錄，供後續改版直接使用。

| Repo | 目前主分支版本 | 備註 |
| :--- | :--- | :--- |
| `HMSS`（Rixvia） | `v3.34.0`（`main`） | 本次盤點主體（藥品搜尋、圖譜查詢、AI 用藥建議、HIS 同步） |
| `his-bridge`（Synaphis） | `v1.35.0`（`main`） | 提供 Vitas 與 Syn 病歷查詢的後端醫囑／藥典資料源 |
| `ENT-list`（Vitas） | `v1.20.0`（`main`） | 住院用藥顯示與藥品詳情連動對象 |

---

## 一、Rixvia 現有查詢與 AI 架構盤點（是不是 GraphRAG？）

目前 Rixvia 內有三套獨立機制，**彼此尚未串接**：

1. **一般搜尋列（前端本地 6 層字面規則 ＋ `MECHANISM_ATC` ＋ Fuse 模糊搜尋）**
   - 位置：`src/App.tsx`（`filteredMedications`）、`src/lib/medicalKeywords.ts`。
   - 優點：`MECHANISM_ATC` 打 `ppi`、`statin`、`incs` 等直接以 ATC 前綴抓出全類在庫藥品；且刻意排除 `sideEffects` 避免查症狀撈到引起該症狀的藥。
   - 可改進處：成分未先建立「去鹽類／水合物／USAN-INN 正規化 token 索引」；且症狀類查詢或本地命中極少時仍需使用者手動點「AI 輔助查詢」，尚未與圖譜檢索自動做混合排序（如 RRF）。
2. **「AI 輔助查詢」按鈕（`kg-search`：屬 Graph-enhanced Retrieval 圖譜檢索，尚非完整 GraphRAG）**
   - 位置：`supabase/functions/kg-search/index.ts`、`supabase/migrations/20261013_kg_bridge.sql`。
   - 流程：查詢詞（附 `SYMPTOM_INDICATIONS` 與 `mechanismKey`）→ OpenRouter `qwen/qwen3-embedding-8b`（4096 維）→ Postgres `kg_search()` RPC 做「向量內積 ＋ `aliases` 字面加分 → 沿 `managed_as`（症狀轉適應症）與 `is_a`（上下位）擴散 1 跳 → 沿 `treats` / `in_class` 取回藥品碼」。
   - 限制：① 只有 Retrieval（檢索排序），沒有把檢索到的子圖／在庫藥單交給 LLM 做 Grounded Generation；② `kg_nodes` / `kg_edges` 是離線建置上傳的靜態快照，新進藥品不會自動進圖譜。
3. **「AI 建議」模式（兩階段 GMR / Groq：Zero-RAG 盲開藥 ＋ 事後硬比對）**
   - 位置：`src/App.tsx` 第 1370–1520 行（`decomposeProblems` → `runRecommendation`）與第 1137–1220 行（`findFormularyMatches`）。
   - 現況：無論走院內 `gmr` 或外部 `groq`，第二階段 Prompt 都**完全沒帶院內在庫候選藥單**，讓模型憑通用醫學知識盲開「學名 ＋ ATC ＋ 途徑」，再由前端 `findFormularyMatches()` 硬對本地藥庫——這是「明明院內有藥／有同類藥卻顯示院內無此品項」的結構性根源。

---

## 二、為何「明明院內有藥，AI 建議卻顯示『院內無此品項』」？（5 個實測根因）

### 1. 給藥途徑硬綁「藥碼首字母」，且規則與院內實際編碼不符（最常誤殺）
實測線上 `medications` 全部 1,824 筆藥品碼的首字母分佈為：
- `I`: 681、`T`: 670、`Z`: 119、`E`: 110、`L`: 70、`S`: 50、`O`: 48、`X`: 29、`R`: 24、`V`: 16、`0`: 6、`H`: 1。
- `src/App.tsx` 第 118–199 行 `DOSAGE_FORM_MAP` / `ROUTE_FORM_LETTERS` 假設的 **`A, B, C, D, F, G, K, P, W, Y` 在線上實際為 0 筆**（院內口服錠／膠囊／粉劑／顆粒多集中於 `T`，藥水／糖漿都在 `L`），並直接造成三大類 100% 誤殺：
  1. **貼片全滅**：程式設 `貼片: ["P"]`（全院 `P` 開頭為 0 筆），但院內貼片（如 `EFTN`、`EFTN1`、`EFTN5` Fentanyl 貼片）實為 **`E` 開頭**。只要模型依 Prompt 規則 6 輸出 `route: "貼片"`，必定回傳空陣列「院內無此品項」。
  2. **耳滴劑全滅**：`ROUTE_ALIASES` 將 `耳用` 歸入 `眼用: ["O"]`，但院內耳滴劑（`STRV` Tarivid Otic、`SOTO` Otozambon Ear drop、`SMCB` Mycomb 耳滴劑）全部是 **`S` 開頭**！模型無論輸出耳用、眼用或外用（`E/K/W`），耳滴劑都會被全數濾掉。此外鼻用外用液（如 `EBMN5` Bosmin 外用）是 `E` 開頭，若模型輸出 `吸入/噴劑`（只准 `S`）也會漏掉。
  3. **`Z` 開頭正式標靶／生物製劑全滅**：`Z` 未列入任何 `ROUTE_FORM_LETTERS`，但線上 119 筆 `Z*` 裡除了 `★[試]` 臨床試驗藥（含 `/Placebo`）之外，還包含大量 `◆` 正式標靶與生物製劑（如 `ZAVA` Avastin、`ZKAD1` Kadcyla、`ZZEJ` Zejula 口服、`ZCST` Cosentyx、`ZCYR` Cyramza、`ZBVN` Bavencio），只要模型指定任何途徑就 100% 被濾光。（註：開放 `Z` 時務必在資料層或過濾層排除 `★[試]` / `Placebo` 臨床試驗品項！）

### 2. `both` 命中後直接丟棄其餘 `namePool`，接著被途徑過濾歸零
見 `src/App.tsx` 第 1152–1160 行與第 1196–1205 行：
- 當同一成分在院內有多種劑型（例如 A 為外用／針劑且剛好有 7 碼 ATC → 進入 `both`；B 為口服錠但院內 ATC 為空或僅 5 碼 → 只在 `namePool` 不在 `both`），程式因 `both.length > 0` 直接 `candidates = both` 丟棄整個 `namePool`。
- 下一步篩選 `route = "口服"` 時 A 被剔除，`pool.length === 0` 直接 `return []`，既不回頭找 `namePool`，也不降級提示「院內有同成分其他劑型」或退回 ATC 5 碼同類替代。

### 3. `SALT_RE` 鹽類／酯類／水合物清單缺漏，導致複方與酯類成分比對失敗
見 `src/lib/formulary.ts` 第 88–119 行：
- `SALT_RE` 目前未涵蓋常見的：`dihydrochloride`（Levocetirizine、Betahistine）、`trihydrate`（Amoxicillin）、`hemihydrate`、`anhydrous`、`furoate`（Mometasone / Fluticasone）、`propionate`、`dipropionate`、`acetonide`（Triamcinolone）、`valerate`、`butyrate`、`axetil`（Cefuroxime）、`pivoxil`、`medoxomil`、`cilexetil`、`proxetil`、`disoproxil`、`alafenamide`、`tosylate`（Niraparib Tosylate）、`mesilate`（英式拼法，目前僅有 `mesylate`）、`citrate`、`succinate`、`ethylsuccinate`、`gluconate`、`lactate`、`nitrate`、`carbonate`、`bicarbonate`、`oxide`、`hydroxide`、`benzoate`、`salicylate`、`sebacate`、`tromethamine`、`trometamol`、`meglumine`、`magnesium`、`zinc`、`disodium` 等。
- 實例：若院內寫 `Amoxicillin trihydrate + Potassium clavulanate`，正規化後殘留 `trihydrate` 變成 `"amoxicillin trihydrate clavulanate"`，與 AI 輸出的 `"amoxicillin clavulanate"` 雙向 `includes` 皆為 `false`。

### 4. 複方僅做整串子字串 `includes`，未拆詞集合且未納入 `bagLabelName`
- `ingredientMatches` 未將 `m.bagLabelName` 納入比對欄位；且複方若成分順序相反（如 `Clavulanate / Amoxicillin`）或中間夾雜規格字詞，整串 `includes` 即失效，應改為正規化後的 **token set 包含比對**。
- 另可補常見拼法正規化：字首 `n-`（`N-acetylcysteine` ↔ `Acetylcysteine`）、`meclizine` ↔ `meclozine`、`ceph-` ↔ `cef-`、`sulph-` ↔ `sulf-`。

### 5. 線上資料庫尚未執行過 HIS 同步，缺少 84 筆院內現行新藥（見下節）

---

## 三、線上 Supabase 與院內即時 HIS 藥檔（`dgdesc`）同步落差實測

於 2026-12-30 直接比對線上 Supabase `medications` 與院內即時 HIS `dgdesc`（`os99_dgdesc` 於 2026-12-29 18:01 更新）：

- **線上 Supabase 現況**：共 **1,824 筆**，100% 為 `status = 'active'`，且 **`his_updated_at` 有值的筆數為 `0` 筆**（`with atc_code` 為 1,739 筆，85 筆無 ATC；`generic_name` 空白 27 筆）。
  - 代表 `scripts/sync-his.mjs` 建置完成後，**尚未在院內正式寫入過線上 Supabase**（院內主機目前無 `.env.sync`、無 Windows 排程）。
- **院內即時 HIS `dgdesc` 現況**：
  - 狀態分佈：`U`=1,236、`I`=350、`R`=90、`H`=11、`N`=4、`L`=4（以上非停用合計 **1,695 筆**）；已停用／暫停／封存：`D`=1,446、`A`=282、`S`=141。
- **具體落差**：
  1. **84 筆院內現行啟用藥品在線上 Supabase 完全缺漏**：包含臨床常用藥如 `TFFM`（Monurol / Fosfomycin）、`D2017`（Zofran）、`-363`（Zyvox / Linezolid）、`IEYL8`（Eylea）、`TEVR`（Evrysdi）等（注意院內亦有少數 `-` 開頭或 `D` 開頭代碼！）。
  2. **213 筆在院內已停用／暫停（`tc = D / S / A`）的舊藥，在線上 Supabase 仍標為 `active`**：尚未寫入 `discontinued` / `suspended` 狀態與 `substitute_code` 替代藥品碼，亦尚未寫入 `renal_dosing`、`tdm_required`、`skin_test_required`、`appearance` 等 HIS 擴充欄位。
  3. **知識圖未連動同步**：`scripts/sync-his.mjs` 目前僅 upsert `medications` 表，未同步增量更新 `kg_nodes` / `kg_edges`，新進藥品在圖譜搜尋中不會出現。

---

## 四、Rixvia 建議升級架構（Best-in-Class Clinical Formulary Search & Grounded RAG）

1. **先跑通院內排程同步 ＋ 試驗藥標記**：
   - 於院內節點配置 `.env.sync`（含 `SUPABASE_URL`、`SERVICE_ROLE_KEY` 與院內 Proxy）並註冊每週排程執行 `scripts/sync-his.ps1`，一次補齊 84 筆新藥與 213 筆停用／替代藥狀態。
   - 同步或前端載入時自動識別 `★[試]` / `/Placebo` 為臨床試驗藥，在 AI 推薦中預設排除。
   - 同步腳本可補一段增量更新 `kg_nodes` / `kg_edges`（對新增或 `indications` / `atc_code` 異動的藥品呼叫 embedding 並建 `in_class` / `treats` 邊）。
2. **將「給藥途徑判斷」從單看藥碼首字母改為多特徵推導**：
   - 綜合 `atcCode`（如 `S02*`=耳用、`S01*`=眼用、`R01A*`=鼻噴/鼻用、`R03A/B*`=吸入、`N02AB03`+貼片=貼片）、藥名／商品名關鍵字（`耳滴`、`Otic`、`Ear`、`貼片`、`Patch`、`Nasal`、`噴`、`外用`、`針`、`Syrup`）與首字母共同判定真實途徑標籤（`po` / `iv` / `topical` / `ophthalmic` / `otic` / `inhalation` / `nasal` / `patch` / `suppository`），並支援 `Z*`（非試驗藥）依實際劑型歸類。
   - 若指定途徑無完全吻合品項但同成分有其他劑型，改為回傳並標註「院內同成分其他劑型」而非直接判「院內無此品項」。
3. **將「AI 建議」升級為 Formulary-Grounded RAG（先檢索院內候選藥單，再讓 LLM 挑選）**：
   - **Step 1（Retrieve）**：第一階段拆出 `mainProblems` 後，前端／後端先併發用 `kg-search` ＋ `MECHANISM_ATC` ＋ 本地適應症檢索，從「院內現行啟用藥庫」為每個問題撈出 20～35 筆真實在庫候選藥單（精簡列：`code | genericName | brandName | 真實途徑/劑型 | 孕婦/腎調/禁忌摘要`）。
   - **Step 2（Grounded Generate）**：將這份「院內可用候選清單」放進第二階段 Prompt，要求模型**優先從清單挑選院內實際有貨的品項並直接輸出 `code`**；僅在清單內完全無合適藥物時才建議院外標準成分並標示院內無此類藥。
   - **Step 3（Deterministic Guardrail）**：前端優先以 `code` 精確對應藥卡，無 `code` 時走修好鹽類 token-set 與多特徵途徑的 `findFormularyMatches()` 備援，並以結構化欄位（孕婦分級、蠶豆症、氣喘、腎功能 `renalDosing`）做確定性安全提示。

---

## 五、附錄：Vitas（`ENT-list`）與 Synaphis（`his-bridge`）可擴充之院內 HIS 藥物欄位實測

目前 `his-bridge/MoClientCore.cs` 對住院用藥（`dspDugList`）與門急住時間軸用藥（`dspOrderList`）僅抽取 `nam`、`dos_qty`+`dos_unt`、`usg`、`route`、`pre_dat`、`adv`。實測院內 Informix 資料表可直接取得以下兩層完整資訊：

### 1. 醫囑層級（`modsc` ＋ `moitm`）
- `modsc` 實測欄位：`ord_no, vsn, map_no, frm_no, div_no, ord_man, ord_dat, ord_hm, ord_loc, tsc, usg, sts, exp_dat, pre_dat, pre_hm, job_typ, job_no, exe_man, exe_dat, exe_hm, exe_wrd, exe_loc, rtt`
- `moitm` 實測欄位：`itm_no, ord_no, seq_no, chg_cod, dos_qty, itm1, itm2, itm3, itm4, exe_qty, nhi_qty, slf_qty, mrk, adv, lnk_typ, lnk_no, nrs_man, nrs_dat, nrs_hm, nrs_sts, chg_no`
- **立即可補的高價值臨床欄位**：
  1. **藥品碼（`chg_cod`）**：讓 Vitas 與 Syn 用藥列可一鍵展開院內藥典詳情或直連 Rixvia（`?q=<chg_cod>`）。
  2. **起迄日與抗生素使用天數（`ord_dat`、`pre_dat`、`exp_dat`、`tsc`）**：住院用藥自動顯示 **Day N**，並可切換檢視「已 DC 停藥紀錄」。
  3. **醫囑性質與實際途徑（`sts`、`job_typ`、`itm1~4`、`adv`）**：區分 **Regular / STAT / PRN / 出院帶藥**、真實給藥途徑（IVD / IVP / IM / SC / NG / PO，取代目前住院用藥僅靠 `map_no` 三分法）與醫師備註 `adv`。
  4. **天數、總量與健保／自費（`exe_qty`、`nhi_qty`、`slf_qty`）** 以及 **開單醫師（`ord_man`）／護理最後給藥時間（`nrs_dat`、`nrs_hm`、`nrs_sts`）**。

### 2. 藥典主檔與病患用藥安全層級（院內 `dg*` 表 ／ `os99_*` ／ `hccalgh`）
- `dgdesc` 實測欄位：`drug_cod, tc, nam, content, pcs_self, dis, ud, slot_no, lng_ord, laubau, sale_typ, price_typ, sale_unit, std_unit, sal_std_r, dose_unit, use_typ, shaking, prn, eat_typ_1, eat_typ_2, ac_pc, m_n, storage, notice, ap_safe_typ, hgh_alt, cln_way, license_no, orig_cntry, orig_place, sub_cod, rtp, rtd, rthm`
- 其他已確認存在之院內表：`dgnam`（學名／商品名）、`dgfomula`（ATC／藥理分類／仿單段落）、`dgdbd3`（日極量 `DM`、腎功能調整 `H1~HD`、安全旗標）、`dginter` / `dgintdoc`（院內藥物交互作用）、`hccalgh`（病患藥物過敏史）。
- 可在 `his-bridge` 新增輕量藥品詳情／過敏與交互作用 API（或直接共用 Rixvia 已同步之藥典快取），讓 Vitas 與 Syn 點擊任一用藥即可查看含量規格、飯前飯後／服法警語、高警訊／管制級別、孕婦分級與腎功能劑量調整。
