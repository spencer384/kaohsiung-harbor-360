/**
 * 導覽劇場（Phase 3 最小可用版）
 * 「播放變遷」4 段運鏡：flyTo（平滑插值攝影機位置/注視點）→ 停留解說（字幕）→ 下一段，
 * 每段中途切換年代；提供進度查詢。使用者拖曳時由 integrator 呼叫 cancel() 接手。
 */

import * as THREE from 'three';
import { wgs84ToLocal } from '../config/coordinates';
import type { EraId } from '../config/eras';

export interface Vec3Like { x: number; y: number; z: number }

export interface TourStep {
  id: string;
  title: string;
  subtitle: string;
  cameraPos: Vec3Like; // flyTo 終點（公尺，局部座標）
  target: Vec3Like;    // 注視點終點
  eraFrom: EraId | null;
  eraTo: EraId;
  durationSec: number;
}

export interface TourProgress {
  stepIndex: number;      // 0-based，目前段落
  stepCount: number;
  stepTitle: string | null;
  stepProgress: number;   // 0~1，本段進度
  overallProgress: number; // 0~1，全部進度
  isPlaying: boolean;
  isPaused: boolean;
}

export interface TourCallbacks {
  setEra(era: EraId): void;
  showSubtitle(text: string | null): void;
  onEnd?(): void;
  onProgress?(progress: TourProgress): void;
}

function pt(lat: number, lon: number, alt: number): Vec3Like {
  return wgs84ToLocal(lat, lon, alt);
}

/** 規格 5.2「播放變遷」4 段劇本（座標由經緯度換算，當地合理近似） */
export const TOUR_STEPS: TourStep[] = [
  {
    id: 'reclaim-hamasen',
    title: '填海造陸',
    subtitle: '哈瑪星：清末仍是水域與淺灘，日治築港填海後成為棋盤街廓與臨港鐵道。',
    cameraPos: pt(22.618, 120.272, 70),
    target: pt(22.620, 120.265, 10),
    eraFrom: '1880s', eraTo: '1930s', durationSec: 10,
  },
  {
    id: 'saltfield-to-port',
    title: '鹽田變商港',
    subtitle: '鹽埕與駁二：清末鹽田棋盤格 → 1930 年代倉庫碼頭 → 今日文創水岸特區。',
    cameraPos: pt(22.622, 120.278, 85),
    target: pt(22.619, 120.271, 10),
    eraFrom: '1880s', eraTo: '2020s', durationSec: 10,
  },
  {
    id: 'industrial-to-bay',
    title: '工業到亞灣',
    subtitle: '愛河灣與旅運中心：1980 年代貨櫃吊車工業港 → 今日高流、大港橋與 85 大樓天際線。',
    cameraPos: pt(22.618, 120.296, 95),
    target: pt(22.614, 120.286, 15),
    eraFrom: '1980s', eraTo: '2020s', durationSec: 10,
  },
  {
    id: 'century-throat',
    title: '百年咽喉',
    subtitle: '拉高俯瞰第一港口：壽山腳下哨船頭英國領事館與旗後燈塔，守護百年航道。',
    cameraPos: pt(22.6155, 120.2785, 600),
    target: pt(22.611, 120.267, 20),
    eraFrom: null, eraTo: '2020s', durationSec: 12,
  },
];

const smoothstep = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class TourDirector {
  private readonly camera: THREE.Camera;
  private readonly callbacks: TourCallbacks;
  private readonly steps: TourStep[];

  private playing = false;
  private paused = false;
  private stepIndex = 0;
  private elapsedInStep = 0;
  private switchedToEraTo = false;

  private readonly fromPos = new THREE.Vector3();
  private readonly fromTarget = new THREE.Vector3();
  private readonly toPos = new THREE.Vector3();
  private readonly toTarget = new THREE.Vector3();
  private readonly currentTarget = new THREE.Vector3();

  constructor(camera: THREE.Camera, callbacks: TourCallbacks, steps: TourStep[] = TOUR_STEPS) {
    this.camera = camera;
    this.callbacks = callbacks;
    this.steps = steps;
  }

  get isPlaying(): boolean { return this.playing; }
  get isPaused(): boolean { return this.paused; }
  get currentStepIndex(): number { return this.stepIndex; }
  get stepCount(): number { return this.steps.length; }

  getProgress(): TourProgress {
    const step = this.playing ? this.steps[this.stepIndex] : undefined;
    const stepProgress = step ? clamp01(this.elapsedInStep / step.durationSec) : 0;
    const doneSec = this.steps.slice(0, this.stepIndex).reduce((s, st) => s + st.durationSec, 0);
    const totalSec = this.steps.reduce((s, st) => s + st.durationSec, 0) || 1;
    const elapsedSec = this.playing ? doneSec + this.elapsedInStep : 0;
    return {
      stepIndex: this.stepIndex,
      stepCount: this.steps.length,
      stepTitle: step?.title ?? null,
      stepProgress,
      overallProgress: clamp01(elapsedSec / totalSec),
      isPlaying: this.playing,
      isPaused: this.paused,
    };
  }

  start(): void {
    if (this.steps.length === 0) return;
    this.playing = true;
    this.paused = false;
    this.beginStep(0);
    this.emitProgress();
  }

  stop(): void { this.end(false); }

  /** 使用者拖曳畫面時由 integrator 呼叫：即刻停止、保留目前鏡頭、不觸發 onEnd */
  cancel(): void { this.end(false); }

  pause(): void { if (this.playing) { this.paused = true; this.emitProgress(); } }
  resume(): void { if (this.playing) { this.paused = false; this.emitProgress(); } }

  update(dt: number): void {
    if (!this.playing || this.paused || dt <= 0) return;
    const step = this.steps[this.stepIndex];
    if (!step) { this.end(true); return; }

    this.elapsedInStep += dt;
    const t = clamp01(this.elapsedInStep / step.durationSec);
    const e = smoothstep(t);

    this.camera.position.lerpVectors(this.fromPos, this.toPos, e);
    this.currentTarget.lerpVectors(this.fromTarget, this.toTarget, e);
    this.camera.lookAt(this.currentTarget);

    // 前半段 eraFrom、後半段切 eraTo（同段同時呈現填海/變遷前後）
    if (!this.switchedToEraTo && t >= 0.5) {
      this.switchedToEraTo = true;
      if (step.eraFrom !== null && step.eraTo !== step.eraFrom) this.callbacks.setEra(step.eraTo);
    }

    if (t >= 1) {
      if (this.stepIndex + 1 < this.steps.length) this.beginStep(this.stepIndex + 1);
      else { this.end(true); return; }
    }
    this.emitProgress();
  }

  private beginStep(index: number): void {
    const step = this.steps[index];
    this.stepIndex = index;
    this.elapsedInStep = 0;
    this.switchedToEraTo = step.eraFrom === null;

    // 起點 = 目前相機位置與目前注視方向前方 100m（integrator 的控制目標未知時之合理近似）
    this.fromPos.copy(this.camera.position);
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.fromTarget.copy(this.camera.position).addScaledVector(dir, 100);

    this.toPos.set(step.cameraPos.x, step.cameraPos.y, step.cameraPos.z);
    this.toTarget.set(step.target.x, step.target.y, step.target.z);
    this.currentTarget.copy(this.fromTarget);

    this.callbacks.setEra(step.eraFrom ?? step.eraTo);
    this.callbacks.showSubtitle(`${step.title}：${step.subtitle}`);
  }

  private end(natural: boolean): void {
    if (!this.playing) return;
    this.playing = false;
    this.paused = false;
    this.callbacks.showSubtitle(null);
    this.emitProgress();
    if (natural) this.callbacks.onEnd?.();
  }

  private emitProgress(): void {
    this.callbacks.onProgress?.(this.getProgress());
  }
}
