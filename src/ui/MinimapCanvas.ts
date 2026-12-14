/**
 * 動態小地圖 Canvas 元件
 *
 * 功能：
 * - 北方固定朝上（N 北）的 Canvas 2D 繪製
 * - 繪製 1880s 清末岸線（淡金色）與現代岸線（淺藍色）
 * - 繪製當前鏡頭視野（FOV）金色扇區
 * - 船航模式：繪製共同水域多邊形（銅色）與船位標記
 * - 黑鳶巡航模式：繪製金色虛線巡航路徑
 * - 點擊轉向：canvas 點擊轉換為方位角 azimuth (0°=北，順時針)
 * - 響應式重繪：resize(w, h)
 */

import { COMMON_WATER_POLYGON, HISTORIC_1880_SHORELINE, MODERN_SHORELINE } from '../config/landmarks';
import type { EraId } from '../config/eras';
import { wgs84ToLocal } from '../config/coordinates';

/**
 * 將世界座標轉換為 minimap 畫布座標
 *
 * @param x 世界 X 座標（公尺，東向為正）
 * @param z 世界 Z 座標（公尺，南向為正）
 * @param visibleRangeM 可見範圍直徑（公尺）
 * @param w 畫布寬度
 * @param h 畫布高度
 * @returns { x: number; z: number } 圖層座標（x=畫布絕對 x，z=畫布絕對 y）
 */
export function worldToMinimap(
  x: number,
  z: number,
  visibleRangeM: number,
  w: number,
  h: number,
): { x: number; z: number } {
  const halfRange = Math.max(visibleRangeM / 2, 1);
  const pxPerMetreX = w / 2 / halfRange;
  const pxPerMetreZ = h / 2 / halfRange;

  const mapX = w / 2 + x * pxPerMetreX;
  const mapY = h / 2 - z * pxPerMetreZ;

  return { x: mapX, z: mapY };
}

function computeAzimuthFromClick(
  clickX: number,
  clickY: number,
  canvasW: number,
  canvasH: number,
): number {
  const centreX = canvasW / 2;
  const centreY = canvasH / 2;
  const dx = clickX - centreX;
  const dy = clickY - centreY;
  // atan2(dx, -dy) => 0° 為北，順時針
  let azimuth = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (azimuth < 0) azimuth += 360;
  return azimuth;
}

export interface MinimapDrawOpts {
  cameraAzimuthDeg: number;
  visibleRangeM: number;
  era: EraId;
  boatPos?: { x: number; z: number } | null;
  boatMode: boolean;
  birdPath?: { x: number; z: number }[];
  birdMode: boolean;
  onClickAzimuth?: (deg: number) => void;
}

export class MinimapCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  /** 測試友善：儲存最後一次的 camera azimuth */
  public lastCameraAzimuth: number = 0;
  private lastOpts: MinimapDrawOpts | null = null;
  private onClickAzimuth: ((deg: number) => void) | null = null;
  private clickHandler: ((e: MouseEvent) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize(canvas.width, canvas.height);

    this.onClickAzimuth = () => {};
    this.clickHandler = (e: MouseEvent) => {
      if (!this.onClickAzimuth || !this.lastOpts) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const deg = computeAzimuthFromClick(x, y, this.canvas.width, this.canvas.height);
      this.onClickAzimuth(deg);
    };
    this.canvas.addEventListener('click', this.clickHandler);
  }

  public resize(w: number, h: number): void {
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d');
    if (this.lastOpts) {
      this.draw(this.lastOpts);
    }
  }

  /** 移除所有 DOM 與事件監聽 */
  public dispose(): void {
    if (this.clickHandler) {
      this.canvas.removeEventListener('click', this.clickHandler);
      this.clickHandler = null;
    }
    this.onClickAzimuth = null;
  }

  public draw(opts: MinimapDrawOpts): void {
    if (!this.ctx || opts === undefined) return;
    this.lastOpts = opts;
    this.lastCameraAzimuth = opts.cameraAzimuthDeg;
    if (opts.onClickAzimuth) this.onClickAzimuth = opts.onClickAzimuth;

    const { width, height } = this.canvas;
    const ctx = this.ctx;
    const { cameraAzimuthDeg, visibleRangeM, era, boatPos, boatMode, birdPath, birdMode } = opts;

    // ---------- 背景 ----------
    ctx.fillStyle = 'rgba(10, 10, 20, 0.75)';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

    // ---------- 北向 ----------
    const cx = width / 2;
    const cy = height / 2;
    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N 北', cx, 16);
    // 小箭頭
    ctx.beginPath();
    ctx.moveTo(cx, 20);
    ctx.lineTo(cx - 4, 26);
    ctx.lineTo(cx + 4, 26);
    ctx.closePath();
    ctx.fill();

    // ---------- 岸線 ----------
    ctx.strokeStyle = 'rgba(220, 190, 100, 0.85)';
    ctx.lineWidth = 2;
    this.strokePolygon(HISTORIC_1880_SHORELINE, visibleRangeM, width, height);
    ctx.strokeStyle = 'rgba(110, 190, 230, 0.9)';
    ctx.lineWidth = 2;
    this.strokePolygon(MODERN_SHORELINE, visibleRangeM, width, height);

    // ---------- 共同水域（銅色）boatMode ----------
    if (boatMode) {
      ctx.fillStyle = 'rgba(184,115,51,0.18)';
      ctx.strokeStyle = '#b87333';
      ctx.lineWidth = 2;
      this.strokePolygon(COMMON_WATER_POLYGON, visibleRangeM, width, height, true);
    }

    // ---------- 鷹巡航路徑（金色虛線） ----------
    if (birdMode && birdPath && birdPath.length > 1) {
      ctx.strokeStyle = '#ffd700';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      for (let i = 0; i <= birdPath.length; i++) {
        const p = worldToMinimap(birdPath[i % birdPath.length].x, birdPath[i % birdPath.length].z, visibleRangeM, width, height);
        if (i === 0) ctx.moveTo(p.x, p.z);
        else ctx.lineTo(p.x, p.z);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // ---------- 視野扇區 ----------
    const radius = Math.max(10, Math.min(width, height) / 2 - 18);
    const fovDeg = 70;
    const halfFov = fovDeg / 2;
    const startRad = ((cameraAzimuthDeg - halfFov) * Math.PI) / 180;
    const endRad = ((cameraAzimuthDeg + halfFov) * Math.PI) / 180;

    ctx.fillStyle = 'rgba(255, 215, 0, 0.18)';
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + radius * Math.sin(startRad), cy - radius * Math.cos(startRad));
    ctx.arc(cx, cy, radius, startRad - Math.PI / 2, endRad - Math.PI / 2, false);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // ---------- 中心點 ----------
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();

    // ---------- 船位 ----------
    if (boatMode && boatPos) {
      const bp = worldToMinimap(boatPos.x, boatPos.z, visibleRangeM, width, height);
      ctx.fillStyle = '#e29a3a';
      ctx.beginPath();
      ctx.arc(bp.x, bp.z, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('船', bp.x, bp.z - 9);
    }

    // ---------- 圖例 ----------
    ctx.textAlign = 'left';
    ctx.font = '9px sans-serif';
    let ly = height - 34;
    const lx = 8;
    ctx.fillStyle = 'rgba(220,190,100,0.95)';
    ctx.fillText('▬ 1880 岸線', lx, ly);
    ly += 12;
    ctx.fillStyle = 'rgba(110,190,230,0.95)';
    ctx.fillText('▬ 現代岸線', lx, ly);
    if (boatMode) {
      ly += 12;
      ctx.fillStyle = '#e29a3a';
      ctx.fillText('■ 共同水域', lx, ly);
    }
    if (birdMode) {
      ly += 12;
      ctx.fillStyle = '#ffd700';
      ctx.fillText('- - 黑鳶路徑', lx, ly);
    }
  }

  /**
   * 繪製多邊形（WGS84 [lat,lon][] -> wgs84ToLocal -> 畫布座標）
   * @param polygon [lat, lon][]（WGS84）
   * @param visibleRangeM 可見範圍直徑
   * @param w, h 畫布大小
   * @param fill 是否填充（共同水域用）
   */
  private strokePolygon(
    polygon: [number, number][],
    visibleRangeM: number,
    w: number,
    h: number,
    fill = false,
  ): void {
    if (!this.ctx || polygon.length < 3) return;
    const ctx = this.ctx;
    const mapped = polygon.map(([lat, lon]) => {
      const p = wgs84ToLocal(lat, lon);
      return worldToMinimap(p.x, p.z, visibleRangeM, w, h);
    });

    ctx.beginPath();
    for (let i = 0; i < mapped.length; i++) {
      if (i === 0) ctx.moveTo(mapped[i].x, mapped[i].z);
      else ctx.lineTo(mapped[i].x, mapped[i].z);
    }
    ctx.closePath();
    if (fill) ctx.fill();
    ctx.stroke();
  }
}
