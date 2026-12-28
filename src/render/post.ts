/** Everything after the 3D passes: volume upsample, bloom, automatic exposure and the film finish. */
import * as THREE from 'three';
import { AGX_GLSL, FULLSCREEN_VERT } from './glsl';

/** HDR colour in 4 bytes instead of 8: half the memory traffic. No alpha. */
export const PACKED = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } as const;
const HDR = { type: THREE.HalfFloatType, depthBuffer: false } as const;
const LEVELS = 7;
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, blend = false) =>
  new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...(blend ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : {}) });

export class Post {
  private quad: THREE.Mesh;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mips: THREE.WebGLRenderTarget[] = [];
  private exposure = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...HDR, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  private flip = 0;
  readonly linearDepth = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D uDepth; uniform vec2 uNearFar;
    void main() {
      vec2 s = vec2(textureSize(uDepth, 0));
      ivec2 p = clamp(ivec2(floor(vUv * s + 0.25)), ivec2(0), ivec2(s) - 1);
      float d = texelFetch(uDepth, p, 0).r;
      gl_FragColor = vec4(uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)), 0.0, 0.0, 1.0);
    }`, { uDepth: { value: null }, uNearFar: { value: new THREE.Vector2() } });
  readonly upsample = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D uScene, uVolume, uDepth, uHalfDepth; uniform vec2 uVolumeSize; uniform vec2 uNearFar; uniform vec3 uFogColor; uniform float uTime, uFog, uContactGain, uClear; uniform vec4 uFogTop; uniform sampler2D uContact;
    float lin(float d) { return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); }
    void main() {
      // Bilateral: skip full-res depth read on flat regions where all 4 half-res depths agree.
      vec2 st = vUv * uVolumeSize - 0.5, b = floor(st), f = st - b;
      ivec2 vmax = ivec2(uVolumeSize) - 1, b0 = clamp(ivec2(b), ivec2(0), vmax), b1 = min(b0 + 1, vmax);
      float z00 = texelFetch(uHalfDepth, b0, 0).r;
      float z10 = texelFetch(uHalfDepth, ivec2(b1.x, b0.y), 0).r;
      float z01 = texelFetch(uHalfDepth, ivec2(b0.x, b1.y), 0).r;
      float z11 = texelFetch(uHalfDepth, b1, 0).r;
      float zMin = min(min(z00, z10), min(z01, z11)), zMax = max(max(z00, z10), max(z01, z11));
      float z;
      mediump vec4 v;
      if (zMax - zMin < 0.04 * zMin) {
        z = mix(mix(z00, z10, f.x), mix(z01, z11, f.x), f.y);
        v = texture2D(uVolume, vUv);
      } else {
        z = lin(texture2D(uDepth, vUv).r);
        float invZ = 1.0 / z;
        float w00 = (1.0 - f.x) * (1.0 - f.y) / (0.02 + abs(z00 - z) * invZ) + 1e-5;
        float w10 = f.x * (1.0 - f.y) / (0.02 + abs(z10 - z) * invZ) + 1e-5;
        float w01 = (1.0 - f.x) * f.y / (0.02 + abs(z01 - z) * invZ) + 1e-5;
        float w11 = f.x * f.y / (0.02 + abs(z11 - z) * invZ) + 1e-5;
        v = (texelFetch(uVolume, b0, 0) * w00 + texelFetch(uVolume, ivec2(b1.x, b0.y), 0) * w10 + texelFetch(uVolume, ivec2(b0.x, b1.y), 0) * w01 + texelFetch(uVolume, b1, 0) * w11) / (w00 + w10 + w01 + w11);
      }
      // Where many beams cross, light rolls off like film instead of clipping to a white sheet.
      mediump float peak = max(v.r, max(v.g, v.b)), over = max(peak - 0.5, 0.0); v.rgb *= (min(peak, 0.5) + over / (1.0 + over * 0.42)) / max(peak, 1e-4);
      // Smoke that hangs under a height: only the part of the way below it counts. uFogTop: eye, slope of the view in the middle and per half screen, height.
      highp float rise = uFogTop.y + (vUv.y * 2.0 - 1.0) * uFogTop.z, deep = rise > 1e-4 ? min(z, max(uFogTop.w - uFogTop.x, 0.0) / rise) : z;
      mediump float fog = 1.0 - exp(-deep * uFog); if (uClear > 0.5 && z > uNearFar.y * 0.9) fog = 0.0;
      mediump vec3 base = texture2D(uScene, vUv).rgb;
      // Lamps and screens shine through; only surfaces get darker in the corners.
      if (uContactGain > 0.0) base *= mix(1.0, texture2D(uContact, vUv).r, uContactGain * (1.0 - smoothstep(0.6, 2.2, max(base.r, max(base.g, base.b)))));
      gl_FragColor = vec4(base * (1.0 - v.a) * (1.0 - fog * 0.8) + v.rgb + uFogColor * fog, 1.0);
    }`, { uContact: { value: null }, uContactGain: { value: 0 }, uVolume: { value: null }, uDepth: { value: null }, uHalfDepth: { value: null }, uScene: { value: null }, uVolumeSize: { value: new THREE.Vector2() }, uNearFar: { value: new THREE.Vector2() }, uFogColor: { value: new THREE.Vector3() }, uTime: { value: 0 }, uFog: { value: 0.006 }, uFogTop: { value: new THREE.Vector4(0, 0, 0, 1e5) }, uClear: { value: 0 } });
  private down = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uFirst;
    mediump vec3 s(vec2 o) { mediump vec3 c = min(texture2D(uSrc, vUv + o * uTexel).rgb, vec3(60.0)); return uFirst > 0.5 ? c / (1.0 + max(c.r, max(c.g, c.b)) * 0.12) : c; }
    void main() {
      mediump vec3 a;
      if (uFirst > 0.5) {
        a = s(vec2(0.0)) * 0.125 + (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.125;
        a += (s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0)) + s(vec2(0.0, 2.0))) * 0.0625 + (s(vec2(-2.0, -2.0)) + s(vec2(2.0, -2.0)) + s(vec2(-2.0, 2.0)) + s(vec2(2.0, 2.0))) * 0.03125;
      } else {
        a = s(vec2(0.0)) * 0.25 + (s(vec2(-1.414, -1.414)) + s(vec2(1.414, -1.414)) + s(vec2(-1.414, 1.414)) + s(vec2(1.414, 1.414))) * 0.1875;
      }
      gl_FragColor = vec4(max(a, 0.0), 1.0);
    }`, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
  private up = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uGain;
    vec3 s(float x, float y) { return texture2D(uSrc, vUv + vec2(x, y) * uTexel).rgb; }
    void main() { gl_FragColor = vec4((s(-0.5, -0.5) + s(0.5, -0.5) + s(-0.5, 0.5) + s(0.5, 0.5)) * (0.25 * uGain), 0.0); }`,
    { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uGain: { value: 1 } }, true);
  private meter = pass(/* glsl */ `
    uniform sampler2D uSrc, uPrev; uniform float uDt, uReset;
    void main() {
      float l = 0.0, m = 0.0; for (int y = 0; y < 6; y++) for (int x = 0; x < 6; x++) { float v = dot(texture2D(uSrc, (vec2(x, y) + 0.5) / 6.0).rgb, vec3(0.2126, 0.7152, 0.0722)); l += log2(v + 0.004); m = max(m, v); }
      float want = clamp(0.2 / (exp2(l / 36.0) + 0.05 + 0.03 * m), 0.42, 1.7), was = texture2D(uPrev, vec2(0.5)).r;
      // Like a camera operator: closes fast when it gets bright, opens slowly in the dark.
      float k = 1.0 - exp(-uDt * (want < was ? 9.0 : 1.6)); gl_FragColor = vec4(uReset > 0.5 ? want : mix(was, want, k));
    }`, { uSrc: { value: null }, uPrev: { value: null }, uDt: { value: 0.016 }, uReset: { value: 1 } });
  readonly final = pass(/* glsl */ `
    ${AGX_GLSL}
    varying vec2 vUv; uniform float uFlip;
    uniform sampler2D uScene, uBloom, uWide, uExposure; uniform vec2 uSize; uniform float uTime, uSelect, uDay; uniform vec3 uGrade;
    float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main() {
      vec2 at = vec2(uFlip > 0.5 ? 1.0 - vUv.x : vUv.x, vUv.y), c = at - 0.5; float r2 = dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75));
      // A trace of lateral colour fringing towards the corners.
      vec2 ca = c * r2 * 0.0045;
      vec3 col = r2 > 0.04 ? vec3(texture2D(uScene, at + ca).r, texture2D(uScene, at).g, texture2D(uScene, at - ca).b) : texture2D(uScene, at).rgb;
      col = min(col, vec3(80.0)) + (texture2D(uBloom, at).rgb * 0.055 + texture2D(uWide, at).rgb * 0.05) * uGrade.x;
      col *= texture2D(uExposure, vec2(0.5)).r * (1.0 - (0.9 - 0.6 * uDay) * r2) * (1.0 + 0.8 * uDay); // Daylight is allowed to be bright.
      col = agx(col); col = mix(col, col * col * (3.0 - 2.0 * col), 0.55 * uDay); { float g = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(col, col * col * (3.0 - 2.0 * col), uGrade.y); col = max(g + (col - g) * (1.0 + 0.22 * uDay) * mix(1.0, uGrade.z, min(uDay * 1.7, 1.0)), 0.0); }
      float l = dot(col, vec3(0.333)), g = h(gl_FragCoord.xy + fract(uTime * 7.13) * 511.0) - 0.5;
      gl_FragColor = vec4(col + g * (0.028 * (1.0 - l) + 0.008), 1.0);
    }`, { uScene: { value: null }, uBloom: { value: null }, uWide: { value: null }, uExposure: { value: null }, uSize: { value: new THREE.Vector2() }, uTime: { value: 0 }, uSelect: { value: 0 }, uDay: { value: 0 }, uFlip: { value: 0 }, uGrade: { value: new THREE.Vector3(1, 0, 1) } });

  constructor(private r: THREE.WebGLRenderer) {
    // Single fullscreen triangle: avoids diagonal quad overdraw and skips per-pass matrix updates.
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g);
    this.quad.frustumCulled = false;
    this.quad.matrixAutoUpdate = false;
    this.cam.matrixAutoUpdate = false;
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(this.quad);
  }
  resize(w: number, h: number) {
    this.mips.forEach((m) => m.dispose());
    this.mips = Array.from({ length: LEVELS }, (_, i) => new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), { ...PACKED, depthBuffer: false }));
    this.final.uniforms.uSize.value.set(w, h);
    this.meter.uniforms.uReset.value = 1;
  }
  draw(material: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }
  resetExposure() { this.meter.uniforms.uReset.value = 1; }

  finish(scene: THREE.WebGLRenderTarget, dt: number, output: THREE.WebGLRenderTarget | null = null) {
    const d = this.down.uniforms, u = this.up.uniforms;
    let src = scene;
    this.mips.forEach((m, i) => { d.uSrc.value = src.texture; d.uTexel.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i === 0 ? 1 : 0; this.draw(this.down, m); src = m; });
    const e = this.meter.uniforms;
    e.uSrc.value = this.mips[LEVELS - 1].texture; e.uPrev.value = this.exposure[this.flip].texture; e.uDt.value = dt;
    this.flip ^= 1;
    this.draw(this.meter, this.exposure[this.flip]);
    e.uReset.value = 0;
    for (let i = LEVELS - 1; i > 0; i--) { const s = this.mips[i]; u.uSrc.value = s.texture; u.uTexel.value.set(1 / s.width, 1 / s.height); u.uGain.value = 0.85; this.draw(this.up, this.mips[i - 1]); }
    const f = this.final.uniforms;
    f.uScene.value = scene.texture; f.uBloom.value = this.mips[0].texture; f.uWide.value = this.mips[3].texture; f.uExposure.value = this.exposure[this.flip].texture;
    this.draw(this.final, output);
  }
}
