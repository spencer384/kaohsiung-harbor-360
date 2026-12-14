/**
 * 地標圖鑑 (Landmark Overlay)
 * 
 * 功能：
 * - 將 3D 世界座標的地標投影至螢幕 HTML 片段（絕對定位標籤）
 * - 依年代套用暖色（琥珀/古銅色）或冷色（青藍/白色）標籤樣式
 * - 點擊標籤開啟側邊圖鑑卡片（歷史解說、年代對比、地理座標、史料出處）
 * - 防遮擋：隱藏相機後方或螢幕外的標籤
 * - 提供「對照」快速按鈕（1930s/1980s 時顯示）
 * - 虛擬 DOM 工廠，無外部 CSS 依賴
 */

import * as THREE from 'three';
import type { Landmark, EraId } from '../config/landmarks';
import type { EraConfig } from '../config/eras';

export interface LandmarkOverlayCallbacks {
  onSelect: (lm: Landmark) => void;
  onQuickCompare?: (lm: Landmark) => void;
}

export interface LandmarkOverlayProps {
  container: HTMLElement;
  callbacks: LandmarkOverlayCallbacks;
}

export class LandmarkOverlay {
  private container: HTMLElement;
  private callbacks: LandmarkOverlayCallbacks;
  private wrapper: HTMLElement;
  private infoCard: HTMLElement | null = null;
  private eraConfigs: Map<EraId, EraConfig>;

  constructor({ container, callbacks }: LandmarkOverlayProps) {
    this.container = container;
    this.callbacks = callbacks;
    this.wrapper = document.createElement('div');
    this.wrapper.style.position = 'absolute';
    this.wrapper.style.top = '0';
    this.wrapper.style.left = '0';
    this.wrapper.style.width = '100%';
    this.wrapper.style.height = '100%';
    this.wrapper.style.pointerEvents = 'none';
    this.wrapper.style.zIndex = '50';
    this.container.appendChild(this.wrapper);

    this.eraConfigs = new Map<EraId, EraConfig>();
  }

  /**
   * 註冊年代色系設定（供標籤配色）
   */
  public registerEras(configs: { id: EraId; uiColor: string }[]): void {
    for (const c of configs) {
      this.eraConfigs.set(c.id, { uiColor: c.uiColor } as unknown as EraConfig);
    }
  }

  /**
   * 更新：根據相機與相關地標，投影並繪製螢幕標籤
   */
  public update(
    camera: THREE.Camera,
    landmarks: Landmark[],
    activeEra: EraId | null,
  ): void {
    if (!this.wrapper || !camera) return;

    // 清除舊標籤
    this.wrapper.innerHTML = '';

    const rect = this.container.getBoundingClientRect();

    for (const lm of landmarks) {
      // 僅顯示與當前時代相關的地標（activeEra null = 全部顯示，適用於分割模式）
      if (activeEra !== null && lm.era !== activeEra) continue;

      // 投影世界座標到螢幕正規化座標 (NDC)
      const vector = new THREE.Vector3(lm.viewTarget.x, lm.viewTarget.y, lm.viewTarget.z);
      vector.project(camera);

      // z > 1 表示在相機後方
      if (vector.z > 1 || vector.z < -1) continue;

      const x = (vector.x * 0.5 + 0.5) * rect.width;
      const y = (-vector.y * 0.5 + 0.5) * rect.height;

      // 螢幕外判定（容錯邊界）
      if (x < -40 || x > rect.width + 40 || y < -40 || y > rect.height + 40) continue;

      const btn = this.createChip(lm, x, y);
      this.wrapper.appendChild(btn);
    }
  }

  /** 建立單一地標標籤按鈕 */
  private createChip(lm: Landmark, x: number, y: number): HTMLButtonElement {
    const cfg = this.eraConfigs.get(lm.era);
    const isWarm =
      lm.era === '1880s' || lm.era === '1930s';
    const color = cfg?.uiColor || (isWarm ? '#d4a017' : '#2196f3');
    const textColor = isWarm ? '#5c3a00' : '#00334d';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.position = 'absolute';
    btn.style.left = `${x}px`;
    btn.style.top = `${y}px`;
    btn.style.transform = 'translate(-50%, -50%)';
    btn.style.padding = '6px 10px';
    btn.style.borderRadius = '4px';
    btn.style.border = `1px solid ${color}`;
    btn.style.background = 'rgba(255,255,255,0.9)';
    btn.style.color = textColor;
    btn.style.fontSize = '11px';
    btn.style.fontWeight = '600';
    btn.style.cursor = 'pointer';
    btn.style.pointerEvents = 'auto';
    btn.style.whiteSpace = 'nowrap';
    btn.style.zIndex = '60';
    btn.style.boxShadow = '0 2px 6px rgba(0,0,0,0.3)';
    btn.title = lm.name;
    btn.textContent = lm.name;

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSelect(lm);
    });

    // 1930s / 1980s 顯示「對照」按鈕
    if (
      (lm.era === '1930s' || lm.era === '1980s') &&
      this.callbacks.onQuickCompare
    ) {
      const cmpBtn = document.createElement('button');
      cmpBtn.type = 'button';
      cmpBtn.textContent = '對照';
      cmpBtn.style.position = 'absolute';
      cmpBtn.style.left = `${x + 75}px`;
      cmpBtn.style.top = `${y}px`;
      cmpBtn.style.transform = 'translate(-50%, -50%)';
      cmpBtn.style.padding = '4px 8px';
      cmpBtn.style.borderRadius = '4px';
      cmpBtn.style.border = `1px solid ${color}`;
      cmpBtn.style.background = 'rgba(255,255,255,0.95)';
      cmpBtn.style.color = textColor;
      cmpBtn.style.fontSize = '10px';
      cmpBtn.style.fontWeight = '600';
      cmpBtn.style.cursor = 'pointer';
      cmpBtn.style.pointerEvents = 'auto';
      cmpBtn.style.zIndex = '60';
      cmpBtn.style.boxShadow = '0 2px 6px rgba(0,0,0,0.3)';
      cmpBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onQuickCompare!(lm);
      });
      this.wrapper.appendChild(cmpBtn);
    }

    return btn;
  }

  /** 顯示側邊圖鑑卡片 */
  public showInfo(lm: Landmark): void {
    this.hideInfo();

    const card = document.createElement('div');
    this.infoCard = card;

    card.style.position = 'absolute';
    card.style.top = '80px';
    card.style.right = '20px';
    card.style.width = '340px';
    card.style.maxHeight = '80vh';
    card.style.background = 'rgba(255,255,255,0.95)';
    card.style.border = `1px solid ${lm.era === '1880s' || lm.era === '1930s' ? '#d4a017' : '#2196f3'}`;
    card.style.borderRadius = '8px';
    card.style.padding = '16px';
    card.style.boxShadow = '0 4px 20px rgba(0,0,0,0.35)';
    card.style.zIndex = '200';
    card.style.overflowY = 'auto';
    card.style.fontFamily = 'system-ui, -apple-system, sans-serif';

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <div style="font-size:16px; font-weight:700; color:#111;">${lm.name}</div>
        <button type="button" id="lm-close" style="background:none;border:none;cursor:pointer;font-size:18px;color:#666;">×</button>
      </div>
      <div style="font-size:11px; color:#666; text-transform:uppercase; letter-spacing:1px; margin-bottom:8px;">
        ${lm.era} · ${lm.lat.toFixed(4)}, ${lm.lon.toFixed(4)}
      </div>
      <div style="font-size:13px; line-height:1.5; color:#333; margin-bottom:10px;">${lm.description}</div>
      <div style="font-size:13px; line-height:1.5; color:#333; margin-bottom:10px;"><strong>史實：</strong> ${lm.history}</div>
      <div style="font-size:11px; color:#888; margin-bottom:12px; border-top:1px solid #eee; padding-top:8px;"><strong>出處：</strong> ${lm.source}</div>
    `;

    const closeBtn = card.querySelector('#lm-close') as HTMLButtonElement | null;
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.hideInfo());
    }

    this.container.appendChild(card);
  }

  /** 隱藏側邊圖鑑卡片 */
  public hideInfo(): void {
    if (this.infoCard && this.infoCard.parentNode) {
      this.infoCard.remove();
    }
    this.infoCard = null;
  }

  /** 移除所有 DOM 與事件監聽 */
  public dispose(): void {
    this.hideInfo();
    if (this.wrapper && this.wrapper.parentNode) {
      this.wrapper.remove();
    }
  }
}
