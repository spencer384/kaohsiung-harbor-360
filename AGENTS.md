# AGENTS.md — 《打狗時光機》Agent 接續開發指引

> 給接手開發的 AI agent / 工程師：先讀本檔，再讀 `docs/DEVELOPMENT.md`（模組細節），
> 最後才需要打開原始碼。專案說明（給使用者）見 `README.md`。

## 專案一句話

高雄港 360° 古今對比互動網頁：在同一座標原地切換四個年代（1880 打狗、1930 哈瑪星、1980 加工出口區、2020 高雄港），
支援任意兩年代分割對照、跟船模式、老鷹巡航、運鏡導覽、百年蛻變播放、程序合成音效與畫質分級。
所有 3D 與音效皆程序化生成，**無外部模型／圖片／音檔相依**。

## 快速開始

```bash
npm install
npm run dev        # 開發伺服器 http://localhost:5173
npm run typecheck  # tsc --noEmit（無測試套件，型別檢查即主要驗證）
npm run build      # tsc && vite build → dist/（純靜態部署）
npm run preview    # 預覽建置結果 http://localhost:4173
```

技術棧：Vite 5 + TypeScript 5.5（strict）+ Three.js 0.165（WebGL2），入口 `index.html` → `src/main.ts`，
壓縮使用 terser（設定見 `vite.config.ts`）。建置產物 gzip 約 152.5KB，幾乎全為 three.js 本體——
不要為了幾 KB 刪功能；若新增大型相依，請先評估體積。

## 已知環境坑（Windows）

- `npm run build` 可能因 esbuild 清理系統暫存檔被拒而失敗。解法：在同一 shell 先執行
  `New-Item -ItemType Directory -Force .tmp | Out-Null; $env:TEMP="$PWD\.tmp"; $env:TMP=$env:TEMP` 再建置。
- `tsc` 的 `outDir` 為 `dist/`，所以 `dist/` 會同時混有 tsc 輸出與 vite 產物，屬既有設定；
  部署只需要 `dist/index.html` 與 `dist/assets/**`。
- 此工作區資料夾權限曾被 Windows ACL 擋下（已修復）；若再出現寫入被拒，先確認資料夾權限再懷疑程式。

## 架構地圖（src/）

```
main.ts                  組裝中心：四年代場景快取、主迴圈、模式狀態機、所有回呼接線
config/
  eras.ts                EraId、EraConfig（光照/霧/天空/水色/音效權重/UI 色）與四年代參數
  coordinates.ts         WGS84 ↔ 本地公尺座標（原點 22.6155, 120.2785）
  landmarks.ts           地標資料（座標、年代、說明）
core/
  SceneManager.ts        Renderer 封裝、resize、`renderSingle` / `renderSplit`（scissor 分割）
  TimeWeatherSystem.ts   每年代的天空漸層、太陽、霧、天候（晴/多雲/雨）、陰影、可鎖定時刻
  WaterShader.ts         水面 ShaderMaterial（update/setFog/setSkyColor/setColor）
  CameraController.ts    OrbitControls 封裝：flyTo、setTopDown、resetHome、getAzimuthDeg
  AudioEngine.ts         Web Audio 程序合成：setEraMix / setCompareCrossfade / setHeightFactor / setMuted
  QualitySettings.ts     畫質分級（自動偵測 + FPS 看門狗），即時套用不需重整
world/
  TerrainBuilder.ts      地形（parametric 高程）、terrainHeightAt(x,z)
  EraSceneBuilder.ts     逐年代場景組裝（分幀建置避免卡頓），update(dt, eras)
  landmarks/             各年代地標與載具幾何（historic.ts / modern.ts / index.ts）
modes/
  BoatController.ts      跟船模式（WASD/方向鍵、Space 停船環看）
  BirdController.ts      老鷹巡航（circle/cursor/explore 子模式）
  TourDirector.ts        四段運鏡導覽（onProgress / onEnd 回呼）
ui/
  HudManager.ts          全部 HUD：時代列、對照拉霸、視角列、時鐘、畫質面板、排序彈窗
  MinimapCanvas.ts       Canvas 2D 小地圖（左下角）
  LandmarkOverlay.ts     地標點擊圖鑑
```

## main.ts 關鍵行為（改動前必讀）

- **四年代場景預先建置**：`eraBundles` 快取每年代 `{ scene, tw, water }`，初始化時全部建立（避免切換/蛻變卡頓）；`visibleEraIds()` 決定單一或對照時實際渲染與更新的年代。
- **分割比例語意**：`renderSplit` 的 `ratio` = **左側畫面寬度比例**（clamp 0.02–0.98）。HUD 拉霸 0–100 除以 100 傳入；音效 `setCompareCrossfade(ratio)` 與逐年代 `tw.setCompareCrossfade(ratio)` 用同一語意。
- **模式互斥**：`normal / boat / bird` 三模式互斥，切換時同步 `hud.setMode`、停用 orbit、停導覽與蛻變；`boat`/`bird` 的物件經 `attachModeObjects()` 掛進目前作用中場景（對照時掛左側）。
- **播放蛻變（morph）**：`toggleMorph()` 開啟對照 + 自動緩旋，`updateMorph` 以三角波在四年代間來回橫越（剩餘段落留邊距 smoothstep），並即時同步 HUD 拉霸與三處 crossfade。
- **時刻鎖定**：HUD 時刻快捷呼叫 `tw.setPresetHour(hour|null)`（null = 自動流動），對所有作用中年代套用；`timePresetHour` 供新建立的 bundle 初始化。
- **畫質接線**：`quality.onChange = applyQuality`；`applyQuality()` 設定像素比上限、逐年代 `tw.setShadowMapSize`，並經 `pushQualityInfo()` 回推 HUD。主迴圈呼叫 `quality.observe(dt)` 餵 FPS 看門狗。
- **主迴圈節流**：水面以畫質 preset 的 `waterEvery` 隔幀更新（順便注入雨勢/霧/天空色）、小地圖以 `minimapEvery` 重繪、HUD 時鐘每 6 幀、畫質資訊每 30 幀同步。

## 新增功能的標準路徑

1. **新 HUD 控制**：在 `HudManager` 的 `HudCallbacks` 加 **optional** 回呼（`onXxx?()`）→ 在該控制的事件處理呼叫 → 在 `main.ts` 接線（勿直接刪改既有必填回呼）→ 若需狀態同步，在 `HudManager` 加對應 `setXxx()` 公開方法，主迴圈或狀態切換處呼叫。
2. **新視角**：`HudManager.ViewpointId` 加 id → `main.ts` 的 `gotoViewpoint()` 加 case（相機位置參數為本地公尺座標）。
3. **新年代地標**：先在 `config/landmarks.ts` 加資料，幾何放 `world/landmarks/` 並在 `EraSceneBuilder` 依年代掛載；座標一律走 `coordinates.ts` 轉換。
4. **新畫質參數**：改 `QualitySettings.QUALITY_PRESETS` 與 `effective()` 合併邏輯，並確認 `main.ts` 的 `applyQuality()` 有套用、HUD 面板（`QualityInfo`）有呈現。

## 約定

- 註解與 UI 文字使用繁體中文；程式識別字沿用既有英文命名慣例。
- 保持程序化生成原則：不引入外部模型/圖片；新材質以顏色與幾何表達。
- 改動公開 API（`HudCallbacks`、`QualitySettings`、`TimeWeatherSystem`、`WaterShader`）後：
  1. 跑 `npm run typecheck` 與 `npm run build`；2. 更新本檔與 `docs/DEVELOPMENT.md` 對應章節。
- 檔案超過 ~700 行優先拆分（HudManager 已注意此上限）。

## 目前狀態與已知缺口

- 功能面完整：四年代、對照、導覽、跟船、老鷹、蛻變播放、畫質分級、時刻鎖定、靜音、全螢幕、小地圖、圖鑑皆已接線。
- 無自動化測試（無 test script）；驗證方式 = typecheck + build + `npm run dev` 手動檢查（見 DEVELOPMENT.md 檢查清單）。
- 瀏覽器互動未被自動驗證（拖曳分隔線、WASD 開船等需人工確認）。
- 包體 gzip 152.49KB，略高於早期 152KB 目標（+0.3%），判定為 three 本體下限，不再為此刪功能。
- 地形為參數化高程原型；`TerrainBuilder` 預留 Heightmap PNG 載入介面，尚未實作。

## 驗證檢查清單（交接前跑一遍）

```bash
npm run typecheck
npm run build
npm run preview   # 或 npm run dev
```
- [ ] 畫面無 console error、首屏正常渲染
- [ ] 四年代切換、對照拉霸拖曳（含左右極值 2%/98% 不破圖）
- [ ] 播放蛻變可啟停、拖曳畫面會停止蛻變
- [ ] 跟船 WASD、老鷹巡航、導覽播放/結束
- [ ] 畫質切換（自動/流暢/均衡/精細）即時生效、時刻鎖定與恢復流動
- [ ] 靜音、全螢幕、H 鍵隱藏 UI
