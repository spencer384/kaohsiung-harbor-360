/**
 * 歷史地標與船艦程序化模型：領事館、旗後燈塔（清/日治）、港驛、貨櫃起重機、倉庫、船艦與輕軌
 */

import * as THREE from 'three'

function mat(color: number, roughness = 0.8, metalness = 0.05): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

/** 打狗英國領事館官邸（1879）：哨船頭山丘上的紅磚拱廊洋樓 */
export function createBritishConsulate(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'BritishConsulate1879'
  const brick = mat(0x9e4a38, 0.85, 0.02)
  const cream = mat(0xe6d7b8, 0.8, 0.02)
  const roofM = mat(0x5d4037, 0.9, 0.02)
  // 山丘基座
  const hill = new THREE.Mesh(new THREE.CylinderGeometry(46, 70, 26, 18), mat(0x6d7f5e, 0.95, 0))
  hill.position.y = 13
  g.add(hill)
  // 主樓兩層（拱廊柱列）
  const main = new THREE.Group()
  main.position.y = 26
  main.add(box(56, 7, 22, brick, 0, 3.5, 0))
  main.add(box(56, 7, 22, brick, 0, 10.5, 0))
  // 拱廊柱（上下兩層，正面）
  for (let i = 0; i < 8; i++) {
    const x = -24.5 + i * 7
    main.add(box(1.6, 6.4, 1.6, cream, x, 3.2, 12.4))
    main.add(box(1.6, 6.4, 1.6, cream, x, 10.2, 12.4))
  }
  // 背面柱列
  for (let i = 0; i < 8; i++) {
    const x = -24.5 + i * 7
    main.add(box(1.6, 13, 1.6, cream, x, 6.5, -12.4))
  }
  // 坡屋頂
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 17, 60, 4, 1), roofM)
  roof.rotation.z = Math.PI / 2
  roof.rotation.y = Math.PI / 4
  roof.scale.set(1, 1, 0.55)
  roof.position.y = 17.5
  roof.castShadow = true
  main.add(roof)
  // 側翼（官邸附屬館）
  const wing = new THREE.Group()
  wing.position.set(38, 0, 6)
  wing.add(box(22, 6, 14, brick, 0, 3, 0))
  wing.add(box(22, 5, 14, cream, 0, 8.5, 0))
  const wroof = new THREE.Mesh(new THREE.ConeGeometry(13, 6, 4), roofM)
  wroof.position.y = 14
  wroof.rotation.y = Math.PI / 4
  wing.add(wroof)
  main.add(wing)
  g.add(main)
  // 旗桿（英國國旗意象：紅底小旗）
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 18, 8), mat(0x8a8a8a, 0.5, 0.6))
  pole.position.set(-18, 35, 20)
  g.add(pole)
  const flag = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 0.15), mat(0xb03030, 0.9, 0))
  flag.position.set(-14.8, 42, 20)
  g.add(flag)
  return g
}

/** 旗後燈塔：'qing' 清代磚造方形（1883）／'japan' 日治白色八角形（1918） */
export function createLighthouse(era: 'qing' | 'japan'): THREE.Group {
  const g = new THREE.Group()
  g.name = era === 'qing' ? 'QihouLighthouseQing' : 'QihouLighthouseJapan'
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff2b0 })
  )
  if (era === 'qing') {
    const brick = mat(0xa0522d, 0.9, 0.02)
    const tower = new THREE.Mesh(new THREE.BoxGeometry(7, 26, 7), brick)
    tower.position.y = 13
    tower.castShadow = true
    g.add(tower)
    const gallery = box(10, 1.6, 10, mat(0x6b4a2f, 0.9, 0), 0, 26.8, 0)
    g.add(gallery)
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 4, 8), mat(0x333333, 0.6, 0.4))
    lantern.position.y = 29.6
    g.add(lantern)
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.4, 3, 8), mat(0x333333, 0.6, 0.4))
    cap.position.y = 33
    g.add(cap)
    lamp.position.y = 29.6
  } else {
    const white = mat(0xf5f2ea, 0.7, 0.05)
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.6, 30, 8), white)
    tower.position.y = 15
    tower.castShadow = true
    g.add(tower)
    // 黑色橫紋（八角燈塔特徵）
    for (const y of [10, 20]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(4.15 - y * 0.02, 4.3 - y * 0.02, 1.6, 8), mat(0x2b2b2b, 0.7, 0.1))
      band.position.y = y
      g.add(band)
    }
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 1.2, 8), mat(0x2b2b2b, 0.7, 0.2))
    gallery.position.y = 30.6
    g.add(gallery)
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 4.4, 8), mat(0x222222, 0.6, 0.4))
    lantern.position.y = 33.4
    g.add(lantern)
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.4, 8), mat(0x222222, 0.6, 0.4))
    cap.position.y = 37
    g.add(cap)
    lamp.position.y = 33.4
  }
  lamp.name = 'lighthouseLamp'
  g.add(lamp)
  // 守塔舍
  g.add(box(12, 4, 8, mat(0xd8cfbc, 0.9, 0), 10, 2, 4))
  return g
}

/** 高雄港驛（原打狗驛）：哈瑪星車站 + 月台 + 短軌 */
export function createHarborStation(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'HarborStation'
  const wall = mat(0xe8e0cc, 0.85, 0.02)
  const roofM = mat(0x7a4a3a, 0.85, 0.05)
  const hall = box(52, 11, 18, wall, 0, 5.5, 0)
  g.add(hall)
  // 雙坡屋頂
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 13, 56, 4, 1), roofM)
  roof.rotation.z = Math.PI / 2
  roof.rotation.y = Math.PI / 4
  roof.scale.set(1, 1, 0.5)
  roof.position.y = 14.5
  roof.castShadow = true
  g.add(roof)
  // 鐘樓小塔
  const clock = box(6, 16, 6, wall, 0, 8, 10)
  g.add(clock)
  const clockRoof = new THREE.Mesh(new THREE.ConeGeometry(5, 6, 4), roofM)
  clockRoof.position.set(0, 19, 10)
  clockRoof.rotation.y = Math.PI / 4
  g.add(clockRoof)
  // 月台與軌道
  g.add(box(90, 1.2, 8, mat(0x9a958a, 0.9, 0), 0, 0.6, 16))
  const railM = mat(0x555555, 0.4, 0.8)
  for (const s of [-1.2, 1.2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(120, 0.35, 0.3), railM)
    rail.position.set(0, 0.5, 22 + s)
    g.add(rail)
  }
  for (let x = -56; x <= 56; x += 4) {
    g.add(box(1.6, 0.3, 4.4, mat(0x6b5138, 0.95, 0), x, 0.25, 22))
  }
  return g
}

/** 紅磚港埠倉庫（香蕉棚意象） */
export function createWarehouse(w = 80, d = 30, h = 14): THREE.Group {
  const g = new THREE.Group()
  g.name = 'BrickWarehouse'
  const brick = mat(0x9a4f3a, 0.9, 0.02)
  g.add(box(w, h, d, brick, 0, h / 2, 0))
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, d * 0.62, w + 4, 4, 1), mat(0x6e6e6e, 0.8, 0.15))
  roof.rotation.z = Math.PI / 2
  roof.rotation.y = Math.PI / 4
  roof.scale.set(1, 1, 0.42)
  roof.position.y = h + d * 0.16
  roof.castShadow = true
  g.add(roof)
  // 卷門
  g.add(box(10, 8, 0.4, mat(0x77828a, 0.6, 0.5), -w / 4, 4, d / 2 + 0.2))
  g.add(box(10, 8, 0.4, mat(0x77828a, 0.6, 0.5), w / 4, 4, d / 2 + 0.2))
  return g
}

/** 橋式貨櫃起重機（Gantry Crane） */
export function createGantryCrane(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'GantryCrane'
  const frame = mat(0xd84f35, 0.55, 0.4)
  const dark = mat(0x3a3f44, 0.6, 0.5)
  // 四腿
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = box(2.4, 42, 2.4, frame, sx * 13, 21, sz * 9)
      leg.rotation.z = sx * 0.06
      g.add(leg)
    }
  }
  // 橫樑與海側懸臂
  g.add(box(30, 3, 20, frame, 0, 43, 0))
  const boom = box(52, 2.2, 2.6, frame, -26, 45, 0)
  boom.rotation.z = 0.05
  g.add(boom)
  const backReach = box(20, 2.2, 2.6, frame, 20, 45, 0)
  g.add(backReach)
  // 拉索
  const cableM = mat(0x222222, 0.5, 0.6)
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 34, 6), cableM)
  cable.position.set(-40, 36, 0)
  g.add(cable)
  // 吊具小車與貨櫃
  g.add(box(5, 3, 6, dark, -40, 44, 0))
  const spreader = box(12, 1.4, 3, dark, -40, 20, 0)
  g.add(spreader)
  const container = box(12, 2.8, 2.6, mat(0x2e6f9e, 0.6, 0.3), -40, 17.8, 0)
  container.name = 'liftedContainer'
  g.add(container)
  // 駕駛艙
  g.add(box(3, 3, 3, mat(0xdfe8ee, 0.4, 0.3), -40, 41, 4))
  // 底部台車
  for (const sx of [-1, 1]) g.add(box(5, 2, 12, dark, sx * 13, 1, 0))
  return g
}

/** 中式戎克船（Junk） */
export function createJunk(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'JunkBoat'
  const wood = mat(0x7a5230, 0.9, 0)
  const hull = box(16, 3.2, 4.6, wood, 0, 1.8, 0)
  hull.scale.set(1, 1, 1)
  g.add(hull)
  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.4, 6, 4), wood)
  bow.rotation.z = -Math.PI / 2.4
  bow.rotation.y = Math.PI / 4
  bow.position.set(10.5, 2.6, 0)
  g.add(bow)
  // 船艙
  g.add(box(6, 2.4, 3.6, mat(0x9a7448, 0.9, 0), -1.5, 4.4, 0))
  // 蝠翼帆（帆骨 + 帆布面片）
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 13, 8), wood)
  mast.position.set(1.5, 9.5, 0)
  g.add(mast)
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.95, side: THREE.DoubleSide })
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(11, 8.5, 6, 4), sailMat)
  // 以位置調不出蝠翼弧面，改以頂點位移近似
  const sp = sail.geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < sp.count; i++) {
    const y = sp.getY(i)
    sp.setX(i, sp.getX(i) + (4 - y) * 0.22)
  }
  sail.geometry.computeVertexNormals()
  sail.position.set(3.4, 10.4, 0)
  sail.rotation.y = 0.06
  sail.castShadow = true
  g.add(sail)
  // 尾櫓
  const oar = box(7, 0.4, 0.4, wood, -10, 2.4, 0)
  oar.rotation.z = 0.35
  g.add(oar)
  return g
}

/** 蒸汽客貨輪（含煙囪） */
export function createSteamShip(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'SteamShip'
  const hullM = mat(0x24333d, 0.6, 0.3)
  const whiteM = mat(0xeef1f3, 0.6, 0.2)
  const hull = box(46, 6, 9, hullM, 0, 3.4, 0)
  g.add(hull)
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 4.6, 10, 4), hullM)
  bow.rotation.z = Math.PI / 2
  bow.rotation.y = Math.PI / 4
  bow.position.set(27.5, 3.2, 0)
  bow.scale.set(1, 1, 0.55)
  g.add(bow)
  // 上層甲板舍
  g.add(box(26, 4.5, 7.6, whiteM, -2, 8.6, 0))
  g.add(box(15, 3.6, 6.4, whiteM, -4, 12.4, 0))
  // 艙口與貨物
  g.add(box(14, 2.6, 7, mat(0x8a6a48, 0.9, 0), 14, 7.6, 0))
  // 煙囪（黃黑）
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 9, 10), mat(0xd8a028, 0.6, 0.2))
  stack.position.set(-8, 14, 0)
  g.add(stack)
  const stackTop = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 2, 10), mat(0x1c1c1c, 0.7, 0.2))
  stackTop.position.set(-8, 18.4, 0)
  g.add(stackTop)
  // 桅杆
  for (const x of [16, -20]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 15, 8), mat(0x6b5138, 0.9, 0))
    mast.position.set(x, 12, 0)
    g.add(mast)
  }
  return g
}

/** 大型貨櫃輪（1980s） */
export function createContainerShip(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'ContainerShip'
  const hullM = mat(0x7a2323, 0.6, 0.35)
  g.add(box(95, 9, 15, hullM, 0, 5, 0))
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 7.5, 18, 4), hullM)
  bow.rotation.z = Math.PI / 2
  bow.rotation.y = Math.PI / 4
  bow.position.set(54, 5, 0)
  bow.scale.set(1, 1, 0.55)
  g.add(bow)
  // 艙面貨櫃列（彩色）
  const colors = [0x2e6f9e, 0xc0392b, 0x27ae60, 0xe67e22, 0x8e44ad, 0x16a085]
  let ci = 0
  for (let x = -30; x <= 34; x += 13) {
    for (let lv = 0; lv < 3; lv++) {
      const c = box(12, 2.8, 13.5, mat(colors[ci++ % colors.length], 0.65, 0.3), x, 11 + lv * 2.9, 0)
      g.add(c)
    }
  }
  // 船橋樓
  g.add(box(10, 12, 13, mat(0xe8ecee, 0.6, 0.2), -42, 15, 0))
  g.add(box(10.5, 3, 13.5, mat(0x2c3e50, 0.5, 0.3), -42, 20.5, 0))
  const funnel = box(4, 6, 5, mat(0x14507a, 0.6, 0.2), -46, 24, 0)
  g.add(funnel)
  return g
}

/** 拖船（Tugboat） */
export function createTugboat(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'Tugboat'
  const hullM = mat(0x1f2a30, 0.6, 0.3)
  g.add(box(17, 4, 6.5, hullM, 0, 2.4, 0))
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 3.2, 6, 4), hullM)
  bow.rotation.z = Math.PI / 2
  bow.rotation.y = Math.PI / 4
  bow.position.set(10.5, 2.2, 0)
  bow.scale.set(1, 1, 0.55)
  g.add(bow)
  g.add(box(7, 4.5, 5.4, mat(0xe8ecee, 0.6, 0.2), -1, 6.4, 0))
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 4.5, 8), mat(0xc0392b, 0.6, 0.2))
  stack.position.set(-3.5, 9.8, 0)
  g.add(stack)
  // 輪胎護舷
  const tireM = mat(0x161616, 0.95, 0)
  for (let x = -7; x <= 7; x += 3.5) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.28, 8, 12), tireM)
    t.position.set(x, 3.4, 3.3)
    g.add(t)
  }
  return g
}

/** 旗津渡輪 */
export function createFerry(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'HarborFerry'
  const hullM = mat(0x14507a, 0.55, 0.3)
  g.add(box(24, 3.4, 9, hullM, 0, 2, 0))
  // 雙頭船艏
  for (const s of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 4.4, 7, 4), hullM)
    bow.rotation.z = s * Math.PI / 2
    bow.rotation.y = Math.PI / 4
    bow.position.set(s * 14.5, 1.9, 0)
    bow.scale.set(1, 1, 0.55)
    g.add(bow)
  }
  // 通透客艙
  const cabin = box(18, 3.4, 7.6, mat(0xe8f0f4, 0.4, 0.3), 0, 5.6, 0)
  g.add(cabin)
  const roof = box(19.5, 0.7, 8.6, mat(0xd84f35, 0.6, 0.2), 0, 7.7, 0)
  g.add(roof)
  return g
}

/** 蒸汽火車頭（臨港線意象） */
export function createSteamLocomotive(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'SteamLocomotive'
  const black = mat(0x1e2226, 0.6, 0.4)
  g.add(box(14, 3, 3.4, black, 0, 2.6, 0))
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 9, 12), black)
  boiler.rotation.z = Math.PI / 2
  boiler.position.set(2.5, 4.9, 0)
  g.add(boiler)
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.85, 2.4, 10), black)
  stack.position.set(6.2, 7.2, 0)
  g.add(stack)
  g.add(box(4.6, 3.6, 3.2, mat(0x274435, 0.7, 0.2), -4.6, 4.6, 0))
  // 車輪
  const wheelM = mat(0x8a2323, 0.5, 0.4)
  for (const x of [4.5, 1.5, -1.5, -4.5]) {
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.4, 14), wheelM)
      w.rotation.x = Math.PI / 2
      w.position.set(x, 1.05, s * 1.65)
      g.add(w)
    }
  }
  return g
}

/** 水岸輕軌列車（2020s，綠色兩節） */
export function createLightRail(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'LightRail'
  const green = mat(0x7ab648, 0.45, 0.25)
  const glass = mat(0x2b3a42, 0.35, 0.4)
  for (const off of [-6.5, 6.5]) {
    const car = new THREE.Group()
    car.position.x = off
    car.add(box(12, 3.1, 2.6, green, 0, 2.1, 0))
    car.add(box(12.1, 1.3, 2.65, glass, 0, 2.7, 0))
    car.add(box(12.2, 0.5, 2.7, mat(0xe8ecee, 0.6, 0.2), 0, 3.85, 0))
    car.add(box(12.4, 0.7, 2.2, mat(0x333a3f, 0.7, 0.3), 0, 0.7, 0))
    g.add(car)
  }
  return g
}

/** 觀光遊艇 */
export function createYacht(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'TourYacht'
  const white = mat(0xf2f4f6, 0.45, 0.25)
  const hull = box(15, 2.4, 4.6, white, 0, 1.6, 0)
  g.add(hull)
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 2.3, 5, 4), white)
  bow.rotation.z = Math.PI / 2
  bow.rotation.y = Math.PI / 4
  bow.position.set(9.6, 1.5, 0)
  bow.scale.set(1, 1, 0.5)
  g.add(bow)
  g.add(box(7.5, 2.2, 3.8, mat(0x33424d, 0.4, 0.3), -1.5, 3.8, 0))
  g.add(box(8.4, 0.5, 4.2, white, -1.5, 5.1, 0))
  return g
}
