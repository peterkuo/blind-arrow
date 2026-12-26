# 專案交接（blind-arrow）

## 目標與使用情境
- 產品名稱：**暗箭難防 / Blind Arrow**（`blind-arrow`）
- 定位：飯局圓桌匿名羅盤指認神器。手機平放餐桌中央，3～10 人輪流單手從圓心朝目標真實座位方向盲滑一刀，離屏即隱形、防誤觸附輕震與機械合成音；滑完按下「揭曉」同步射出向量箭頭並自動圓周聚類最多方位，預設 30% 機率觸發「鏡像反彈盾」翻盤至對向。
- 裝置取向：行動裝置優先（桌機亦支援滑鼠拖曳與鍵盤快捷鍵）。

## 使用者已確認的偏好、專案例外及原因
- 本次為最高授權一條龍自動開發、驗收、本機 Git、GitHub 建倉／Pages 發布、投遞公開目錄佇列、收尾並封存。
- 版號採 `v002 · Beta`（依 `publishing.md` Beta 期規則：完整 `zh-TW` / `en` 介面＋88 題雙語題庫＋18 語系系統殼與 18 語系公開目錄名稱）。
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
- `https://peterkuo.github.io/blind-arrow/version.js` 應回傳 `const RELEASE = 'v002';`

## 統計、搜尋驗證及索引狀態
- GoatCounter：`https://taione.goatcounter.com/count`，僅限正式站 `https://peterkuo.github.io/blind-arrow/` 連線時送出固定路徑 `/blind-arrow/`。
- `robots.txt`、`sitemap.xml` 已備妥；尚未提交 Google Search Console。

## 已測項目與結果、實機待測項目
- **2026-12-26（`v002 · Beta` 依 `docs/REVIEW.md` 修繕 Top 3 與關鍵 Bug）**：
  - 觸控與防誤觸（R099 / R100）：`.pill-btn`、`.seat-stepper`/`.step-btn`、`.mini-btn`、`.danger-btn` 與設定頁 `<select>` 全數拉足 `44×44px`；移除緊貼 `#revealBtn` 下方的無確認 `#clearRoundBtn` 並於 0 刀時隱藏 `.dock-secondary-row` 消除幽靈留白；輪中點擊 `#skipPromptBtn` 改為 3 秒二次點擊確認；滑滿 `state.players` 鎖定圓心不再出現 `6/5`、調降人數低於已滑刀數時阻擋提示避免 `4/3`；圓心外起滑閃爍圓心並提示「請從圓心內朝座位方向滑出」；`#toast` 升級為原生 `popover="manual"`（R098 Top Layer Toast）。
  - 鐘面讀數與精簡介面：新增 `toClockLabel(deg)`，將 `#revealBanner` 與 `#shareResultBtn` 主讀數改為「幾點鐘方向」（括號保留度數點綴），並將頂部常駐 `#shareBtn` 收進「？」頂端。
  - 真・物理反彈、兩區滑動聚類與自訂題庫防呆：`drawArrows` 反彈階段保留中立箭矢不動、僅將中盾熱區箭矢從盾面折返射向對向 `180°`，並補齊並列扇區 `N 箭` 徽章；`clusterArrows` 改為排序角度兩區滑動窗口掃描捕捉 `0°/35°` 跨界共識且不誤吃不重疊並列群組；`#customPromptsInput` 輸入非空自動選中 `custom` 分類，並區分換題庫與僅改人數的 Toast 文案。
  - 驗證結果：`node tools/offline.mjs` 重建離線單檔、`node --test tools/verify.mjs` 17/17 PASS、`stability-lint.mjs blind-arrow --strict` 0 error / 0 warn、`stability-smoke.mjs blind-arrow` 5/5 gates PASS。
- 實機待測：iPhone Safari / Android Chrome 平放餐桌單手盲滑手感、震動回饋與加入主畫面安裝流程。

## 已知限制與下一步
- 本機 GitHub OAuth token 未含 `workflow` scope，CI 設定範本暫存於 `docs/ci-verify.yml.example`；日後補齊 scope 可移回 `.github/workflows/verify.yml`。
- Beta 期僅提供 `zh-TW` / `en` 題文；後續轉正前可補齊其餘 16 語系題庫與 UI 細節並移除 Beta 標記。
