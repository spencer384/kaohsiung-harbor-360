/**
 * 自訂 GLSL 海面：動態波紋法線、隨太陽角度高光、岸邊淺水漸層近似
 */

import * as THREE from 'three'

export interface WaterOptions {
  size?: number
  color?: number
  opacity?: number
}

export class WaterShader {
  public readonly mesh: THREE.Mesh
  public readonly material: THREE.ShaderMaterial
  private startTime = performance.now()

  constructor(options: WaterOptions = {}) {
    const size = options.size ?? 9000
    const geometry = new THREE.PlaneGeometry(size, size, 64, 64)
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(options.color ?? 0x2a7a9b) },
        uOpacity: { value: options.opacity ?? 0.82 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3) },
        uRain: { value: 0 },
        uFogColor: { value: new THREE.Color(0xd9eef9) },
        uFogDensity: { value: 0.00009 },
        uSkyColor: { value: new THREE.Color(0x87ceeb) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uRain;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;

        float waveH(vec2 p, float t) {
          float h = 0.0;
          h += sin(p.x * 0.05 + t * 1.2) * 0.35;
          h += sin(p.y * 0.07 - t * 0.9) * 0.28;
          h += sin((p.x + p.y) * 0.12 + t * 1.7) * 0.12;
          // 雨天漣漪增強
          h += sin(p.x * 0.9 + t * 6.0) * sin(p.y * 0.9 - t * 5.0) * 0.06 * uRain;
          return h;
        }

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec2 p = wp.xz;
          float t = uTime;
          float h = waveH(p, t);
          float e = 2.0;
          float hx = waveH(p + vec2(e, 0.0), t);
          float hz = waveH(p + vec2(0.0, e), t);
          wp.y += h * 0.6;
          vNormalW = normalize(vec3(-(hx - h) / e, 1.0, -(hz - h) / e));
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uSkyColor;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;

        void main() {
          vec3 N = normalize(vNormalW);
          // 近距離細節法線擾動（閃光感）
          float d1 = sin(vWorldPos.x * 0.55 + uTime * 2.1) * cos(vWorldPos.z * 0.45 - uTime * 1.7);
          float d2 = sin(vWorldPos.x * 0.13 - uTime * 0.8 + vWorldPos.z * 0.21);
          N.xz += vec2(d1 * 0.05, d2 * 0.06);
          N = normalize(N);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          float diff = max(dot(N, L), 0.0) * 0.35;
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 180.0) * 1.4;
          // 天空反射近似（隨菲涅爾混合，色澤跟隨該年代天空）
          vec3 sky = uSkyColor;
          vec3 col = mix(uColor, sky, fresnel * 0.55);
          col += diff * 0.25;
          col += spec * vec3(1.0, 0.95, 0.85);
          // Exp2 霧化：與場景霧色/密度對齊，消除地平線硬接縫
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, uOpacity);
        }
      `,
    })
    this.mesh = new THREE.Mesh(geometry, this.material)
    this.mesh.rotation.x = -Math.PI / 2
    this.mesh.position.y = 1.5
    this.mesh.name = 'HarborWater'
    this.mesh.receiveShadow = true
  }

  /** 每幀更新：時間、太陽方向與雨天漣漪強度（0~1） */
  public update(sunDir?: THREE.Vector3, rainIntensity = 0): void {
    const u = this.material.uniforms
    u.uTime.value = (performance.now() - this.startTime) / 1000
    u.uRain.value = rainIntensity
    if (sunDir) (u.uSunDir.value as THREE.Vector3).copy(sunDir)
  }

  /** 與 TimeWeatherSystem 霧色/密度對齊（消地平線接縫） */
  public setFog(color: THREE.Color, density: number): void {
    const u = this.material.uniforms
    ;(u.uFogColor.value as THREE.Color).copy(color)
    u.uFogDensity.value = density
  }

  /** 設定天空反射色（菲涅爾混合目標色） */
  public setSkyColor(color: THREE.Color): void {
    ;(this.material.uniforms.uSkyColor.value as THREE.Color).copy(color)
  }

  public setColor(hex: number): void {
    ;(this.material.uniforms.uColor.value as THREE.Color).setHex(hex)
  }

  public dispose(): void {
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}

/** 便利工廠：回傳海面 Mesh（供 EraSceneBuilder / main 使用） */
export function createWaterMesh(options: WaterOptions = {}): { mesh: THREE.Mesh; water: WaterShader } {
  const water = new WaterShader(options)
  return { mesh: water.mesh, water }
}
