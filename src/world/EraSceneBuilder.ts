/**
 * 四年代場景組裝器：依年代參數生成陸域、程序化建築群、重點地標與動態船艦/車輛
 * 座標：X 向東、Z 向南、Y 向上（公尺），原點位於第一港口內港中心
 */

import * as THREE from 'three'
import type { EraId } from '../config/eras'
import { wgs84ToLocal } from '../config/coordinates'
import {
  create85Tower,
  createMusicCenter,
  createGreatHarborBridge,
  createCruiseTerminal,
  createBritishConsulate,
  createLighthouse,
  createHarborStation,
  createWarehouse,
  createGantryCrane,
  createJunk,
  createSteamShip,
  createContainerShip,
  createTugboat,
  createFerry,
  createSteamLocomotive,
  createLightRail,
  createYacht,
} from './landmarks/index'

/** 確定性偽隨機（同年代每次生成一致） */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Animated {
  obj: THREE.Object3D
  update: (dt: number, t: number) => void
}

interface EraRuntime {
  group: THREE.Group
  animated: Animated[]
  time: number
}

function std(color: number, roughness = 0.85, metalness = 0.05): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

let facadeTexCache: THREE.CanvasTexture | null = null

/** 程序化立面紋理：近白牆面 + 窗格陣列（與 InstancedMesh 色相乘，呈現彩色建築但帶窗紋） */
function facadeTexture(): THREE.CanvasTexture {
  if (facadeTexCache) return facadeTexCache
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  // 牆面底（接近白色，讓 instanceColor 主導色澤，僅微調明暗）
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#f5f1ea')
  grad.addColorStop(1, '#e3ddd2')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)
  // 窗格：8 列 × 14 行，玻璃藍灰、少數暖光窗
  const cols = 8
  const rows = 14
  const cw = 256 / cols
  const ch = 256 / rows
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = rnd() < 0.12
      ctx.fillStyle = lit ? 'rgba(255,196,110,0.85)' : `rgba(${86 + rnd() * 30},${104 + rnd() * 30},${122 + rnd() * 30},0.9)`
      ctx.fillRect(col * cw + cw * 0.22, r * ch + ch * 0.24, cw * 0.56, ch * 0.52)
      // 窗框上緣高光
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.fillRect(col * cw + cw * 0.22, r * ch + ch * 0.24, cw * 0.56, 1.5)
    }
  }
  // 細噪點（牆面質地）
  ctx.fillStyle = 'rgba(90,80,65,0.06)'
  for (let i = 0; i < 900; i++) {
    ctx.fillRect(rnd() * 256, rnd() * 256, 1.6, 1.6)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  facadeTexCache = tex
  return tex
}

/** 沿封閉曲線巡航（船艦/列車共用） */
function cruiseAlong(
  obj: THREE.Object3D,
  points: Array<[number, number, number]>,
  speedMps: number,
  phase = 0,
  yBase = 0,
  faceForward = true
): Animated {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], (p[1] ?? 0) + yBase, p[2])),
    true,
    'catmullrom',
    0.35
  )
  const len = curve.getLength()
  let u = phase
  return {
    obj,
    update: (dt) => {
      u = (u + (speedMps * dt) / len) % 1
      const p = curve.getPointAt(u)
      const tan = curve.getTangentAt(u)
      obj.position.copy(p)
      if (faceForward) {
        const look = p.clone().add(tan)
        obj.lookAt(look.x, p.y, look.z)
      }
    },
  }
}

export class EraSceneBuilder {
  private runtimes = new Map<EraId, EraRuntime>()

  /** 建立（或快取）指定年代的場景群組 */
  public buildEraScene(eraId: EraId): THREE.Group {
    const cached = this.runtimes.get(eraId)
    if (cached) return cached.group
    const rt = this.build(eraId)
    this.runtimes.set(eraId, rt)
    return rt.group
  }

  /** 每幀更新動態物件（船艦航行、渡輪往返、輕軌、火車） */
  public update(dt: number, eras?: EraId[]): void {
    const targets = eras ?? Array.from(this.runtimes.keys())
    for (const id of targets) {
      const rt = this.runtimes.get(id)
      if (!rt) continue
      rt.time += dt
      for (const a of rt.animated) a.update(dt, rt.time)
    }
  }

  private build(eraId: EraId): EraRuntime {
    const g = new THREE.Group()
    g.name = `EraScene_${eraId}`
    const animated: Animated[] = []
    const seed = { '1880s': 8801, '1930s': 19301, '1980s': 19801, '2020s': 20201 }[eraId]

    // ---------- 陸域 ----------
    if (eraId === '1880s') {
      this.build1880s(g, animated)
    } else if (eraId === '1930s') {
      this.buildLand1930s(g, animated)
    } else if (eraId === '1980s') {
      this.buildLand1980s(g, animated)
    } else {
      this.buildLandModern(g, animated)
    }

    // ---------- 地標（各年代共存者） ----------
    // 英國領事館：1880s 落成，三個年代皆存在
    const consulate = createBritishConsulate()
    {
      const p = wgs84ToLocal(22.618, 120.265)
      consulate.position.set(p.x, 34, p.z)
      g.add(consulate)
    }
    // 旗後燈塔
    {
      const p = wgs84ToLocal(22.6177, 120.269)
      const lh = createLighthouse(eraId === '1880s' ? 'qing' : 'japan')
      lh.position.set(p.x, 52, p.z)
      g.add(lh)
    }

    void seed
    return { group: g, animated, time: 0 }
  }

  // ---------- 陸域工具 ----------
  private landPlane(
    parent: THREE.Object3D,
    w: number,
    d: number,
    x: number,
    z: number,
    color: number,
    y = 2
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 4, d), std(color, 0.95, 0))
    m.position.set(x, y - 2, z)
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  /** 程序化建築群（InstancedMesh）：依街廓範圍與高度帶生成 */
  private buildings(
    parent: THREE.Object3D,
    rng: () => number,
    zone: { x0: number; x1: number; z0: number; z1: number },
    count: number,
    hMin: number,
    hMax: number,
    palette: number[],
    roadStep = 90,
    keepOut: Array<{ x: number; z: number; r: number }> = []
  ): void {
    const geo = new THREE.BoxGeometry(1, 1, 1)
    // 六面材質：側面立面窗紋、頂面屋頂素面（避免鳥瞰時屋頂出現窗格）
    const facadeMat = new THREE.MeshStandardMaterial({ map: facadeTexture(), roughness: 0.85, metalness: 0.08 })
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xcfc8bb, roughness: 0.95, metalness: 0.02 })
    const mat = [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat]
    const inst = new THREE.InstancedMesh(geo, mat, count)
    inst.castShadow = true
    inst.receiveShadow = true
    const dummy = new THREE.Object3D()
    const col = new THREE.Color()
    let placed = 0
    let guard = 0
    while (placed < count && guard++ < count * 40) {
      const x = zone.x0 + rng() * (zone.x1 - zone.x0)
      const z = zone.z0 + rng() * (zone.z1 - zone.z0)
      // 車道對齊：吸附到街廓格線中心，避免壓路
      const gx = Math.round((x - zone.x0) / roadStep) * roadStep + roadStep * 0.5 + zone.x0
      const gz = Math.round((z - zone.z0) / roadStep) * roadStep + roadStep * 0.5 + zone.z0
      if (keepOut.some((k) => Math.hypot(gx - k.x, gz - k.z) < k.r)) continue
      const w = 18 + rng() * 26
      const d = 18 + rng() * 26
      const h = hMin + rng() * (hMax - hMin)
      dummy.position.set(gx, 2 + h / 2, gz)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(w, h, d)
      dummy.updateMatrix()
      inst.setMatrixAt(placed, dummy.matrix)
      col.setHex(palette[Math.floor(rng() * palette.length)])
      // 高度微調明度
      col.offsetHSL(0, 0, (rng() - 0.5) * 0.06)
      inst.setColorAt(placed, col)
      placed++
    }
    inst.count = placed
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    parent.add(inst)
  }

  // ---------- 1880s：潟湖鹽田 + 漁村 ----------
  private build1880s(g: THREE.Group, animated: Animated[]): void {
    const rng = mulberry32(8801)
    // 鹽田棋盤格（鹽埕潟湖）：淺藍/白格網
    const saltLight = std(0xcfe3e8, 0.9, 0)
    const saltDark = std(0x9fc4cf, 0.9, 0)
    const cell = 90
    const x0 = -2300
    const z0 = -1900
    for (let ix = 0; ix < 18; ix++) {
      for (let iz = 0; iz < 14; iz++) {
        const x = x0 + ix * cell + cell / 2
        const z = z0 + iz * cell + cell / 2
        // 內港水道留空
        if (Math.hypot(x, z) < 520) continue
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(cell - 8, 1.2, cell - 8),
          (ix + iz) % 2 === 0 ? saltLight : saltDark
        )
        m.position.set(x, 1.6, z)
        m.receiveShadow = true
        g.add(m)
      }
    }
    // 旗後沙洲與哨船頭漁村（茅草小屋 InstancedMesh）
    this.buildings(
      g,
      rng,
      { x0: -1500, x1: -900, z0: -700, z1: 900 },
      60,
      3,
      6,
      [0xb59a6a, 0x9a7f56, 0xcbb489, 0x8a6f4d],
      70
    )
    this.buildings(
      g,
      rng,
      { x0: -1350, x1: -250, z0: -1250, z1: -450 },
      40,
      3,
      6,
      [0xb59a6a, 0x9a7f56, 0xcbb489],
      70
    )
    // 戎克船巡航內港
    for (let i = 0; i < 3; i++) {
      const junk = createJunk()
      g.add(junk)
      const phase = i * 0.33
      animated.push(
        cruiseAlong(
          junk,
          [
            [-420, 0, -260],
            [380, 0, -180],
            [520, 0, 240],
            [-80, 0, 380],
            [-480, 0, 120],
          ],
          6 + i,
          phase
        )
      )
    }
    // 停泊小舟
    for (let i = 0; i < 5; i++) {
      const j = createJunk()
      j.position.set(-700 + rng() * 500, 0, 260 + rng() * 320)
      j.rotation.y = rng() * Math.PI * 2
      j.scale.setScalar(0.8)
      g.add(j)
    }
  }

  // ---------- 1930s：築港新生地 ----------
  private buildLand1930s(g: THREE.Group, animated: Animated[]): void {
    const rng = mulberry32(19301)
    // 北岸新生地（哈瑪星/鹽埕）+ 旗津沙洲
    this.landPlane(g, 5200, 2300, -100, -1380, 0xbfb294)
    this.landPlane(g, 950, 2500, -1950, 350, 0xc2b498)
    // 碼頭岸壁
    this.landPlane(g, 3400, 120, -200, -215, 0x8d8578, 3)
    // 日常建築：低矮街屋 + 倉庫
    this.buildings(
      g,
      rng,
      { x0: -2100, x1: 1500, z0: -1900, z1: -350 },
      520,
      5,
      13,
      [0xd8cdb2, 0xcbb894, 0xb99f78, 0xa88a68, 0x9a4f3a],
      90,
      [
        { x: -1450, z: -420, r: 220 }, // 駁二/站前留白
        { x: -1900, z: 350, r: 120 },
      ]
    )
    this.buildings(g, rng, { x0: -2350, x1: -1550, z0: -600, z1: 1300 }, 90, 4, 9, [0xb59a6a, 0x9a7f56, 0xcbb489], 80)
    // 哈瑪星車站 + 月台鐵路
    {
      const p = wgs84ToLocal(22.6205, 120.2655)
      const st = createHarborStation()
      st.position.set(p.x, 2, p.z)
      st.rotation.y = Math.PI / 2
      g.add(st)
    }
    // 香蕉棚/紅磚倉庫列（沿三號碼頭）
    for (let i = 0; i < 5; i++) {
      const wh = createWarehouse(90, 32, 15)
      wh.position.set(-900 + i * 320, 2, -300)
      g.add(wh)
    }
    // 蒸汽火車頭沿臨港線往返
    {
      const loco = createSteamLocomotive()
      g.add(loco)
      animated.push(
        cruiseAlong(
          loco,
          [
            [-1500, 4, -520],
            [1500, 4, -520],
            [1500, 4, -560],
            [-1500, 4, -560],
          ],
          14,
          0.1
        )
      )
    }
    // 蒸汽輪進港航線 + 拖船陪航
    const ship = createSteamShip()
    g.add(ship)
    animated.push(cruiseAlong(ship, [[900, 0, 900], [-300, 0, 500], [-650, 0, 60], [300, 0, 700]], 9, 0.05))
    const tug = createTugboat()
    g.add(tug)
    animated.push(cruiseAlong(tug, [[760, 0, 760], [-420, 0, 420], [-560, 0, -40], [180, 0, 600]], 11, 0.05))
    // 戎克殘影（漁船）
    const junk = createJunk()
    g.add(junk)
    animated.push(cruiseAlong(junk, [[-600, 0, 300], [0, 0, 150], [-500, 0, -100]], 5, 0.4))
  }

  // ---------- 1980s：貨櫃工業港 ----------
  private buildLand1980s(g: THREE.Group, animated: Animated[]): void {
    const rng = mulberry32(19801)
    this.landPlane(g, 5400, 2400, 0, -1400, 0xa8a79c)
    this.landPlane(g, 950, 2600, -1950, 350, 0xa9a08e)
    // 南側貨櫃碼頭區
    this.landPlane(g, 4200, 1500, 700, 1650, 0x989b94)
    this.landPlane(g, 3400, 130, -200, -205, 0x7d7f78, 3)
    // 工業區建築：中低層廠房 + 市區高樓
    this.buildings(
      g,
      rng,
      { x0: -2200, x1: 1700, z0: -2000, z1: -380 },
      640,
      8,
      42,
      [0xb8b4a8, 0x9d968a, 0x8a94a0, 0xa89a84],
      110,
      [{ x: -1400, z: -450, r: 240 }]
    )
    this.buildings(g, rng, { x0: -2350, x1: -1550, z0: -600, z1: 1300 }, 110, 5, 12, [0xa89a84, 0x9d968a], 85)
    // 倉庫群（北岸，保留香蕉棚改建樣貌）
    for (let i = 0; i < 4; i++) {
      const wh = createWarehouse(110, 36, 16)
      wh.position.set(-1000 + i * 360, 2, -320)
      g.add(wh)
    }
    // 橋式貨櫃起重機列（南碼頭）
    for (let i = 0; i < 6; i++) {
      const crane = createGantryCrane()
      crane.position.set(-900 + i * 560, 2, 1020)
      crane.rotation.y = Math.PI / 2
      g.add(crane)
    }
    // 貨櫃場：InstancedMesh 彩色貨櫃山
    {
      const geo = new THREE.BoxGeometry(12, 3, 2.8)
      const m = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2 })
      const inst = new THREE.InstancedMesh(geo, m, 900)
      const dummy = new THREE.Object3D()
      const col = new THREE.Color()
      const pal = [0x2e6f9e, 0xc0392b, 0x27ae60, 0xe67e22, 0x8e44ad, 0x16a085, 0x7f8c8d]
      let idx = 0
      for (let x = -1100; x < 2300 && idx < 900; x += 13) {
        for (let z = 1150; z < 2100 && idx < 900; z += 9) {
          if (rng() < 0.25) continue
          const lv = Math.floor(rng() * 4)
          dummy.position.set(x, 3.5 + lv * 3.1, z)
          dummy.rotation.set(0, (rng() < 0.5 ? 0 : Math.PI / 2), 0)
          dummy.updateMatrix()
          inst.setMatrixAt(idx, dummy.matrix)
          col.setHex(pal[Math.floor(rng() * pal.length)])
          inst.setColorAt(idx, col)
          idx++
        }
      }
      inst.count = idx
      inst.castShadow = true
      inst.receiveShadow = true
      inst.instanceMatrix.needsUpdate = true
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true
      g.add(inst)
    }
    // 貨櫃輪緩慢進港 + 拖船 + 渡輪
    const cs = createContainerShip()
    g.add(cs)
    animated.push(cruiseAlong(cs, [[1500, 0, 1500], [400, 0, 900], [-500, 0, 500]], 7, 0.2))
    const tug = createTugboat()
    g.add(tug)
    animated.push(cruiseAlong(tug, [[1200, 0, 1250], [200, 0, 700], [-650, 0, 350]], 10, 0.2))
    const ferry = createFerry()
    g.add(ferry)
    animated.push(
      cruiseAlong(
        ferry,
        [
          [-1380, 0, 480],
          [-700, 0, 300],
          [-250, 0, -140],
          [-1380, 0, 480],
        ],
        8,
        0
      )
    )
  }

  // ---------- 2020s：亞灣水岸 ----------
  private buildLandModern(g: THREE.Group, animated: Animated[]): void {
    const rng = mulberry32(20201)
    this.landPlane(g, 5400, 2400, 0, -1400, 0xb9bcb4)
    this.landPlane(g, 950, 2600, -1950, 350, 0xb5b3a4)
    this.landPlane(g, 3400, 130, -200, -205, 0x9aa0a0, 3)
    // 遠東側新興高層（85 大樓周邊生活圈）
    this.buildings(
      g,
      rng,
      { x0: -2200, x1: 2600, z0: -2000, z1: -380 },
      700,
      10,
      75,
      [0xd4d9de, 0xb8c2cb, 0xa8b6c2, 0xc9cfc4, 0x9fb0bc],
      110,
      [
        { x: 2500, z: 500, r: 260 }, // 85 大樓預留
        { x: -260, z: -60, r: 300 }, // 高流/愛河灣
        { x: 1180, z: 390, r: 320 }, // 旅運中心
      ]
    )
    this.buildings(g, rng, { x0: 1500, x1: 2700, z0: -300, z1: 900 }, 120, 12, 55, [0xc2ccd4, 0xaebbc6], 100)
    this.buildings(g, rng, { x0: -2350, x1: -1550, z0: -600, z1: 1300 }, 100, 6, 16, [0xc4bda9, 0xb0a890], 85)
    // 85 大樓
    {
      const p = wgs84ToLocal(22.611, 120.303)
      const t = create85Tower()
      t.position.set(p.x, 2, p.z)
      g.add(t)
    }
    // 高雄流行音樂中心（愛河灣北岸）
    {
      const p = wgs84ToLocal(22.6162, 120.2762)
      const mc = createMusicCenter()
      mc.position.set(p.x, 2, p.z - 60)
      g.add(mc)
    }
    // 大港橋（第三船渠）
    {
      const p = wgs84ToLocal(22.6182, 120.2802)
      const br = createGreatHarborBridge()
      br.position.set(p.x, 2, p.z)
      br.rotation.y = Math.PI / 2.6
      g.add(br)
    }
    // 旅運中心（含郵輪停靠）
    {
      const p = wgs84ToLocal(22.612, 120.290)
      const ct = createCruiseTerminal()
      ct.position.set(p.x, 2, p.z)
      ct.rotation.y = -0.06
      g.add(ct)
    }
    // 旗津渡輪（今日仍營運）
    const ferry = createFerry()
    g.add(ferry)
    animated.push(
      cruiseAlong(
        ferry,
        [
          [-1380, 0, 480],
          [-700, 0, 300],
          [-250, 0, -140],
          [-1380, 0, 480],
        ],
        8,
        0.3
      )
    )
    // 觀光遊艇巡航愛河灣
    for (let i = 0; i < 2; i++) {
      const y = createYacht()
      g.add(y)
      animated.push(
        cruiseAlong(
          y,
          [
            [-500, 0, 150],
            [300, 0, -60],
            [900, 0, 260],
            [200, 0, 420],
          ],
          10 + i * 3,
          i * 0.45
        )
      )
    }
    // 水岸輕軌（環港矩形線路）
    const rail = createLightRail()
    g.add(rail)
    animated.push(
      cruiseAlong(
        rail,
        [
          [-900, 5, -420],
          [900, 5, -420],
          [1300, 5, 500],
          [-700, 5, 650],
        ],
        16,
        0.15
      )
    )
  }
}
