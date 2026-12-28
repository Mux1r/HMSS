# HMSS

## 版本號(每次修改都必須遵守)

- 格式 `x.y.z`(大.中.小),來源為 `package.json` 的 `version`,`package-lock.json` 兩處同步修改。
- 每次提交功能或修正都要遞增版本號:
  - 大 `x`:架構或使用方式重大改變(次版號、修訂號歸零)
  - 中 `y`:新增功能(修訂號歸零)
  - 小 `z`:錯誤修正、文字或樣式微調
- 每次遞增版本號,都要在 `src/changelog.ts` 最上面加一筆更新項目(右上角「幫助」會顯示,`npm test` 會檢查)。
- 版本號經 `vite.config.ts` 注入為 `__APP_VERSION__`,顯示於設定頁。

## 院內造字字型（`HospitalEUDC`）

- 和 `his-bridge`、`tung-dr-helper`、`ENT-list`、`DS` 同一套：`@font-face` 固定 `unicode-range: U+E000-F8FF`，`font-family` 一律把 `"HospitalEUDC"` 排第一。
- 造字對照、缺字補法的完整規則見 `his-bridge` 的 `HANDOVER.md` 8.3：造字一律由 HIS Bridge 轉成標準字，前端不做對照表；[src/index.css](src/index.css) 另有一行 `text=` 補 Noto Sans TC 缺的字，要和其他專案一致。

## 常用指令

- `npm run lint`:型別檢查
- `npm test`:自我檢查
- `npm run build`:建置(同時輸出 `dist/version.json`,供開啟即更新比對)

## 開啟即更新

- [src/lib/appUpdate.ts](src/lib/appUpdate.ts) 由 Rix、Luna、Vitas 共用同一份，改了三邊要一起改；Syn 是 `his-bridge/web/index.html` 裡的對應版本（比對 `/api/page-version`）。
- 打開、切回來、或閒置時比對 `version.json`，有新版就重新載入；離開滿 30 分鐘回來一律重新載入。有打到一半的內容、處理中、雲端還沒存完，或讀不到版本時不重新載入。
- **新增會自動儲存的輸入欄要標 `data-autosave`**：邊打邊存或搜尋框用 `"live"`，離開欄位才存用 `"blur"`。沒標的會被當成草稿，打過字後就不會自動更新。
- 轉圈圖示用 `animate-spin` 或 `aria-busy="true"`，更新程式靠它判斷是否處理中。
