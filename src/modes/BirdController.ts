/**
 * 黑鳶飛行模式：三種子模式（盤旋島嶼／游標引導／WASD探索）、撲翅滑翔、地形防撞
 */

import * as THREE from 'three'
import { terrainHeightAt } from '../world/TerrainBuilder'

export type BirdSubMode = 'circle' | 'cursor' | 'explore'
export const BIRD_MODE_LABELS: Record<BirdSubMode, string> = {
  circle: '盤旋島嶼',
  cursor: '游標引導',
  explore: 'WASD 探索',
}

export class BirdController {
  public readonly group: THREE.Group
  public enabled = false
  public subMode: BirdSubMode = 'circle'
  private velocity = new THREE.Vector3()
  private heading = 0
  private wingL: THREE.Mesh
  private wingR: THREE.Mesh
  private tail: THREE.Mesh
  private flapPhase = 0
  private gliding = false
  private parent: THREE.Object3D | null = null
  private camera: THREE.PerspectiveCamera | null = null
  private controls: { target: THREE.Vector3 } | null = null
  private pointerNDC = new THREE.Vector2(0, 0)
  private hasPointer = false
  private circleAngle = 0
  private keys = new Set<string>()
  private onPointerMove = (e: PointerEvent) => {
    this.pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1
    this.pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1
    this.hasPointer = true
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled) return
    this.keys.add(e.code)
    if (e.code === 'Digit1') this.setSubMode('circle')
    if (e.code === 'Digit2') this.setSubMode('cursor')
    if (e.code === 'Digit3') this.setSubMode('explore')
  }
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code)

  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'BlackKite'
    const feather = new THREE.MeshStandardMaterial({ color: 0x3a2e22, roughness: 0.9, side: THREE.DoubleSide })
    const featherLight = new THREE.MeshStandardMaterial({ color: 0x6b543a, roughness: 0.9, side: THREE.DoubleSide })
    // 身體（流線錐體）
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.4, 8), feather)
    body.rotation.x = Math.PI / 2
    body.rotation.y = Math.PI
    this.group.add(body)
    // 頭
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), featherLight)
    head.position.set(0, 0.12, -1.85)
    this.group.add(head)
    // 喙
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0xd8a028, roughness: 0.6 }))
    beak.rotation.x = -Math.PI / 2
    beak.position.set(0, 0.05, -2.35)
    this.group.add(beak)
    // 翼（樞軸置於身側，旋轉即撲翅）
    const mkWing = (side: 1 | -1): THREE.Mesh => {
      const geo = new THREE.PlaneGeometry(4.4, 1.35, 4, 1)
      geo.translate(side * 2.2, 0, 0.25)
      // 翼尖微上揚
      const p = geo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(p.getX(i))
        p.setZ(i, p.getZ(i) + (x - 2) * 0.12)
      }
      geo.computeVertexNormals()
      const w = new THREE.Mesh(geo, feather)
      w.rotation.x = -Math.PI / 2
      w.position.set(side * 0.35, 0.25, -0.2)
      return w
    }
    this.wingL = mkWing(-1)
    this.wingR = mkWing(1)
    this.group.add(this.wingL, this.wingR)
    // 尾羽（扇形）
    const tailGeo = new THREE.PlaneGeometry(1.7, 1.1)
    this.tail = new THREE.Mesh(tailGeo, featherLight)
    this.tail.rotation.x = -Math.PI / 2
    this.tail.position.set(0, 0.05, 2.1)
    this.group.add(this.tail)
    this.group.scale.setScalar(2.2)
    this.group.position.set(0, 220, 0)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
  }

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

  public attachCamera(camera: THREE.PerspectiveCamera, controls: { target: THREE.Vector3 }): void {
    this.camera = camera
    this.controls = controls
  }

  public setSubMode(mode: BirdSubMode): void {
    this.subMode = mode
  }

  public setEnabled(on: boolean): void {
    this.enabled = on
    this.group.visible = on
    if (!on) this.keys.clear()
  }

  public getPosition(): THREE.Vector3 {
    return this.group.position
  }

  private steerToward(target: THREE.Vector3, dt: number, cruise = 34): void {
    const to = target.clone().sub(this.group.position)
    const dist = to.length()
    if (dist < 4) return
    to.normalize()
    const desired = to.multiplyScalar(Math.min(cruise, 10 + dist * 0.6))
    this.velocity.lerp(desired, 1 - Math.exp(-1.6 * dt))
  }

  public update(dt: number): void {
    if (!this.enabled) return
    const pos = this.group.position
    if (this.subMode === 'circle') {
      // 繞內港盤旋：半徑隨時間緩變，高度 200~260
      this.circleAngle += dt * 0.12
      const r = 780 + Math.sin(this.circleAngle * 0.37) * 260
      const target = new THREE.Vector3(
        Math.cos(this.circleAngle) * r,
        230 + Math.sin(this.circleAngle * 0.8) * 35,
        Math.sin(this.circleAngle) * r
      )
      this.steerToward(target, dt, 36)
    } else if (this.subMode === 'cursor' && this.camera && this.hasPointer) {
      // 游標射線 → 與水平面交點為目標
      const ray = new THREE.Raycaster()
      ray.setFromCamera(this.pointerNDC, this.camera)
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -120)
      const hit = new THREE.Vector3()
      if (ray.ray.intersectPlane(plane, hit)) {
        hit.y = Math.max(120, terrainHeightAt(hit.x, hit.z) + 45)
        this.steerToward(hit, dt, 42)
      }
    } else if (this.subMode === 'explore') {
      const fwd = new THREE.Vector3(Math.sin(this.heading), 0, -Math.cos(this.heading))
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x)
      const wish = new THREE.Vector3()
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) wish.add(fwd)
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) wish.sub(fwd)
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.heading -= dt * 1.1
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.heading += dt * 1.1
      if (this.keys.has('Space')) wish.y += 0.8
      if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) wish.y -= 0.8
      if (wish.lengthSq() > 0) {
        wish.normalize().multiplyScalar(36)
        this.velocity.lerp(wish, 1 - Math.exp(-2 * dt))
      } else {
        this.velocity.lerp(new THREE.Vector3(fwd.x * 18, 0, fwd.z * 18), 1 - Math.exp(-1.2 * dt))
      }
    }

    pos.addScaledVector(this.velocity, dt)
    // 地形防撞：至少高於地形 28m（並保持在地圖範圍內）
    const groundY = terrainHeightAt(pos.x, pos.z) + 28
    if (pos.y < groundY) {
      pos.y = groundY
      if (this.velocity.y < 0) this.velocity.y = 2
    }
    pos.x = THREE.MathUtils.clamp(pos.x, -4200, 4200)
    pos.z = THREE.MathUtils.clamp(pos.z, -4200, 4200)
    pos.y = THREE.MathUtils.clamp(pos.y, 30, 900)

    // 朝向：依速度方位
    if (this.velocity.lengthSq() > 1) {
      const targetHeading = Math.atan2(this.velocity.x, -this.velocity.z)
      let dh = targetHeading - this.heading
      while (dh > Math.PI) dh -= Math.PI * 2
      while (dh < -Math.PI) dh += Math.PI * 2
      this.heading += dh * Math.min(1, 3 * dt)
    }
    this.group.rotation.y = this.heading
    const climb = THREE.MathUtils.clamp(this.velocity.y / 30, -0.5, 0.5)
    this.group.rotation.x = climb * 0.5
    this.group.rotation.z = THREE.MathUtils.clamp(-dhRate(this.heading, this.velocity) * 0.04, -0.6, 0.6)

    // 撲翅：上升時撲騰、下降滑翔
    this.gliding = this.velocity.y < 1.5
    this.flapPhase += dt * (this.gliding ? 2.2 : 9)
    const flap = this.gliding ? Math.sin(this.flapPhase) * 0.08 - 0.12 : Math.sin(this.flapPhase) * 0.62
    this.wingL.rotation.z = flap
    this.wingR.rotation.z = -flap

    // 鏡頭跟隨：target 鎖定黑鳶前方
    if (this.camera && this.controls) {
      const fwd = new THREE.Vector3(Math.sin(this.heading), 0, -Math.cos(this.heading))
      const ahead = pos.clone().addScaledVector(fwd, 26)
      ahead.y = pos.y - 2
      this.controls.target.lerp(ahead, 1 - Math.exp(-3.5 * dt))
      const behind = pos.clone().addScaledVector(fwd, -34)
      behind.y = pos.y + 9
      this.camera.position.lerp(behind, 1 - Math.exp(-1.8 * dt))
    }
  }

  public dispose(): void {
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.detach()
  }
}

function dhRate(heading: number, velocity: THREE.Vector3): number {
  const target = Math.atan2(velocity.x, -velocity.z)
  let dh = target - heading
  while (dh > Math.PI) dh -= Math.PI * 2
  while (dh < -Math.PI) dh += Math.PI * 2
  return dh
}
