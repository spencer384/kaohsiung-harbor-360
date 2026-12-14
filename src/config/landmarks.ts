/**
 * 地標資料介面與全域資料
 *
 * Landmark 資料結構：包含地理座標、歷史描述、視角資訊
 *
 * 1. LANDMARKS：所有地標的總集合（至少 12 個）
 * 2. LANDMARKS_BY_ERA：按時代分組的地標
 * 3. getLandmark(id)：根據 ID 查詢單一地標
 * 4. landmarksForEraOrAll(era)：取得指定時代或所有時代的地標
 * 5. COMMON_WATER_POLYGON：所有時代共同的水域多邊形（WGS84 [lat,lon][]）
 * 6. HISTORIC_1880_SHORELINE：清末時期的岸線資料（WGS84 [lat,lon][]）
 * 7. MODERN_SHORELINE：現代時期的岸線資料（WGS84 [lat,lon][]）
 *
 * 視角計算原則：
 * - viewTarget：地標中心點（使用 wgs84ToLocal 計算，含 alt）
 * - viewPosition：高空俯視點（viewTarget + 偏移量，避免被前方建築遮擋）
 */

import type { EraId } from './eras';
export type { EraId } from './eras';
import { wgs84ToLocal } from './coordinates';

// 地標資料介面
export interface Landmark {
  id: string;
  name: string;
  era: EraId;
  lat: number;
  lon: number;
  alt: number;
  description: string;
  history: string;
  source: string;
  viewPosition: { x: number; y: number; z: number };
  viewTarget: { x: number; y: number; z: number };
}

/**
 * 將地標的 lat/lon/alt 轉為本地座標
 */
function toLocal(lat: number, lon: number, alt: number) {
  return wgs84ToLocal(lat, lon, alt);
}

// 全域地標資料（至少 12 個）
const rawLandmarks = [
  // 清末時代 (1880s)
  {
    id: 'BritishConsulate',
    name: '打狗英國領事館官邸',
    era: '1880s' as EraId,
    lat: 22.6180,
    lon: 120.2650,
    alt: 60,
    description: '紅磚拱廊洋樓，坐落於哨船頭山丘上，為清末西方機構在高雄的代表建築。',
    history: '1879 年落成，是英國在高雄設立的首個領事館，後於日治時期被日本當局接管。',
    source: '高雄港歷史檔案、英國領事館紀錄',
    viewOffset: { x: -50, y: 100, z: -50 }, // 視角偏移：左後上方
  },
  {
    id: 'FortFlag',
    name: '旗後砲台',
    era: '1880s' as EraId,
    lat: 22.6165,
    lon: 120.2680,
    alt: 40,
    description: '位於旗後山頂的磚造砲台，用於防衛內港水域。',
    history: '1875 年建成，為清末高雄港的重要防務據點。',
    source: '旗後山歷史遺蹟、日治時期軍事記錄',
    viewOffset: { x: -40, y: 80, z: -40 },
  },
  {
    id: 'Lighthouse_1883',
    name: '旗後燈塔-清代初代',
    era: '1880s' as EraId,
    lat: 22.6177,
    lon: 120.2690,
    alt: 70,
    description: '磚造方形燈塔，於清末建立以協助航行。',
    history: '1883 年興建，為清末時期重要的航海導航設施。',
    source: '高雄港航海記錄、清代建築資料',
    viewOffset: { x: -60, y: 120, z: -60 },
  },

  // 日治時代 (1930s)
  {
    id: 'KaohsiungStation',
    name: '高雄港驛/哈瑪星站',
    era: '1930s' as EraId,
    lat: 22.6200,
    lon: 120.2650,
    alt: 15,
    description: '1930 年代新建的鐵路車站，連接內港與高雄市區。',
    history: '1908 年築港工程完成後，於 1930 年代在哈瑪星區域建立新車站。',
    source: '高雄港鐵道史、市役所檔案',
    viewOffset: { x: -30, y: 60, z: -30 },
  },
  {
    id: 'BananaDock',
    name: '香蕉棚三號碼頭',
    era: '1930s' as EraId,
    lat: 22.6210,
    lon: 120.2720,
    alt: 5,
    description: '三號碼頭的舊稱，曾是香蕉貨物的主要卸貨地點。',
    history: '1930 年代興建，是香蕉輸出的重要樞紐。',
    source: '高雄港港務記錄、三號碼頭檔案',
    viewOffset: { x: -30, y: 50, z: 20 },
  },
  {
    id: 'Lighthouse_1918',
    name: '旗後燈塔-日治二代',
    era: '1930s' as EraId,
    lat: 22.6177,
    lon: 120.2690,
    alt: 75,
    description: '1918 年改建的白色八角形磚造燈塔，取代清代初代。',
    history: '1918 年重建，成為日治時期的重要航海導航設施。',
    source: '旗後山歷史遺蹟、日治時期建築記錄',
    viewOffset: { x: -60, y: 120, z: -60 },
  },

  // 貨櫃時代 (1980s)
  {
    id: 'GantryCranes',
    name: '橋式貨櫃起重機群',
    era: '1980s' as EraId,
    lat: 22.6050,
    lon: 120.3100,
    alt: 30,
    description: '碼頭沿岸的巨型橋式起重機，是貨櫃港的標誌性設施。',
    history: '1980 年代大規模擴建後設置，支援國際貨櫃轉運。',
    source: '高雄港貨櫃碼頭記錄、起重機製造商資料',
    viewOffset: { x: -80, y: 100, z: 50 },
  },
  {
    id: 'ChangdaoPort',
    name: '中島商港區',
    era: '1980s' as EraId,
    lat: 22.5900,
    lon: 120.3300,
    alt: 10,
    description: '中島商港區是1980年代高雄港的重要貨櫃與散裝貨物處理區。',
    history: '1980 年代擴建，成為高雄港的重要商港區域。',
    source: '高雄港港務記錄、中島商港區檔案',
    viewOffset: { x: -100, y: 80, z: 80 },
  },
  {
    id: 'QianzhenFerry',
    name: '旗津渡輪站',
    era: '1980s' as EraId,
    lat: 22.6100,
    lon: 120.2650,
    alt: 5,
    description: '旗津渡輪站是1980年代連接旗津與內港的重要交通樞紐。',
    history: '1980 年代設置，提供渡輪服務連接旗津與高雄市區。',
    source: '旗津渡輪公司記錄、高雄港交通史',
    viewOffset: { x: -40, y: 60, z: -20 },
  },

  // 現代時代 (2020s)
  {
    id: 'MusicCenter',
    name: '高雄流行音樂中心',
    era: '2020s' as EraId,
    lat: 22.6160,
    lon: 120.2760,
    alt: 65,
    description: '六角形珊瑚礁/海浪幾何建築，為愛河灣的文化地標。',
    history: '2010 年代興建，是高雄市的文化地標與音樂產業中心。',
    source: '高雄市政府文化局、高流建築設計案',
    viewOffset: { x: -50, y: 120, z: -50 },
  },
  {
    id: 'GreatHarborBridge',
    name: '大港橋',
    era: '2020s' as EraId,
    lat: 22.6180,
    lon: 120.2800,
    alt: 45,
    description: '橫跨第三船渠的純白流線型水平旋轉景觀橋，為現代高雄的標誌。',
    history: '2015 年完工，是高雄港的重要交通樞紐與觀光景點。',
    source: '大港橋建築設計案、高雄市交通局',
    viewOffset: { x: -40, y: 100, z: -30 },
  },
  {
    id: 'TravelCenter',
    name: '高雄港旅運中心',
    era: '2020s' as EraId,
    lat: 22.6120,
    lon: 120.2900,
    alt: 25,
    description: '鯨魚造型現代建築，為旅運與郵輪接駁的主要樞紐。',
    history: '2018 年完工，取代舊旅運中心，成為現代高雄的旅運地標。',
    source: '高雄港旅運中心建設案、交通部資料',
    viewOffset: { x: -50, y: 80, z: 20 },
  },
  {
    id: '85Tower',
    name: '高雄 85 大樓',
    era: '2020s' as EraId,
    lat: 22.6110,
    lon: 120.3030,
    alt: 165,
    description: '遠景天際線最具代表性的「高」字型摩天大樓。',
    history: '1981 年完工，是高雄最早的摩天大樓之一，現為住宅與商辦混合使用。',
    source: '高雄 85 大樓建築案、歷史建築登錄',
    viewOffset: { x: -80, y: 200, z: 50 },
  },
  {
    id: 'BananaArtDistrict',
    name: '駁二藝術特區',
    era: '2020s' as EraId,
    lat: 22.6200,
    lon: 120.2710,
    alt: 10,
    description: '前駁二糖廠改建的藝術特區，包含倉庫群與水岸輕軌。',
    history: '2010 年代改建，成為高雄市的文創與藝術聚集地。',
    source: '駁二藝術特區發展案、高雄市文化局',
    viewOffset: { x: -40, y: 80, z: 30 },
  },
] as const;

// 建構完整的 Landmark 陣列（自動計算 viewTarget / viewPosition）
export const LANDMARKS: Landmark[] = rawLandmarks.map((lm) => {
  const target = toLocal(lm.lat, lm.lon, lm.alt);
  const position = {
    x: target.x + lm.viewOffset.x,
    y: target.y + lm.viewOffset.y,
    z: target.z + lm.viewOffset.z,
  };
  return {
    id: lm.id,
    name: lm.name,
    era: lm.era,
    lat: lm.lat,
    lon: lm.lon,
    alt: lm.alt,
    description: lm.description,
    history: lm.history,
    source: lm.source,
    viewPosition: position,
    viewTarget: target,
  };
});

// 按時代分組的地標
export const LANDMARKS_BY_ERA: Record<EraId, Landmark[]> = {
  '1880s': LANDMARKS.filter((lm) => lm.era === '1880s'),
  '1930s': LANDMARKS.filter((lm) => lm.era === '1930s'),
  '1980s': LANDMARKS.filter((lm) => lm.era === '1980s'),
  '2020s': LANDMARKS.filter((lm) => lm.era === '2020s'),
};

// 取得單一地標
export function getLandmark(id: string): Landmark | undefined {
  return LANDMARKS.find((lm) => lm.id === id);
}

// 取得指定時代或所有時代的地標
export function landmarksForEraOrAll(era: EraId | null): Landmark[] {
  if (era === null) {
    return [...LANDMARKS];
  }
  return LANDMARKS_BY_ERA[era] || [];
}

// 所有時代共同的水域多邊形（WGS84 [lat, lon][]，內港中心水域）
export const COMMON_WATER_POLYGON: [number, number][] = [
  [22.6140, 120.2750],
  [22.6140, 120.2820],
  [22.6170, 120.2820],
  [22.6170, 120.2750],
];

// 清末時期的岸線資料（WGS84 [lat, lon][]，用於小地圖）
export const HISTORIC_1880_SHORELINE: [number, number][] = [
  [22.6120, 120.2700],
  [22.6120, 120.2880],
  [22.6190, 120.2880],
  [22.6190, 120.2700],
];

// 現代時期的岸線資料（WGS84 [lat, lon][]，用於小地圖）
export const MODERN_SHORELINE: [number, number][] = [
  [22.6080, 120.2650],
  [22.6080, 120.2950],
  [22.6220, 120.2950],
  [22.6220, 120.2650],
];

// 北方上方（用於小地圖轉換）
export const NORTH_UP_SCALE = 1; // 1 公尺 = 1 單位，北方上方（Z 越小為北方）
