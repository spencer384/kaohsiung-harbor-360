/**
 * 空間座標系統轉換工具
 * 原點：高雄港第一港口內港中心水面
 * 緯度：22.6155° N
 * 經度：120.2785° E
 * 單位：公尺（X 軸向東、Z 軸向南、Y 軸向上）
 */

// WGS84 橢球體參數
const WGS84_A = 6378137.0 // 長半軸
const WGS84_F = 1 / 298.257223563 // 扁率
const WGS84_E2 = WGS84_F * (2 - WGS84_F) // 第一偏心率平方

// 高雄港內港中心原點 (WGS84)
export const ORIGIN_LAT = 22.6155
export const ORIGIN_LON = 120.2785

// 原點對應的局部平面座標 (0, 0, 0)
export const ORIGIN_LOCAL = { x: 0, y: 0, z: 0 }

// 將經緯度轉換為局部平面座標（墨卡托投影近似，適合小範圍）
export function wgs84ToLocal(lat: number, lon: number, alt: number = 0): { x: number; y: number; z: number } {
  const latRad = (lat * Math.PI) / 180
  const lonRad = (lon * Math.PI) / 180
  const originLatRad = (ORIGIN_LAT * Math.PI) / 180
  const originLonRad = (ORIGIN_LON * Math.PI) / 180

  // 曲率半徑
  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * Math.sin(originLatRad) ** 2)
  const M = (WGS84_A * (1 - WGS84_E2)) / Math.pow(1 - WGS84_E2 * Math.sin(originLatRad) ** 2, 1.5)

  // 經度差、緯度差
  const dLon = lonRad - originLonRad
  const dLat = latRad - originLatRad

  // X (東向)、Z (南向：緯度越高（越北）Z 越小，故取負號)
  const x = dLon * N * Math.cos(originLatRad)
  const z = -dLat * M
  const y = alt

  return { x, y, z }
}

// 將局部平面座標轉換回經緯度
export function localToWgs84(x: number, z: number, y: number = 0): { lat: number; lon: number; alt: number } {
  const originLatRad = (ORIGIN_LAT * Math.PI) / 180
  const originLonRad = (ORIGIN_LON * Math.PI) / 180

  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * Math.sin(originLatRad) ** 2)
  const M = (WGS84_A * (1 - WGS84_E2)) / Math.pow(1 - WGS84_E2 * Math.sin(originLatRad) ** 2, 1.5)

  const dLon = x / (N * Math.cos(originLatRad))
  const dLat = -z / M

  const latRad = originLatRad + dLat
  const lonRad = originLonRad + dLon

  return {
    lat: (latRad * 180) / Math.PI,
    lon: (lonRad * 180) / Math.PI,
    alt: y,
  }
}

// 距離計算（公尺）
export function distance(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = a.x - b.x
  const dz = a.z - b.z
  return Math.sqrt(dx * dx + dz * dz)
}

// 方位角計算（從 a 到 b，0° 為北，順時針）
export function bearing(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = b.x - a.x
  const dz = b.z - a.z // Z 向南為正
  // atan2(dx, -dz) => 0° 為北
  return (Math.atan2(dx, -dz) * 180) / Math.PI
}

// 邊界框
export interface BoundingBox {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

// 檢查點是否在多邊形內（射線法）
export function pointInPolygon(
  point: { x: number; z: number },
  polygon: Array<{ x: number; z: number }>
): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x
    const zi = polygon[i].z
    const xj = polygon[j].x
    const zj = polygon[j].z

    const intersect = zi > point.z !== zj > point.z &&
      point.x < (xj - xi) * (point.z - zi) / (zj - zi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

// 計算點到線段的最短距離
export function pointToSegmentDistance(
  px: number, pz: number,
  x1: number, z1: number,
  x2: number, z2: number
): number {
  const dx = x2 - x1
  const dz = z2 - z1
  const len2 = dx * dx + dz * dz
  if (len2 === 0) return Math.sqrt((px - x1) ** 2 + (pz - z1) ** 2)

  let t = ((px - x1) * dx + (pz - z1) * dz) / len2
  t = Math.max(0, Math.min(1, t))
  const projX = x1 + t * dx
  const projZ = z1 + t * dz
  return Math.sqrt((px - projX) ** 2 + (pz - projZ) ** 2)
}

// 找到點到多邊形邊界的最近距離（正=外部，負=內部）
export function signedDistanceToPolygon(
  point: { x: number; z: number },
  polygon: Array<{ x: number; z: number }>
): number {
  let minDist = Infinity
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const d = pointToSegmentDistance(point.x, point.z, polygon[j].x, polygon[j].z, polygon[i].x, polygon[i].z)
    if (d < minDist) minDist = d
  }
  const inside = pointInPolygon(point, polygon)
  return inside ? -minDist : minDist
}

// 將點推回多邊形內部（用於碰撞邊界）
export function clampPointToPolygon(
  point: { x: number; z: number },
  polygon: Array<{ x: number; z: number }>
): { x: number; z: number } {
  if (pointInPolygon(point, polygon)) return point

  // 找到最近的邊界點
  let closestX = point.x
  let closestZ = point.z
  let minDist = Infinity

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const x1 = polygon[j].x
    const z1 = polygon[j].z
    const x2 = polygon[i].x
    const z2 = polygon[i].z

    const dx = x2 - x1
    const dz = z2 - z1
    const len2 = dx * dx + dz * dz

    let t = ((point.x - x1) * dx + (point.z - z1) * dz) / len2
    t = Math.max(0, Math.min(1, t))
    const projX = x1 + t * dx
    const projZ = z1 + t * dz

    const dist = (point.x - projX) ** 2 + (point.z - projZ) ** 2
    if (dist < minDist) {
      minDist = dist
      closestX = projX
      closestZ = projZ
    }
  }

  return { x: closestX, z: closestZ }
}
