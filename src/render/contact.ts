/** Contact shadows: how much of the room each point can see, measured from the depth picture. Half resolution, then smoothed. */
import * as THREE from 'three';
import { FULLSCREEN_VERT } from './glsl';

const COMMON = /* glsl */ `
  varying vec2 vUv; uniform sampler2D uDepth; uniform vec2 uNearFar, uTan, uTexel;
  // Whole texels only: at half size every sample would fall right between two of them and flip from row to row.
  vec2 snap(vec2 uv) { vec2 s = vec2(textureSize(uDepth, 0)); return (floor(uv * s + 0.25) + 0.5) / s; }
  float lin(vec2 uv) { float d = textureLod(uDepth, uv, 0.0).r; return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); }
  vec3 view(vec2 p) { vec2 uv = snap(p); float z = lin(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }`;
const uniforms = () => ({ uDepth: { value: null as THREE.Texture | null }, uNearFar: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() }, uSrc: { value: null as THREE.Texture | null }, uAxis: { value: new THREE.Vector2() } });
const make = (fragmentShader: string) => new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms: uniforms(), depthTest: false, depthWrite: false });

export class Contact {
  private find = make(/* glsl */ `${COMMON}
    void main() {
      vec3 P = view(vUv);
      // The normal comes from the nearer neighbour on each side, so edges stay clean.
      vec3 l = view(vUv - vec2(uTexel.x, 0.0)), r = view(vUv + vec2(uTexel.x, 0.0)), b = view(vUv - vec2(0.0, uTexel.y)), t = view(vUv + vec2(0.0, uTexel.y));
      vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(b.z - P.z) < abs(t.z - P.z) ? P - b : t - P, N = normalize(cross(dx, dy));
      if (-P.z > 45.0) { gl_FragColor = vec4(1.0); return; }
      float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), occ = 0.0;
      // Two sizes at once: tight creases and the broad shade under a stage or behind a pillar.
      for (int i = 0; i < 14; i++) {
        float k = (float(i) + spin) / 14.0, a = (float(i) + spin) * 2.39996, reach = mix(0.05, 1.05, k * k);
        vec2 uv = vUv + vec2(cos(a), sin(a)) * reach / (uTan * -P.z) * 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
        vec3 v = view(uv) - P; float d2 = dot(v, v), d = sqrt(d2);
        occ += max(dot(v, N) / (d + 1e-3) - 0.09, 0.0) * smoothstep(1.35, 0.25, d) ;
      }
      gl_FragColor = vec4(pow(clamp(1.0 - occ * 0.24, 0.0, 1.0), 1.7), 0.0, 0.0, 1.0);
    }`);
  private smooth = make(/* glsl */ `${COMMON} uniform sampler2D uSrc; uniform vec2 uAxis;
    void main() {
      float z = lin(snap(vUv)), sum = 0.0, tot = 0.0;
      for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uAxis * uTexel * float(i); float w = exp(-float(i * i) * 0.16) * exp(-abs(lin(snap(uv)) - z) / (0.02 * z + 0.02)); sum += texture2D(uSrc, uv).r * w; tot += w; }
      gl_FragColor = vec4(sum / tot, 0.0, 0.0, 1.0);
    }`);
  private a!: THREE.WebGLRenderTarget;
  private b!: THREE.WebGLRenderTarget;
  resize(w: number, h: number) {
    this.a?.dispose(); this.b?.dispose();
    const o = { type: THREE.UnsignedByteType, format: THREE.RedFormat, depthBuffer: false } as const;
    this.a = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), o); this.b = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), o);
  }
  render(depth: THREE.Texture, cam: THREE.PerspectiveCamera, draw: (m: THREE.Material, t: THREE.WebGLRenderTarget) => void): THREE.Texture {
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    for (const m of [this.find, this.smooth]) { const u = m.uniforms; u.uDepth.value = depth; u.uNearFar.value.set(cam.near, cam.far); u.uTan.value.set(tan * cam.aspect, tan); u.uTexel.value.set(1 / this.a.width, 1 / this.a.height); }
    draw(this.find, this.a);
    const u = this.smooth.uniforms;
    u.uSrc.value = this.a.texture; u.uAxis.value.set(1, 0); draw(this.smooth, this.b);
    u.uSrc.value = this.b.texture; u.uAxis.value.set(0, 1); draw(this.smooth, this.a);
    return this.a.texture;
  }
}
