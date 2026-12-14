/**
 * 四個年代的參數、色調、光照與音效設定
 */

export type EraId = '1880s' | '1930s' | '1980s' | '2020s'

export interface EraConfig {
  id: EraId
  name: string
  shortName: string
  yearRange: string
  description: string
  // 環境光照參數
  ambientColor: number
  ambientIntensity: number
  sunColor: number
  sunIntensity: number
  fogColor: number
  fogDensity: number
  skyColorTop: number
  skyColorBottom: number
  // 水面參數
  waterColor: number
  waterOpacity: number
  // 音效混音權重
  audio: {
    waves: number // 海浪
    wind: number // 海風
    birds: number // 海鳥
    steam: number // 蒸氣笛/火車
    dock: number // 碼頭裝卸
    engine: number // 柴油引擎
    crane: number // 吊車
    traffic: number // 車流
    rail: number // 輕軌
    crowd: number // 人聲
  }
  // UI 色系
  uiColor: string // 暖色系或冷色系
  isWarmEra: boolean
}

export const ERAS: EraConfig[] = [
  {
    id: '1880s',
    name: '清末打狗港',
    shortName: '1880s',
    yearRange: '1880 年代',
    description: '鐵路通車與日治築港前的天然潟湖時期。鹽田棋盤格與閩南漁村，哨船頭與旗後依山傍水。',
    ambientColor: 0xffe8c5,
    ambientIntensity: 0.6,
    sunColor: 0xffd9a0,
    sunIntensity: 1.2,
    fogColor: 0xd4c5a0,
    fogDensity: 0.00008,
    skyColorTop: 0x87ceeb,
    skyColorBottom: 0xf5e6c8,
    waterColor: 0x4a7a5c,
    waterOpacity: 0.85,
    audio: {
      waves: 0.8,
      wind: 0.6,
      birds: 0.7,
      steam: 0.1,
      dock: 0.2,
      engine: 0.0,
      crane: 0.0,
      traffic: 0.0,
      rail: 0.0,
      crowd: 0.2,
    },
    uiColor: '#d4a017',
    isWarmEra: true,
  },
  {
    id: '1930s',
    name: '日治商港時期',
    shortName: '1930s',
    yearRange: '1930 年代',
    description: '1908 年築港工程後，哈瑪星新生地與棋盤街廓成形。臨港鐵道、香蕉棚與紅磚倉庫，台灣對外貿易樞紐。',
    ambientColor: 0xfff2d9,
    ambientIntensity: 0.55,
    sunColor: 0xffc98a,
    sunIntensity: 1.1,
    fogColor: 0xc9b8a3,
    fogDensity: 0.00006,
    skyColorTop: 0x7eb3d9,
    skyColorBottom: 0xe8dcc3,
    waterColor: 0x3d6b8a,
    waterOpacity: 0.82,
    audio: {
      waves: 0.5,
      wind: 0.4,
      birds: 0.3,
      steam: 0.8,
      dock: 0.6,
      engine: 0.2,
      crane: 0.2,
      traffic: 0.1,
      rail: 0.0,
      crowd: 0.4,
    },
    uiColor: '#c67c3c',
    isWarmEra: true,
  },
  {
    id: '1980s',
    name: '貨櫃與工業港',
    shortName: '1980s',
    yearRange: '1980 年代',
    description: '高雄港躍升世界級貨櫃轉運大港，碼頭全面工業化、高牆圍籬隔絕港市，橋式起重機與彩色貨櫃山。',
    ambientColor: 0xe8ecf0,
    ambientIntensity: 0.5,
    sunColor: 0xfff4e0,
    sunIntensity: 1.0,
    fogColor: 0xb8c4cc,
    fogDensity: 0.00005,
    skyColorTop: 0x6b9ec7,
    skyColorBottom: 0xd0dde6,
    waterColor: 0x2e5a6b,
    waterOpacity: 0.8,
    audio: {
      waves: 0.3,
      wind: 0.3,
      birds: 0.1,
      steam: 0.0,
      dock: 0.5,
      engine: 0.8,
      crane: 0.7,
      traffic: 0.6,
      rail: 0.0,
      crowd: 0.2,
    },
    uiColor: '#3a8fb7',
    isWarmEra: false,
  },
  {
    id: '2020s',
    name: '今日亞灣水岸',
    shortName: '今日',
    yearRange: '2020 年代至今',
    description: '港市合一，工業貨櫃南移。第一港口與愛河灣轉身為亞洲新灣區：高流、大港橋、旅運中心與水岸輕軌。',
    ambientColor: 0xffffff,
    ambientIntensity: 0.55,
    sunColor: 0xffffff,
    sunIntensity: 1.15,
    fogColor: 0xcfe4ef,
    fogDensity: 0.00004,
    skyColorTop: 0x5bb5e8,
    skyColorBottom: 0xd9eef9,
    waterColor: 0x2a7a9b,
    waterOpacity: 0.78,
    audio: {
      waves: 0.6,
      wind: 0.35,
      birds: 0.4,
      steam: 0.0,
      dock: 0.15,
      engine: 0.25,
      crane: 0.1,
      traffic: 0.25,
      rail: 0.5,
      crowd: 0.5,
    },
    uiColor: '#2196f3',
    isWarmEra: false,
  },
]

export const ERA_MAP = new Map(ERAS.map((e) => [e.id, e]))

export function getEraConfig(id: EraId): EraConfig {
  return ERA_MAP.get(id) ?? ERAS[3]
}
