# 專案交接（blind-arrow）

## 目標與使用情境
- 產品名稱：**暗箭難防 / Blind Arrow**（`blind-arrow`）
- 定位：飯局圓桌匿名羅盤指認神器。手機平放餐桌中央，3～10 人輪流單手從圓心朝目標真實座位方向盲滑一刀，離屏即隱形、防誤觸附輕震與機械合成音；滑完按下「揭曉」同步射出向量箭頭並自動圓周聚類最多方位，預設 30% 機率觸發「鏡像反彈盾」翻盤至對向。
- 裝置取向：行動裝置優先（桌機亦支援滑鼠拖曳與鍵盤快捷鍵）。

## 使用者已確認的偏好、專案例外及原因
- 本次為最高授權一條龍自動開發、驗收、本機 Git、GitHub 建倉／Pages 發布、投遞公開目錄佇列、收尾並封存。
- 版號採 `v001 · Beta`（依 `publishing.md` Beta 期規則：完整 `zh-TW` / `en` 介面＋88 題雙語題庫＋18 語系系統殼與 18 語系公開目錄名稱）。
- 預設主題採深海航圖 `slate`（降低餐桌昏暗燈光眩光），「？」設定中可切日光紙感 `light`。

## 檔案分工、資料保存、版本與快取機制
- 核心程式：`index.html`、`style.css`、`app.js`、`prompts-data.js`、`locales.js`、`version.js`、`site.js`、`download.js`、`versions.js`、`sw.js`、`offline.html`
- 靜態資源與清單：`icons/app-{180,192,512}.png`、`manifest.webmanifest`、`robots.txt`、`sitemap.xml`、`history/index.json`
- 工具與測試：`tools/icons.mjs`、`tools/offline.mjs`、`tools/prepare-preview.mjs`、`tools/preview.mjs`、`tools/history.mjs`、`tools/publish.mjs`、`tools/directory-names.{json,mjs}`、`tools/verify.mjs`、`tools/smoke.mjs`、`docs/ci-verify.yml.example`（因目前本機 GitHub OAuth token 未含 `workflow` scope，CI 範本先留於 `docs/`）
- 資料保存：僅保存介面與偏好設定（`blind-arrow.state.v1`，`schemaVersion: 1`），絕不保存當輪箭矢角度。
- Service Worker：`manual`（主畫面手動更新）與 `browser`（瀏覽器自動更新）雙快取隔離，並支援 R037 `from=webApps`。

## 單檔離線版產生與驗收、授權和素材來源
- `offline.html` 由 `node tools/offline.mjs` 產生，零外部連線與統計。
- 圖示由 `tools/icons.mjs` 原創向量距離場演算法繪製，無第三方圖片／音檔／字型依賴。
- MIT License © 2026 TaiOne，詳見 `docs/RIGHTS.md`。

## 本次更新的通用偏好與範本同步狀態
- 2026-12-25：依最新 `webapp-kit` 規範（`AGENTS.md`、`docs/TASTE.md`、`publishing.md`、`docs/LOCKING.md`）新建獨立專案，並匯出 `docs/WEBAPP-RULES.md` 快照。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- Local 測試清單：已登記（`catalog.mjs --add blind-arrow`，並已觸發 `--refresh`）
- GitHub 公開目錄佇列：已投遞（`directory-queue` id=27，`status: pending`，`v001`，`d0d940f5d47c71bcb10888bfe1f9a0e323cff0de`，`https://peterkuo.github.io/blind-arrow/`）

## 本機預覽、測試、建置及發布指令
- `node tools/icons.mjs`
- `node tools/prepare-preview.mjs`
- `node tools/preview.mjs`（手機測試加 `--lan`）
- `node --test tools/verify.mjs`
- 共用庫：`node tools/stability-lint.mjs blind-arrow`、`node tools/stability-smoke.mjs blind-arrow`

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/blind-arrow`（已公開建立，初始部署提交 `d0d940f5d47c71bcb10888bfe1f9a0e323cff0de`）
- 分支：`main`（Pages 來源：`main` 根目錄，`https_enforced: true`）
- 正式網址：`https://peterkuo.github.io/blind-arrow/`（GitHub API Pages build #1503022717：`status: built`，`error: null`，`updated_at: 2026-12-25T09:56:58Z`）

## 如何查核線上版本與本機待發布內容
- `git rev-parse HEAD` 與 `git ls-remote origin refs/heads/main`
- `https://peterkuo.github.io/blind-arrow/version.js` 應回傳 `const RELEASE = 'v001';`

## 統計、搜尋驗證及索引狀態
- GoatCounter：`https://taione.goatcounter.com/count`，僅限正式站 `https://peterkuo.github.io/blind-arrow/` 連線時送出固定路徑 `/blind-arrow/`。
- `robots.txt`、`sitemap.xml` 已備妥；尚未提交 Google Search Console。

## 已測項目與結果、實機待測項目
- `node --test tools/verify.mjs`：17/17 PASS（18 語系殼、Beta 頁首、88 題無重複、離線單檔、`sw.js`、`preview.mjs`、GoatCounter、R037、`history.mjs` 隔離、R2 基線）
- `stability-lint.mjs blind-arrow --strict`：PASS（0 error, 0 warn）
- `stability-smoke.mjs blind-arrow`：PASS（5/5 gates：clean-load / corrupt-storage / viewports-overflow / offline-mode / rapid-clicks）
- 深度 CDP 互動檢查：12/12 PASS（手機 `390x844` 與桌機 `1280x800` 零溢位、短滑防誤觸取消、3 次盲滑離屏即隱形、撤銷上一刀、100% 鏡像反彈盾觸發、自訂貼題、`ar` RTL、`de` 長字、`file://offline.html`、0 console error / 0 pageerror）
- 視覺截圖確認：已完成（深海航圖精密羅盤、外圈 `12時/3時/6時/9時` 零壓線、扇區 `3 箭` 標章零重疊）
- Pages 連線狀態：GitHub API 確認 `status: built`（`d0d940f5d47c71bcb10888bfe1f9a0e323cff0de`）；本機當下對 `peterkuo.github.io` 連線（IPv4/IPv6 curl）發生逾時（與同機其他 App 相同網路現象），未完成本機端到端 HTTP 內容回讀。
- 實機待測：iPhone Safari / Android Chrome 平放餐桌單手盲滑手感、震動回饋與加入主畫面安裝流程。

## 已知限制與下一步
- 本機 GitHub OAuth token 未含 `workflow` scope，CI 設定範本暫存於 `docs/ci-verify.yml.example`；日後補齊 scope 可移回 `.github/workflows/verify.yml`。
- Beta 期僅提供 `zh-TW` / `en` 題文；後續轉正前可補齊其餘 16 語系題庫與 UI 細節並移除 Beta 標記。
