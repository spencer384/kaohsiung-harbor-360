/**
 * 畫質分級：自動偵測 + FPS 看門狗
 * 分級即時套用（像素比上限、陰影尺寸、水面/小地圖更新頻率），不需重整。
 * 「自動」模式下若幀率持續低迷，看門狗分段降低像素比（最後關閉陰影）止血。
 */

import type * as THREE from 'three'

export type QualityTierId = 'auto' | 'low' | 'medium' | 'high'
export type ResolvedTier = 'low' | 'medium' | 'high'

export interface QualityPreset {
  id: ResolvedTier
  label: string
  pixelRatioCap: number
  shadowMapSize: number // 0 = 關閉陰影
  waterEvery: number // 每 N 幀更新一次水面
  minimapEvery: number // 每 N 幀重繪一次小地圖
}

export const QUALITY_PRESETS: Record<ResolvedTier, QualityPreset> = {
  low: { id: 'low', label: '流暢', pixelRatioCap: 1, shadowMapSize: 0, waterEvery: 3, minimapEvery: 3 },
  medium: { id: 'medium', label: '均衡', pixelRatioCap: 1.5, shadowMapSize: 1024, waterEvery: 2, minimapEvery: 2 },
  high: { id: 'high', label: '精細', pixelRatioCap: 2, shadowMapSize: 2048, waterEvery: 1, minimapEvery: 1 },
}

const STORAGE_KEY = 'tg-quality-tier'
const PR_SCALES = [1, 0.85, 0.7, 0.55] as const

/** 依裝置訊號自動偵測初始分級（核心數/記憶體/行動裝置/GPU 軟體渲染） */
export function detectTier(renderer?: THREE.WebGLRenderer): ResolvedTier {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const ua = nav.userAgent || ''
  const isMobileUA = /Mobi|Android|iPhone|iPad|iPod/i.test(ua)
  const smallTouch =
    (nav.maxTouchPoints ?? 0) > 0 && Math.min(window.screen.width, window.screen.height) < 820
  const isMobile = isMobileUA || smallTouch

  let score = 2 // medium 起點
  if (isMobile) score -= 1
  if ((nav.hardwareConcurrency ?? 8) <= 4) score -= 1
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) score -= 1

  // GPU 渲染器字串：軟體渲染直接落入流暢級；老舊內顯降一級
  let gpu = ''
  try {
    const gl = renderer?.getContext() as WebGLRenderingContext | null | undefined
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    if (gl && ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
  } catch {
    gpu = ''
  }
  if (/swiftshader|software|llvmpipe/i.test(gpu)) return 'low'
  if (/intel.*hd|intel.*uhd|mali|adreno|powervr/i.test(gpu)) score -= 1

  if (isMobile && score < 1) return 'low'
  return score <= 0 ? 'low' : score === 1 ? 'medium' : 'high'
}

function loadStoredTier(): QualityTierId | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY)
    return v === 'auto' || v === 'low' || v === 'medium' || v === 'high' ? (v as QualityTierId) : null
  } catch {
    return null
  }
}

export class QualitySettings {
  /** 畫質變更（分級切換或守衛調整）時通知主程式重新套用 */
  public onChange: (() => void) | null = null

  private setting: QualityTierId
  private resolved: ResolvedTier
  private detected: ResolvedTier
  private prScaleIdx = 0
  private shadowDisabled = false
  private note: string | null = null
  private fps = 60
  private frames = 0
  private windowT = 0
  private goodWindows = 0

  constructor(renderer?: THREE.WebGLRenderer) {
    this.detected = detectTier(renderer)
    this.setting = loadStoredTier() ?? 'auto'
    this.resolved = this.setting === 'auto' ? this.detected : this.setting
  }

  public getSetting(): QualityTierId {
    return this.setting
  }

  public getResolved(): ResolvedTier {
    return this.resolved
  }

  public getDetected(): ResolvedTier {
    return this.detected
  }

  public setTier(id: QualityTierId): void {
    this.setting = id
    this.resolved = id === 'auto' ? this.detected : id
    this.prScaleIdx = 0
    this.shadowDisabled = false
    this.note = null
    this.goodWindows = 0
    try {
      window.localStorage.setItem(STORAGE_KEY, id)
    } catch {
      /* 隱私模式等情境：靜默忽略 */
    }
    this.onChange?.()
  }

  /** 遊戲迴圈每幀呼叫：FPS 過低時自動降級（僅「自動」模式）；回傳目前 FPS */
  public observe(dt: number): number {
    if (dt <= 0) return this.fps
    this.frames++
    this.windowT += dt
    this.fps += (1 / Math.max(dt, 1e-4) - this.fps) * 0.04

    if (this.setting !== 'auto' || this.windowT < 2) return this.fps
    const avgFps = this.frames / this.windowT
    this.frames = 0
    this.windowT = 0

    if (avgFps < 45) {
      this.goodWindows = 0
      if (this.prScaleIdx < PR_SCALES.length - 1) {
        this.prScaleIdx++
        this.note = `效能守衛：像素比 ×${PR_SCALES[this.prScaleIdx].toFixed(2)}`
        this.onChange?.()
      } else if (!this.shadowDisabled && QUALITY_PRESETS[this.resolved].shadowMapSize > 0) {
        this.shadowDisabled = true
        this.note = '效能守衛：已暫時關閉陰影以維持流暢'
        this.onChange?.()
      }
    } else if (avgFps > 57) {
      this.goodWindows++
      if (this.goodWindows >= 3 && this.prScaleIdx > 0) {
        this.prScaleIdx--
        this.goodWindows = 0
        this.note = this.prScaleIdx === 0 ? null : `效能守衛：像素比 ×${PR_SCALES[this.prScaleIdx].toFixed(2)}`
        this.onChange?.()
      }
    } else {
      this.goodWindows = 0
    }
    return this.fps
  }

  /** 目前實際生效的畫質參數（含看門狗縮放） */
  public effective(): QualityPreset & { governorScale: number } {
    const p = QUALITY_PRESETS[this.resolved]
    return {
      ...p,
      pixelRatioCap: p.pixelRatioCap * PR_SCALES[this.prScaleIdx],
      shadowMapSize: this.shadowDisabled ? 0 : p.shadowMapSize,
      governorScale: PR_SCALES[this.prScaleIdx],
    }
  }

  public getFps(): number {
    return this.fps
  }

  public getNote(): string | null {
    return this.note
  }
}
