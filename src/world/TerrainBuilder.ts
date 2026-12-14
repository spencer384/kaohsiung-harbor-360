/**
 * 地形高程建構：壽山（柴山）與旗後山參數化高程場 + 內港地形網格
 * 座標：X 向東、Z 向南、Y 向上（公尺），原點位於第一港口內港中心
 * 預留外部 Heightmap PNG 載入介面（loadHeightmap）
 */

import * as THREE from 'three'
import { wgs84ToLocal } from '../config/coordinates'

interface MountainSpec {
  cx: number
  cz: number
  sigma: number
  height: number
  ridge: number // 山脊拉伸方向係數
}

// 壽山（柴山）：中心約 22.624N, 120.258E，最高約 356m（戲劇化取 280m）
const SHOU_SHAN: MountainSpec = (() => {
  const c = wgs84ToLocal(22.6235, 120.258)
  return { cx: c.x, cz: c.z, sigma: 620, height: 300, ridge: 0.6 }
})()

// 旗後山：中心約 22.6168N, 120.2695E，最高約 75m
const QIHOU_SHAN: MountainSpec = (() => {
  const c = wgs84ToLocal(22.6168, 120.2695)
  return { cx: c.x, cz: c.z, sigma: 260, height: 78, ridge: 0.8 }
})()

function gaussian(x: number, z: number, m: MountainSpec): number {
  const dx = (x - m.cx) / m.sigma
  const dz = (z - m.cz) / (m.sigma * (1 + m.ridge))
  return m.height * Math.exp(-(dx * dx + dz * dz))
}

/** 地形高度解析函式（供鳥類防撞、建築落點共用） */
export function terrainHeightAt(x: number, z: number): number {
  let h = gaussian(x, z, SHOU_SHAN) + gaussian(x, z, QIHOU_SHAN)
  // 遠景緩丘（北側外圍山系近似）
  const far = wgs84ToLocal(22.66, 120.30)
  h += 140 * Math.exp(-(((x - far.x) / 1600) ** 2 + ((z - far.z) / 1600) ** 2))
  // 細微地形起伏
  h += Math.sin(x * 0.004) * Math.cos(z * 0.005) * 2.2
  // 水域下方基底，讓海平面（y≈1.5）覆蓋港池
  h -= 6
  return h
}

export class TerrainBuilder {
  private group = new THREE.Group()
  private heightmap: HTMLCanvasElement | null = null

  /** 載入外部高度圖（PNG 灰階），供 DEM 升級使用；未載入時使用參數化地形 */
  public loadHeightmap(img: HTMLImageElement): this {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 256
    const ctx = c.getContext('2d')
    if (ctx) {
      ctx.drawImage(img, 0, 0, 256, 256)
      this.heightmap = c
    }
    return this
  }

  private sampleHeightmap(u: number, v: number): number {
    if (!this.heightmap) return 0
    const ctx = this.heightmap.getContext('2d')
    if (!ctx) return 0
    const px = Math.floor(u * 255)
    const py = Math.floor(v * 255)
    const d = ctx.getImageData(px, py, 1, 1).data
    return (d[0] / 255) * 320 - 10
  }

  /** 建立參數化地形網格（9000×9000m，192×192 格，依高度/坡度/雜訊上色） */
  public build(): THREE.Group {
    this.group.clear()
    const SIZE = 9000
    const SEG = 192
    const ROW = SEG + 1
    const CELL = SIZE / SEG
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const cMud = new THREE.Color(0x6f6a55) // 水下泥底
    const cSand = new THREE.Color(0xd6c391) // 岸邊沙泥
    const cLow = new THREE.Color(0x93a978) // 低平地草綠
    const cUrban = new THREE.Color(0x8d968a) // 港區平地（灰綠）
    const cMid = new THREE.Color(0x5f7f52) // 林地
    const cForest = new THREE.Color(0x46684a) // 密林
    const cRock = new THREE.Color(0x9a8f7a) // 裸岩高地
    const cPeak = new THREE.Color(0xb5a98e) // 山頂淺岩
    const tmp = new THREE.Color()
    const heights = new Float32Array(pos.count)

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      let h = terrainHeightAt(x, z)
      if (this.heightmap) {
        const u = (x + SIZE / 2) / SIZE
        const v = (z + SIZE / 2) / SIZE
        h = h * 0.35 + this.sampleHeightmap(u, v) * 0.65
      }
      pos.setY(i, h)
      heights[i] = h
    }

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const h = heights[i]
      // 坡度（有限差分）：|∇h|，陡坡轉岩色
      const hx = heights[Math.min(i + 1, pos.count - 1)] - heights[Math.max(i - 1, 0)]
      const hz = heights[Math.min(i + ROW, pos.count - 1)] - heights[Math.max(i - ROW, 0)]
      const slope = Math.hypot(hx, hz) / (2 * CELL)
      // 有機雜訊（決定性）：大尺度林相斑塊 + 細粒度抖動
      const nBig = 0.5 + 0.5 * Math.sin(x * 0.004 + Math.sin(z * 0.0031) * 2.0) * Math.cos(z * 0.0037)
      const nFine = 0.5 + 0.5 * Math.sin(x * 0.041 + z * 0.033) * Math.sin(z * 0.047 - x * 0.021)

      if (h < 0.5) {
        tmp.copy(cMud).lerp(cSand, THREE.MathUtils.clamp((h + 6) / 6.5, 0, 1))
      } else if (h < 3.2) {
        tmp.copy(cSand).lerp(cLow, (h - 0.5) / 2.7)
      } else if (h < 60) {
        tmp.copy(cLow).lerp(cMid, h / 60)
        // 港區核心平地帶灰綠（都市地表近似）
        const dCenter = Math.hypot(x, z)
        if (dCenter < 2800 && h < 26) tmp.lerp(cUrban, 0.38 * (1 - dCenter / 2800))
        tmp.lerp(cForest, nBig * 0.35)
      } else if (h < 160) {
        tmp.copy(cMid).lerp(cForest, nBig * 0.5)
        tmp.lerp(cRock, Math.min(1, (h - 60) / 100) * 0.65)
      } else {
        tmp.copy(cRock).lerp(cPeak, Math.min(1, (h - 160) / 140))
        tmp.lerp(cForest, nBig * 0.22)
      }
      // 陡坡裸岩
      const rockF = THREE.MathUtils.clamp((slope - 0.5) * 1.6, 0, 0.85)
      if (rockF > 0) tmp.lerp(cRock, rockF)
      // 細噪抖動，避免平色帶感
      tmp.offsetHSL(0, 0, (nFine - 0.5) * 0.022)
      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.name = 'HarborTerrain'
    mesh.receiveShadow = true
    this.group.add(mesh)
    return this.group
  }
}

/** 便利工廠 */
export function buildTerrain(): THREE.Group {
  return new TerrainBuilder().build()
}
