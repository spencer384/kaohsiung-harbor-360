/**
 * 現代地標程序化模型（2020s 亞灣）：高雄 85 大樓、高流、大港橋、旅運中心
 */

import * as THREE from 'three'

function mat(color: number, roughness = 0.7, metalness = 0.15): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

/** 高雄 85 大樓：348m「高」字型骨架摩天大樓 */
export function create85Tower(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Tower85'
  const skin = mat(0x7d8fa3, 0.5, 0.45)
  const dark = mat(0x3d4c5e, 0.6, 0.3)
  // 主塔身（上下收分）
  const lower = new THREE.Mesh(new THREE.BoxGeometry(46, 190, 46), skin)
  lower.position.y = 95
  const upper = new THREE.Mesh(new THREE.BoxGeometry(30, 120, 30), skin)
  upper.position.y = 245
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(4, 14, 45, 8), dark)
  crown.position.y = 325
  // 中央貫穿槽以深色核心表示「高」字中空
  const core = new THREE.Mesh(new THREE.BoxGeometry(14, 260, 48), dark)
  core.position.y = 160
  // 橫向連結樑（「高」字兩橫）
  const beam1 = new THREE.Mesh(new THREE.BoxGeometry(56, 10, 50), dark)
  beam1.position.y = 150
  const beam2 = new THREE.Mesh(new THREE.BoxGeometry(48, 9, 44), dark)
  beam2.position.y = 235
  // 裙樓
  const podium = new THREE.Mesh(new THREE.BoxGeometry(90, 26, 90), mat(0x9fb2c4, 0.65, 0.2))
  podium.position.y = 13
  for (const m of [lower, upper, crown, core, beam1, beam2, podium]) {
    m.castShadow = true
    m.receiveShadow = true
    m.material = m.material
    g.add(m)
  }
  // 頂部避雷針燈
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff4444 })
  )
  beacon.position.y = 350
  beacon.name = 'beacon85'
  g.add(beacon)
  return g
}

/** 高雄流行音樂中心：愛河灣兩側珊瑚礁／海浪幾何建築群 */
export function createMusicCenter(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'KaohsiungMusicCenter'
  const white = mat(0xe8edf0, 0.55, 0.25)
  const glass = mat(0x8fb8cc, 0.35, 0.4)
  // 主場館：傾斜六角-prism 群（珊瑚礁意象）
  const specs: Array<[number, number, number, number, number]> = [
    // [x, z, w, h, rotY]
    [0, 0, 120, 38, 0.3],
    [-95, 30, 70, 26, -0.4],
    [95, -25, 80, 30, 0.8],
    [-40, 75, 55, 20, 0.1],
    [60, 60, 60, 22, -0.7],
  ]
  for (const [x, z, w, h, r] of specs) {
    const prism = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.62, w * 0.72, h, 6), white)
    prism.position.set(x, h / 2, z)
    prism.rotation.y = r
    prism.castShadow = true
    prism.receiveShadow = true
    g.add(prism)
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.4, w * 0.62, h * 0.35, 6), glass)
    roof.position.set(x, h + h * 0.17, z)
    roof.rotation.y = r
    g.add(roof)
  }
  // 鯨魚堤岸：雙弧形堤岸
  const quayMat = mat(0xc9d4da, 0.8, 0.05)
  for (const s of [-1, 1]) {
    const quay = new THREE.Mesh(new THREE.TorusGeometry(150, 7, 8, 24, Math.PI * 0.9), quayMat)
    quay.rotation.x = Math.PI / 2
    quay.rotation.z = s * 0.5
    quay.position.set(s * 130, -2, 40 * s)
    quay.scale.y = 0.45
    g.add(quay)
  }
  // 基座水岸平台
  const deck = new THREE.Mesh(new THREE.BoxGeometry(340, 4, 220), quayMat)
  deck.position.y = 1
  deck.receiveShadow = true
  g.add(deck)
  return g
}

/** 大港橋：橫跨第三船渠的純白流線型水平旋轉景觀橋 */
export function createGreatHarborBridge(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'GreatHarborBridge'
  const white = mat(0xf2f5f7, 0.45, 0.3)
  const steel = mat(0xb9c6cf, 0.5, 0.5)
  // 橋面（低弧流線）
  const deckGeo = new THREE.BoxGeometry(150, 3, 12, 24, 1, 1)
  const pos = deckGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    pos.setY(i, pos.getY(i) + Math.cos((x / 150) * Math.PI) * 3.2)
  }
  deckGeo.computeVertexNormals()
  const deck = new THREE.Mesh(deckGeo, white)
  deck.position.y = 9
  deck.castShadow = true
  g.add(deck)
  // 欄杆
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(150, 1.1, 0.4), steel)
    rail.position.set(0, 11.4, s * 5.6)
    g.add(rail)
  }
  // 雙塔墩（旋轉橋樞軸意象）
  for (const s of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.2, 12, 10), steel)
    pier.position.set(s * 52, 5, 0)
    g.add(pier)
    const mast = new THREE.Mesh(new THREE.BoxGeometry(2.2, 20, 2.2), white)
    mast.position.set(s * 52, 19, 0)
    mast.rotation.z = s * -0.18
    g.add(mast)
  }
  // 橋頭基座
  const abut = new THREE.Mesh(new THREE.BoxGeometry(30, 6, 20), mat(0xcfd8de, 0.8, 0.05))
  abut.position.set(-88, 3, 0)
  g.add(abut)
  const abut2 = abut.clone()
  abut2.position.x = 88
  g.add(abut2)
  return g
}

/** 高雄港旅運中心：銀白色鯨魚流線造型建築 */
export function createCruiseTerminal(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'KaohsiungCruiseTerminal'
  const silver = mat(0xd6dde2, 0.4, 0.55)
  const glass = mat(0x6f9db8, 0.3, 0.45)
  // 主體：拉長的半圓柱鯨身
  const body = new THREE.Mesh(new THREE.CylinderGeometry(26, 30, 150, 20, 1, false, 0, Math.PI), silver)
  body.rotation.z = Math.PI / 2
  body.rotation.y = Math.PI / 2
  body.position.y = 14
  body.castShadow = true
  g.add(body)
  // 尾翼（上彎鰭）
  const tail = new THREE.Mesh(new THREE.BoxGeometry(34, 22, 3), silver)
  tail.position.set(-82, 26, 0)
  tail.rotation.z = 0.5
  g.add(tail)
  // 玻璃帷幕帶
  const band = new THREE.Mesh(new THREE.BoxGeometry(140, 6, 54), glass)
  band.position.y = 10
  g.add(band)
  // 基座與聯絡平台
  const base = new THREE.Mesh(new THREE.BoxGeometry(180, 5, 70), mat(0xb9c4cb, 0.8, 0.1))
  base.position.y = 2
  base.receiveShadow = true
  g.add(base)
  // 停靠中的大型郵輪（白船身 + 多層甲板）
  const ship = new THREE.Group()
  ship.name = 'CruiseShipToday'
  const hull = new THREE.Mesh(new THREE.BoxGeometry(190, 16, 30), mat(0xf4f6f8, 0.5, 0.3))
  hull.position.y = 8
  ship.add(hull)
  for (let i = 0; i < 4; i++) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(170 - i * 14, 4.5, 26 - i * 2), mat(0xe4eaee, 0.6, 0.2))
    deck.position.y = 18 + i * 4.6
    ship.add(deck)
  }
  const funnel = new THREE.Mesh(new THREE.BoxGeometry(22, 10, 10), mat(0x22577a, 0.6, 0.2))
  funnel.position.set(-62, 38, 0)
  ship.add(funnel)
  ship.position.set(14, 0, 62)
  ship.rotation.y = 0.04
  g.add(ship)
  return g
}
