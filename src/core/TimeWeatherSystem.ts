export type WeatherKind = 'clear' | 'cloudy' | 'rain';

import * as THREE from 'three';
import type { EraId } from '../config/eras';

/**
 * TimeWeatherSystem - Handles day/night cycle, weather conditions, and related visual effects.
 * One instance per era scene (see agent notes): lighting/weather state is scene-local.
 */
export class TimeWeatherSystem {
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer | null;
  private sun!: THREE.DirectionalLight;
  private moon!: THREE.DirectionalLight;
  private ambientLight!: THREE.AmbientLight;
  private hemisphereLight!: THREE.HemisphereLight;
  private skyMesh!: THREE.Mesh;
  private starPoints!: THREE.Points;
  private rainParticles!: THREE.Points;
  private fog!: THREE.FogExp2;

  private hour: number = 10.0;
  private isLocked: boolean = false;
  private presetHour: number | null = null;
  private weatherKind: WeatherKind = 'clear';
  private rainIntensity: number = 0; // 0-1 scale for water ripple boost
  private skyGradientFactor: number = 0; // 0-1 for sky color transition
  private rainTime: number = 0;
  private fogBaseDensity: number = 0.00018;
  private shadowMapSize: number = 2048;

  constructor(scene: THREE.Scene, renderer?: THREE.WebGLRenderer) {
    this.scene = scene;
    this.renderer = renderer ?? null;

    this.initLights();
    this.initSky();
    this.initStars();
    this.initRain();
    this.initFog();

    this.hour = 10.0; // Start at 10:00 AM
    this.update(0); // Initial setup
  }

  /** 依年代設定初始時刻與天氣（四個年代場景各一個實例） */
  public setEra(era: EraId) {
    const presets: Record<EraId, { hour: number; weather: WeatherKind; fogDensity: number }> = {
      '1880s': { hour: 8.5, weather: 'clear', fogDensity: 0.00016 },
      '1930s': { hour: 11, weather: 'clear', fogDensity: 0.00013 },
      '1980s': { hour: 15, weather: 'cloudy', fogDensity: 0.00011 },
      '2020s': { hour: 10, weather: 'clear', fogDensity: 0.00009 },
    };
    const p = presets[era];
    this.hour = p.hour;
    this.fogBaseDensity = p.fogDensity;
    this.setWeather(p.weather);
  }

  private initLights() {
    // Sun light (directional)
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.position.set(1, 1, 1); // Will be updated in update()
    // 陰影：涵蓋港區核心（±2200m）的正交陰影相機，柔邊 PCF
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    this.sun.shadow.camera.left = -2200;
    this.sun.shadow.camera.right = 2200;
    this.sun.shadow.camera.top = 2200;
    this.sun.shadow.camera.bottom = -2200;
    this.sun.shadow.camera.near = 100;
    this.sun.shadow.camera.far = 9000;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 2.0;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // Moon light (directional, dim)
    this.moon = new THREE.DirectionalLight(0xbbbbbb, 0.3);
    this.moon.position.set(-1, 1, -1); // Will be updated in update()
    this.scene.add(this.moon);
    this.scene.add(this.moon.target);

    // Ambient light
    this.ambientLight = new THREE.AmbientLight(0x404040, 0.5);
    this.scene.add(this.ambientLight);

    // Hemisphere light for sky illumination
    this.hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
    this.scene.add(this.hemisphereLight);
  }

  private initSky() {
    // Sky dome：漸層著色器（頂部→地平線），隨攝影機移動避免出界
    const geometry = new THREE.SphereGeometry(9000, 32, 20);
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x87ceeb) },
        uBottomColor: { value: new THREE.Color(0xf5e6c8) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDirection;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDirection = normalize(wp.xyz - cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uBottomColor;
        varying vec3 vWorldDirection;
        void main() {
          float h = clamp(vWorldDirection.y, -0.08, 1.0);
          float t = pow(max(h, 0.0), 0.55);
          vec3 col = mix(uBottomColor, uTopColor, t);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      opacity: 0.8,
    });
    this.skyMesh = new THREE.Mesh(geometry, material);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -10;
    this.scene.add(this.skyMesh);
  }

  private initStars() {
    // Create star field (simple approach for now)
    const starGeometry = new THREE.BufferGeometry();
    const starCount = 5000;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);

    let index = 0;
    for (let i = 0; i < starCount; i++) {
      // Random positions within a large sphere
      const r = Math.random() * 4000 + 1000; // 1000-5000 distance from center
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);

      positions[index++] = r * Math.sin(phi) * Math.cos(theta);
      positions[index++] = r * Math.sin(phi) * Math.sin(theta);
      positions[index++] = r * Math.cos(phi);

      // Stars are white, but we'll adjust brightness based on time
      colors[index++] = 1.0;
      colors[index++] = 1.0;
      colors[index++] = 1.0;
    }

    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMaterial = new THREE.PointsMaterial({
      size: 0.05,
      vertexColors: true,
      transparent: true,
      opacity: 0.8
    });

    this.starPoints = new THREE.Points(starGeometry, starMaterial);
    this.scene.add(this.starPoints);
  }

  private initRain() {
    // Rain particles (3000 drops in a 1500m box)
    const rainGeometry = new THREE.BufferGeometry();
    const rainCount = 3000;
    const positions = new Float32Array(rainCount * 3);
    const velocities = new Float32Array(rainCount * 3);
    const sizes = new Float32Array(rainCount);

    for (let i = 0; i < rainCount; i++) {
      // Random positions within 1500m box around origin
      positions[i * 3 + 0] = (Math.random() - 0.5) * 1500;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 1500;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 1500;

      // Initial velocities (mostly downward)
      velocities[i * 3 + 0] = 0;
      velocities[i * 3 + 1] = -Math.random() * 15 + 5; // 5-20 m/s downward
      velocities[i * 3 + 2] = 0;

      // Random sizes
      sizes[i] = Math.random() * 0.5 + 0.2; // 0.2-0.7 meters
    }

    rainGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    rainGeometry.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));
    rainGeometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const rainMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x87ceeb) },
        uIntensity: { value: 0.5 }
      },
      vertexShader: `
        attribute float size;
        attribute vec3 velocity;
        uniform float uTime;
        uniform float uIntensity;
        varying vec3 vColor;
        void main() {
          vColor = vec3(0.8, 0.9, 1.0);
          vec3 pos = position + velocity * uTime;
          gl_PointSize = size * (1.0 + uIntensity);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform float uIntensity;
        uniform vec3 uColor;
        varying vec3 vColor;
        void main() {
          float dist = length(gl_PointCoord - vec2(0.5));
          if (dist > 0.5) discard;
          gl_FragColor = vec4(vColor * uIntensity * (1.0 - dist) * uColor, 1.0);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending
    });

    this.rainParticles = new THREE.Points(rainGeometry, rainMaterial);
    this.rainParticles.visible = false; // Initially hidden
    this.scene.add(this.rainParticles);
  }

  private initFog() {
    this.fog = new THREE.FogExp2(0x87ceeb, 0.0002);
    this.scene.fog = this.fog;
  }

  public setHour(hour: number) {
    this.hour = hour;
    this.isLocked = false;
  }

  public lockTime(lock: boolean) {
    this.isLocked = lock;
  }

  public isTimeLocked(): boolean {
    return this.isLocked;
  }

  public setWeather(kind: WeatherKind) {
    this.weatherKind = kind;

    // Adjust rain intensity based on weather
    switch (kind) {
      case 'clear':
        this.rainIntensity = 0;
        break;
      case 'cloudy':
        this.rainIntensity = 0.3;
        break;
      case 'rain':
        this.rainIntensity = 0.8;
        break;
    }

    // Adjust sky gradient based on weather
    this.skyGradientFactor = kind === 'clear' ? 0 : kind === 'cloudy' ? 0.5 : 1;
  }

  public getWeather(): WeatherKind {
    return this.weatherKind;
  }

  public getHour(): number {
    return this.hour;
  }

  /** 鎖定時刻（null = 自動流動，依年代預設節奏推進） */
  public setPresetHour(hour: number | null): void {
    this.presetHour = hour;
    if (hour !== null) this.hour = hour;
  }

  public sunDirection(): THREE.Vector3 {
    const rad = (this.hour / 24) * Math.PI * 2;
    const x = Math.cos(rad);
    const y = Math.sin(rad / 2); // Elevation is half the azimuth for natural look
    const z = Math.sin(rad);
    return new THREE.Vector3(x, y, z).normalize();
  }

  public update(dt: number, cameraPos?: THREE.Vector3) {
    // 時間推進（鎖定時停留在設定時刻，但畫面仍需逐幀刷新）
    if (!this.isLocked && dt > 0) {
      this.hour += dt * 24 / 180;
    }
    if (this.presetHour !== null) this.hour = this.presetHour;

    // Keep hour within 0-24 range
    if (this.hour >= 24) this.hour -= 24;

    // Update sun position
    const dir = this.sunDirection();
    this.sun.position.set(dir.x * 3000, dir.y * 3000, dir.z * 3000);
    this.sun.target.position.set(0, 0, 0);

    // Update moon position (opposite of sun)
    const moonDir = new THREE.Vector3(-dir.x, -dir.y, -dir.z).normalize();
    this.moon.position.set(moonDir.x * 3000, moonDir.y * 3000, moonDir.z * 3000);
    this.moon.target.position.set(0, 0, 0);

    // 天空穹隨攝影機移動，避免遠距離相機離開穹體
    if (cameraPos) this.skyMesh.position.copy(cameraPos);

    // 日夜因子（依太陽仰角）：dayF 0=夜 / 1=日，duskF 黃昏暖調強度
    const elev = dir.y;
    const dayF = THREE.MathUtils.clamp(elev * 2.6 + 0.22, 0, 1);
    const duskF = THREE.MathUtils.clamp(1 - Math.abs(elev) * 3.2, 0, 1) * (elev > -0.28 ? 1 : 0);
    const nightFactor = 1 - dayF;

    const top = this.getSkyTopColor();
    const bottom = this.getSkyBottomColor();
    // 黃昏暖地平線（晨昏泛橙）
    bottom.lerp(new THREE.Color(0xf0a35e), duskF * 0.55 * (1 - this.skyGradientFactor * 0.5));
    top.lerp(new THREE.Color(0x5a6f9e), duskF * 0.25);
    // 夜間壓暗
    top.lerp(new THREE.Color(0x0a1424), nightFactor * 0.92);
    bottom.lerp(new THREE.Color(0x1a2739), nightFactor * 0.85);
    // 天氣灰調
    if (this.skyGradientFactor > 0) {
      top.lerp(new THREE.Color(0x6b7a86), this.skyGradientFactor * 0.35);
      bottom.lerp(new THREE.Color(0x9aa5a3), this.skyGradientFactor * 0.3);
    }
    const skyMat = this.skyMesh.material as THREE.ShaderMaterial;
    (skyMat.uniforms.uTopColor.value as THREE.Color).copy(top);
    (skyMat.uniforms.uBottomColor.value as THREE.Color).copy(bottom);

    // 光照強度隨時刻與天氣調節
    const weatherDim = this.weatherKind === 'rain' ? 0.45 : this.weatherKind === 'cloudy' ? 0.72 : 1;
    this.sun.intensity = 1.25 * THREE.MathUtils.clamp(elev * 2.4 + 0.15, 0, 1) * weatherDim;
    this.sun.color.copy(new THREE.Color(0xffffff)).lerp(new THREE.Color(0xffb36b), duskF * 0.6);
    this.moon.intensity = 0.32 * nightFactor;
    this.ambientLight.intensity = 0.16 + dayF * 0.28;
    this.hemisphereLight.intensity = 0.22 + dayF * 0.42;
    this.hemisphereLight.color.copy(top);
    this.hemisphereLight.groundColor.copy(bottom).multiplyScalar(0.55);

    // Fog：色澤貼合地平線、密度隨年代基底與夜間微增
    if (this.fog) {
      this.fog.density = this.getFogDensity() * (1 + nightFactor * 0.25);
      this.fog.color.copy(bottom).lerp(top, 0.35);
    }

    // Update rain intensity
    this.rainTime += dt;
    this.rainParticles.visible = this.weatherKind === 'rain';
    const rainMat = this.rainParticles.material as THREE.ShaderMaterial;
    if (rainMat.uniforms.uIntensity) {
      rainMat.uniforms.uIntensity.value = this.rainIntensity * (0.5 + nightFactor * 0.5);
    }
    if (rainMat.uniforms.uTime) {
      rainMat.uniforms.uTime.value = this.rainTime;
    }

    // Update star visibility (visible at night)
    this.starPoints.visible = nightFactor > 0.1;

    // Update water ripple intensity (based on time and weather)
    const waterRipple = Math.sin(this.hour * Math.PI / 12) * (0.5 + this.rainIntensity * 0.5);
    const water = this.scene.getObjectByName('water');
    if (water instanceof THREE.Mesh && water.material instanceof THREE.ShaderMaterial) {
      if (water.material.uniforms.uTime) water.material.uniforms.uTime.value += dt * 0.5;
      if (water.material.uniforms.uRippleIntensity) {
        water.material.uniforms.uRippleIntensity.value = waterRipple;
      }
    }
  }

  private getSkyTopColor(): THREE.Color {
    const topColors: { [key: string]: THREE.Color } = {
      'clear': new THREE.Color(0x87ceeb),
      'cloudy': new THREE.Color(0x778899),
      'rain': new THREE.Color(0x556677)
    };
    return topColors[this.weatherKind] || new THREE.Color(0x87ceeb);
  }

  private getSkyBottomColor(): THREE.Color {
    const bottomColors: { [key: string]: THREE.Color } = {
      'clear': new THREE.Color(0xf5e6c8),
      'cloudy': new THREE.Color(0xe0d0b0),
      'rain': new THREE.Color(0xc0b090)
    };
    return bottomColors[this.weatherKind] || new THREE.Color(0xf5e6c8);
  }

  private getFogDensity(): number {
    const baseDensity = this.fogBaseDensity;
    const dayNightFactor = Math.abs(Math.sin(this.hour * Math.PI / 12));
    return baseDensity * (0.8 + dayNightFactor * 0.3);
  }

  /** 雨強 0~1（供水面漣漪串接） */
  public getRainIntensity(): number {
    return this.rainIntensity;
  }

  /** 目前霧色（供水面霧化對齊地平線）；回傳內部物件，勿修改 */
  public getFogColor(): THREE.Color {
    return this.fog.color;
  }

  /** 目前霧密度（FogExp2 與水面共用） */
  public fogDensity(): number {
    return this.fog.density;
  }

  /** 目前天空頂部色（供水面反射參考）；回傳新色 */
  public getSkyTop(): THREE.Color {
    const u = (this.skyMesh.material as THREE.ShaderMaterial).uniforms.uTopColor;
    return (u.value as THREE.Color).clone();
  }

  /** 設定陰影貼圖尺寸（0=關閉陰影），供畫質分級即時套用 */
  public setShadowMapSize(size: number): void {
    const s = Math.max(0, Math.floor(size));
    this.shadowMapSize = s;
    this.sun.castShadow = s > 0;
    if (s > 0 && this.sun.shadow.mapSize.x !== s) {
      this.sun.shadow.mapSize.set(s, s);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
  }

  public getShadowMapSize(): number {
    return this.shadowMapSize;
  }

  public setCompareCrossfade(leftRatio: number) {
    void leftRatio;
    // Split rendering contrast is handled by SceneManager; per-scene
    // lighting stays independent, so there is nothing to blend here.
  }

  public setRainIntensity(v: number = 1) {
    this.rainIntensity = THREE.MathUtils.clamp(v, 0, 1);
    if (this.rainIntensity > 0.05) this.setWeather('rain');
  }

  public dispose() {
    // Clean up resources
    if (this.sun) this.scene.remove(this.sun);
    if (this.moon) this.scene.remove(this.moon);
    if (this.ambientLight) this.scene.remove(this.ambientLight);
    if (this.hemisphereLight) this.scene.remove(this.hemisphereLight);
    if (this.skyMesh) this.scene.remove(this.skyMesh);
    if (this.starPoints) this.scene.remove(this.starPoints);
    if (this.rainParticles) this.scene.remove(this.rainParticles);
    if (this.fog) this.scene.fog = null;
  }
}
