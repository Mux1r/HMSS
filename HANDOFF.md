# Rixvia（HMSS）交接：僅餘 HIS → Supabase 藥典同步設定

v3.35.0 已完成原交接檔中所有程式碼項目（含 5 項比對根因修復、排除臨床試驗藥、多特徵途徑推導、`?q=` 網址串接、Grounded RAG 與單次自適應 AI 建議／鑑別診斷模式），皆已通過 `tsc --noEmit` 與 `npm test`。

## 唯一待辦（需你的個人電腦或 `.env.sync` 金鑰）

1. 本機 `D:\Pan\HMSS\.env.sync` 尚未建立（院內電腦未存放 Supabase Service Role Key）。
2. 在已有 `.env.sync` 的環境（或在院內電腦補建 `D:\Pan\HMSS\.env.sync`，填入 `SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY`，並確認連得到 `his-bridge`／Informix）：
   ```bash
   cd D:\Pan\HMSS
   npm run sync:his
   ```
3. 確認同步成功並補齊院內缺漏品項（如部分 `E*`/`S*`/`Z*` 藥品與最新 ATC／適應症）後，即可刪除此交接檔。
