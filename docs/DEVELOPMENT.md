# 開發說明 — 《打狗時光機》高雄港 360° 古今對比

> 本文件給接手開發的人（或 agent）看。給 agent 的精簡交接指引見根目錄 `AGENTS.md`，
> 使用者說明見 `README.md`。本文件著重：環境如何跑、程式如何組織、重要機制與慣例、除錯入口。

## 1. 專案概覽

| 項目 | 內容 |
|---|---|
| 類型 | 純前端互動網頁（無後端、無外部資源） |
| 技術棧 | Vite 5、TypeScript 5.5（strict）、Three.js 0.165（WebGL2）、terser |
| 入口 | `index.html` → `src/main.ts` |
| 部署 | `npm run build` 後 `dist/` 靜態托管即可 |
| 授權素材 | 地形高程參數化近似（內政部 20m 網格 DEM 開放授權）、岸線 OSM（ODbL），見 README |

核心體驗：同一座標原地切換四個年代（1880s / 1930s / 1980s / 2020s），或任意兩年代分割對照；
影像與音效全部程序化合成（WebGL + Web Audio），無任何外部模型、圖片、音檔。

## 2. 開發環境

前置：Node.js 18+。

```bash
npm install        # 安裝相依（three、vite、typescript、terser 等）
npm run dev        # http://localhost:5173
npm run typecheck  # 僅型別檢查
npm run build      # typecheck + 建置至 dist/
npm run preview    # http://localhost:4173（看建置結果）
```

Windows 注意事項：

- 建置可能因 esbuild 清理系統暫存檔被拒而失敗；將 `TEMP`/`TMP` 指向工作區內目錄後重跑：
  ```powershell
  New-Item -ItemType Directory -Force .tmp | Out-Null
  $env:TEMP = "$PWD\.tmp"; $env:TMP = $env:TEMP
  npm run build
  ```
- `tsc` 的輸出與 vite 產物共用 `dist/`：部署只取 `dist/index.html` + `dist/assets/**`，其餘 tsc 檔可忽略。
- 沒有自動化測試；驗證流程 = `typecheck` → `build` → 開 dev/preview 手動檢查（清單見 `AGENTS.md`）。

## 3. 程式結構

```
index.html                  入口頁（canvas#canvas + 模組腳本）
src/
  main.ts                   組裝中心：場景快取、主迴圈、狀態機、全部接線（改功能先看這裡）
  config/
    eras.ts                 四年代參數 EraConfig（光照/霧/天空/水色/音效權重/UI 色）
    coordinates.ts          WGS84 ↔ 本地公尺座標轉換（原點 22.6155N, 120.2785E）
    landmarks.ts            地標資料表（名稱、年代、座標、史料說明）
  core/
    SceneManager.ts         Renderer、resize、renderSingle/renderSplit（scissor 分割渲染）
    TimeWeatherSystem.ts    每年代獨立的天空/太陽/霧/天候/陰影系統
    WaterShader.ts          水面 ShaderMaterial（波浪、霧色、天空反射、雨勢）
    CameraController.ts     OrbitControls 封裝（flyTo、俯瞰、復位、方位角）
    AudioEngine.ts          Web Audio 程序合成（海浪/海風/海鳥/汽笛/吊車/車流等層）
    QualitySettings.ts      畫質分級：自動偵測 + FPS 看門狗，localStorage 持久化
  world/
    TerrainBuilder.ts       參數化地形 + terrainHeightAt(x, z) 高程查詢
    EraSceneBuilder.ts      依年代組裝場景物件（分幀建置，update(dt, eras)）
    landmarks/
      index.ts              地標幾何匯出聚合
      historic.ts           歷史年代建築與船隻（燈塔、站房、倉庫、戎克船、蒸汽船、火車…）
      modern.ts             現代地標（85 大樓、高雄市音樂中心、大港橋、郵輪碼頭…）
  modes/
    BoatController.ts       跟船模式：WASD/鍵盤駕駛、Space 停船環看、岸線防撞
    BirdController.ts       老鷹巡航：circle / cursor / explore 三子模式
    TourDirector.ts         四段運鏡導覽（進度與結束回呼）
  ui/
    HudManager.ts           全部 HUD DOM（樣式以 <style> 注入，無外部 CSS）
    MinimapCanvas.ts        左下角 Canvas 2D 小地圖
    LandmarkOverlay.ts      地標圖鑑覆蓋層
```

## 4. 座標系統

- 原點：WGS84 (22.6155, 120.2785)（高雄港第一港口一帶），所有場景座標為原點起算的**公尺**。
- `wgs84ToLocal(lat, lon, alt?)` / `localToWgs84(x, z, y?)` 為唯一轉換入口，勿自行換算。
- Three.js 軸向：`+x` 東、`-z` 北、`+y` 上。地標資料在 `config/landmarks.ts` 以經緯度填寫，建置時轉換。
- 高程查詢統一走 `terrainHeightAt(x, z)`，建築/船隻貼地時勿另寫高度公式。

## 5. 四年代場景系統

每個年代是一個獨立的 `THREE.Scene`，由 `main.ts` 的 `getEraBundle(era)` 延遲建立並快取：

```ts
interface EraBundle { scene: THREE.Scene; tw: TimeWeatherSystem; water: WaterShader }
```

- 初始化時四年代**全部預建**（`for (const e of ERAS) getEraBundle(e.id)`），避免切換年代或播放蛻變時卡頓。
- 單一模式只更新/渲染 `currentEra`；對照模式更新 `compareLeft/compareRight`（見 `visibleEraIds()`）。
- `EraSceneBuilder` 以分幀方式逐年代建置物件（`update(dt, eras)`），建置未完成前該年代地形/建築會陸續出現——屬預期行為，屬正常載入過程。
- 年代參數（光照、霧、水色、音效權重）集中在 `config/eras.ts` 的 `ERAS`，調整視覺優先改這裡，不要散落各模組寫死。

## 6. 對照渲染與比例語意（易錯，必讀）

`SceneManager.renderSplit(leftScene, rightScene, camera, ratio)` 以 `setScissor` 分左右兩半渲染，
**`ratio` = 左側畫面寬度比例**，經 clamp 0.02–0.98（避免 0 寬 scissor 破圖）。

同一語意貫穿全域，改動時三處必須一致：

| 位置 | 語意 |
|---|---|
| HUD 拉霸 | `onCompareRatio(r)`，r 為 0–1（UI 滑桿 0–100 ÷ 100） |
| `renderSplit` 的 `ratio` | 左側寬度比例 |
| `AudioEngine.setCompareCrossfade(leftRatio)` | 左年代音量權重 |
| `TimeWeatherSystem.setCompareCrossfade(leftRatio)` | （預留/同步用，與上同值） |

罕見但重要：分割渲染下左右兩側共用同一相機，水面/霧效以**右側年代**為準同步 HUD 時鐘顯示（主迴圈取 `compareRight` 的 tw）。

## 7. 模式狀態機（main.ts）

三種操作模式互斥：`normal`（自由 orbit）、`boat`（跟船）、`bird`（老鷹巡航）。

- 切換經 `setMode(next)` 統一處理：啟停控制器、同步 `hud.setMode`、非 normal 時停導覽/停 orbit。
- `boat` / `bird` 的可視物件經 `attachModeObjects()` 重新掛載到作用中場景（單一模式為 `currentEra`，對照模式為左側），目的是讓兩模式在任何年代下都有效。
- 導覽（`TourDirector.isPlaying`）與蛻變播放（`morphPlaying`）互斥：啟動其一會停另一；使用者拖曳畫面（`cameraController.onUserInteract`）會取消導覽與蛻變並同步 HUD 播放按鈕狀態。

### 播放蛻變（morph）

`toggleMorph()` → 開啟對照、相機自動緩慢旋轉、`updateMorph(dt)` 以三角波（來回 30 秒 × 2）橫越四年代：
段落內比例經邊距 smoothstep，段切換時更新左右年代膠囊、音效 crossfade 與模式物件掛載。
每幀同步 `hud.setCompareRatio` 讓拉霸跟著動。

## 8. 相機與快捷視角

- `CameraController` 包覆 OrbitControls：`flyTo(pos, target, 秒)`、`setTopDown()`、`resetHome()`、`stopOrbit()`、`getAzimuthDeg()`、`onUserInteract` 回呼（拖曳/縮放時觸發）。
- HUD 視角快捷（`ViewpointId`）：`top` 俯瞰、`mid` 中景、`harbor` 港景、`water` 水面、`east/inner/west/outer` 方位景，
  在 `main.ts` 的 `gotoViewpoint()` 以 `flyTo` 實作，位置為本地公尺座標。
- 縮放快捷：`setCameraDistance(d)`（clamp 120–9000m）、`zoomBy(factor)`、`onResetZoom` 回到 2600m。

## 9. 時間與天候系統（TimeWeatherSystem）

每年代各有一個實例（掛在該年代場景），負責：天空漸層、太陽方位/光色、霧色與密度、天候狀態、陰影。

- 自動流動：時刻隨時間推進（一天約 3 分鐘），`setEra(era)` 依年代設定起始時刻；HUD 時鐘由主迴圈每 6 幀以作用中年代 `getHour()`/`getWeather()` 同步。
- 時刻鎖定：`setPresetHour(hour | null)` — 傳小時數鎖定在該時刻，傳 `null` 恢復流動（HUD 時刻快捷列用）。主迴圈會對所有作用中年代套用相同鎖定值。
- 天候：`WeatherKind = clear | cloudy | rain`，`setWeather()` 切換；雨勢強度 `getRainIntensity()` 會被餵給水面 Shader 與音效。
- 陰影：`setShadowMapSize(px)`（0 = 關閉），由畫質系統統一驅動，見 §11。
- 水面同步：主迴圈在更新水面時一併餵入 `sunDirection()`、`getRainIntensity()`、`getFogColor()/fogDensity()`、`getSkyTop()`，確保水面與天空/霧一致。

## 10. 音效系統（AudioEngine）

Web Audio 程序合成，無音檔：海浪、海風、海鳥、蒸氣笛/火車、碼頭裝卸、柴油引擎、吊車、車流、輕軌、人聲等層，各年代權重定義在 `config/eras.ts` 的 `audio` 欄位。

- `setEraMix(weights, crossfade)`：單一模式混音。
- `setCompareCrossfade(leftRatio)`：對照模式以左側比例交叉淡入兩年代。
- `setHeightFactor(0..1)`：依相機高度調整（主迴圈以 `camera.y / 700` clamp 傳入）。
- `setMuted(bool)`：HUD 喇叭開關；首次使用者互動後才啟動 AudioContext（瀏覽器自動播放政策）。

## 11. 畫質分級（QualitySettings）

分級即時套用、**不需重整**。設定存在 localStorage（鍵 `tg-quality-tier`）。

| 等級 | 像素比上限 | 陰影貼圖 | 水面更新 | 小地圖重繪 |
|---|---|---|---|---|
| 流暢 low | 1.0 | 關閉 | 每 3 幀 | 每 3 幀 |
| 均衡 medium | 1.5 | 1024 | 每 2 幀 | 每 2 幀 |
| 精細 high | 2.0 | 2048 | 每幀 | 每幀 |

- `detectTier(renderer)`：依核心數、記憶體、行動裝置、GPU 字串（SwiftShader 等軟體渲染直接落 low）自動偵測初始等級；使用者選「自動」時以此為起點。
- FPS 看門狗（自動模式）：`observe(dt)` 監測幀率，持續低迷時依 `PR_SCALES`（1 / 0.85 / 0.7 / 0.55）分段降低像素比，最後關閉陰影止血；`effective()` 回傳合併守衛縮放後的最終預設。
- 接線：`main.ts` 設定 `quality.onChange = applyQuality`，主迴圈每幀 `quality.observe(dt)`；`applyQuality()` 同步像素比上限、四年代陰影尺寸，並 `pushQualityInfo()` 更新 HUD 面板（含目前等級、FPS、像素比、陰影、守衛說明）。

## 12. HUD（HudManager）

全部介面以 DOM + 注入的 `<style>` 建構（玻璃擬態），無外部 CSS/圖片。對外以回呼上行、set 方法下行：

必填回呼：`onEraChange`、`onCompareToggle`、`onCompareEras`、`onCompareRatio`、`onTopDown`、`onOrbit`、`onTour`、`onToggleUI`、`onBoatMode`、`onBirdMode`、`onHome`。

選填回呼（設定面板/快捷）：`onPlayMorph`、`onQualityTier`、`onTimePreset`、`onViewpoint`、`onZoom`、`onResetZoom`、`onMute`、`onFullscreen`。

狀態同步方法（由 main 呼叫避免 UI 與狀態脫鉤）：`setEra`、`setCompareMode`、`setCompareEras`、`setCompareRatio`、`setBottomHint`、`setMode`、`setClock(hour, weather)`、`setNavInfo(azimuth, altitude)`、`setTourPlaying`、`setMorphPlaying`、`setMuted`、`setQualityInfo`。

版面：上方中央年代列（含「百年對照」開關）、右側視角列、左上時鐘/天候、右上畫質面板、底部巡航提示列、`H` 鍵隱藏全部 UI；小地圖在左下角（`MinimapCanvas`，依畫質隔幀重繪）。

**修改 HUD 的慣例**：新控制一律走「加 optional 回呼 → main 接線 → 加 setXxx 同步方法」三步（見 AGENTS.md），不要在 HudManager 內直接操作場景狀態。

## 13. 主迴圈節流慣例

為控制效能，主迴圈（`animate()`）刻意分頻，避免每幀做昂貴操作：

- 水面/霧/天空注入：每 `effective().waterEvery` 幀。
- 小地圖重繪：每 `effective().minimapEvery` 幀。
- HUD 時鐘/方位：每 6 幀。畫質資訊：每 30 幀。
- `EraSceneBuilder.update(dt, eras)`：分幀建置，只處理作用中年代。

新增昂貴的逐幀工作時，請沿用「畫質分頻或幀數取餘」模式，並說明原因。

## 14. 如何新增功能（常見任務手冊）

**新增地標**：① `config/landmarks.ts` 加資料（經緯度、年代、史料）；② 在 `world/landmarks/`（historic/modern）寫程序幾何函式並匯出；③ `EraSceneBuilder` 依年代掛載，座標走 `coordinates.ts`，高度走 `terrainHeightAt`。

**新增視角**：`HudManager` 的 `ViewpointId` 加 id 與對應按鈕 → `main.ts` `gotoViewpoint()` 加 case。

**新增畫質參數**：`QUALITY_PRESETS` 加欄位 → `effective()` 合併 → `main.ts` `applyQuality()` 套用 → `QualityInfo`/HUD 面板呈現。

**調整年代風格**：改 `config/eras.ts` 對應年代的顏色/權重欄位即可，光照＝`ambient*`/`sun*`、霧＝`fog*`、天空＝`skyColor*`、水＝`water*`、音＝`audio.*`。

## 15. 除錯入口（症狀 → 先看哪）

| 症狀 | 先看 |
|---|---|
| 畫面全黑/只見海 | 場景是否建置完成（EraSceneBuilder 分幀）、`visibleEraIds()` 是否回正確年代 |
| 對照左右交換/比例怪 | `ratio` 語意（左側寬度比例，§6）；HUD 0–100 ÷ 100 |
| 切年代卡頓 | 四年代是否預建（bundle 快取）、`attachModeObjects` 是否重複掛載 |
| 陰影消失/過粗 | 畫質等級與看門狗狀態（HUD 畫質面板）、`setShadowMapSize` 呼叫 |
| 沒聲音 | AudioContext 是否已由使用者手勢啟動、`setMuted` 狀態、高度因子 |
| 建置失敗（esbuild temp） | `TEMP`/`TMP` 改指向工作區內目錄（§2） |
| 型別錯誤多在 HUD | `HudCallbacks` 為 Partial，新增回呼記得在 main 接線或在 HUD 端以 `?.` 呼叫 |

## 16. 封裝體積

目前 gzip 約 152.5KB，絕大部分為 three.js。`vite.config.ts` 使用 terser（passes=3、toplevel mangle、drop_console）。
經驗：named imports、mangle 強度調整皆無實質差異（rollup 已靜態搖樹）——不要為 <1% 的體積犧牲可讀性或功能。
若引入新相依，請先以 `npm run build` 量測 gzip 變化再決定。

## 17. 資料授權（沿用 README）

- 地形高程：內政部《20 公尺網格數值地形模型》（政府資料開放授權條款第 1 版）之參數化近似原型，預留 Heightmap PNG 載入介面
- 岸線與街廓：OpenStreetMap（ODbL）
- 歷史敘述：依高雄港築港與哈瑪星、旗後、鹽埕地方史料整理，見各圖鑑卡「史料說明」
