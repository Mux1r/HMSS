# HMSS 醫院藥物查詢系統

院內藥物查詢 PWA:依藥品碼、學名、商品名、中文名、適應症、機轉縮寫(acei、statin、ppi…)搜尋院內藥庫,並提供 AI 症狀分析與用藥建議(比對院內實際品項)。資料存於 IndexedDB,可離線使用、可安裝到主畫面。

## 技術

- React 19 + Vite + Tailwind CSS v4
- 藥品資料:Supabase(前端以 anon key 讀取,首次載入後快取於本地)
- AI:Groq `openai/gpt-oss-120b`(用藥建議)與 `openai/gpt-oss-20b`(問題拆解),使用者自備免費金鑰(App 內有逐步設定引導),由前端直連 Groq;登入 Google 後金鑰綁定帳號

## 本地開發

```bash
npm install
cp .env.example .env.local   # 填入 VITE_SUPABASE_URL、VITE_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:3000
```

```bash
npm run lint   # tsc --noEmit
npm test       # node 自我檢查(formulary / medicalKeywords)
npm run build  # 產出 dist/
```

## 資料匯入

一次性將 `dglist.xlsx` 匯入 Supabase(需 service_role key):

```bash
SUPABASE_URL=... SERVICE_ROLE_KEY=... node scripts/import-excel.mjs dglist.xlsx
```

## 知識圖向量搜尋

「適應症圖譜查詢」呼叫 Edge Function `kg-search`：把查詢轉成向量，比對 `helper` repo 建好的藥物知識圖，
撈出院內適應症有寫到的藥（含同義詞與上下位概念）。不需要使用者金鑰；舊的 Groq 分類/系統比對已移除（按生理系統撈藥太廣）。

- 資料表與比對函式：`supabase/migrations/*_kg.sql`（`kg_nodes` / `kg_edges`，只給 service role 讀）
- Edge Function：`supabase/functions/kg-search/`，secret `OPENROUTER_API_KEY`（向量模型必須與建圖時相同）
- 資料更新：在 helper repo 重建圖後跑 `uv run kg/upload_supabase.py`

## Google 登入(收藏與 AI 金鑰綁定帳號)

使用 Supabase Auth。首次啟用需完成以下設定(只需一次):

1. **建立資料表**:Supabase → SQL Editor,執行 `supabase/migrations/20260924_user_data.sql`。
2. **建立 Google OAuth 用戶端**:Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID(類型選 Web application)。
   - Authorized JavaScript origins:`https://mux1r.github.io`
   - Authorized redirect URIs:`https://<專案代碼>.supabase.co/auth/v1/callback`
   - 若尚未設定 OAuth consent screen,依畫面指示先完成。
3. **啟用 Supabase 的 Google 登入**:Supabase → Authentication → Sign In / Providers → Google,開啟並貼上 Client ID 與 Client Secret。
4. **設定回跳網址**:Supabase → Authentication → URL Configuration
   - Site URL:`https://mux1r.github.io/rixvia/`
   - Redirect URLs:加入 `https://mux1r.github.io/rixvia/`、`https://mux1r.github.io/HMSS/`(舊網址,會跳轉) 與 `http://localhost:3000/`(本地開發)

同步規則:
- 收藏:每台裝置第一次登入時合併本機與帳號收藏,之後以帳號為準;App 回到前景時重新拉取。
- AI 金鑰:帳號已有金鑰就以帳號為準;帳號沒有而本機有,登入時自動存入帳號。
- 登出:收藏與 AI 金鑰一併從該裝置移除(適合公用電腦)。
- 安全性:資料表啟用 RLS,只有本人可讀寫自己的資料;Supabase 專案管理者仍可在後台看到內容。

## 版本號

採 `x.y.z`(大.中.小)語意化版本,**每次更新都要修改** `package.json` 的 `version`(並同步 `package-lock.json`):

| 位數 | 何時遞增 | 範例 |
|---|---|---|
| 大 `x` | 架構或使用方式有重大改變 | 改為使用者自備 AI 金鑰 |
| 中 `y` | 新增功能 | 新增一種搜尋方式 |
| 小 `z` | 錯誤修正、文字或樣式微調 | 修正比對錯誤 |

版本號顯示於「設定」底部。

## 部署

Push 到 `main` 即由 GitHub Actions 自動建置並部署到 GitHub Pages(Supabase 環境變數設定於 repo secrets)。

每次 build 會產出 `version.json`;App 啟動及每次回到前景時比對,有新部署就自動重新載入(開啟即更新)。
