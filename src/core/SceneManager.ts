/**
 * Three.js 渲染器管理：WebGL 2、Scissor 雙年代分割渲染、尺寸/DPR 管理
 */

import * as THREE from 'three'

export class SceneManager {
  public readonly renderer: THREE.WebGLRenderer
  private canvas: HTMLCanvasElement
  private pixelRatioCap = 2

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    // 強制 WebGL 2（現代瀏覽器預設即為 WebGL2）
    if (!this.renderer.capabilities.isWebGL2) {
      console.warn('[打狗時光機] 此裝置不支援 WebGL2，部分功能可能受限')
    }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.resize()
  }

  /** 依視窗尺寸同步畫布與像素比 */
  public resize(): void {
    const w = window.innerWidth
    const h = window.innerHeight
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.pixelRatioCap))
    this.renderer.setSize(w, h, false)
  }

  /** 供畫質分級即時調整像素比上限（FPS 看門狗亦經此調整） */
  public setPixelRatioCap(cap: number): void {
    this.pixelRatioCap = Math.max(0.5, Math.min(3, cap))
    this.resize()
  }

  public getPixelRatioCap(): number {
    return this.pixelRatioCap
  }

  /** 取得目前繪圖區寬高（CSS 像素） */
  public get size(): { width: number; height: number } {
    return { width: window.innerWidth, height: window.innerHeight }
  }

  /** 單場景全螢幕渲染 */
  public renderSingle(scene: THREE.Scene, camera: THREE.Camera): void {
    const { width, height } = this.size
    this.renderer.setScissorTest(false)
    this.renderer.setViewport(0, 0, width, height)
    this.renderer.setScissor(0, 0, width, height)
    this.renderer.render(scene, camera)
  }

  /**
   * 百年對照分割渲染：同一 Camera、同一時刻先後渲染左右兩年代場景。
   * ratio 為左側寬度比例（0~1）。
   */
  public renderSplit(
    leftScene: THREE.Scene,
    rightScene: THREE.Scene,
    camera: THREE.Camera,
    ratio: number
  ): void {
    const { width, height } = this.size
    const splitX = Math.round(width * THREE.MathUtils.clamp(ratio, 0.02, 0.98))
    this.renderer.setScissorTest(true)
    // 左半
    this.renderer.setViewport(0, 0, splitX, height)
    this.renderer.setScissor(0, 0, splitX, height)
    this.renderer.render(leftScene, camera)
    // 右半
    this.renderer.setViewport(splitX, 0, width - splitX, height)
    this.renderer.setScissor(splitX, 0, width - splitX, height)
    this.renderer.render(rightScene, camera)
    this.renderer.setScissorTest(false)
  }

  public dispose(): void {
    this.renderer.dispose()
    this.canvas.remove()
  }
}
