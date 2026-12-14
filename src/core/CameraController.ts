/**
 * 相機控制：OrbitControls 包裝 + 俯瞰（Top-down）、環港一圈、補間移動、Home 復位
 * 初始視點：原點水面上方約 22m，俯瞰內港並平視兩岸
 */

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export const HOME_POSITION = new THREE.Vector3(0, 22, 260)
export const HOME_TARGET = new THREE.Vector3(0, 4, 0)

interface TweenState {
  t: number
  duration: number
  fromPos: THREE.Vector3
  toPos: THREE.Vector3
  fromTarget: THREE.Vector3
  toTarget: THREE.Vector3
  onDone?: () => void
}

export class CameraController {
  public readonly controls: OrbitControls
  private camera: THREE.PerspectiveCamera
  private tween: TweenState | null = null
  /** 使用者開始拖曳時的主動介面（供導覽取消、自動環港中止） */
  public onUserInteract: (() => void) | null = null

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera
    this.controls = new OrbitControls(camera, domElement)
    this.controls.target.copy(HOME_TARGET)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.06
    this.controls.minDistance = 8
    this.controls.maxDistance = 6000
    this.controls.maxPolarAngle = Math.PI * 0.495
    this.controls.autoRotateSpeed = 0.9
    camera.position.copy(HOME_POSITION)
    camera.lookAt(HOME_TARGET)
    this.controls.addEventListener('start', () => {
      this.tween = null
      if (this.controls.autoRotate) this.controls.autoRotate = false
      this.onUserInteract?.()
    })
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Home') {
        e.preventDefault()
        this.resetHome()
      }
    })
  }

  /** 補間移動到指定位置與目標（導覽/圖鑑對焦共用） */
  public flyTo(pos: THREE.Vector3, target: THREE.Vector3, durationSec = 2.2, onDone?: () => void): void {
    this.tween = {
      t: 0,
      duration: Math.max(0.1, durationSec),
      fromPos: this.camera.position.clone(),
      toPos: pos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: target.clone(),
      onDone,
    }
    this.controls.autoRotate = false
  }

  /** 俯瞰模式：拉升至約 1200m 微微傾斜 */
  public setTopDown(): void {
    const c = this.controls.target
    this.flyTo(
      new THREE.Vector3(c.x * 0.55, 1200, c.z + 520),
      new THREE.Vector3(c.x, 0, c.z),
      1.8
    )
  }

  /** 環港一圈：啟動自動旋轉（拖曳即停止） */
  public orbitOnce(): void {
    this.controls.autoRotate = true
  }

  public stopOrbit(): void {
    this.controls.autoRotate = false
  }

  /** 回到初始視點（Home） */
  public resetHome(): void {
    this.stopOrbit()
    this.flyTo(HOME_POSITION, HOME_TARGET, 1.4)
  }

  public cancelTween(): void {
    this.tween = null
  }

  public isTweening(): boolean {
    return this.tween !== null
  }

  /** 目前方位角（0° 為北，順時針，單位：度）— 供小地圖視野扇面 */
  public getAzimuthDeg(): number {
    const dir = new THREE.Vector3()
    this.camera.getWorldDirection(dir)
    const deg = (Math.atan2(dir.x, -dir.z) * 180) / Math.PI
    return (deg + 360) % 360
  }

  public update(dt: number): void {
    if (this.tween) {
      const tw = this.tween
      tw.t += dt
      const k = Math.min(1, tw.t / tw.duration)
      // smoothstep 緩動
      const s = k * k * (3 - 2 * k)
      this.camera.position.lerpVectors(tw.fromPos, tw.toPos, s)
      this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, s)
      if (k >= 1) {
        const done = tw.onDone
        this.tween = null
        done?.()
      }
    }
    this.controls.update()
  }

  public setEnabled(enabled: boolean): void {
    this.controls.enabled = enabled
  }

  public dispose(): void {
    this.controls.dispose()
  }
}
