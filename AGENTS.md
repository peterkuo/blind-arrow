# Blind Arrow 專案規範

- 使用繁體中文（台灣）。
- 本專案為獨立 Git 儲存庫（`C:\projects\webApp\blind-arrow`），不可在上層 `webApp` 目錄建 Git。
- 共通規範來源為同層 `../webapp-kit`（`AGENTS.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`、`docs/TASTE.md`）；離線備援快照位於 `docs/WEBAPP-RULES.md`。
- 產品定位：飯局圓桌匿名羅盤指認工具（手機平放餐桌中央、零打字、100% 離線、純靜態零外部 CDN）。
- 視覺原則：嚴守 `TASTE.md`，採精密航海羅盤／儀表板高對比風格（預設深海航圖 `slate`，可切日光紙感 `light`），統一線條感 SVG 圖示，禁用廉價 emoji 當主介面圖示與霓虹花俏特效，數字採 `tabular-nums` 等寬排版。
- Beta 標記：首發版號為 `v001 · Beta`，繁體中文（`zh-TW`）與英文（`en`）為完整介面＋88 題雙語題庫，18 語系系統殼與 `tools/directory-names.json` 完整齊全；轉正時再補齊其餘 16 語系題庫並依 `publishing.md` 移除 Beta 標記與升版。
- 隱私底線：箭矢角度與當輪指認結果**絕不寫入 `localStorage`、URL 或統計**；僅儲存人數、題庫偏好、自訂題目與介面設定（`schemaVersion: 1`）。
- 預覽與測試指令：
  - `node tools/prepare-preview.mjs`
  - `node tools/preview.mjs`
  - `node --test tools/verify.mjs`
  - 共用庫：`node tools/stability-lint.mjs blind-arrow`、`node tools/stability-smoke.mjs blind-arrow`
