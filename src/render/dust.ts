/** Dust the crowd kicks up, and the sun coming through it: marched at a fifth of the screen, only while the sun is out. */
import * as THREE from 'three';
import type { Venue } from '../stages';
import { FULLSCREEN_VERT } from './glsl';
import type { Uniforms } from './lit';

export class Dust {
  private low = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  private clean = this.low.clone();
  private own = { uBox: { value: new THREE.Vector4() }, uAmount: { value: 0 }, uEye: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uLowSize: { value: new THREE.Vector2() } };
  private march: THREE.ShaderMaterial;
  private soften: THREE.ShaderMaterial;
  private lay: THREE.ShaderMaterial;
  constructor(shared: Uniforms) {
    this.march = new THREE.ShaderMaterial({ uniforms: { ...shared, ...this.own }, vertexShader: FULLSCREEN_VERT, depthTest: false, depthWrite: false, fragmentShader: /* glsl */ `
      precision highp sampler3D; precision highp sampler2DShadow;
      varying vec2 vUv; uniform sampler2D uHalfDepth; uniform sampler3D uNoise; uniform sampler2DShadow uSunEdge; uniform mat4 uSunMatrix;
      uniform vec3 uEye, uCamForward, uRight, uUp, uSunDir, uSunCol, uSkyLight; uniform vec4 uBox; uniform float uAmount, uTime;
      const float TOP = 24.0; const int STEPS = 9;
      void main() {
        vec2 q = vUv * 2.0 - 1.0; vec3 d = uCamForward + uRight * q.x + uUp * q.y; float len = length(d); d /= len;
        float far = min(textureLod(uHalfDepth, vUv, 0.0).r * len, 95.0), near = 0.4;
        gl_FragColor = vec4(0.0);
        // Only the air close to the ground carries dust.
        float a = -uEye.y / d.y, b = (TOP - uEye.y) / d.y; if (abs(d.y) > 1e-4) { near = max(near, min(a, b)); far = min(far, max(a, b)); } else if (uEye.y > TOP) return;
        if (far <= near) return;
        float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), mu = dot(d, uSunDir);
        // Dust throws light forward: it glows towards the sun and almost vanishes with the sun behind you.
        float g = 0.68, p = 1.0 + g * g - 2.0 * g * mu, phase = 0.05 + 0.12 * (1.0 - g * g) / (p * sqrt(p));
        vec3 sum = vec3(0.0); float clear = 1.0, was = near;
        for (int i = 0; i < STEPS; i++) {
          // Short steps close by, long ones far away.
          float k = (float(i) + 1.0) / float(STEPS), next = near + (far - near) * k * k, t = mix(was, next, spin), dt = next - was; was = next;
          vec3 P = uEye + d * t;
          vec2 e = max(uBox.xy - P.xz, P.xz - uBox.zw); float open = exp(-max(max(e.x, e.y), 0.0) * 0.12);
          vec3 w = P * vec3(0.045, 0.06, 0.045) + vec3(uTime * 0.012, -uTime * 0.018, uTime * 0.007);
          vec2 two = texture(uNoise, w * 1.6).rg; float cloud = two.r * 0.7 + two.g * 0.3;
          float dens = uAmount * open * (0.35 * smoothstep(TOP, 9.0, P.y) * (0.5 + cloud) + 3.2 * exp(-P.y * 0.36) * smoothstep(0.42, 0.66, cloud));
          if (dens < 1e-5) continue;
          vec3 c = (uSunMatrix * vec4(P, 1.0)).xyz * 0.5 + 0.5; float sun = max(abs(c.x - 0.5), abs(c.y - 0.5)) > 0.496 ? 1.0 : textureLod(uSunEdge, vec3(c.xy, c.z - 0.0007), 0.0);
          float keep = exp(-dens * dt);
          sum += clear * (1.0 - keep) * vec3(1.0, 0.86, 0.7) * (uSunCol * phase * sun * 1.6 + uSkyLight * 0.08); clear *= keep;
        }
        // It lights up more than it hides, so the stage stays readable.
        gl_FragColor = vec4(sum, 0.55 * (1.0 - clear));
      }` });
    const soft = /* glsl */ `
      varying vec2 vUv; uniform sampler2D uLow, uHalfDepth; uniform vec2 uLowSize;
      void main() {
        // Taps count only when they are about as far away as this point: no glow around the edges.
        float z = textureLod(uHalfDepth, vUv, 0.0).r, sum = 0.4; vec4 s = texture2D(uLow, vUv) * sum;
        for (int i = 0; i < TAPS; i++) { float a = float(i) * 6.2832 / float(TAPS) + 0.5; vec2 at = vUv + vec2(cos(a), sin(a)) * (TAPS > 4 && i % 2 == 0 ? 2.1 : 1.0) / uLowSize; float w = 1.0 / (1.0 + 14.0 * abs(textureLod(uHalfDepth, at, 0.0).r - z) / z); w *= w; s += texture2D(uLow, at) * w; sum += w; }
        gl_FragColor = s / sum;
      }`;
    // The grain of the march is washed out while the picture is still small; then it is laid over the volume.
    this.soften = new THREE.ShaderMaterial({ uniforms: { ...shared, ...this.own, uLow: { value: this.low.texture } }, defines: { TAPS: 8 }, vertexShader: FULLSCREEN_VERT, fragmentShader: soft, depthTest: false, depthWrite: false });
    this.lay = new THREE.ShaderMaterial({ uniforms: { ...shared, ...this.own, uLow: { value: this.clean.texture } }, defines: { TAPS: 2 }, vertexShader: FULLSCREEN_VERT, fragmentShader: soft, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  }
  resize(w: number, h: number) { for (const t of [this.low, this.clean]) t.setSize(Math.ceil(w / 5), Math.ceil(h / 5)); this.own.uLowSize.value.set(this.low.width, this.low.height); }
  render(v: Venue, energy: number, cam: THREE.PerspectiveCamera, volume: THREE.WebGLRenderTarget, draw: (m: THREE.Material, t: THREE.WebGLRenderTarget) => void) {
    const o = this.own, flat = v.crowd.filter((c) => c.y < 1), tan = Math.tan((cam.fov * Math.PI) / 360);
    o.uBox.value.set(Math.min(...flat.map((c) => c.x0)), Math.min(...flat.map((c) => c.z0)), Math.max(...flat.map((c) => c.x1)), Math.max(...flat.map((c) => c.z1)));
    // A crowd that jumps raises more of it.
    o.uAmount.value = v.dust! * (0.7 + 0.6 * energy);
    o.uEye.value.copy(cam.position);
    o.uRight.value.set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(tan * cam.aspect); o.uUp.value.set(0, 1, 0).applyQuaternion(cam.quaternion).multiplyScalar(tan);
    draw(this.march, this.low); draw(this.soften, this.clean); draw(this.lay, volume);
  }
}
