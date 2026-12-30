# Rixvia（HMSS）交接：僅餘 HIS → Supabase 藥典同步設定

v3.35.1 已完成原交接檔中所有程式碼項目（含 5 項比對根因修復、排除臨床試驗藥、多特徵途徑推導、`?q=` 網址串接、Grounded RAG、單次自適應 AI 建議／鑑別診斷模式，以及 `sync:his` 環境變數相容），皆已通過 `tsc --noEmit` 與 `npm test`。

## 唯一待辦（需同時具備 `O:\runtime\EXE\os99_*` 院內藥檔與 Supabase Service Role Key）

1. 本機 `D:\Pan\HMSS\.env.sync` 尚未建立（院內電腦未存放 Supabase Service Role Key；而個人電腦無掛載院內 `O:\runtime\EXE` 網路磁碟）。
2. 在可存取 `O:\runtime\EXE` 的院內電腦（或將 `os99_*` 快照帶到個人電腦並加上 `--dir <快照資料夾>`），建立 `.env.sync` 填入 `SUPABASE_URL`（或沿用 `.env` 的 `VITE_SUPABASE_URL`）與 `SERVICE_ROLE_KEY`（亦相容 `SUPABASE_SERVICE_ROLE_KEY`），再執行：
   ```bash
   cd D:\Pan\HMSS
   npm run sync:his
   ```
3. 確認同步成功並補齊院內缺漏品項（如部分 `E*`/`S*`/`Z*` 藥品與最新 ATC／適應症）後，即可刪除此交接檔。
