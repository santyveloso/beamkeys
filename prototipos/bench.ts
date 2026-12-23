/**
 * Phase 1 prototype: the same scene on three back ends (?b=webgpu | tsl-webgl | glsl).
 * 128 analytic cones, half-resolution volumetrics, a floor and boxes lit by all 128 lights per pixel.
 * Frames are rendered back to back and we wait for the GPU, so vsync does not hide the cost.
 */
import * as THREE from 'three';
import * as GPU from 'three/webgpu';
import { Fn, Loop, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cross, dot, float, instanceIndex, int, ivec2, max, min, mix, normalLocal, normalWorld, normalize, positionGeometry, positionWorld, pow, smoothstep, sqrt, saturate, texture, textureLoad, uniform, varying, vec2, vec3, vec4, screenUV } from 'three/tsl';

const q = new URLSearchParams(location.search);
const backend = q.get('b') ?? 'glsl';
const N = 128, W = 2560, H = 1440;
const data = new Float32Array(N * 3 * 4);
const lightTex = new THREE.DataTexture(data, 3, N, THREE.RGBAFormat, THREE.FloatType);

function update(t: number) {
  for (let i = 0; i < N; i++) {
    const row = i >> 5, u = (i & 31) / 31, a = t + u * 6.283;
    const d = new THREE.Vector3(-0.45 * (2 * u - 1) + 0.4 * Math.cos(a), -0.45 + 0.3 * Math.sin(a), 1).normalize();
    const c = new THREE.Color().setHSL((row * 0.12 + 0.5) % 1, 0.8, 0.5);
    data.set([(u - 0.5) * 50, 8 + row * 4, -row * 3, 0.03, d.x, d.y, d.z, 90, c.r * 30, c.g * 30, c.b * 30, 1], i * 12);
  }
  lightTex.needsUpdate = true;
}
update(0);

const camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 300);
camera.position.set(0, 4, 40);
camera.lookAt(0, 9, 0);
camera.updateMatrixWorld();

const cone = new THREE.CylinderGeometry(1, 1, 1, 24, 1, false).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const coneGeo = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.index = cone.index;
  g.setAttribute('position', cone.getAttribute('position'));
  g.setAttribute('normal', cone.getAttribute('normal'));
  g.instanceCount = N;
  return g;
};
function solids(mat: THREE.Material) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), mat);
  g.add(floor);
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 3 + (i % 5), 1), mat);
    m.position.set(((i * 7) % 40) - 20, 1.5, (i % 8) * 4 - 6);
    g.add(m);
  }
  return g;
}

interface Bench { frame(t: number): void; wait(): Promise<void>; name: string }

function glsl(): Bench {
  const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  r.setSize(W, H, false);
  document.body.append(r.domElement);
  const full = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
  const half = new THREE.WebGLRenderTarget(W / 2, H / 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const lit = new THREE.ShaderMaterial({
    uniforms: { L: { value: lightTex } },
    vertexShader: 'varying vec3 w;varying vec3 n;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `uniform sampler2D L;varying vec3 w;varying vec3 n;void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w),s=vec3(0);
      for(int i=0;i<${N};i++){vec4 a=texelFetch(L,ivec2(0,i),0),b=texelFetch(L,ivec2(1,i),0),c=texelFetch(L,ivec2(2,i),0);vec3 l=a.xyz-w;float d2=dot(l,l);l/=sqrt(d2);
      float cs=-dot(l,b.xyz);float k=smoothstep(.9985,.9997,cs)*max(dot(N,l),0.)/(1.+.01*d2);vec3 h=normalize(l+V);s+=c.rgb*k*(.1+pow(max(dot(N,h),0.),60.));}
      gl_FragColor=vec4(s,1.);}`,
  });
  const solid = new THREE.Scene(); solid.add(solids(lit));
  const beam = new THREE.ShaderMaterial({
    uniforms: { L: { value: lightTex }, D: { value: full.depthTexture }, P: { value: camera.projectionMatrixInverse }, VI: { value: camera.matrixWorld } },
    vertexShader: `uniform sampler2D L;flat varying vec4 a,b;flat varying vec3 c;varying vec3 w;void main(){int i=gl_InstanceID;a=texelFetch(L,ivec2(0,i),0);b=texelFetch(L,ivec2(1,i),0);c=texelFetch(L,ivec2(2,i),0).rgb;
      vec3 u=normalize(cross(b.xyz,vec3(0,1,0))),v=cross(u,b.xyz);float z=position.z*b.w;w=a.xyz+b.xyz*z+(u*position.x+v*position.y)*(.1+z*a.w)*1.04;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform sampler2D D;uniform mat4 P,VI;flat varying vec4 a,b;flat varying vec3 c;varying vec3 w;
      float R(vec3 p,vec3 d,float k){float z=dot(p,d);vec3 r=p-d*z;return pow(clamp(1.-dot(r,r)/(k*k*z*z),0.,1.),1.8);}
      void main(){vec2 uv=gl_FragCoord.xy/vec2(${W / 2}.,${H / 2}.);float dz=texture2D(D,uv).r;vec4 vp=P*vec4(uv*2.-1.,dz*2.-1.,1.);vec3 wp=(VI*vec4(vp.xyz/vp.w,1.)).xyz;
      float T=distance(wp,cameraPosition);vec3 d=normalize(w-cameraPosition);float k=a.w,z0=.1/k;vec3 o=cameraPosition-a.xyz+b.xyz*z0;
      float od=dot(o,b.xyz),dd=dot(d,b.xyz),m=1.+k*k;float A=1.-m*dd*dd,B=dot(o,d)-m*od*dd,C=dot(o,o)-m*od*od,q=B*B-A*C;if(q<=0.)discard;q=sqrt(q);
      float t0=(-B-q)/A,t1=(-B+q)/A;if(t0>t1){float x=t0;t0=t1;t1=x;}t0=max(t0,0.);t1=min(t1,T);if(t1<=t0)discard;
      vec3 p0=o+d*t0,p1=o+d*t1,pm=(p0+p1)*.5;float za=max(dot(p0,b.xyz),z0),zb=max(dot(p1,b.xyz),z0);
      gl_FragColor=vec4(c*(t1-t0)/(za*zb)*(R(p0,b.xyz,k)+4.*R(pm,b.xyz,k)+R(p1,b.xyz,k))/6.*.6,1.);}`,
    side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const vol = new THREE.Scene(); const bm = new THREE.Mesh(coneGeo(), beam); bm.frustumCulled = false; vol.add(bm);
  const quad = new THREE.Scene(); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { A: { value: full.texture }, B: { value: half.texture } }, depthTest: false,
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D A,B;varying vec2 v;void main(){vec3 c=texture2D(A,v).rgb+texture2D(B,v).rgb;gl_FragColor=vec4(pow(1.-exp(-c),vec3(.4545)),1.);}' })));
  const gl = r.getContext() as WebGL2RenderingContext, px = new Uint8Array(4);
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return { name: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '?',
    frame(t) { update(t); r.setRenderTarget(full); r.render(solid, camera); r.setRenderTarget(half); r.setClearColor(0, 0); r.clear(); r.render(vol, camera); r.setRenderTarget(null); r.render(quad, qc); },
    async wait() { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
}

async function tsl(forceWebGL: boolean): Promise<Bench> {
  const r = new GPU.WebGPURenderer({ antialias: false, forceWebGL });
  r.setPixelRatio(1); r.setSize(W, H, false); await r.init();
  document.body.append(r.domElement);
  const depth = new THREE.DepthTexture(W, H);
  const full = new GPU.RenderTarget(W, H, { type: THREE.HalfFloatType, depthTexture: depth });
  const half = new GPU.RenderTarget(W / 2, H / 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const row = (x: number, i: any) => textureLoad(lightTex, ivec2(int(x), i));
  const lit = new GPU.MeshBasicNodeMaterial();
  lit.colorNode = Fn(() => {
    const V = normalize(cameraPosition.sub(positionWorld)), n = normalize(normalWorld), s = vec3(0).toVar();
    Loop(N, ({ i }: any) => {
      const a = row(0, i), b = row(1, i), c = row(2, i);
      const l0 = a.xyz.sub(positionWorld).toVar(), d2 = dot(l0, l0).toVar(), l = l0.div(sqrt(d2)).toVar();
      const k = smoothstep(0.9985, 0.9997, dot(l, b.xyz).negate()).mul(max(dot(n, l), 0)).div(d2.mul(0.01).add(1));
      s.addAssign(c.rgb.mul(k).mul(pow(max(dot(n, normalize(l.add(V))), 0), 60).add(0.1)));
    });
    return vec4(s, 1);
  })();
  const solid = new THREE.Scene(); solid.add(solids(lit));
  const bmMat = new GPU.MeshBasicNodeMaterial();
  const a = varying(row(0, int(instanceIndex))), b = varying(row(1, int(instanceIndex))), c = varying(row(2, int(instanceIndex)));
  const wpos = varying(Fn(() => {
    const A = row(0, int(instanceIndex)), B = row(1, int(instanceIndex));
    const u = normalize(cross(B.xyz, vec3(0, 1, 0))), v = cross(u, B.xyz), z = positionGeometry.z.mul(B.w);
    return A.xyz.add(B.xyz.mul(z)).add(u.mul(positionGeometry.x).add(v.mul(positionGeometry.y)).mul(z.mul(A.w).add(0.1).mul(1.04)));
  })());
  bmMat.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(wpos, 1));
  const P = uniform(camera.projectionMatrixInverse), VI = uniform(camera.matrixWorld);
  const gpu = !forceWebGL;
  bmMat.colorNode = Fn(() => {
    const uv = screenUV, dz = texture(depth, uv).r;
    const ndc = gpu ? vec4(uv.x.mul(2).sub(1), float(1).sub(uv.y.mul(2)), dz, 1) : vec4(uv.x.mul(2).sub(1), float(1).sub(uv.y.mul(2)), dz.mul(2).sub(1), 1);
    const vp = P.mul(ndc), wp = VI.mul(vec4(vp.xyz.div(vp.w), 1)).xyz, T = wp.sub(cameraPosition).length();
    const d = normalize(wpos.sub(cameraPosition)).toVar(), ax = normalize(b.xyz).toVar(), k = a.w, z0 = float(0.1).div(k).toVar();
    const o = cameraPosition.sub(a.xyz).add(ax.mul(z0)).toVar(), od = dot(o, ax), dd = dot(d, ax), m = k.mul(k).add(1);
    const A = float(1).sub(m.mul(dd).mul(dd)).toVar(), B = dot(o, d).sub(m.mul(od).mul(dd)).toVar(), C = dot(o, o).sub(m.mul(od).mul(od));
    const disc = B.mul(B).sub(A.mul(C)).toVar(); disc.lessThanEqual(0).discard();
    const s = sqrt(disc), ta = B.negate().sub(s).div(A).toVar(), tb = B.negate().add(s).div(A).toVar();
    const t0 = max(min(ta, tb), 0).toVar(), t1 = min(max(ta, tb), T).toVar(); t1.lessThanEqual(t0).discard();
    const p0 = o.add(d.mul(t0)).toVar(), p1 = o.add(d.mul(t1)).toVar(), pm = p0.add(p1).mul(0.5).toVar();
    const R = (p: any) => { const z = dot(p, ax), rr = p.sub(ax.mul(z)); return pow(saturate(float(1).sub(dot(rr, rr).div(k.mul(k).mul(z).mul(z)))), 1.8); };
    const za = max(dot(p0, ax), z0), zb = max(dot(p1, ax), z0);
    return vec4(c.rgb.mul(t1.sub(t0).div(za.mul(zb))).mul(R(p0).add(R(pm).mul(4)).add(R(p1)).div(6)).mul(0.6), 1);
  })();
  Object.assign(bmMat, { side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const vol = new THREE.Scene(); const bm = new THREE.Mesh(coneGeo(), bmMat); bm.frustumCulled = false; vol.add(bm);
  const out = new GPU.MeshBasicNodeMaterial(); out.colorNode = Fn(() => { const x = texture(full.texture, screenUV).rgb.add(texture(half.texture, screenUV).rgb); return vec4(vec3(1).sub(x.negate().exp()), 1); })();
  const quad = new GPU.QuadMesh(out);
  const be: any = r.backend; const device: GPUDevice | undefined = be.device;
  const gl = be.gl as WebGL2RenderingContext | undefined, px = new Uint8Array(4);
  return { name: (device ? 'webgpu ' + ((device as any).adapterInfo?.vendor ?? '') + ' ' + ((device as any).adapterInfo?.architecture ?? '') : 'webgl2 backend'),
    frame(t) { update(t); r.setRenderTarget(full); r.render(solid, camera); r.setRenderTarget(half); r.setClearColor(0, 0); r.render(vol, camera); r.setRenderTarget(null); quad.render(r); },
    async wait() { if (device) await device.queue.onSubmittedWorkDone(); else { gl!.bindFramebuffer(gl!.FRAMEBUFFER, null); gl!.readPixels(0, 0, 1, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, px); } } };
}

(async () => {
  try {
    const b = backend === 'glsl' ? glsl() : await tsl(backend === 'tsl-webgl');
    for (let i = 0; i < 40; i++) b.frame(i * 0.016);
    await b.wait();
    const ms: number[] = [], cpu: number[] = [];
    for (let i = 0; i < 40; i++) {
      const t = performance.now(); let c = 0;
      for (let k = 0; k < 5; k++) { const s = performance.now(); b.frame((i * 5 + k) * 0.016); c += performance.now() - s; }
      await b.wait(); ms.push((performance.now() - t) / 5); cpu.push(c / 5);
    }
    ms.sort((x, y) => x - y); cpu.sort((x, y) => x - y);
    (window as any).__result = { backend, gpu: b.name, medianMs: +ms[20].toFixed(2), p95Ms: +ms[38].toFixed(2), cpuMs: +cpu[20].toFixed(2) };
  } catch (e: any) { (window as any).__result = { backend, error: String(e?.stack ?? e) }; }
})();
