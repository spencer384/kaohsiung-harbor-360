/**
 * HUD 介面管理器
 * 時代列、百分對照拉霸（分隔線＋年代膠囊）、右側視角列、底部巡航列、
 * 左上時鐘、右上畫質面板、關於彈窗、H 鍵隱藏介面。
 * 樣式以 <style> 元素注入（無外部 CSS 檔），玻璃擬態主題。
 */

import type { EraId } from '../config/eras';
import type { QualityTierId, ResolvedTier } from '../core/QualitySettings';
import type { WeatherKind } from '../core/TimeWeatherSystem';

export type ViewpointId = 'top' | 'mid' | 'harbor' | 'water' | 'east' | 'inner' | 'west' | 'outer';
export type HudMode = 'normal' | 'boat' | 'bird';

export interface HudCallbacks {
  onEraChange(era: EraId): void;
  onCompareToggle(enabled: boolean): void;
  onCompareEras(left: EraId, right: EraId): void;
  onCompareRatio(r: number): void;
  onTopDown(): void;
  onOrbit(): void;
  onTour(): void;
  onToggleUI(): void;
  onBoatMode(): void;
  onBirdMode(): void;
  onHome(): void;
  onPlayMorph?(): void;
  onQualityTier?(tier: QualityTierId): void;
  onTimePreset?(hour: number | null): void;
  onViewpoint?(id: ViewpointId): void;
  onZoom?(factor: number): void;
  onResetZoom?(): void;
  onMute?(muted: boolean): void;
  onFullscreen?(): void;
}

export interface QualityInfo {
  setting: QualityTierId;
  resolved: ResolvedTier;
  fps: number;
  pixelRatioCap: number;
  shadowMapSize: number;
  note: string | null;
}

const ERA_IDS: EraId[] = ['1880s', '1930s', '1980s', '2020s'];
const ERA_LABELS: Record<EraId, string> = {
  '1880s': '1880 打狗',
  '1930s': '1930 哈瑪星',
  '1980s': '1980 加工出口區',
  '2020s': '2020 高雄港',
};
const ERA_YEARS: Record<EraId, string> = {
  '1880s': '1880',
  '1930s': '1930',
  '1980s': '1980',
  '2020s': '2020',
};
const WEATHER_LABELS: Record<WeatherKind, { icon: string; text: string }> = {
  clear: { icon: '☀', text: '晴天' },
  cloudy: { icon: '⛅', text: '多雲' },
  rain: { icon: '🌧', text: '降雨' },
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function formatHour(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function azimuth8(deg: number): string {
  const dirs = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
  return dirs[Math.round(deg / 45) % 8];
}
const CSS = `.tk-hud{position:absolute;inset:0;pointer-events:none;z-index:20;font-family:"Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif;color:#f2f5f8} .tk-hud-hidden{display:none!important} .tk-hud button{pointer-events:auto;font-family:inherit;cursor:pointer} .tk-era-bar{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:center;background:rgba(16,24,32,.62);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:7px 10px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:calc(100vw - 24px)} .tk-era-title{font-size:13px;font-weight:700;letter-spacing:.08em;color:#e8c96a;margin-right:4px;white-space:nowrap} .tk-era-btn{border:1px solid transparent;background:transparent;color:#dbe7f0;font-size:13px;font-weight:600;padding:7px 11px;border-radius:9px;white-space:nowrap;transition:background .18s,border-color .18s,color .18s} .tk-era-btn:hover{background:rgba(255,255,255,.10)} .tk-era-btn.tk-warm{color:#f0c75e} .tk-era-btn.tk-cool{color:#7cc4ff} .tk-era-btn.tk-active{background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.35);color:#fff} .tk-era-btn.tk-compare{border-color:rgba(240,199,94,.45);color:#f5df9f;margin-left:4px} .tk-top-right{position:absolute;top:12px;right:12px;display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-end;align-items:center} .tk-glass-btn{background:rgba(16,24,32,.62);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.16);color:#f2f5f8;font-size:13px;font-weight:600;padding:8px 13px;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.3);transition:background .18s,border-color .18s;white-space:nowrap} .tk-glass-btn:hover{background:rgba(40,60,80,.72)} .tk-glass-btn.tk-active{background:rgba(212,160,23,.38);border-color:#d4a017;color:#ffe9a8} .tk-icon-btn{width:36px;height:36px;padding:0;display:inline-flex;align-items:center;justify-content:center;font-size:16px;border-radius:10px} .tk-top-left{position:absolute;top:12px;left:12px;display:flex;flex-direction:column;gap:7px;align-items:flex-start} .tk-clock{display:flex;align-items:center;gap:7px;background:rgba(16,24,32,.62);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.16);border-radius:10px;padding:7px 12px;font-size:13px;font-weight:600;box-shadow:0 4px 16px rgba(0,0,0,.3);pointer-events:auto} .tk-clock .tk-weather-icon{font-size:15px} .tk-clock select{pointer-events:auto;background:transparent;border:none;color:#f5df9f;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;outline:none;appearance:none;-webkit-appearance:none} .tk-clock select option{color:#12202e} .tk-mode-stack{display:flex;flex-direction:column;gap:6px} .tk-mode-stack .tk-glass-btn{text-align:left;font-size:12.5px;padding:7px 12px} .tk-bottom-hint{position:absolute;left:50%;bottom:84px;transform:translateX(-50%);background:rgba(120,72,16,.85);border:1px solid rgba(240,199,94,.7);color:#ffeec2;font-size:13px;font-weight:600;padding:8px 16px;border-radius:999px;opacity:0;transition:opacity .25s;pointer-events:none;white-space:nowrap;max-width:calc(100vw - 24px);overflow:hidden;text-overflow:ellipsis} .tk-bottom-hint.tk-show{opacity:1} .tk-divider-wrap{position:absolute;top:0;bottom:0;width:0;z-index:6;pointer-events:none} .tk-divider-line{position:absolute;top:0;bottom:0;left:-1.5px;width:3px;background:rgba(255,255,255,.8);box-shadow:0 0 12px rgba(0,0,0,.55);pointer-events:auto;cursor:ew-resize;touch-action:none} .tk-divider-handle{position:absolute;top:50%;left:0;transform:translate(-50%,-50%);width:36px;height:36px;border-radius:50%;background:#f3e5bf;border:2px solid #a98748;box-shadow:0 3px 12px rgba(0,0,0,.45);pointer-events:auto;cursor:ew-resize;touch-action:none;display:flex;align-items:center;justify-content:center} .tk-divider-grip{width:13px;height:19px;background-image:radial-gradient(#7a5c22 1.7px,transparent 1.85px);background-size:6.5px 6.5px;pointer-events:none} .tk-era-pill{position:absolute;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:2px;background:rgba(16,24,32,.68);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:6px 10px 6px 13px;pointer-events:auto;box-shadow:0 4px 14px rgba(0,0,0,.4)} .tk-era-pill select{pointer-events:auto;background:transparent;border:none;color:#fff;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;outline:none;appearance:none;-webkit-appearance:none;max-width:150px} .tk-era-pill select option{color:#12202e} .tk-era-pill .tk-chev{font-size:10px;color:#cfe2f2;pointer-events:none} .tk-pill-left{right:28px} .tk-pill-right{left:28px} .tk-divider-wrap.tk-flip-left .tk-pill-left{right:auto;left:28px} .tk-divider-wrap.tk-flip-right .tk-pill-right{left:auto;right:28px} .tk-side-tools{position:absolute;right:12px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:6px;align-items:stretch} .tk-side-card{background:rgba(16,24,32,.62);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.15);border-radius:12px;padding:7px;display:flex;flex-direction:column;gap:5px;box-shadow:0 6px 20px rgba(0,0,0,.35)} .tk-side-card button{background:transparent;border:1px solid transparent;color:#e6eef6;font-size:13px;font-weight:700;border-radius:8px;padding:6px 4px;min-width:52px} .tk-side-card button:hover{background:rgba(255,255,255,.12)} .tk-side-sep{height:1px;background:rgba(255,255,255,.18);margin:2px 4px} .tk-tour-bar{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);display:flex;align-items:center;gap:5px;background:rgba(16,24,32,.62);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.15);border-radius:12px;padding:7px 9px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:calc(100vw - 24px)} .tk-tour-bar button{background:transparent;border:1px solid transparent;color:#dbe7f0;font-size:13px;font-weight:600;padding:7px 11px;border-radius:9px;white-space:nowrap} .tk-tour-bar button:hover{background:rgba(255,255,255,.10)} .tk-tour-bar .tk-tour-play{background:rgba(212,160,23,.28);border-color:rgba(240,199,94,.55);color:#ffe9a8} .tk-tour-bar .tk-tour-play.tk-active{background:rgba(212,160,23,.5)} .tk-nav-info{position:absolute;left:202px;bottom:16px;display:flex;flex-direction:column;gap:2px;font-size:12.5px;font-weight:600;color:#eaf2f9;text-shadow:0 1px 6px rgba(0,0,0,.8);pointer-events:none} .tk-nav-info .tk-nav-sub{color:#b9cfdf;font-weight:500;font-size:12px} .tk-quality-panel{position:absolute;top:58px;right:12px;width:258px;background:rgba(14,22,30,.82);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:14px 15px;box-shadow:0 10px 32px rgba(0,0,0,.5);pointer-events:auto} .tk-quality-panel h3{margin:0 0 10px;font-size:14px;letter-spacing:.06em;color:#f5df9f} .tk-quality-seg{display:flex;gap:5px;margin-bottom:11px} .tk-quality-seg button{flex:1;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);color:#dbe7f0;font-size:12.5px;font-weight:700;padding:7px 2px;border-radius:8px} .tk-quality-seg button.tk-active{background:rgba(212,160,23,.4);border-color:#d4a017;color:#ffe9a8} .tk-quality-rows{font-size:12.5px;line-height:1.75;color:#c9dcea} .tk-quality-rows b{color:#fff;font-weight:700} .tk-quality-note{margin-top:8px;font-size:12px;color:#f5c56b;line-height:1.5;min-height:16px} .tk-quality-note:empty{display:none} .tk-quality-foot{margin-top:8px;font-size:11px;color:#8fa8bc;line-height:1.5} .tk-about-backdrop{position:absolute;inset:0;background:rgba(6,12,18,.55);display:flex;align-items:center;justify-content:center;pointer-events:auto} .tk-about-panel{width:min(460px,calc(100vw - 40px));background:rgba(18,28,38,.94);border:1px solid rgba(255,255,255,.2);border-radius:16px;padding:22px 24px;box-shadow:0 14px 44px rgba(0,0,0,.55);pointer-events:auto} .tk-about-panel h2{margin:0 0 4px;font-size:19px;color:#f0c75e;letter-spacing:.05em} .tk-about-panel .tk-about-sub{font-size:12.5px;color:#9fc0d8;margin-bottom:12px} .tk-about-panel p{font-size:13.5px;line-height:1.75;color:#d7e5f0;margin:0 0 10px} .tk-about-panel .tk-about-close{margin-top:4px} @media (max-width:640px){.tk-era-title{display:none} .tk-era-btn{font-size:12px;padding:6px 8px} .tk-tour-bar{overflow-x:auto;bottom:10px} .tk-tour-bar button{font-size:12px;padding:6px 8px} .tk-side-tools{transform:translateY(-50%) scale(.88);right:6px} .tk-nav-info{left:12px;bottom:auto;top:120px} .tk-clock{font-size:12px;padding:6px 9px} .tk-quality-panel{width:222px} .tk-era-pill select{max-width:96px;font-size:12px} .tk-bottom-hint{bottom:70px;font-size:12px}}`;
export class HudManager {
  private root: HTMLElement;
  private cb: Partial<HudCallbacks>;
  private eraButtons = new Map<EraId, HTMLButtonElement>();
  private compareBtn: HTMLButtonElement | null = null;
  private dividerWrap: HTMLDivElement;
  private leftSelect: HTMLSelectElement;
  private rightSelect: HTMLSelectElement;
  private weatherIconEl: HTMLSpanElement;
  private weatherTextEl: HTMLSpanElement;
  private clockTimeEl: HTMLSpanElement;
  private boatBtn: HTMLButtonElement;
  private birdBtn: HTMLButtonElement;
  private morphBtn: HTMLButtonElement;
  private muteBtn: HTMLButtonElement;
  private qualityBtn: HTMLButtonElement;
  private qualityPanel: HTMLDivElement;
  private qualitySegBtns = new Map<QualityTierId, HTMLButtonElement>();
  private qualityRowsEl!: HTMLDivElement;
  private qualityNoteEl!: HTMLDivElement;
  private tourPlayBtn!: HTMLButtonElement;
  private navAzEl: HTMLDivElement;
  private navAltEl: HTMLDivElement;
  private aboutBackdrop: HTMLDivElement;
  private hintEl: HTMLDivElement;
  private hintTimer: number | null = null;

  private currentEra: EraId = '2020s';
  private leftEra: EraId = '1880s';
  private rightEra: EraId = '2020s';
  private compareMode = false;
  private ratio = 0.5;
  private dragging = false;
  private hudVisible = true;
  private mode: HudMode = 'normal';
  private muted = false;
  private morphPlaying = false;
  private tourPlaying = false;
  private lastQuality: QualityInfo | null = null;

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'KeyH') this.toggleVisible();
  };
  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.setRatio(e.clientX / Math.max(window.innerWidth, 1), true);
  };
  private onPointerUp = (): void => {
    this.dragging = false;
  };
  private onResize = (): void => {
    if (this.compareMode) this.applyRatioLayout();
  };

  constructor(root: HTMLElement, callbacks: Partial<HudCallbacks> = {}) {
    this.root = root;
    this.cb = callbacks;

    const style = el('style');
    style.textContent = CSS;
    root.appendChild(style);

    const hud = el('div', 'tk-hud');
    hud.id = 'tk-hud';
    root.appendChild(hud);
    this.hintEl = el('div', 'tk-bottom-hint');
    hud.appendChild(this.hintEl);

    // ---- 時代列（置中）＋ 百年對照
    const eraBar = el('div', 'tk-era-bar');
    eraBar.appendChild(el('span', 'tk-era-title', '打狗時光機'));
    for (const id of ERA_IDS) {
      const warm = id === '1880s' || id === '1930s';
      const btn = el('button', `tk-era-btn ${warm ? 'tk-warm' : 'tk-cool'}`, ERA_LABELS[id]);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        this.currentEra = id;
        this.refreshEraButtons();
        this.cb.onEraChange?.(id);
      });
      this.eraButtons.set(id, btn);
      eraBar.appendChild(btn);
    }
    this.compareBtn = el('button', 'tk-era-btn tk-compare', '⧉ 百年對照');
    this.compareBtn.type = 'button';
    this.compareBtn.setAttribute('aria-pressed', 'false');
    this.compareBtn.addEventListener('click', () => this.toggleCompare());
    eraBar.appendChild(this.compareBtn);
    hud.appendChild(eraBar);

    // ---- 左上：時鐘 + 跟船/老鷹
    const topLeft = el('div', 'tk-top-left');
    const clock = el('div', 'tk-clock');
    this.weatherIconEl = el('span', 'tk-weather-icon', '☀');
    this.weatherTextEl = el('span', '', '晴天');
    this.clockTimeEl = el('span', '', '06:59');
    const presetSel = el('select');
    presetSel.setAttribute('aria-label', '時刻設定');
    const presetOpts: Array<[string, string]> = [
      ['auto', '自動'],
      ['7', '清晨'],
      ['11', '上午'],
      ['17.5', '黃昏'],
      ['20', '夜晚'],
    ];
    for (const [v, t] of presetOpts) {
      const o = el('option', '', t);
      o.value = v;
      presetSel.appendChild(o);
    }
    presetSel.addEventListener('change', () => {
      const v = presetSel.value;
      this.cb.onTimePreset?.(v === 'auto' ? null : Number.parseFloat(v));
    });
    clock.appendChild(this.weatherIconEl);
    clock.appendChild(this.weatherTextEl);
    clock.appendChild(this.clockTimeEl);
    clock.appendChild(el('span', '', '｜'));
    clock.appendChild(presetSel);
    clock.appendChild(el('span', '', '▾'));
    topLeft.appendChild(clock);

    const modeStack = el('div', 'tk-mode-stack');
    this.boatBtn = el('button', 'tk-glass-btn', '⚓ 跟船看港');
    this.boatBtn.type = 'button';
    this.boatBtn.addEventListener('click', () => this.cb.onBoatMode?.());
    this.birdBtn = el('button', 'tk-glass-btn', '🦅 老鷹巡航');
    this.birdBtn.type = 'button';
    this.birdBtn.addEventListener('click', () => this.cb.onBirdMode?.());
    modeStack.appendChild(this.boatBtn);
    modeStack.appendChild(this.birdBtn);
    topLeft.appendChild(modeStack);
    hud.appendChild(topLeft);

    // ---- 右上：播放蛻變 / 畫質 / 音效 / 全螢幕 / 關於 / 隱藏
    const topRight = el('div', 'tk-top-right');
    this.morphBtn = el('button', 'tk-glass-btn', '▶ 播放蛻變');
    this.morphBtn.type = 'button';
    this.morphBtn.setAttribute('aria-pressed', 'false');
    this.morphBtn.addEventListener('click', () => this.cb.onPlayMorph?.());
    topRight.appendChild(this.morphBtn);

    this.qualityBtn = el('button', 'tk-glass-btn', '畫質');
    this.qualityBtn.type = 'button';
    this.qualityBtn.setAttribute('aria-pressed', 'false');
    this.qualityBtn.addEventListener('click', () => this.toggleQualityPanel());
    topRight.appendChild(this.qualityBtn);

    this.muteBtn = el('button', 'tk-glass-btn tk-icon-btn', '🔊');
    this.muteBtn.type = 'button';
    this.muteBtn.title = '音效開關';
    this.muteBtn.setAttribute('aria-label', '音效開關');
    this.muteBtn.addEventListener('click', () => {
      this.setMuted(!this.muted);
      this.cb.onMute?.(this.muted);
    });
    topRight.appendChild(this.muteBtn);

    const fsBtn = el('button', 'tk-glass-btn tk-icon-btn', '⛶');
    fsBtn.type = 'button';
    fsBtn.title = '全螢幕';
    fsBtn.setAttribute('aria-label', '全螢幕');
    fsBtn.addEventListener('click', () => this.cb.onFullscreen?.());
    topRight.appendChild(fsBtn);

    const aboutBtn = el('button', 'tk-glass-btn tk-icon-btn', 'ⓘ');
    aboutBtn.type = 'button';
    aboutBtn.title = '關於';
    aboutBtn.setAttribute('aria-label', '關於');
    aboutBtn.addEventListener('click', () => {
      this.aboutBackdrop.style.display = 'flex';
    });
    topRight.appendChild(aboutBtn);

    const hideBtn = el('button', 'tk-glass-btn tk-icon-btn', '👁');
    hideBtn.type = 'button';
    hideBtn.title = '隱藏介面（H）';
    hideBtn.setAttribute('aria-label', '隱藏介面');
    hideBtn.addEventListener('click', () => this.toggleVisible());
    topRight.appendChild(hideBtn);
    hud.appendChild(topRight);

    // ---- 畫質面板
    this.qualityPanel = this.buildQualityPanel();
    this.qualityPanel.style.display = 'none';
    hud.appendChild(this.qualityPanel);

    // ---- 右側視角列
    hud.appendChild(this.buildSideTools());

    // ---- 底部巡航列
    const tourBar = this.buildTourBar();
    hud.appendChild(tourBar);

    // ---- 左下導航讀數（方位/高度；小地圖在 main 另行定位於左下）
    const nav = el('div', 'tk-nav-info');
    this.navAzEl = el('div', '', '方位 —');
    this.navAltEl = el('div', 'tk-nav-sub', '高度 —');
    nav.appendChild(this.navAzEl);
    nav.appendChild(this.navAltEl);
    hud.appendChild(nav);

    // ---- 百年對照分隔線（拉霸）
    this.dividerWrap = el('div', 'tk-divider-wrap');
    const line = el('div', 'tk-divider-line');
    const handle = el('div', 'tk-divider-handle');
    handle.appendChild(el('div', 'tk-divider-grip'));
    this.dividerWrap.appendChild(line);
    this.dividerWrap.appendChild(handle);
    const pillL = el('div', 'tk-era-pill tk-pill-left');
    this.leftSelect = this.buildEraSelect((v) => {
      this.leftEra = v;
      this.cb.onCompareEras?.(this.leftEra, this.rightEra);
    });
    pillL.appendChild(this.leftSelect);
    pillL.appendChild(el('span', 'tk-chev', '▾'));
    this.dividerWrap.appendChild(pillL);
    const pillR = el('div', 'tk-era-pill tk-pill-right');
    this.rightSelect = this.buildEraSelect((v) => {
      this.rightEra = v;
      this.cb.onCompareEras?.(this.leftEra, this.rightEra);
    });
    pillR.appendChild(this.rightSelect);
    pillR.appendChild(el('span', 'tk-chev', '▾'));
    this.dividerWrap.appendChild(pillR);
    this.dividerWrap.style.display = 'none';
    const startDrag = (e: PointerEvent): void => {
      if (!this.compareMode) return;
      e.preventDefault();
      this.dragging = true;
      this.setRatio(e.clientX / Math.max(window.innerWidth, 1), true);
    };
    line.addEventListener('pointerdown', startDrag);
    handle.addEventListener('pointerdown', startDrag);
    hud.appendChild(this.dividerWrap);

    // ---- 關於彈窗
    this.aboutBackdrop = this.buildAbout();
    this.aboutBackdrop.style.display = 'none';
    hud.appendChild(this.aboutBackdrop);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }
  private buildEraSelect(onChange: (era: EraId) => void): HTMLSelectElement {
    const sel = el('select');
    sel.setAttribute('aria-label', '對照年代');
    for (const id of ERA_IDS) {
      const o = el('option', '', ERA_YEARS[id]);
      o.value = id;
      o.textContent = `${ERA_YEARS[id]} ${ERA_LABELS[id].replace(/^\d{4}\s*/, '')}`;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => onChange(sel.value as EraId));
    return sel;
  }

  private buildQualityPanel(): HTMLDivElement {
    const panel = el('div', 'tk-quality-panel');
    panel.appendChild(el('h3', '', '畫質設定'));
    const seg = el('div', 'tk-quality-seg');
    const tiers: Array<[QualityTierId, string]> = [
      ['auto', '自動'],
      ['low', '流暢'],
      ['medium', '均衡'],
      ['high', '精細'],
    ];
    for (const [id, label] of tiers) {
      const b = el('button', '', label);
      b.type = 'button';
      b.dataset.tier = id;
      b.addEventListener('click', () => {
        this.cb.onQualityTier?.(id);
        this.refreshQualitySeg();
      });
      this.qualitySegBtns.set(id, b);
      seg.appendChild(b);
    }
    panel.appendChild(seg);
    this.qualityRowsEl = el('div', 'tk-quality-rows');
    panel.appendChild(this.qualityRowsEl);
    this.qualityNoteEl = el('div', 'tk-quality-note');
    panel.appendChild(this.qualityNoteEl);
    panel.appendChild(el('div', 'tk-quality-foot', '調整即時生效，無需重新整理。自動模式偵測裝置效能，幀率偏低時守衛會分段降低像素比。'));
    return panel;
  }

  private buildSideTools(): HTMLDivElement {
    const wrap = el('div', 'tk-side-tools');
    const zoomCard = el('div', 'tk-side-card');
    const mk = (label: string, title: string, fn: () => void): HTMLButtonElement => {
      const b = el('button', '', label);
      b.type = 'button';
      b.title = title;
      b.addEventListener('click', fn);
      return b;
    };
    zoomCard.appendChild(mk('+', '放大視野', () => this.cb.onZoom?.(0.78)));
    zoomCard.appendChild(mk('1×', '重置縮放', () => this.cb.onResetZoom?.()));
    zoomCard.appendChild(mk('−', '縮小視野', () => this.cb.onZoom?.(1.28)));
    zoomCard.appendChild(mk('⟲', '回到初始視點', () => this.cb.onHome?.()));
    wrap.appendChild(zoomCard);

    const viewCard = el('div', 'tk-side-card');
    const vp = (label: string, id: ViewpointId): HTMLButtonElement =>
      mk(label, label, () => this.cb.onViewpoint?.(id));
    viewCard.appendChild(vp('俯瞰', 'top'));
    viewCard.appendChild(vp('半空', 'mid'));
    viewCard.appendChild(vp('港中', 'harbor'));
    viewCard.appendChild(vp('水面', 'water'));
    wrap.appendChild(viewCard);
    return wrap;
  }

  private buildTourBar(): HTMLDivElement {
    const bar = el('div', 'tk-tour-bar');
    this.tourPlayBtn = el('button', 'tk-tour-play', '▶ 環港一圈');
    this.tourPlayBtn.type = 'button';
    this.tourPlayBtn.addEventListener('click', () => this.cb.onTour?.());
    bar.appendChild(this.tourPlayBtn);
    const sectors: Array<[string, ViewpointId]> = [
      ['東岸', 'east'],
      ['港底', 'inner'],
      ['西岸', 'west'],
      ['外港', 'outer'],
    ];
    for (const [label, id] of sectors) {
      const b = el('button', '', label);
      b.type = 'button';
      b.addEventListener('click', () => this.cb.onViewpoint?.(id));
      bar.appendChild(b);
    }
    return bar;
  }

  private buildAbout(): HTMLDivElement {
    const back = el('div', 'tk-about-backdrop');
    const panel = el('div', 'tk-about-panel');
    panel.appendChild(el('h2', '', '打狗時光機'));
    panel.appendChild(el('div', 'tk-about-sub', '高雄港 · 百年變遷互動地圖'));
    const p1 = el(
      'p',
      '',
      '自 1880 年的打狗港、1930 年哈瑪星的繁華、1980 年加工出口區的工業榮景，到 2020 年亞洲新灣區的高樓與郵輪碼頭——拖動中央拉霸，即可在同一畫面比較兩個年代的港灣樣貌。',
    );
    const p2 = el(
      'p',
      '',
      '操作：拖曳環看 · 滾輪縮放 · 右側視角列切換視點 · 按 H 隱藏介面 · Home 回港心 · B 跟船看港 · N 老鷹巡航。',
    );
    panel.appendChild(p1);
    panel.appendChild(p2);
    const close = el('button', 'tk-glass-btn tk-about-close', '關閉');
    close.type = 'button';
    close.addEventListener('click', () => {
      back.style.display = 'none';
    });
    panel.appendChild(close);
    back.appendChild(panel);
    back.addEventListener('click', (e) => {
      if (e.target === back) back.style.display = 'none';
    });
    return back;
  }

  // ------------------------------------------------------------------ 公開 API

  public setEra(era: EraId): void {
    this.currentEra = era;
    this.refreshEraButtons();
  }

  public setCompareMode(enabled: boolean): void {
    this.compareMode = enabled;
    this.applyCompareVisibility();
  }

  public setCompareEras(left: EraId, right: EraId): void {
    this.leftEra = left;
    this.rightEra = right;
    this.leftSelect.value = left;
    this.rightSelect.value = right;
  }

  public setCompareRatio(r: number): void {
    this.ratio = Math.min(0.94, Math.max(0.06, r));
    this.applyRatioLayout();
  }

  public setBottomHint(text: string | null): void {
    if (this.hintTimer !== null) {
      window.clearTimeout(this.hintTimer);
      this.hintTimer = null;
    }
    if (!text) {
      this.hintEl.classList.remove('tk-show');
      return;
    }
    this.hintEl.textContent = text;
    this.hintEl.classList.add('tk-show');
    this.hintTimer = window.setTimeout(() => {
      this.hintEl.classList.remove('tk-show');
    }, 4500);
  }

  public setMode(mode: HudMode): void {
    this.mode = mode;
    this.boatBtn.classList.toggle('tk-active', mode === 'boat');
    this.birdBtn.classList.toggle('tk-active', mode === 'bird');
  }

  public setClock(hour: number, weather: WeatherKind): void {
    const w = WEATHER_LABELS[weather];
    this.weatherIconEl.textContent = w.icon;
    this.weatherTextEl.textContent = w.text;
    this.clockTimeEl.textContent = formatHour(hour);
  }

  public setNavInfo(azimuthDeg: number, altitudeM: number): void {
    const az = Math.round(((azimuthDeg % 360) + 360) % 360);
    this.navAzEl.textContent = `方位 ${String(az).padStart(3, '0')}° ${azimuth8(az)}`;
    const alt = Math.round(altitudeM);
    this.navAltEl.textContent = alt >= 1000 ? `高度 ${(altitudeM / 1000).toFixed(2)} km` : `高度 ${alt} m`;
  }

  public setTourPlaying(playing: boolean): void {
    this.tourPlaying = playing;
    this.tourPlayBtn.textContent = playing ? '⏸ 停止導覽' : '▶ 環港一圈';
    this.tourPlayBtn.classList.toggle('tk-active', playing);
  }

  public setMorphPlaying(playing: boolean): void {
    this.morphPlaying = playing;
    this.morphBtn.textContent = playing ? '⏸ 停止蛻變' : '▶ 播放蛻變';
    this.morphBtn.classList.toggle('tk-active', playing);
    this.morphBtn.setAttribute('aria-pressed', String(playing));
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.muteBtn.classList.toggle('tk-active', muted);
  }

  public setQualityInfo(info: QualityInfo): void {
    this.lastQuality = info;
    this.refreshQualityPanel();
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
    this.root.querySelectorAll('.tk-hud, style').forEach((n) => n.remove());
  }

  // ------------------------------------------------------------------ 內部同步

  private toggleVisible(): void {
    this.hudVisible = !this.hudVisible;
    const hud = this.root.querySelector<HTMLElement>('.tk-hud');
    hud?.classList.toggle('tk-hud-hidden', !this.hudVisible);
    this.cb.onToggleUI?.();
  }

  private toggleCompare(): void {
    const next = !this.compareMode;
    if (next) {
      // 進入對照：左右預設目前年代與最遠年代（若相同則錯開）
      if (this.leftEra === this.rightEra) this.rightEra = this.currentEra;
      if (this.leftEra === this.rightEra) this.leftEra = this.leftEra === '2020s' ? '1880s' : '2020s';
      this.leftSelect.value = this.leftEra;
      this.rightSelect.value = this.rightEra;
      this.cb.onCompareEras?.(this.leftEra, this.rightEra);
    }
    this.setCompareMode(next);
    this.cb.onCompareToggle?.(next);
  }

  private setRatio(r: number, notify: boolean): void {
    this.ratio = Math.min(0.94, Math.max(0.06, r));
    this.applyRatioLayout();
    if (notify) this.cb.onCompareRatio?.(this.ratio);
  }

  private applyRatioLayout(): void {
    this.dividerWrap.style.left = `${(this.ratio * 100).toFixed(2)}%`;
    this.dividerWrap.classList.toggle('tk-flip-left', this.ratio < 0.16);
    this.dividerWrap.classList.toggle('tk-flip-right', this.ratio > 0.84);
  }

  private applyCompareVisibility(): void {
    this.dividerWrap.style.display = this.compareMode ? '' : 'none';
    this.refreshEraButtons();
  }

  private refreshEraButtons(): void {
    for (const [id, btn] of this.eraButtons) {
      btn.classList.toggle('tk-active', id === this.currentEra && !this.compareMode);
    }
    this.compareBtn?.classList.toggle('tk-active', this.compareMode);
    this.compareBtn?.setAttribute('aria-pressed', String(this.compareMode));
  }

  private toggleQualityPanel(): void {
    const open = this.qualityPanel.style.display === 'none';
    this.qualityPanel.style.display = open ? '' : 'none';
    this.qualityBtn.setAttribute('aria-pressed', String(open));
    this.qualityBtn.classList.toggle('tk-active', open);
    if (open) this.refreshQualityPanel();
  }

  private refreshQualitySeg(): void {
    const setting = this.lastQuality?.setting;
    for (const [id, btn] of this.qualitySegBtns) {
      btn.classList.toggle('tk-active', setting !== undefined && id === setting);
    }
  }

  private refreshQualityPanel(): void {
    this.refreshQualitySeg();
    const info = this.lastQuality;
    if (!info) {
      this.qualityRowsEl.textContent = '偵測中……';
      return;
    }
    const resolvedLabel = info.resolved === 'low' ? '流暢' : info.resolved === 'medium' ? '均衡' : '精細';
    const shadowText = info.shadowMapSize > 0 ? `${info.shadowMapSize}px` : '關閉';
    this.qualityRowsEl.innerHTML =
      `目前等級：<b>${info.setting === 'auto' ? `自動（${resolvedLabel}）` : resolvedLabel}</b><br>` +
      `幀率：<b>${Math.round(info.fps)} FPS</b> · 像素比上限：<b>${info.pixelRatioCap.toFixed(2)}</b><br>` +
      `陰影貼圖：<b>${shadowText}</b>`;
    this.qualityNoteEl.textContent = info.note ?? '';
  }

}



