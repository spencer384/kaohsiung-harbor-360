/**
 * 開船模式：WASD/方向鍵操船、岸線多邊形碰撞、尾流、追蹤鏡頭
 * 碰撞岸線使用 config/landmarks 的 COMMON_WATER_POLYGON（WGS84 → 局部座標）
 */

import * as THREE from 'three'
import { createYacht } from '../world/landmarks/historic'
import { wgs84ToLocal } from '../config/coordinates'
import { COMMON_WATER_POLYGON } from '../config/landmarks'

export interface BoatInput {
  throttleUp: boolean
  throttleDown: boolean
  turnLeft: boolean
  turnRight: boolean
  brake: boolean
  boost: boolean
}

/** 將 WGS84 [lat, lon][] 多邊形轉為局部座標多邊形（XZ 公尺） */
function toLocalPolygon(): Array<{ x: number; z: number }> {
  return COMMON_WATER_POLYGON.map(([lat, lon]) => {
    const p = wgs84ToLocal(lat, lon)
    return { x: p.x, z: p.z }
  })
}

function pointInPoly(x: number, z: number, poly: Array<{ x: number; z: number }>): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x
    const zi = poly[i].z
    const xj = poly[j].x
    const zj = poly[j].z
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

export class BoatController {
  public readonly group: THREE.Group
  public enabled = false
  public speed = 0
  public heading = 0 // 弧度，0 = 北（-Z）
  private input: BoatInput = {
    throttleUp: false,
    throttleDown: false,
    turnLeft: false,
    turnRight: false,
    brake: false,
    boost: false,
  }
  private polygon = toLocalPolygon()
  private wake: THREE.Mesh
  private wakeMat: THREE.MeshBasicMaterial
  private parent: THREE.Object3D | null = null
  private camera: THREE.Camera | null = null
  private controls: { target: THREE.Vector3 } | null = null
  private keyHandler = (e: KeyboardEvent, down: boolean) => {
    if (!this.enabled) return
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.input.throttleUp = down
        break
      case 'KeyS':
      case 'ArrowDown':
        this.input.throttleDown = down
        break
      case 'KeyA':
      case 'ArrowLeft':
        this.input.turnLeft = down
        break
      case 'KeyD':
      case 'ArrowRight':
        this.input.turnRight = down
        break
      case 'ShiftLeft':
      case 'ShiftRight':
        this.input.boost = down
        break
      case 'Space':
        this.input.brake = down
        if (down) e.preventDefault()
        break
    }
  }
  private onKeyDown = (e: KeyboardEvent) => this.keyHandler(e, true)
  private onKeyUp = (e: KeyboardEvent) => this.keyHandler(e, false)

  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'PlayerBoat'
    const boat = createYacht()
    boat.scale.setScalar(1.6)
    this.group.add(boat)
    // 艉流（半透明扇面）
    this.wakeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    })
    const wakeGeo = new THREE.PlaneGeometry(7, 26, 1, 6)
    wakeGeo.rotateX(-Math.PI / 2)
    wakeGeo.translate(0, 0, 20)
    this.wake = new THREE.Mesh(wakeGeo, this.wakeMat)
    this.wake.position.y = 0.6
    this.wake.renderOrder = 2
    this.group.add(this.wake)
    this.group.position.set(0, 1, 120)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
  }

  /** 掛載到（切換）目前場景，年代切換時呼叫 */
  public attachTo(scene: THREE.Object3D): void {
    if (this.parent === scene) return
    this.parent?.remove(this.group)
    scene.add(this.group)
    this.parent = scene
  }

  public detach(): void {
    this.parent?.remove(this.group)
    this.parent = null
  }

  /** 設定追蹤鏡頭（OrbitControls target 同步至船頭前方） */
  public attachCamera(camera: THREE.Camera, controls: { target: THREE.Vector3 }): void {
    this.camera = camera
    this.controls = controls
  }

  public setEnabled(on: boolean): void {
    this.enabled = on
    if (!on) {
      this.input = { throttleUp: false, throttleDown: false, turnLeft: false, turnRight: false, brake: false, boost: false }
      this.speed = 0
    }
    this.group.visible = on
  }

  public getPosition(): THREE.Vector3 {
    return this.group.position
  }

  public update(dt: number): void {
    if (!this.enabled) return
    const MAX_SPEED = this.input.boost ? 38 : 22
    const ACCEL = 10
    if (this.input.throttleUp) this.speed += ACCEL * dt
    if (this.input.throttleDown) this.speed -= ACCEL * 0.7 * dt
    if (this.input.brake) this.speed = THREE.MathUtils.damp(this.speed, 0, 4, dt)
    this.speed = THREE.MathUtils.clamp(this.speed, 0, MAX_SPEED)
    if (!this.input.throttleUp && !this.input.throttleDown && !this.input.brake) {
      this.speed = THREE.MathUtils.damp(this.speed, 0, 0.35, dt)
    }
    // 舵效與速度成正比
    const turnRate = 0.55 * (0.3 + Math.abs(this.speed) / MAX_SPEED)
    if (this.input.turnLeft) this.heading -= turnRate * dt
    if (this.input.turnRight) this.heading += turnRate * dt

    const dirX = Math.sin(this.heading)
    const dirZ = -Math.cos(this.heading)
    const nx = this.group.position.x + dirX * this.speed * dt
    const nz = this.group.position.z + dirZ * this.speed * dt
    // 岸線碰撞：新位置在水域多邊形內才移動，否則沿岸滑行（只取單軸）
    if (pointInPoly(nx, nz, this.polygon)) {
      this.group.position.x = nx
      this.group.position.z = nz
    } else if (pointInPoly(nx, this.group.position.z, this.polygon)) {
      this.group.position.x = nx
      this.speed *= 0.6
    } else if (pointInPoly(this.group.position.x, nz, this.polygon)) {
      this.group.position.z = nz
      this.speed *= 0.6
    } else {
      this.speed *= 0.4
    }
    // 姿態：航向 + 輕微吃水搖晃
    this.group.rotation.y = this.heading
    const t = performance.now() / 1000
    this.group.position.y = 1.2 + Math.sin(t * 1.4) * 0.25
    this.group.rotation.z = Math.sin(t * 1.1) * 0.02 + (this.input.turnRight ? -0.04 : this.input.turnLeft ? 0.04 : 0)
    // 艉流強度隨船速
    this.wakeMat.opacity = THREE.MathUtils.clamp(Math.abs(this.speed) / 60, 0.04, 0.4)
    this.wake.scale.y = 0.6 + Math.abs(this.speed) / MAX_SPEED

    // 追蹤鏡頭：相機跟到船後上方，target 鎖定船頭前方
    if (this.camera && this.controls) {
      const cam = this.camera as THREE.PerspectiveCamera
      const behind = new THREE.Vector3(
        this.group.position.x - dirX * 42,
        this.group.position.y + 18,
        this.group.position.z - dirZ * 42
      )
      cam.position.lerp(behind, 1 - Math.exp(-2.2 * dt))
      const ahead = new THREE.Vector3(
        this.group.position.x + dirX * 30,
        this.group.position.y + 2,
        this.group.position.z + dirZ * 30
      )
      this.controls.target.lerp(ahead, 1 - Math.exp(-4 * dt))
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.detach()
  }
}
