/** Contact shadows: how much of the room each point can see, measured from half-res linear depth, then smoothed. */
import * as THREE from 'three';
import { FULLSCREEN_VERT } from './glsl';

const uniforms = () => ({ uDepth: { value: null as THREE.Texture | null }, uTan: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() }, uSrc: { value: null as THREE.Texture | null }, uAxis: { value: new THREE.Vector2() } });
const make = (fragmentShader: string) => new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms: uniforms(), depthTest: false, depthWrite: false });

export class Contact {
  private find = make(/* glsl */ `
    varying vec2 vUv; uniform sampler2D uDepth; uniform vec2 uTan, uTexel;
    vec3 viewAt(vec2 uv) { float z = textureLod(uDepth, uv, 0.0).r; return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
    void main() {
      vec3 P = viewAt(vUv);
      float z = -P.z;
      if (z > 45.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
      // The normal comes from the nearer neighbour on each side, so edges stay clean.
      vec3 l = viewAt(vUv - vec2(uTexel.x, 0.0)), r = viewAt(vUv + vec2(uTexel.x, 0.0)), b = viewAt(vUv - vec2(0.0, uTexel.y)), t = viewAt(vUv + vec2(0.0, uTexel.y));
      vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(b.z - P.z) < abs(t.z - P.z) ? P - b : t - P, N = normalize(cross(dx, dy));
      float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), occ = 0.0;
      float a0 = spin * 2.39996;
      vec2 dir = vec2(cos(a0), sin(a0)), invScale = 0.5 / (uTan * z);
      const mat2 rot = mat2(-0.73736888, 0.67549029, -0.67549029, -0.73736888); // golden angle 2.39996 rad
      // Two sizes at once: tight creases and the broad shade under a stage or behind a pillar.
      for (int i = 0; i < 8; i++) {
        float k = (float(i) + spin) * 0.125, reach = mix(0.05, 1.05, k * k);
        vec2 uv = vUv + dir * (reach * invScale);
        dir = rot * dir;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
        vec3 v = viewAt(uv) - P; float d = length(v);
        occ += max(dot(v, N) / (d + 1e-3) - 0.09, 0.0) * smoothstep(1.35, 0.25, d);
      }
      gl_FragColor = vec4(pow(clamp(1.0 - occ * 0.42, 0.0, 1.0), 1.7), z, 0.0, 1.0);
    }`);
  /** Two-pass bilateral blur reading packed (ao, linearDepth) from a single texture. */
  private smooth = make(/* glsl */ `
    varying vec2 vUv; uniform sampler2D uSrc; uniform vec2 uTexel, uAxis;
    void main() {
      vec2 c = textureLod(uSrc, vUv, 0.0).rg;
      float z = c.y, invS = 1.0 / (0.02 * z + 0.02), sum = c.x, tot = 1.0;
      vec2 stepUv = uAxis * uTexel;
      const float W1 = 0.7788, W2 = 0.3679;
      vec2 s1 = textureLod(uSrc, vUv - stepUv, 0.0).rg; float w1 = W1 * exp(-abs(s1.y - z) * invS); sum += s1.x * w1; tot += w1;
      vec2 s2 = textureLod(uSrc, vUv + stepUv, 0.0).rg; float w2 = W1 * exp(-abs(s2.y - z) * invS); sum += s2.x * w2; tot += w2;
      vec2 s3 = textureLod(uSrc, vUv - stepUv * 2.0, 0.0).rg; float w3 = W2 * exp(-abs(s3.y - z) * invS); sum += s3.x * w3; tot += w3;
      vec2 s4 = textureLod(uSrc, vUv + stepUv * 2.0, 0.0).rg; float w4 = W2 * exp(-abs(s4.y - z) * invS); sum += s4.x * w4; tot += w4;
      gl_FragColor = vec4(sum / tot, z, 0.0, 1.0);
    }`);
  private a!: THREE.WebGLRenderTarget;
  private b!: THREE.WebGLRenderTarget;
  resize(w: number, h: number) {
    this.a?.dispose(); this.b?.dispose();
    const o = { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    this.a = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), o);
    this.b = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), o);
  }
  render(halfDepth: THREE.Texture, cam: THREE.PerspectiveCamera, draw: (m: THREE.Material, t: THREE.WebGLRenderTarget) => void): THREE.Texture {
    const tan = Math.tan((cam.fov * Math.PI) / 360), uf = this.find.uniforms, us = this.smooth.uniforms;
    uf.uDepth.value = halfDepth; uf.uTan.value.set(tan * cam.aspect, tan); uf.uTexel.value.set(1 / this.a.width, 1 / this.a.height);
    draw(this.find, this.a);
    us.uTexel.value.set(1 / this.a.width, 1 / this.a.height);
    us.uSrc.value = this.a.texture; us.uAxis.value.set(1, 0); draw(this.smooth, this.b);
    us.uSrc.value = this.b.texture; us.uAxis.value.set(0, 1); draw(this.smooth, this.a);
    return this.a.texture;
  }
}
