/** Lens flares and lasers: thin, very bright things drawn at full resolution on top of the scene. */
import * as THREE from 'three';
import type { Uniforms } from './lit';

const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
const QUAD = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);

export class Instances {
  readonly geometry = new THREE.InstancedBufferGeometry();
  readonly arrays: Record<string, Float32Array> = {};
  readonly mesh: THREE.Mesh;
  count = 0;
  constructor(readonly capacity: number, attrs: Record<string, number>, material: THREE.Material, shape: Float32Array = QUAD, index: number[] = [0, 1, 2, 0, 2, 3]) {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(shape, 3));
    this.geometry.setIndex(index);
    for (const [k, size] of Object.entries(attrs)) {
      this.arrays[k] = new Float32Array(capacity * size);
      this.geometry.setAttribute(k, new THREE.InstancedBufferAttribute(this.arrays[k], size).setUsage(THREE.DynamicDrawUsage));
    }
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
  }
  /** Uploads only the instances in use. */
  commit() {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count === 0) return;
    for (const k of Object.keys(this.arrays)) {
      const a = this.geometry.getAttribute(k) as THREE.InstancedBufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

export function createFlares(shared: Uniforms, capacity = 420) {
  return new Instances(capacity, { iPos: 4, iDir: 4, iColor: 3 }, new THREE.ShaderMaterial({
    uniforms: shared, ...ADD,
    vertexShader: /* glsl */ `
      attribute vec4 iPos, iDir; attribute vec3 iColor; varying vec2 vP; varying vec3 vC, vAt; varying float vHot; uniform float uClipY;
      void main() {
        vec3 to = cameraPosition - iPos.xyz; float dist = length(to); to /= dist;
        // iDir.w: how wide the source throws light. A beam only blinds you when it points at you.
        float f = max(dot(iDir.xyz, to), 0.0), blaze = pow(f, iDir.w);
        bool soft = iDir.w < 0.0; // Not a lens: a ball of lit smoke.
        vHot = soft ? iDir.w : 0.1 + 0.9 * blaze;
        if (iPos.y < uClipY || max(iColor.r, max(iColor.g, iColor.b)) < 0.002) { gl_Position = vec4(2.0); return; }
        float size = soft ? iPos.w : iPos.w * (0.55 + 1.7 * blaze) + dist * 0.0022;
        vec3 right = normalize(cross(vec3(0, 1, 0), to)), up = cross(to, right);
        vP = position.xy; vC = iColor; vAt = iPos.xyz + (right * position.x + up * position.y) * size;
        gl_Position = projectionMatrix * viewMatrix * vec4(iPos.xyz + to * 0.22 + (right * position.x + up * position.y) * size, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D; uniform sampler3D uNoise; uniform float uTime; varying vec2 vP; varying vec3 vC, vAt; varying float vHot;
      void main() {
        float r2 = dot(vP, vP); if (r2 > 1.0) discard;
        if (vHot < 0.0) { float e = 1.0 - r2, n = texture(uNoise, vec3(abs(vAt.x), vAt.yz) * 0.045 + vec3(uTime * 0.012, -uTime * 0.006, 0.0)).r; gl_FragColor = vec4(vC * exp(-sqrt(r2) * 5.5) * e * e * (0.35 + 1.5 * smoothstep(0.3, 0.72, n)) * smoothstep(0.0, 3.5, -vHot - vAt.y), 0.0); return; }
        float edge = 1.0 - r2, core = exp(-r2 * 70.0) * 9.0, halo = exp(-r2 * 9.0) * 0.5;
        float a = atan(vP.y, vP.x), rays = pow(abs(cos(a * 3.0 + 0.5)), 60.0) * exp(-sqrt(r2) * 5.0) * 1.1;
        gl_FragColor = vec4(mix(vC, vec3(max(vC.r, max(vC.g, vC.b))), exp(-r2 * 50.0) * 0.7) * (core + (halo + rays) * vHot) * vHot * edge, 0.0);
      }`,
  }));
}

/** Laser beams: camera-facing ribbons that never get thinner than a pixel. */
export function createLasers(shared: Uniforms, capacity = 600) {
  return new Instances(capacity, { iFrom: 3, iTo: 3, iColor: 3 }, new THREE.ShaderMaterial({
    uniforms: shared, ...ADD, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 iFrom, iTo, iColor; varying float vX, vD; varying vec3 vC, vW; uniform float uPixel; uniform vec4 uThread;
      void main() {
        vec3 d = iTo - iFrom; float len = length(d); d /= len;
        vec3 p = iFrom + d * len * (position.y * 0.5 + 0.5), to = cameraPosition - p; float dist = length(to);
        float w = max(0.022, dist * uPixel * 1.6) * uThread.x, halo = 1.0 + 5.0 * step(0.001, uThread.w);
        p += normalize(cross(d, to)) * position.x * w * halo;
        vX = position.x * halo; vD = len * (position.y * 0.5 + 0.5); vW = p; vC = iColor * (0.022 / w * 0.6 + 0.4) * (1.0 + 1.6 * pow(max(dot(d, to / dist), 0.0), 6.0));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D; uniform sampler3D uNoise; uniform float uTime, uClipY; uniform vec4 uThread; varying float vX, vD; varying vec3 vC, vW;
      void main() {
        if (vW.y < uClipY) discard;
        float n = texture(uNoise, vW * 0.05 + vec3(uTime * 0.02, 0.0, 0.0)).r, k = exp(-vX * vX * 5.0) + uThread.w * exp(-vX * vX * 0.16) * (1.0 - vX * vX / 36.0);
        vec3 c = mix(vC, vec3(max(vC.r, max(vC.g, vC.b))), k * k * uThread.z);
        gl_FragColor = vec4(c * k * (0.35 + 1.5 * smoothstep(0.3, 0.7, n)) * exp(-vD * uThread.y), 0.0);
      }`,
  }));
}
/** The sheet of lit smoke between two neighbouring laser beams. Soft, so it lives in the half-resolution volume buffer. */
export function createVeils(shared: Uniforms, capacity = 600) {
  return new Instances(capacity, { iFrom: 3, iA: 3, iB: 3, iColor: 3 }, new THREE.ShaderMaterial({
    uniforms: shared, ...ADD, depthTest: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 iFrom, iA, iB, iColor; varying vec3 vC, vW; varying float vD;
      void main() { vW = iFrom + iA * position.x + iB * position.y; vD = (position.x + position.y) * length(iA); vC = iColor; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D; uniform sampler3D uNoise; uniform sampler2D uHalfDepth; uniform vec3 uCamForward; uniform float uTime, uClipY, uUseDepth; varying vec3 vC, vW; varying float vD;
      void main() {
        if (vW.y < uClipY) discard;
        if (uUseDepth > 0.5) {
          float z = texelFetch(uHalfDepth, ivec2(gl_FragCoord.xy), 0).r;
          vec3 to = vW - cameraPosition;
          if (z / max(dot(normalize(to), uCamForward), 1e-4) < length(to)) discard;
        }
        vec3 w = vec3(uTime * 0.05, -uTime * 0.02, uTime * 0.03);
        float big = texture(uNoise, vW * 0.035 + w * 0.4).r, fine = texture(uNoise, vW * 0.13 + w + big * 0.3).g;
        float smoke = smoothstep(0.35, 0.8, big * 0.6 + fine * 0.5);
        gl_FragColor = vec4(vC * (0.05 + 1.1 * smoke * smoke) * smoothstep(0.0, 1.0, vD) * exp(-vD * 0.045), 0.0);
      }`,
  }), new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), [0, 1, 2]);
}
