/**
 * 《打狗時光機》主程式：四個年代場景、百年對照分割渲染、跟船/老鷹模式、
 * 自動環港導覽、小地圖、圖鑑浮層與音效混音整合。
 */

import * as THREE from 'three'
import { SceneManager } from './core/SceneManager'
import { CameraController } from './core/CameraController'
import { TimeWeatherSystem } from './core/TimeWeatherSystem'
import { AudioEngine } from './core/AudioEngine'
import { createWaterMesh, type WaterShader } from './core/WaterShader'
import { EraSceneBuilder } from './world/EraSceneBuilder'
import { buildTerrain } from './world/TerrainBuilder'
import { ERAS, getEraConfig, type EraId } from './config/eras'
import { LANDMARKS, type Landmark } from './config/landmarks'
import { wgs84ToLocal } from './config/coordinates'
import { HudManager } from './ui/HudManager'
import { QualitySettings } from './core/QualitySettings'
import type { ViewpointId } from './ui/HudManager'
import { MinimapCanvas } from './ui/MinimapCanvas'
import { LandmarkOverlay } from './ui/LandmarkOverlay'
import { TourDirector } from './modes/TourDirector'
import { BoatController } from './modes/BoatController'
import { BirdController, BIRD_MODE_LABELS } from './modes/BirdController'

const DEFAULT_HINT =
  '拖曳環看 · 滾輪縮放 · H 隱藏介面 · Home 回港心 · B 跟船看港 · N 老鷹巡航'

// ------------------------------------------------------------------ 基礎建設

const canvas = document.getElementById('canvas') as HTMLCanvasElement
const sceneManager = new SceneManager(canvas)
const renderer = sceneManager.renderer

// 畫質分級（自動偵測 + FPS 看門狗；分級即時套用不需重整）
const quality = new QualitySettings(renderer)
let hudReady = false
let timePresetHour: number | null = null

function pushQualityInfo(): void {
  if (!hudReady) return
  const eff = quality.effective()
  hud.setQualityInfo({
    setting: quality.getSetting(),
    resolved: quality.getResolved(),
    fps: quality.getFps(),
    pixelRatioCap: eff.pixelRatioCap,
    shadowMapSize: eff.shadowMapSize,
    note: quality.getNote(),
  })
}

function applyQuality(): void {
  const eff = quality.effective()
  sceneManager.setPixelRatioCap(eff.pixelRatioCap)
  for (const bundle of eraScenes.values()) bundle.tw.setShadowMapSize(eff.shadowMapSize)
  pushQualityInfo()
}
quality.onChange = applyQuality

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 30000)
const cameraController = new CameraController(camera, canvas)
const eraBuilder = new EraSceneBuilder()
const audio = new AudioEngine()

// ------------------------------------------------------------------ UI 根容器

const uiRoot = document.createElement('div')
uiRoot.id = 'ui-root'
uiRoot.style.cssText =
  'position:fixed;inset:0;pointer-events:none;z-index:40;font-family:"Noto Sans TC",system-ui,sans-serif;'
document.body.appendChild(uiRoot)

// 載入提示
const loadingEl = document.createElement('div')
loadingEl.textContent = '正在築港……'
loadingEl.style.cssText =
  'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
  'background:#0b1620;color:#e8dcc3;font-size:18px;letter-spacing:0.3em;z-index:100;'
document.body.appendChild(loadingEl)

// 導覽進度條
const tourProgressWrap = document.createElement('div')
tourProgressWrap.style.cssText =
  'position:absolute;left:50%;bottom:64px;transform:translateX(-50%);width:44%;max-width:520px;height:5px;' +
  'border-radius:3px;background:rgba(255,255,255,0.22);display:none;overflow:hidden;'
const tourProgressBar = document.createElement('div')
tourProgressBar.style.cssText = 'height:100%;width:0%;background:#e8b64c;border-radius:3px;'
tourProgressWrap.appendChild(tourProgressBar)
uiRoot.appendChild(tourProgressWrap)

// ------------------------------------------------------------------ 年代場景（懶建）

interface EraBundle {
  scene: THREE.Scene
  tw: TimeWeatherSystem
  water: WaterShader
}

const eraScenes = new Map<EraId, EraBundle>()

function getEraBundle(era: EraId): EraBundle {
  const existing = eraScenes.get(era)
  if (existing) return existing

  const cfg = getEraConfig(era)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(cfg.skyColorBottom)

  scene.add(buildTerrain())

  const { mesh, water } = createWaterMesh({ color: cfg.waterColor, opacity: cfg.waterOpacity })
  mesh.position.y = 1.5
  scene.add(mesh)

  scene.add(eraBuilder.buildEraScene(era))

  const tw = new TimeWeatherSystem(scene, renderer)
  tw.setEra(era)
  tw.setShadowMapSize(quality.effective().shadowMapSize)
  if (timePresetHour !== null) tw.setPresetHour(timePresetHour)

  const bundle: EraBundle = { scene, tw, water }
  eraScenes.set(era, bundle)
  return bundle
}

// ------------------------------------------------------------------ 狀態

let currentEra: EraId = '2020s'
let compare = false
let compareLeft: EraId = '1880s'
let compareRight: EraId = '2020s'
let compareRatio = 0.5
type Mode = 'normal' | 'boat' | 'bird'
let mode: Mode = 'normal'

function activeScene(): THREE.Scene {
  return getEraBundle(compare ? compareRight : currentEra).scene
}

function visibleEraIds(): EraId[] {
  return compare ? [compareLeft, compareRight] : [currentEra]
}

// ------------------------------------------------------------------ 音效

function blendedAudio(left: EraId, right: EraId, ratio: number): Record<string, number> {
  const a = getEraConfig(left).audio
  const b = getEraConfig(right).audio
  const out: Record<string, number> = {}
  for (const k of Object.keys(a) as Array<keyof typeof a>) {
    out[k] = a[k] * ratio + b[k] * (1 - ratio)
  }
  return out
}

function applySingleAudio(era: EraId): void {
  audio.setEraMix({ ...getEraConfig(era).audio })
}

function applyCompareAudio(): void {
  audio.setEraMix(blendedAudio(compareLeft, compareRight, compareRatio))
  audio.setCompareCrossfade(compareRatio)
}

// ------------------------------------------------------------------ 操船 / 老鷹控制器

const boat = new BoatController()
const bird = new BirdController()
boat.attachCamera(camera, cameraController.controls)
bird.attachCamera(camera, cameraController.controls)
boat.setEnabled(false)
bird.setEnabled(false)

function attachModeObjects(): void {
  const s = activeScene()
  boat.attachTo(s)
  bird.attachTo(s)
}

// ------------------------------------------------------------------ 播放蛻變 / 視角快捷

const ERA_ORDER: EraId[] = ['1880s', '1930s', '1980s', '2020s']
let morphPlaying = false
let morphClock = 0
let morphSegment = -1

function stopMorph(): void {
  if (!morphPlaying) return
  morphPlaying = false
  cameraController.controls.autoRotate = false
  hud.setMorphPlaying(false)
}

function toggleMorph(): void {
  morphPlaying = !morphPlaying
  hud.setMorphPlaying(morphPlaying)
  if (morphPlaying) {
    morphClock = 0
    morphSegment = -1
    if (tour.isPlaying) tour.stop()
    if (mode !== 'normal') setMode('normal')
    compare = true
    hud.setCompareMode(true)
    cameraController.controls.autoRotate = true
    cameraController.controls.autoRotateSpeed = 0.55
    hud.setBottomHint('播放蛻變：從 1880 打狗橫越百年，抵達 2020 高雄港')
  } else {
    cameraController.controls.autoRotate = false
  }
}

function updateMorph(dt: number): void {
  if (!morphPlaying) return
  morphClock += dt
  const TRAVERSE_S = 30
  const phase = (morphClock % (TRAVERSE_S * 2)) / TRAVERSE_S // 0~2 來回
  const tri = phase <= 1 ? phase : 2 - phase // 0~1 橫越四年代
  const pos = tri * 3 // 0~3
  const seg = Math.min(2, Math.floor(pos))
  const fracRaw = pos - seg
  const clamped = THREE.MathUtils.clamp((fracRaw - 0.12) / 0.76, 0, 1)
  const smooth = clamped * clamped * (3 - 2 * clamped)
  const left = ERA_ORDER[seg]
  const right = ERA_ORDER[seg + 1]
  const ratio = 1 - smooth // ratio = 左側權重
  if (seg !== morphSegment || compareLeft !== left || compareRight !== right) {
    morphSegment = seg
    compareLeft = left
    compareRight = right
    hud.setCompareEras(left, right)
    applyCompareAudio()
    attachModeObjects()
  }
  compareRatio = ratio
  hud.setCompareRatio(ratio)
  audio.setCompareCrossfade(ratio)
  getEraBundle(left).tw.setCompareCrossfade(ratio)
  getEraBundle(right).tw.setCompareCrossfade(ratio)
}

function setCameraDistance(d: number): void {
  const target = cameraController.controls.target
  const off = camera.position.clone().sub(target)
  if (off.lengthSq() < 1e-6) return
  const len = THREE.MathUtils.clamp(d, 120, 9000)
  camera.position.copy(target).addScaledVector(off.normalize(), len)
}

function zoomBy(factor: number): void {
  setCameraDistance(camera.position.distanceTo(cameraController.controls.target) * factor)
}

function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen()
}

function gotoViewpoint(id: ViewpointId): void {
  if (tour.isPlaying) {
    tour.stop()
    hud.setTourPlaying(false)
  }
  if (mode !== 'normal') setMode('normal')
  const t = cameraController.controls.target
  const fly = (px: number, py: number, pz: number, tx: number, ty: number, tz: number): void => {
    cameraController.flyTo(new THREE.Vector3(px, py, pz), new THREE.Vector3(tx, ty, tz), 2.2)
  }
  switch (id) {
    case 'top':
      cameraController.setTopDown()
      return
    case 'mid':
      fly(t.x + 1100, t.y + 850, t.z + 1500, t.x, Math.max(t.y, 10), t.z)
      return
    case 'harbor':
      fly(1700, 420, 2100, 0, 40, 100)
      return
    case 'water':
      fly(t.x + 240, 7, t.z + 560, t.x, 14, t.z - 300)
      return
    case 'east':
      fly(3900, 760, 1600, 2400, 60, -200)
      return
    case 'inner':
      fly(1300, 640, -100, 0, 40, -1600)
      return
    case 'west':
      fly(-3900, 760, 1800, -2400, 60, 300)
      return
    case 'outer':
      fly(2400, 520, 4600, 600, 20, 2600)
      return
  }
}

// ------------------------------------------------------------------ HUD

function setEraSingle(era: EraId, silentHint = false): void {
  stopMorph()
  currentEra = era
  if (compare) {
    compare = false
    hud.setCompareMode(false)
  }
  getEraBundle(era)
  attachModeObjects()
  applySingleAudio(era)
  hud.setEra(era)
  if (!silentHint && mode === 'normal') hud.setBottomHint(DEFAULT_HINT)
}

function setMode(next: Mode): void {
  mode = next
  boat.setEnabled(next === 'boat')
  bird.setEnabled(next === 'bird')
  cameraController.setEnabled(next === 'normal')
  hud.setMode(next)
  if (next !== 'normal') {
    if (tour.isPlaying) tour.stop()
    cameraController.stopOrbit()
  }
  if (next === 'boat') {
    hud.setBottomHint('跟船看港：W 前進 · S 減速 · A/D 轉舵 · Shift 加速 · Space 停船（靠近岸線會自動減速）')
  } else if (next === 'bird') {
    hud.setBottomHint(
      `老鷹巡航：1 ${BIRD_MODE_LABELS.circle} · 2 ${BIRD_MODE_LABELS.cursor} · 3 ${BIRD_MODE_LABELS.explore}，` +
        '方向鍵轉向 · Space 上升 · Shift 下降'
    )
  } else {
    hud.setBottomHint(DEFAULT_HINT)
  }
}

function toggleBoat(): void {
  setMode(mode === 'boat' ? 'normal' : 'boat')
}

function toggleBird(): void {
  setMode(mode === 'bird' ? 'normal' : 'bird')
}

/** 把 OrbitControls 的 target 對齊目前鏡頭方向（模式/導覽結束後避免跳鏡） */
function syncControlsTarget(): void {
  const dir = new THREE.Vector3()
  camera.getWorldDirection(dir)
  const t = camera.position.clone().addScaledVector(dir, 140)
  t.y = Math.max(t.y, 2)
  cameraController.controls.target.copy(t)
}

const hud = new HudManager(uiRoot, {
  onEraChange: (era) => setEraSingle(era),
  onCompareToggle: (enabled) => {
    compare = enabled
    if (enabled) {
      getEraBundle(compareLeft)
      getEraBundle(compareRight)
      applyCompareAudio()
    } else {
      applySingleAudio(currentEra)
      stopMorph()
    }
    attachModeObjects()
  },
  onCompareEras: (left, right) => {
    compareLeft = left
    compareRight = right
    getEraBundle(left)
    getEraBundle(right)
    if (compare) applyCompareAudio()
    attachModeObjects()
  },
  onCompareRatio: (ratio) => {
    compareRatio = ratio
    if (compare) {
      audio.setCompareCrossfade(ratio)
      for (const era of visibleEraIds()) getEraBundle(era).tw.setCompareCrossfade(ratio)
    }
  },
  onTopDown: () => {
    if (tour.isPlaying) tour.stop()
    cameraController.setTopDown()
  },
  onOrbit: () => {
    if (tour.isPlaying) tour.stop()
    cameraController.orbitOnce()
  },
  onTour: () => {
    if (tour.isPlaying) {
      tour.stop()
      hud.setTourPlaying(false)
    } else {
      stopMorph()
      setMode('normal')
      tour.start()
      hud.setTourPlaying(true)
    }
  },
  onToggleUI: () => {
    /* HudManager 自行切換 .tk-hud-hidden，這裡無需動作 */
  },
  onBoatMode: () => toggleBoat(),
  onBirdMode: () => toggleBird(),
  onHome: () => {
    if (tour.isPlaying) tour.stop()
    cameraController.resetHome()
  },
  onPlayMorph: () => toggleMorph(),
  onQualityTier: (tier) => quality.setTier(tier),
  onTimePreset: (hour) => {
    timePresetHour = hour
    for (const era of visibleEraIds()) getEraBundle(era).tw.setPresetHour(hour)
    hud.setBottomHint(hour === null ? '時刻恢復自動流動' : '時刻已鎖定（自動模式恢復流動）')
  },
  onViewpoint: (id) => gotoViewpoint(id),
  onZoom: (factor) => zoomBy(factor),
  onResetZoom: () => setCameraDistance(2600),
  onMute: (muted) => audio.setMuted(muted),
  onFullscreen: () => toggleFullscreen(),
})
hud.setEra(currentEra)
hud.setBottomHint(DEFAULT_HINT)
hudReady = true
pushQualityInfo()

// ------------------------------------------------------------------ 導覽

const tour = new TourDirector(camera, {
  setEra: (era) => setEraSingle(era, true),
  showSubtitle: (text) => {
    hud.setBottomHint(text ?? DEFAULT_HINT)
  },
  onEnd: () => {
    syncControlsTarget()
    tourProgressWrap.style.display = 'none'
    hud.setTourPlaying(false)
    hud.setBottomHint(DEFAULT_HINT)
  },
  onProgress: (p) => {
    if (p.isPlaying) {
      tourProgressWrap.style.display = 'block'
      tourProgressBar.style.width = `${Math.round(p.overallProgress * 100)}%`
    } else {
      tourProgressWrap.style.display = 'none'
    }
  },
})

// 使用者拖曳接手時取消導覽
cameraController.onUserInteract = () => {
  if (tour.isPlaying) {
    tour.cancel()
    syncControlsTarget()
    hud.setTourPlaying(false)
    hud.setBottomHint(DEFAULT_HINT)
  }
  if (morphPlaying) stopMorph()
}

// ------------------------------------------------------------------ 圖鑑浮層

function landmarkTarget(lm: Landmark): THREE.Vector3 {
  const p = wgs84ToLocal(lm.lat, lm.lon)
  return new THREE.Vector3(p.x, lm.alt, p.z)
}

function landmarkViewPos(lm: Landmark): THREE.Vector3 {
  const t = landmarkTarget(lm)
  return new THREE.Vector3(lm.viewPosition.x, lm.viewPosition.y, lm.viewPosition.z).lengthSq() > 0 &&
    lm.viewPosition.x !== 0
    ? new THREE.Vector3(lm.viewPosition.x, Math.max(lm.viewPosition.y, lm.alt + 60), lm.viewPosition.z)
    : t.clone().add(new THREE.Vector3(320, 150, 280))
}

const overlay = new LandmarkOverlay({
  container: uiRoot,
  callbacks: {
    onSelect: (lm) => {
      if (tour.isPlaying) tour.stop()
      if (mode !== 'normal') setMode('normal')
      cameraController.flyTo(landmarkViewPos(lm), landmarkTarget(lm), 2.2)
    },
    onQuickCompare: (lm) => {
      const other: EraId = lm.era === '2020s' ? '1880s' : '2020s'
      compareLeft = lm.era === '2020s' ? other : lm.era
      compareRight = lm.era === '2020s' ? '2020s' : other
      currentEra = lm.era
      compare = true
      hud.setCompareEras(compareLeft, compareRight)
      hud.setCompareMode(true)
      hud.setEra(lm.era)
      getEraBundle(compareLeft)
      getEraBundle(compareRight)
      applyCompareAudio()
      attachModeObjects()
    },
  },
})
overlay.registerEras(ERAS.map((e) => ({ id: e.id, uiColor: e.uiColor })))

// ------------------------------------------------------------------ 小地圖

const minimapCanvas = document.createElement('canvas')
minimapCanvas.width = 220
minimapCanvas.height = 220
minimapCanvas.style.cssText =
  'position:fixed;left:14px;bottom:14px;width:170px;height:170px;z-index:50;' +
  'border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,0.45);cursor:pointer;'
document.body.appendChild(minimapCanvas)
const minimap = new MinimapCanvas(minimapCanvas)

// 黑鳶路徑（俯瞰圓圈，世界座標）
const birdCirclePoints: Array<{ x: number; z: number }> = []
for (let i = 0; i < 48; i++) {
  const a = (i / 48) * Math.PI * 2
  birdCirclePoints.push({ x: Math.cos(a) * 800, z: Math.sin(a) * 800 })
}

// 點擊小地圖旋轉視角方位（自算方位角，避開 MinimapCanvas 內部回呼傳參方式）
minimapCanvas.addEventListener('click', (e) => {
  if (mode !== 'normal' || tour.isPlaying) return
  const rect = minimapCanvas.getBoundingClientRect()
  const dx = e.clientX - rect.left - rect.width / 2
  const dy = e.clientY - rect.top - rect.height / 2
  let azDeg = (Math.atan2(dx, -dy) * 180) / Math.PI
  if (azDeg < 0) azDeg += 360
  const az = (azDeg * Math.PI) / 180
  const target = cameraController.controls.target
  const off = camera.position.clone().sub(target)
  const d = Math.hypot(off.x, off.z)
  if (d < 1) return
  camera.position.set(target.x - Math.sin(az) * d, camera.position.y, target.z + Math.cos(az) * d)
  camera.lookAt(target)
})

// ------------------------------------------------------------------ 鍵盤

window.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement | null
  const tag = target?.tagName
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || target?.isContentEditable) return
  if (e.code === 'KeyB') toggleBoat()
  else if (e.code === 'KeyN') toggleBird()
  else if (e.code === 'Escape') {
    if (tour.isPlaying) tour.stop()
    if (mode !== 'normal') setMode('normal')
  }
})

// 使用者手勢後喚醒音效
const wakeAudio = () => applySingleAudio(currentEra)
window.addEventListener('pointerdown', wakeAudio, { once: true })
window.addEventListener('keydown', wakeAudio, { once: true })

// ------------------------------------------------------------------ 初始化場景

for (const e of ERAS) getEraBundle(e.id)
attachModeObjects()
applySingleAudio(currentEra)
applyQuality()

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  sceneManager.resize()
})

// ------------------------------------------------------------------ 主迴圈

const clock = new THREE.Clock()
let firstFrame = true
let frameCount = 0

function animate(): void {
  requestAnimationFrame(animate)
  const dt = Math.min(clock.getDelta(), 0.05)
  const eras = visibleEraIds()

  quality.observe(dt)
  const eff = quality.effective()
  frameCount++

  eraBuilder.update(dt, eras)
  for (const era of eras) {
    const bundle = getEraBundle(era)
    bundle.tw.update(dt, camera.position)
    if (frameCount % eff.waterEvery === 0) {
      bundle.water.update(bundle.tw.sunDirection(), bundle.tw.getRainIntensity())
      bundle.water.setFog(bundle.tw.getFogColor(), bundle.tw.fogDensity())
      bundle.water.setSkyColor(bundle.tw.getSkyTop())
    }
  }

  if (morphPlaying) updateMorph(dt)

  if (tour.isPlaying) {
    tour.update(dt)
  } else if (mode === 'boat') {
    boat.update(dt)
    camera.lookAt(cameraController.controls.target)
  } else if (mode === 'bird') {
    bird.update(dt)
    camera.lookAt(cameraController.controls.target)
  } else {
    cameraController.update(dt)
  }

  if (compare) {
    sceneManager.renderSplit(
      getEraBundle(compareLeft).scene,
      getEraBundle(compareRight).scene,
      camera,
      compareRatio
    )
  } else {
    sceneManager.renderSingle(getEraBundle(currentEra).scene, camera)
  }

  overlay.update(camera, LANDMARKS, compare ? null : currentEra)

  if (frameCount % eff.minimapEvery === 0) {
    const dist = camera.position.distanceTo(cameraController.controls.target)
    minimap.draw({
      cameraAzimuthDeg: cameraController.getAzimuthDeg(),
      visibleRangeM: THREE.MathUtils.clamp(dist * 2.4, 2600, 9000),
      era: compare ? compareLeft : currentEra,
      boatPos: mode === 'boat' ? { x: boat.getPosition().x, z: boat.getPosition().z } : null,
      boatMode: mode === 'boat',
      birdPath: mode === 'bird' ? birdCirclePoints : undefined,
      birdMode: mode === 'bird',
    })
  }

  if (frameCount % 6 === 0) {
    const activeTw = getEraBundle(compare ? compareRight : currentEra).tw
    hud.setClock(activeTw.getHour(), activeTw.getWeather())
    hud.setNavInfo(cameraController.getAzimuthDeg(), camera.position.y)
  }
  if (frameCount % 30 === 0) pushQualityInfo()

  audio.setHeightFactor(THREE.MathUtils.clamp(camera.position.y / 700, 0, 1))
  audio.update(dt)

  if (firstFrame) {
    firstFrame = false
    loadingEl.remove()
  }
}

animate()
