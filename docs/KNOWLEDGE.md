# Blind Arrow 專案知識庫

## 🎯 願景、憲法與真人原話（神聖不可動）
- 定位：S 級飯局圓桌匿名羅盤指認工具（`blind-arrow`｜暗箭難防｜Blind Arrow）。
- 核心玩法：手機平放餐桌中央、零打字、100% 離線。3～10 人輪流從圓心盲滑指認座位方向，離屏即隱形、防誤觸最小距離＋輕震；全桌滑完按下「揭曉」同步射出高對比向量箭頭並自動圓周聚類最多方位；預設 30% 機率觸發「鏡像反彈盾」將焦點反彈至對向。
- 品味底線：嚴守 `webapp-kit/docs/TASTE.md` — 精密航海羅盤／儀表板高對比質感、統一線條感 SVG 圖示、禁用廉價 emoji 當主介面圖示與浮誇霓虹。

## 💡 給人看的技術真相與決策依據
- **為什麼盲滑防偷看？**：拖曳過程中預設只縮放圓心「非方向性張力環」（不畫粗大箭頭方向線），手指一離屏軌跡立刻 0ms 清除；若玩家想微調手感，可在「？」開啟「微弱短弧提示」。
- **為什麼角度聚類採滑動圓周窗口？**：圓桌上 3～10 人實際角度有誤差，用固定扇區容易跨界拆分票數；改以每支箭頭為中心掃描 `±min(28°, max(16°, 360°/N × 0.46))` 圓周窗口並計算圓周平均角度，即使大家偏左偏右 10° 仍能精準聚類。
- **為什麼預設深海航圖 `slate`？**：聚餐／居酒屋桌面環境通常偏暗，深色低彩度航圖盤面＋象牙白大字題目可減少刺眼白光並凸顯箭簇與琥珀銅反彈盾；「？」偏好設定提供切換日光紙感 `light`。
- **為什麼不保存當輪箭矢？**：避免聚會結束後手機留存誰指認了誰的方位紀錄，守住零上傳、無社死隱私底線。
- **Beta 期語系取捨**：完整交付 `zh-TW` / `en` 雙語 UI 與 88 題雙語題庫，18 語系系統殼與 `tools/directory-names.json` 完整齊全。

## ⭐ 核心決策與踩坑解法
- `history.mjs` 靜態隔離要求所有 `localStorage` 呼叫採標準 `localStorage.getItem/setItem/removeItem(` 形態，禁用動態屬性存取。
- 音訊採純 WebAudio 合成（棘輪點擊、箭簇離弦、金屬反彈），無外部音檔，並於 `visibilitychange` / `pagehide` 主動 `suspend()` 回收資源。

## 📥 近期收件區
- （2026-12-25）完成 `v001 · Beta` 上線：`https://github.com/peterkuo/blind-arrow`（部署提交 `d0d940f5d47c71bcb10888bfe1f9a0e323cff0de`）、GitHub Pages `https://peterkuo.github.io/blind-arrow/`（API `status: built`，本機直連 `github.io` 逾時待外網或瀏覽器抽驗）、公開目錄佇列 `id=27` 已投遞（`pending`）。
- （2026-12-25）踩坑：本機 GitHub OAuth token 未含 `workflow` scope，推 `.github/workflows/verify.yml` 會被拒；CI 設定範本改存 `docs/ci-verify.yml.example`。
- （2026-12-25）踩坑：SVG `viewBox="-12 -12 424 424"` 讓 `12時/3時/6時/9時` 零壓線，並需同步修正 `clientToSvg` 座標偏移與把 `N 箭` 徽章放於扇區外緣（`r=155`、箭尖 `r=136`）以避免重疊。
