import * as THREE from 'three';

/**
 * AudioEngine - Handles spatial audio system with era-specific mixing
 * Uses Web Audio API with procedural sound generation
 */
export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private isStarted: boolean = false;
  private masterGain: GainNode | null = null;
  private lowpassFilter: BiquadFilterNode | null = null;
  private busL: GainNode | null = null;
  private busR: GainNode | null = null;
  private sourceNodes: Array<{ type: string; node: AudioNode }> = [];

  // Era-specific audio weights (0.0 to 1.0)
  private eraWeights: Record<string, number> = {
    waves: 0.5,
    wind: 0.3,
    birds: 0.2,
    steam: 0.1,
    dock: 0.1,
    engine: 0.2,
    crane: 0.1,
    traffic: 0.3,
    rail: 0.2,
    crowd: 0.3
  };

  constructor() {
    this.initAudioContext();
  }

  private initAudioContext() {
    if (this.audioContext) return;

    // Create AudioContext (will be started on first user gesture)
    this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

    // Create master gain node
    this.masterGain = this.audioContext.createGain();
    this.masterGain.gain.value = 1.0;

    // Create lowpass filter for wind/traffic control
    this.lowpassFilter = this.audioContext.createBiquadFilter();
    this.lowpassFilter.type = 'lowpass';
    this.lowpassFilter.frequency.value = 2000; // Default frequency

    // Create era buses for crossfading
    this.busL = this.audioContext.createGain();
    this.busR = this.audioContext.createGain();

    // Connect the audio chain: buses -> masterGain -> lowpassFilter -> destination
    this.busL.connect(this.masterGain);
    this.busR.connect(this.masterGain);
    this.masterGain.connect(this.lowpassFilter);
    this.lowpassFilter.connect(this.audioContext.destination);
  }

  private ensureStarted() {
    if (this.isStarted) return;

    if (this.audioContext && this.audioContext.state === 'suspended') {
      void this.audioContext.resume();
    }

    this.isStarted = true;
  }

  public setEraMix(eraWeights: Record<string, number>, crossfade: number = 1) {
    this.ensureStarted();

    // Update era weights
    this.eraWeights = { ...this.eraWeights, ...eraWeights };

    // Update crossfade (left/right balance)
    if (this.busL) this.busL.gain.value = crossfade;
    if (this.busR) this.busR.gain.value = 1 - crossfade;

    // Update individual source gains based on era weights
    this.updateSourceGains();
  }

  public setCompareCrossfade(leftRatio: number) {
    this.ensureStarted();
    if (this.busL) this.busL.gain.value = leftRatio;
    if (this.busR) this.busR.gain.value = 1 - leftRatio;
  }

  public setHeightFactor(h01: number) {
    this.ensureStarted();
    // Adjust lowpass filter cutoff (200Hz to 8000Hz)
    const freq = 200 + h01 * 7800;
    if (this.lowpassFilter) this.lowpassFilter.frequency.value = freq;

    // Adjust wind gain (0 to 1)
    this.eraWeights.wind = h01 * 0.5;
  }

  public setMuted(muted: boolean) {
    this.ensureStarted();
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 1;
  }

  public isMuted(): boolean {
    return this.masterGain?.gain.value === 0;
  }

  public update(dt: number) {
    this.ensureStarted();

    // Schedule sparse events (birds, horns, bells, etc.)
    this.scheduleSparseEvents(dt);

    // Update LFOs for procedural sounds (waves, wind)
    this.updateProceduralSounds(dt);
  }

  /** 依目前 eraWeights 調整已排程音源的 GainNode（oneshot 音源存的是其 gain 節點） */
  private updateSourceGains() {
    if (!this.audioContext) return;
    const keyMap: Record<string, string> = { bird: 'birds' };
    const now = this.audioContext.currentTime;
    for (const item of this.sourceNodes) {
      if (item.node instanceof GainNode) {
        const key = keyMap[item.type] ?? item.type;
        const w = this.eraWeights[key] ?? 0;
        item.node.gain.setTargetAtTime(w, now, 0.15);
      }
    }
  }

  private scheduleSparseEvents(dt: number) {
    // Schedule birds (chirps)
    if (Math.random() < 0.02 * dt) { // 2% chance per second
      this.scheduleBirdChirp();
    }

    // Schedule steam/dock/clank sounds
    if (Math.random() < 0.01 * dt) { // 1% chance per second
      this.scheduleSteamBlast();
      this.scheduleDockClank();
      this.scheduleCraneWhine();
      this.scheduleRailBell();
    }
  }

  private scheduleBirdChirp() {
    if (!this.audioContext || !this.busL) return;
    const ctx = this.audioContext;
    const duration = 0.1 + Math.random() * 0.3; // 0.1-0.4 seconds
    const startTime = ctx.currentTime + Math.random() * 0.5;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800 + Math.random() * 400, startTime); // 800-1200 Hz

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.3, startTime + duration);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.busL);

    // Schedule stop
    osc.stop(startTime + duration);

    // Store the gain node so era mixing can scale it
    this.sourceNodes.push({ type: 'bird', node: gain });
  }

  private scheduleSteamBlast() {
    if (!this.audioContext || !this.busL) return;
    const ctx = this.audioContext;
    const duration = 0.3 + Math.random() * 0.5; // 0.3-0.8 seconds
    const startTime = ctx.currentTime + Math.random() * 0.8;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(200 + Math.random() * 100, startTime); // 200-300 Hz

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.4, startTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.busL);

    osc.stop(startTime + duration);

    this.sourceNodes.push({ type: 'steam', node: gain });
  }

  private scheduleDockClank() {
    if (!this.audioContext || !this.busL) return;
    const ctx = this.audioContext;
    const duration = 0.2 + Math.random() * 0.4; // 0.2-0.6 seconds
    const startTime = ctx.currentTime + Math.random() * 0.6;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(500 + Math.random() * 300, startTime); // 500-800 Hz

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.35, startTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.busL);

    osc.stop(startTime + duration);

    this.sourceNodes.push({ type: 'dock', node: gain });
  }

  private scheduleCraneWhine() {
    if (!this.audioContext || !this.busL) return;
    const ctx = this.audioContext;
    const duration = 0.5 + Math.random() * 1.0; // 0.5-1.5 seconds
    const startTime = ctx.currentTime + Math.random() * 1.0;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(100 + Math.random() * 200, startTime); // 100-300 Hz

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.3, startTime + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.busL);

    osc.stop(startTime + duration);

    this.sourceNodes.push({ type: 'crane', node: gain });
  }

  private scheduleRailBell() {
    if (!this.audioContext || !this.busL) return;
    const ctx = this.audioContext;
    const duration = 0.4 + Math.random() * 0.6; // 0.4-1.0 seconds
    const startTime = ctx.currentTime + Math.random() * 0.5;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800 + Math.random() * 200, startTime); // 800-1000 Hz

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.5, startTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.busL);

    osc.stop(startTime + duration);

    this.sourceNodes.push({ type: 'rail', node: gain });
  }

  private updateProceduralSounds(dt: number) {
    // Wave/wind LFO modulation is driven by setHeightFactor / era weights;
    // no per-frame procedural updates required.
    void dt;
  }

  public dispose() {
    if (this.audioContext) {
      this.sourceNodes.length = 0;
      void this.audioContext.close();
      this.audioContext = null;
    }
  }
}
