import * as THREE from 'three';
import type { Here, Secret } from './index';
import { V, clamp, smoothstep } from './kit';

/** Seconds of dark before the screen begins to see. */
export const WAIT = 3;
const W = 1024, H = 210, WIDE = 38, AT = V(0, 0, -1);

/** The block cannot see itself. In the dark its long face shows what is underneath it, from above. */
export function make(h: Here): Secret {
  const { engine } = h.show, face = engine.world.screens.find((s) => s.item.group === 'face'); if (!face) return {};
  const u = face.material.uniforms, bright = u.uBright, mine = { value: 0 }, deep = (WIDE * H) / W; let target: THREE.WebGLRenderTarget | null = null, sky = 0, on = 0, cam: THREE.OrthographicCamera | null = null;
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(24, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, transparent: true })); hole.visible = false; hole.renderOrder = 20; h.root.add(hole);
  const scene = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), stars = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, uniforms: { uK: { value: 0 }, uTurn: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uK, uTurn, uT; varying vec2 vP;
      vec3 h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      float field(vec3 d, float n, float cut, float size, out float tone) { vec3 q = d * n, id = floor(q); float s = 0.0; tone = 0.5; for (int i = 0; i < 27; i++) { vec3 c = id + vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.0, r = h3(c); if (r.x > cut) continue; vec3 p = normalize(c + 0.2 + 0.6 * h3(c + 7.0)); float a = length(d - p), g = (1.0 - r.x / cut); float l = (0.3 + 2.4 * g * g) * smoothstep(size * (0.7 + g), 0.0, a) * (0.85 + 0.15 * sin(uT * (0.7 + 2.0 * r.y) + r.z * 40.0)); if (l > s) { s = l; tone = r.y; } } return s; }
      float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float s = 0.0; for (int k = 0; k < 8; k++) { vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)); vec3 w = mix(1.0 - f, f, o); s += h3(i + o).x * w.x * w.y * w.z; } return s; }
      void main() {
        // Straight up, and turned by the hour around the pole of a place at 41 degrees north.
        vec3 d = normalize(vec3(vP.x * 1.5, vP.y * 0.31, 1.0)), P = normalize(vec3(0.0, 0.656, 0.755)); float c = cos(uTurn), s = sin(uTurn); d = d * c + cross(P, d) * s + P * dot(P, d) * (1.0 - c);
        float ta, tb, a = field(d, 22.0, 0.035, 0.0052, ta), b = field(d, 60.0, 0.05, 0.0026, tb);
        float band = exp(-pow(dot(d, normalize(vec3(0.6, -0.35, 0.72))) * 4.2, 2.0)), dust = n3(d * 5.0) * 0.6 + n3(d * 13.0) * 0.4;
        vec3 col = mix(vec3(1.0, 0.78, 0.6), vec3(0.72, 0.84, 1.0), ta) * a + mix(vec3(1.0, 0.85, 0.7), vec3(0.8, 0.9, 1.0), tb) * b * (0.35 + 0.8 * band) + vec3(0.002, 0.003, 0.0065) + vec3(0.075, 0.072, 0.095) * band * smoothstep(0.3, 0.75, dust);
        gl_FragColor = vec4(pow(col, vec3(0.4545)), uK);
      }` });
  // What the camera saw, as a night camera shows it: pale, grainy, a little cold.
  const eye = new THREE.ShaderMaterial({ depthTest: false, uniforms: { uPic: { value: null }, uT: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D uPic; uniform float uT; varying vec2 vUv; void main() { vec3 c = texture2D(uPic, vUv).rgb; float l = dot(c, vec3(0.35, 0.5, 0.15)), g = fract(sin(dot(floor(vUv * vec2(512.0, 105.0)) + floor(uT * 12.0), vec2(12.9, 78.2))) * 4375.8); l = l * 7.0; l = l / (0.35 + l); vec2 e = abs(vUv - 0.5) * 2.0; l = l * (1.0 - 0.45 * dot(e, e) * 0.5) + (g - 0.5) * 0.05; vec3 o = mix(vec3(l) * vec3(0.8, 0.95, 1.0), c / (c + 0.3), 0.3); gl_FragColor = vec4(pow(max(o, 0.0), vec3(0.62)), 1.0); }' });
  let shown: THREE.WebGLRenderTarget | null = null; const first = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), eye); first.frustumCulled = false; first.renderOrder = -1; scene.add(first);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), stars); sheet.frustumCulled = false; scene.add(sheet);
  const open = () => { target = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType }); shown = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }); eye.uniforms.uPic.value = target.texture; cam = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, deep / 2, -deep / 2, 0.1, 9.5); cam.position.set(AT.x, 9, AT.z); cam.up.set(0, 0, -1); cam.lookAt(AT.x, 0, AT.z); cam.updateMatrixWorld(); };
  const off = () => { u.uBright = bright; u.uUseMedia.value = 0; u.uMedia.value = null; on = 0; sky = 0; };
  return {
    pose() {
      const dark = h.dark > WAIT; if (!dark && on <= 0) return;
      on = clamp(on + (dark ? h.dt / 7 : -h.dt / 0.5)); if (on <= 0) { off(); return; } if (!target) open();
      const by = engine.world.hung?.by, low = engine.flown === 'low' && !!by; const p = V(0, 15.2, -2), q = new THREE.Quaternion(); if (by) { p.applyMatrix4(by); }
      const level = low && Math.abs(p.y - 12.2) < 0.12; sky = clamp(sky + (level ? h.dt / 8 : -h.dt / 4)); if (on === 1) h.memory.find('monolith');
      const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.21, 0.36, 0.33)); if (by) quat.premultiply(q.setFromRotationMatrix(by)); const X = V(1, 0, 0).applyQuaternion(quat); hole.rotation.y = Math.atan2(-X.z, X.x); hole.scale.x = Math.hypot(X.x, X.z); hole.position.set(p.x, 3.2, p.z); hole.updateMatrixWorld(true);
      const solid = engine.world.hung?.solid, cast = engine.world.hung?.cast; if (solid) solid.visible = false; if (cast) cast.visible = false; hole.visible = true;
      if (sky < 1) engine.picture(cam!, target!, [0.9, 1, 1.15]);
      hole.visible = false; if (solid) solid.visible = true; if (cast) cast.visible = true;
      { const t = new Date(), day = (t.getTime() / 86400000) * 366.2422 / 365.2422; stars.uniforms.uTurn.value = (h.show.day ? h.show.day.hour / 24 + ((Math.floor(day) / 366) % 1) : day % 1) * Math.PI * 2 + h.time * 0.004; stars.uniforms.uT.value = h.time; stars.uniforms.uK.value = smoothstep(0, 1, sky); const r = engine.renderer, auto = r.autoClear; r.autoClear = false; eye.uniforms.uT.value = h.time; r.setRenderTarget(shown); r.render(scene, flat); r.autoClear = auto; }
      u.uMedia.value = shown!.texture; u.uUseMedia.value = 1; u.uMediaFit.value.set(1, 1); mine.value = 0.95 * smoothstep(0, 1, on); u.uBright = mine;
      const g = 5 * on; engine.extra.lamps.push({ x: p.x, y: p.y - 1, z: p.z + 6, radius: 3, r: g * 0.8, g: g * 0.9, b: g });
    },
    dispose() { off(); target?.dispose(); shown?.dispose(); eye.dispose(); stars.dispose(); },
  };
}
