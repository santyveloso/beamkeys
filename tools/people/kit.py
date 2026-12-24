"""blender --background --python tools/people/kit.py -- <female|male> <group,...> <base .blend> <folder>
Models every piece of the wardrobe on one body. Each piece is saved on its own; pack.py joins them for the game."""
import sys, os, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from build import *
from looks import tattoo, cargo, seams

SKIN = ['head','chest','belly','sleeve','fore','hips','thigh','shin','foot']
def tinted(name, rough=.85, metal=0.): m = toned(name, rough, metal); m['tint'] = 1; return m
def names(): return {o.name for o in bpy.context.scene.objects}

class Kit:
    def __init__(s, sex, base, out):
        s.sex, s.f, s.out = sex, sex == 'female', out; s.b = b = Body(base, sex); collide(b.mesh); bpy.ops.mesh.primitive_plane_add(size=4); s.floor = bpy.context.object; collide(s.floor); s.floor.hide_render = True
        for o in (b.eyeL, b.eyeR): o.hide_render = True
        s.rise = .965 if s.f else .95; s.neck = 1.385 if s.f else 1.418; s.skin = tree(b.mesh); s.before = names()
        # Something to pull shirts over, and a shirt to hang things on.
        s.legs = s.stage('legs', lambda: trousers(b, [.112,.128,.128,.116], rise=.95, grow=.06, drop=.04)); collide(s.legs); s.before = names(); s._tee = None
    def stage(s, name, make):
        """Fittings that several groups share are simulated once and kept."""
        p = f'{s.out}/{s.sex}-{name}.blend'
        if os.path.exists(p):
            with bpy.data.libraries.load(p, link=False) as (a, d): d.objects = [name]
            o = bpy.data.objects[name]; bpy.context.scene.collection.objects.link(o); return o
        o = make(); o.name = name; o.modifiers.clear(); bpy.data.libraries.write(p, {o}); return o
    @property
    def tee(s):
        if not s._tee: s._tee = s.stage('teefit', lambda: s.top(.72, arm=[.075,.098,.112])); s._tee.hide_render = True; s.before = names()
        return s._tee
    def top(s, sleeve, hem=None, neck=None, body=(.222,.172), **k):
        slim = .93 if s.f else 1; o = shirt(s.b, hem or (.81 if s.f else .80), neck or s.neck, sleeve, (body[0]*slim, body[1]*(.97 if s.f else 1)), grow=k.pop('grow', .0 if s.f else .015), **k)
        clear(o, [s.skin, tree(s.legs)] if hasattr(s, 'legs') else [s.skin], belt=s.rise-.015); return o
    def save(s, name, slot, tris, hide='', cover=True, cloth=()):
        """Join what was made since the last save, shade its folds and write both levels of detail."""
        for o in cloth: finish(o)
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name not in s.before and not o.hide_render]
        o = gather(objs, slot not in ('bottom','bag')); shade_folds(o, [s.b.mesh]+([s.legs] if slot == 'top' else []) if cover else []); d = {}; total = sum(len(p.vertices)-2 for p in o.data.polygons)
        for i, t in enumerate(tris):
            for k, a in zip('P N alb srf idx wt tri'.split(), level(o, min(1, t/total))): d[f'{k}{i}'] = a
        np.savez(f'{s.out}/{s.sex}-{slot}-{name}.npz', slot=slot, name=name, hide=hide, **d); print('PART', s.sex, slot, name, total, [len(d[f'tri{i}'])//3 for i in range(len(tris))]); bpy.data.objects.remove(o)
        for x in [x for x in bpy.context.scene.objects if x.name not in s.before]: bpy.data.objects.remove(x)

def gather(objs, arms=True):
    for o in objs:
        if not arms:
            for g in [g for g in o.vertex_groups if g.name.split('.')[0] in ('upper','fore','hand')]: o.vertex_groups.remove(g)
        for m in list(o.modifiers): o.modifiers.remove(m)
        o.parent = None; me = o.data; n = len(me.vertices); mt = me.materials[0]; mat = mt.node_tree.nodes['Principled BSDF'].inputs; c = np.tile(np.array(mat['Base Color'].default_value[:3]), (n,1))
        if 'Tone' in me.color_attributes: a = np.empty(n*4, np.float32); me.color_attributes['Tone'].data.foreach_get('color', a); c = a.reshape(-1,4)[:,:3]
        mask = np.zeros((n,1))
        if 'Mask' in me.color_attributes: a = np.empty(n*4, np.float32); me.color_attributes['Mask'].data.foreach_get('color', a); mask = a.reshape(-1,4)[:,:1]
        for a in list(me.color_attributes): me.color_attributes.remove(a)
        t = float(mt.get('tint', 0)); 
        for name, val in (('Alb', c/3 if t else c), ('Srf', np.tile([mat['Roughness'].default_value, mat['Metallic'].default_value, 1.], (n,1))), ('Ext', np.concatenate([np.full((n,1),t), mask, mask*0],1))):
            a = me.color_attributes.new(name,'FLOAT_COLOR','POINT'); a.data.foreach_set('color', np.concatenate([val, np.ones((n,1))],1).astype(np.float32).ravel())
        for g in ORDER:
            if g not in o.vertex_groups: o.vertex_groups.new(name=g)
    return join('piece', objs)
def shade_folds(o, near, rays=24, reach=.16):
    t = tree(o, *near); P, N = coords(o), normals(o); rng = np.random.default_rng(1); d = rng.normal(size=(rays,3)); d /= np.linalg.norm(d,axis=1)[:,None]; out = np.zeros(len(P))
    for i in range(len(P)):
        n = Vector(N[i]); q = Vector(P[i])+n*.004; hit = tot = 0.
        for r in d:
            v = Vector(r); k = v.dot(n)
            if k < 0: v = -v; k = -k
            tot += k; h = t.ray_cast(q, v, reach)
            if h[0]: hit += k*(1-h[3]/reach)**.5
        out[i] = 1-hit/max(tot,1e-6)
    a = np.empty(len(P)*4, np.float32); at = o.data.color_attributes['Srf']; at.data.foreach_get('color', a); a = a.reshape(-1,4); a[:,2] = np.clip(out,0,1); at.data.foreach_set('color', a.ravel())
def level(o, ratio):
    c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c)
    if ratio < 1: m = c.modifiers.new('d','DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    m = c.modifiers.new('t','TRIANGULATE'); activate(c)
    for m in list(c.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    me = c.data; n = len(me.vertices); P, N = coords(c), normals(c)
    def attr(k): a = np.empty(n*4, np.float32); me.color_attributes[k].data.foreach_get('color', a); return a.reshape(-1,4)[:,:3]
    alb, srf, ext = attr('Alb'), attr('Srf'), attr('Ext'); gn = [ORDER.index(g.name) if g.name in ORDER else -1 for g in c.vertex_groups]; idx = np.zeros((n,4),np.uint8); wt = np.zeros((n,4))
    for v in me.vertices:
        g = sorted(((e.weight, gn[e.group]) for e in v.groups if gn[e.group] >= 0 and e.weight > 0), reverse=True)[:4]
        for k, (w, i) in enumerate(g): idx[v.index,k] = i; wt[v.index,k] = w
    wt /= np.maximum(wt.sum(1,keepdims=True),1e-6); tri = np.empty(len(me.polygons)*3, np.int32); me.polygons.foreach_get('vertices', tri); bpy.data.objects.remove(c); return P, N, alb, np.concatenate([srf, ext[:,:2]],1), idx, wt, tri

# ---- Skin and faces --------------------------------------------------------
def skin(K):
    b = K.b; F = FACE[K.sex]; P, N = b.P, normals(b.mesh); face(b, (1,1,1), (.88,.42,.42) if K.f else (.80,.52,.50), (.5,.5,.5), blush=.8); drop = [o for o in bpy.context.scene.objects if o.name.startswith(('brows','lashes'))]; [bpy.data.objects.remove(o) for o in drop]
    m = b.mesh.data.materials[0]; m['tint'] = 1; x, y, z = np.abs(P[:,0]), P[:,1], P[:,2]; front = N[:,1] < .1; hd = b.w('head'); g = lambda dx, dz, sx, sz: np.exp(-(dx/sx)**2-(dz/sz)**2)*front*(z > F['chin']-.03)
    w = F['lipw']; top = .0075*np.sqrt(np.clip(1-(x/w)**2,0,1)); low = .0095*np.sqrt(np.clip(1-(x/w)**1.8,0,1)); dz = z-F['lip']; a = np.where(dz > 0, 1-dz/np.maximum(top,1e-5), 1+dz/np.maximum(low,1e-5))
    jaw = np.clip((F['nose']-.004-z)/.006,0,1)*np.clip((z-F['chin']+.03)/.015,0,1)*(hd+b.w('neck') > .8); sd = np.clip((x-.052)/.01,0,1)*np.clip((F['eye'][1]-z)/.01,0,1)*np.clip((.02-y)/.02,0,1)*(hd > .6); near = np.clip((-y-.02)/.04,0,1); q = np.maximum(jaw*np.maximum(near,sd), sd*(x < F['ear']*.9)); q *= 1-np.clip(a*3+.6,0,1)*(x < w)
    beard = np.clip(q*.52+.35*g(x, z-F['chin']-.012, .022, .018)+.3*g(x, z-(F['lip']+F['nose'])/2-.001, .026, .006), 0, .8)*front
    ink = 1-tattoo(b, np.ones((len(P),3)))[:,0]; mask = np.where(b.arms > .5, ink, beard); at = b.mesh.data.color_attributes.new('Mask','FLOAT_COLOR','POINT'); at.data.foreach_set('color', np.repeat(mask[:,None],4,1).astype(np.float32).ravel())
    c = b.mesh.copy(); c.data = b.mesh.data.copy(); c.name = 'skin'; c.parent = None; bpy.context.scene.collection.objects.link(c); K.save('skin', 'skin', (18000, 6000), cover=False)
    p = f'{K.out}/{K.sex}-skin-skin.npz'; d = dict(np.load(p)); fold = lambda Q: np.abs(Q[:,:1])*[1,0,0]+Q*[0,1,1]
    for i in (0,1):  # sort triangles by the part of the body, so that covered skin can be left out
        t = d[f'tri{i}'].reshape(-1,3); Q = d[f'P{i}']; lo, hi = Q[t].min(1), Q[t].max(1); wt, ix = d[f'wt{i}'], d[f'idx{i}']; W = np.zeros((len(Q), len(ORDER))); np.add.at(W, (np.arange(len(Q))[:,None], ix), wt); arm = W[:,[k for k, n in enumerate(ORDER) if n.split('.')[0] in ('upper','fore','hand')]].sum(1); foot = W[:,[k for k, n in enumerate(ORDER) if n.startswith('foot')]].sum(1)
        A, B, C = [np.array(b.j[k]) for k in ('shoulder','elbow','wrist')]; f = fold(Q); ua = (f-A)@(B-A)/((B-A)@(B-A)); fa = (f-B)@(C-B)/((C-B)@(C-B)); r = np.zeros(len(t), int); am = arm[t].min(1); tz = lambda a, c: (lo[:,2] > a)&(hi[:,2] < c)&(arm[t].max(1) < .3)
        nk = K.neck-.045; r[tz(1.10, nk)] = 1; r[tz(.89, 1.10)] = 2; r[(am > .6)&(ua[t].min(1) > .05)&(fa[t].max(1) < .02)] = 3; r[(am > .6)&(fa[t].min(1) >= .0)&(fa[t].max(1) < .82)] = 4; r[tz(.72, .91)] = 5; r[tz(.54, .74)] = 6; r[tz(.25, .56)] = 7; r[(hi[:,2] < .105)&(foot[t].min(1) > .3)] = 8
        order = np.argsort(r, kind='stable'); d[f'tri{i}'] = t[order].ravel(); d[f'reg{i}'] = np.bincount(r, minlength=len(SKIN))
    np.savez(p, **d)
def faces(K):
    b, F = K.b, FACE[K.sex]; eyes(b, (.10,.055,.028)); K.save('eyes','skin',(2200,300), cover=False)
    face(b, (1,1,1), (1,1,1), (.42,.42,.42)); bpy.data.objects['brows'].data.materials[0]['tint'] = 1; la = [o for o in bpy.context.scene.objects if o.name.startswith('lashes')]; [bpy.data.objects.remove(o) for o in la]; K.save('brows','brows',(1400,260), cover=False)
    face(b, (1,1,1), (1,1,1), (1,1,1)); bpy.data.objects.remove(bpy.data.objects['brows']); K.save('lashes','skin',(900,120), cover=False)
    t = K.skin; rnd = random.Random(9)
    def hairs(n, kind):
        out = []
        for i in range(n):
            s = rnd.choice((1,-1)); zone = 'm' if kind == 'moustache' or rnd.random() < .34 else 'c' if kind == 'stubble' else 'j'
            if zone == 'm': u = rnd.random(); px, pz = .003+u*.031, F['lip']+.0115+(1-u)*.0045+rnd.uniform(-.0035,.0045)-.010*max(0,u-.7)/.3; dx, dz, L = .004+.003*u, -.0045, 1
            elif zone == 'c': u = rnd.random()**.7; px, pz = u*.024, F['chin']+.006+rnd.random()*.022*(1-.4*u); dx, dz, L = .001+.002*u, -.007, 1
            else:  # along the jaw and up to the ears
                u = rnd.random(); px = u*F['ear']*.86; base = lerp(u, [0,.45,.8,1], [F['chin']-.006, F['chin']+.004, F['lip']-.004, F['lip']+.020]); hi = lerp(u, [0,.3,.5,.8,1], [F['lip']-.012, F['lip']-.006, F['lip']+.004, F['nose']+.006, F['eye'][1]-.004]); pz = base+(hi-base)*rnd.random(); dx, dz, L = .002, -.012, 1.5
            d = Vector((s*max(0,px-.03)*16, -1, -.1)); q, m = onto(t, (s*px, -.08+max(0,px-.045)*1.4, pz), d, .0003)
            if (q-Vector((s*px,q.y,pz))).length > .03: continue
            e = q+Vector((s*dx, 0, dz))+m*.0035*L; out.append(tube([q, (q+e)/2+m*.0015, e], lambda k: .0010*(1-.55*k) if L > 1 else .00078*(1-.6*k), 3))
        return out
    for kind, n in (('stubble',420),('full',1500),('moustache',620)): bone(bundle('beard', hairs(n, kind), tint('beard', .8, .97)), 'head'); K.save(kind,'beard',(n*8, 700), cover=False)

# ---- Hair ------------------------------------------------------------------
def shadesof(o):
    for m in o.data.materials: m['tint'] = 1
def away(K, p, side, lift=.012):
    """Keep long hair outside the neck, shoulders and back."""
    d = Vector((0,1,0)) if side == 'back' else Vector((0,-1,0)); h = K.body.ray_cast(Vector((p.x, 0, p.z))+d*.6, -d, 1.2)
    if h[0]:
        if side == 'back' and h[0].y+lift > p.y: p.y = h[0].y+lift
        if side != 'back' and h[0].y-lift < p.y: p.y = h[0].y-lift
    return p
def waves(K, t):
    b, F = K.b, FACE[K.sex]; C = Vector(F['c']); random.seed(15); g = [[],[],[],[]]
    for layer, (count, off, w) in enumerate(((60,.011,.0125),(64,.018,.0115),(46,.023,.0085))):
        for i in range(count):
            a = 2*math.pi*(i+random.random()*.6)/count; f = ((a+math.pi)%(2*math.pi))-math.pi; s = 1 if f >= 0 else -1; path = []; back = abs(f) > 1.75
            for k in range(9):
                u = k/8; ph = .10+u*1.62; az = f if abs(f) > 1.15 else s*(abs(f)+(1.22-abs(f))*min(1,u*1.55)**1.3); d = Vector((math.sin(az)*math.sin(ph), -math.cos(az)*math.sin(ph)+.08*math.cos(ph), math.cos(ph))); q, n = onto(t, C, d, 0); path.append(C+(q-C)*(1+off/(q-C).length))
            last = path[-1]; end = (1.20 if back else 1.24)+random.uniform(-.03,.03); out = Vector((last.x, last.y-C.y, 0)).normalized(); m = 13; ph0 = random.random()*1.2+i*.2
            for k in range(1, m+1):
                u = k/m; p = Vector((last.x*(1-.10*u), last.y, last.z+(end-last.z)*u))+out*(.010*math.sin(u*2.4)+.009*math.sin(u*11+ph0)*u**.5)+Vector((.008*math.sin(u*10+ph0+1.5)*u**.5,0,0)); path.append(away(K, p, 'back' if last.y > -.055 else 'front', .010+.007*layer))
            g[(i+layer)%4].append(lock(path, w*random.uniform(.85,1.2), .42, tip=.2))
    for i in range(64):
        s = 1 if i%2 else -1; u = (i//2+.5)/32; x0 = .002+u*.062; q0, n = onto(t, (s*x0, -.12, F['brow']+.046-4*x0*x0+random.uniform(-.003,.004)), (0,-1,.25), -.001); path = [q0]; W_ = F['ear']+.012; end = 1.30-.05*random.random()
        for k in range(1,8): v = k/7; d = Vector((s*lerp(v,[0,.35,1],[x0+.006, x0+(W_-x0)*.55, W_]), q0.y-C.y+.055*v**1.5+.004, lerp(v,[0,.22,.5,1],[q0.z-C.z+.010, q0.z-C.z+.016, q0.z-C.z+.002, F['eye'][1]-C.z-.02]))); h = t.ray_cast(C, d.normalized(), .4); p = C+d; surf = h[0]+d.normalized()*(.010+.010*v) if h[0] else p; path.append(surf if (surf-C).length > d.length else p)
        last = path[-1]
        for k in range(1,11): v = k/10; path.append(away(K, Vector((last.x*(1-.12*v)+.007*math.sin(v*10+i), last.y-.004*v+.006*math.sin(v*9+i*.7), last.z+(end-last.z)*v)), 'front', .012))
        g[i%4].append(lock(path, .0098*random.uniform(.8,1.15), .42, tip=.2, root=.25))
    cap(b, lambda P: F['brow']+.056-4*P[:,0]**2-P[:,2]-np.clip(P[:,1]+.07,0,.12)*1.1, tint('capw',.2,.7), .003); shadesof(strands('waves', g, (1,1,1), .5))
def braids(K, t):
    b, F = K.b, FACE[K.sex]; C = Vector(F['c']); random.seed(21); g = [[],[],[],[]]
    for i in range(104):
        u = (i+.5)/104; ph0 = math.acos(1-.98*u); a = i*2.39996; f = ((a+math.pi)%(2*math.pi))-math.pi; s = 1 if f >= 0 else -1; back = abs(f) > 1.6; path = []; q0, n = onto(t, C, (math.sin(a)*math.sin(ph0), -math.cos(a)*math.sin(ph0), math.cos(ph0)), .002)
        if q0.z < F['brow']+.050-4*q0.x**2-1.0*max(0,min(.11,q0.y+.07)) : continue
        for k in range(7):
            v = k/6; ph = ph0+(1.66-ph0)*v; az = f if abs(f) > 1.25 else s*(abs(f)+(1.35-abs(f))*min(1,v*1.3)); d = Vector((math.sin(az)*math.sin(ph), -math.cos(az)*math.sin(ph), math.cos(ph))); q, n = onto(t, C, d, .002+.010*min(1,k)+.006*(1-u)); path.append(q)
        last = path[-1]; end = (1.18 if back else 1.27)+random.uniform(-.04,.03); m = 15; out = Vector((last.x, last.y-C.y, 0)).normalized()
        for k in range(1, m+1): v = k/m; path.append(away(K, Vector((last.x*(1-.05*v), last.y, last.z+(end-last.z)*v))+out*.012*math.sin(v*2.6)+Vector((random.uniform(-.002,.002),0,0)), 'back' if last.y > -.05 else 'front', .008+.010*(i%3)))
        # Resample so that every plait is as long as wide.
        P = np.array(path); L = np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; x = np.arange(0, L[-1], .0105); R = np.stack([np.interp(x, L, P[:,j]) for j in range(3)],1); g[i%4].append(tube([Vector(r)+Vector((.0011*(-1)**k,0,0)) for k, r in enumerate(R)], lambda k, m=len(R): .0058*(1+.22*(-1)**round(k*(m-1)))*(1-.35*k), 5, .8))
    cap(b, lambda P: F['brow']+.058-4*P[:,0]**2-1.0*np.clip(P[:,1]+.07,0,.11)-P[:,2], tint('capb',.35,.8), .0015); shadesof(strands('braids', g, (1,1,1), .62))
def curls(K, t):
    b, F = K.b, FACE[K.sex]; C = Vector(F['c']); random.seed(31); g = [[],[],[],[]]; N = 900
    for i in range(N):
        u = (i+.5)/N; ph = math.acos(1-1.25*u); a = i*2.39996; q, n = onto(t, C, (math.sin(a)*math.sin(ph), -math.cos(a)*math.sin(ph), math.cos(ph)), 0); line = F['brow']+.040-1.0*max(0,min(.12,q.y+.07))
        if q.z < line: continue
        layer = i%3; L = (.018,.034,.046)[layer]*min(1,.35+(q.z-line)/.03); d = (q-C).normalized(); c = q+d*L*.5; s = d.orthogonal().normalized(); s.rotate(Quaternion(d, random.random()*6.28)); w = d.cross(s); r = random.uniform(.008,.012); turns = random.uniform(1.0,1.7); m = 10
        pts = [q+d*L*(k/m)**.8+(s*math.cos(k/m*6.28*turns)+w*math.sin(k/m*6.28*turns))*r*min(1,k/2)+Vector((0,0,-.010*(k/m)**2)) for k in range(m+1)]; g[i%4].append(tube(pts, lambda k: .0060*(1-.5*k), 4, .7))
    cap(b, lambda P: F['brow']+.040-1.0*np.clip(P[:,1]+.07,0,.12)-P[:,2], tint('capc',.4,.85), .010); shadesof(strands('curls', g, (1,1,1), .7))
def hairs(K):
    b = K.b; t = K.skin; K.body = tree(b.mesh, K.tee); W = (1,1,1)
    for name, make in (('bob', lambda: bob(b,t,W)), ('crop', lambda: crop(b,t,W)), ('bun', lambda: updo(b,t,W)), ('waves', lambda: waves(K,t)), ('braids', lambda: braids(K,t)), ('curls', lambda: curls(K,t))):
        make(); [shadesof(o) for o in bpy.context.scene.objects if o.name not in K.before and o.type == 'MESH']; K.save(name, 'hair', (11000 if name in ('waves','braids','curls') else 9000, 2600), cover=False)

# ---- Tops ------------------------------------------------------------------
IV, DARK = (.62,.55,.42), (.018,.018,.020)
def speckle(o, seed=2, amp=.45, rough=.92, name='cotton'):
    """Uneven dye, a little lighter where cloth rubs."""
    q = coords(o); w = .5+.5*np.sin(q[:,0]*45+3*np.sin(q[:,2]*34))*np.sin(q[:,2]*36+2*np.sin(q[:,1]*28)); dress(o, tinted(name, rough)); r = np.random.default_rng(seed).random(len(q)); tone(o, np.repeat((1-amp*.42+amp*w+.12*r)[:,None],3,1))
def collar(K, S, mat, z=0, w=.015, thick=.002, o=None, gap=0):
    n = K.neck
    if o:  # follow the opening itself
        q = coords(o)[edge(o)]; q = q[(np.abs(q[:,0]) < .15)&(q[:,2] > n-.12)]; m = q.mean(0); az = np.arctan2(q[:,1]-m[1], q[:,0]-m[0]); c = []
        for a in np.linspace(-math.pi/2+gap,1.5*math.pi-gap,49): d = np.abs((az-a+math.pi)%(2*math.pi)-math.pi); k = np.exp(-(d/.10)**2); p = (q*k[:,None]).sum(0)/k.sum(); g = p-m; g /= np.linalg.norm(g[:2]); c.append(p+np.array([g[0]*.30*w, g[1]*.30*w, -.30*w+z]))
        return follow(stripe(S, c, w, lambda p: (p[0]-m[0],p[1]-m[1],.05), mat, 'rib', n=60, across=2, lift=.0010, thick=thick, far=.03), K.b)
    k = 1 if K.f else 1.10; c = [[math.cos(a)*.075*k, math.sin(a)*.07*k-.002, n-.002+z+.35*(math.sin(a)*.07*k-.002)-.006] for a in np.linspace(0,2*math.pi,49)]; return follow(stripe(S, c, w, lambda p: (p[0],p[1],.12), mat, 'rib', n=49, across=2, lift=.0008, thick=thick), K.b)
def arm3(K, k): return [np.array(K.b.j[x])*[k,1,1] for x in ('shoulder','elbow','wrist')]
def sew(K, *o): return [follow(x, K.b) for x in o]
def cuffs(K, S, at, mat, w=.02):
    for k in (1,-1):
        A, E, W = arm3(K, k); p0, d = (A+(E-A)*at, E-A) if at <= 1 else (E+(W-E)*(at-1), W-E); d = Vector(d).normalized(); u = d.orthogonal().normalized(); v = d.cross(u); sew(K, stripe(S, [Vector(p0)+(u*math.cos(a)+v*math.sin(a))*.05 for a in np.linspace(0,2*math.pi,33)], w, lambda p, p0=Vector(p0): Vector(p)-p0, mat, 'cuff', n=33, across=2, thick=.002, lift=.0024, back=.035))
def straps(K, S, paths, mat, w=.03, lift=.003, thick=.004, n=44, **far):
    for p, out in paths: sew(K, stripe(S, p, w, out, mat, 'strap', n=n, across=2, lift=lift, thick=thick, **(far or dict(far=.07))))
def width(K, w): return w*(1 if K.f else 1.22)
def under(K, col, neck=-.055, hem=None, sleeve=-.02):
    o = shirt(K.b, hem or K.rise-.025, K.neck, sleeve, None, tight=True, strap=width(K,.112), dip=-neck, grow=.02, frames=20); collide(o); dress(o, paint('inner', col, .9) if col else tint('inner',1,.9)); return o
def top_tee(K): o = K.top(.72, arm=[.075,.098,.112]); speckle(o); collar(K, tree(o), tint('rib',.9,.92), 0, .017, o=o); K.save('tee','top',(6800,2100),'chest belly',cloth=[o])
def top_tank(K): o = K.top(.02, dip=.085, body=(.205,.158), hem=.83, strap=width(K,.108), armhole=.12); speckle(o, 3, .3); K.save('tank','top',(5800,1900),'belly',cloth=[o])
def top_cut(K):
    o = K.top(.10, body=(.222,.168), strap=width(K,.142), armhole=.14); speckle(o, 2, .9, .9, 'washed'); B = tree(o); ink = paint('print',(.50,.46,.38),.9)
    for i in range(6):
        sew(K, stripe(B, [[x,.12,1.235-i*.017+.030*math.sin(x*31+i*.35)+.016*math.sin(x*67+i*.6)+x*.12] for x in np.linspace(-.10,.10,60)], .0048, lambda p: (0,1,0), ink, 'print', n=46, across=1, lift=.0012, thick=.0008)); sew(K, stripe(B, [[x,.12,1.055-i*.013+.026*math.sin(x*27+1.4+i*.4)+.018*math.sin(x*59+i*.5)+x*.1] for x in np.linspace(-.12,.12,60)], .0044, lambda p: (0,1,0), ink, 'print', n=46, across=1, lift=.0012, thick=.0008))
    K.save('cut','top',(8200,2200),'belly',cloth=[o])
def zipper(K, S, a, z): return sew(K, stripe(S, [[0,-.12,a],[0,-.14,(a+z)/2],[0,-.14,z]], .0065, lambda p: (0,-1,0), paint('zip',(.55,.55,.57),.3,.9), n=40, across=2, thick=.002))
def top_racer(K):
    hem = 1.115 if K.f else .895; o = shirt(K.b, hem, K.neck, 1.95, None, tight=True, grow=.03 if K.f else .05, frames=30); K.f or clear(o, [K.skin, tree(K.legs)], .006, K.rise-.015); dress(o, tint('jersey',1.,.62)); S = tree(o, K.b.mesh); iv = paint('ivory', IV, .65); d = K.neck-1.385
    for k in (1,-1):
        A, E, W = arm3(K, k); out = lambda p, k=k: (k,0,.75); sew(K, stripe(S, [A+[k*-.045,0,.03], A+[k*.02,0,0], E, E+(W-E)*.86], .030, out, iv, n=50), stripe(S, [A+[k*-.03,-.06,.03],[k*.075,-.12,1.30+d],[k*.028,-.14,1.262+d]], .026, lambda p: (0,-1,.25), iv, n=26), stripe(S, [A+[k*-.03,.05,.03],[k*.075,.08,1.31+d],[k*.03,.09,1.27+d]], .022, lambda p: (0,1,.2), iv, n=26))
    zipper(K, S, K.neck-.013, hem+.005); K.save('racer','top',(8000,2300),'chest sleeve fore'+('' if K.f else ' belly'),cloth=[o])
def digits(K, S, text, c, h, mat, out, w=.018):
    seg = {'0':[[(0,0),(1,0),(1,1),(0,1),(0,0)]],'7':[[(0,1),(1,1),(.35,0)]],'9':[[(1,.5),(0,.5),(0,1),(1,1),(1,0),(0,0)]],'2':[[(0,1),(1,1),(1,.5),(0,.5),(0,0),(1,0)]]}
    for i, ch in enumerate(text):
        for ln in seg[ch]:
            for a, b in zip(ln, ln[1:]):
                q = [[c[0]+out*-1*((i-(len(text)-1)/2)*h*.78+(x-.5)*h*.5), .12*out, c[1]+(y-.5)*h] for x, y in (a, b)]; e = np.array(q[1])-q[0]; e /= np.linalg.norm(e); q = [np.array(q[0])-e*w*.5, np.array(q[1])+e*w*.5]; sew(K, stripe(S, q, w, lambda p: (0,out,0), mat, 'digit', n=8, across=2, lift=.0028, thick=.0010))
def top_jersey(K):
    o = K.top(.86, arm=[.080,.108,.122], body=(.232,.180), hem=.79); dress(o, tint('jersey2',1,.6)); S = tree(o); iv = paint('ivory2',(.70,.68,.62),.7); collar(K, S, iv, 0, .020, .003, o=o); digits(K, S, '9', (0,1.13), .20, iv, 1, .026); digits(K, S, '9', (.075,1.245), .045, iv, -1, .008)
    sew(K, stripe(S, [[x,-.16,1.12] for x in np.linspace(-.15,.15,20)], .034, lambda p: (p[0]*1.2,-1,0), iv, n=26, across=2, thick=.001)); cuffs(K, S, .74, iv, .016); K.save('jersey','top',(8000,2300),'chest belly',cloth=[o])
def top_linen(K):
    u = under(K, (.66,.63,.57)); o = K.top(.80, neck=K.neck+.004, arm=[.080,.104,.118], body=(.236,.182), hem=.80, gap=lambda z: lerp(z,[.8,1.1,K.neck-.05],[.075,.060,.040])); speckle(o, 5, .3, .95, 'linen'); S = tree(o); n = K.neck
    collar(K, S, tint('band',1.05,.95), .004, .040, .004, o=o, gap=.55); K.save('linen','top',(7800,2300),'chest belly',cloth=[u,o])
def top_mesh(K):
    u = under(K, None); u.modifiers.clear(); 
    for n in (1500, 1700, 1350, 1950, 2300):  # so coarse a net sometimes closes over the neck: take the first that stays open
        o = shirt(K.b, .87, K.neck, 1.95, None, tight=True, grow=.02, frames=16, faces=n, levels=0)
        if (coords(o)[edge(o)][:,2] > K.neck-.12).sum() > 11: break
        bpy.data.objects.remove(o)
    clear(o, [K.skin, tree(K.legs)], .006, K.rise-.015); clear(o, [tree(u)], .004, None, 1); N_ = tree(o); collar(K, N_, tint('band',.9,.8), 0, .014, o=o); m = bmesh.new(); m.from_mesh(o.data); bmesh.ops.inset_individual(m, faces=list(m.faces), thickness=.0031, use_even_offset=True); b_ = [f for f in m.faces if f.select] ; m.to_mesh(o.data); m.free()
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); hole = [f for f in bm.faces if all(len(v.link_edges) == 3 for v in f.verts)]; bmesh.ops.delete(bm, geom=hole, context='FACES_ONLY'); bm.to_mesh(o.data); bm.free(); dress(o, tint('net',.9,.7)); K.save('mesh','top',(10500,3200),'',cloth=[u])
def top_leather(K):
    u = under(K, (.022,.022,.024), -.05, K.rise-.03); S = tree(u, K.b.mesh); lea = tint('leather',1,.35); st = paint('steel',(.6,.6,.62),.25,.95); d = K.neck-1.385; y = 1.215+d; ringat = [(0,-.14,y),(0,.12,y+.02)]
    loop = [[math.cos(a)*.15, math.sin(a)*.12, y-.035-.02*math.sin(a)] for a in np.linspace(0,2*math.pi,61)]; straps(K, tree(u), [(loop, lambda p: (p[0],p[1],0))], lea, .026, n=61, back=.08); P = []
    for k in (1,-1): P += [([[0,-.14,y],[k*.075,-.10,K.neck-.055],[k*.095,-.02,K.neck+.005],[k*.095,.05,K.neck-.01],[k*.06,.12,y+.08],[0,.12,y+.02]], lambda p: (0, p[1]*9+.05, .9 if abs(p[1]+.0) < .06 else .1))]
    P += [([[0,-.14,y],[0,-.14,y-.04]], lambda p: (0,-1,0)), ([[0,.12,y+.02],[0,.12,y-.05]], lambda p: (0,1,0))]; straps(K, S, P, lea, .026)
    for c in ringat: q, n = onto(S, c, (0,-1 if c[1] < 0 else 1,0), .008); follow(bundle('ring', [ring(q, n, .021, .0032, 24, 7)], st), K.b)
    for a in np.linspace(.3,6.0,16): q, n = onto(tree(u), (math.cos(a)*.15, math.sin(a)*.12, y-.035-.02*math.sin(a)), (math.cos(a),math.sin(a),0), .007, back=.08); follow(bundle('stud', [lathe(q, n, [(-.002,.0045),(.001,.0040),(.0028,.0015)], 8)], st), K.b)
    K.save('leather','top',(7400,2100),'chest belly',cloth=[u])
def top_track(K):
    o = K.top(1.95, neck=K.neck+.012, arm=[.074,.080,.080], body=(.200,.160), hem=.845, grow=.04); dress(o, tint('nylon',1,.42)); S = tree(o); iv = paint('ivory3',(.72,.70,.66),.6); collar(K, S, tint('neck',.92,.5), .012, .040, .004, o=o); zipper(K, S, K.neck-.005, .87)
    for k in (1,-1):
        A, E, W = arm3(K, k)
        for s in (-1,0,1): sew(K, stripe(S, [A+[k*-.07,s*.016,.05], A+[k*.02,s*.016,0], E+[0,s*.016,0], E+(W-E)*.88+[0,s*.014,0]], .0075, lambda p, k=k: (k,0,.75), iv, n=50, across=1, thick=.001))
    c = [[math.cos(a)*.21, math.sin(a)*.17, .865] for a in np.linspace(0,2*math.pi,61)]; sew(K, stripe(S, c, .036, lambda p: (p[0],p[1],0), tint('hemband',.85,.7), 'hemband', n=61, across=2, thick=.003, back=.09)); K.save('track','top',(8600,2400),'chest belly sleeve fore',cloth=[o])
def top_vest(K):
    u = K.top(.66, arm=[.072,.092,.104], body=(.205,.158), hem=.83); dress(u, paint('inner2',(.030,.031,.034),.9)); collide(u); o = K.top(.06, neck=K.neck-.05, body=(.236,.186), hem=.82, strap=width(K,.132), armhole=.13, gap=lambda z: 0*z+.012); clear(o, [tree(u)], .009, None, 2); dress(o, tint('hivis',1,.6)); S = tree(o); re = paint('reflect',(.62,.63,.64),.28,.35)
    for z in (1.10,.95): sew(K, stripe(S, [[math.cos(a)*.22, math.sin(a)*.17, z] for a in np.linspace(-math.pi/2+.10,1.5*math.pi-.10,60)], .042, lambda p: (p[0],p[1],0), re, 'hi', n=60, across=2, thick=.001, lift=.003, back=.09))
    for k in (1,-1): sew(K, stripe(S, [[k*.105,-.12,1.10],[k*.105,-.10,K.neck-.10],[k*.11,-.01,K.neck-.01],[k*.105,.08,K.neck-.09],[k*.10,.12,1.10]], .040, lambda p: (0,p[1]*8,.9 if abs(p[1]) < .07 else .15), re, 'hi', n=44, across=2, thick=.001, lift=.003, far=.07))
    K.save('vest','top',(8400,2400),'chest belly',cloth=[u,o])
def top_apron(K):
    u = K.top(.72, arm=[.072,.092,.104], body=(.205,.158), hem=.83); dress(u, paint('inner3',(.55,.54,.51),.92)); S = tree(u, K.legs); n = K.neck; rows = []
    for v in np.linspace(0,1,26):
        z = n-.115-v*(n-.115-.50); w = lerp(z,[.5,.95,1.10,1.18,1.30],[.17,.185,.165,.110,.092]); rows.append([(Vector((x*w,-.10,z)), Vector((x*.55,-1,0))) for x in np.linspace(-1,1,13)])
    A = decal(S, rows, tint('canvas',1,.92), 'apron', .010, .003); settle(A, 2); q = coords(A); t = np.clip((.92-q[:,2])/.12, 0, 1); q[:,1] = q[:,1]*(1-t)+np.minimum(q[:,1], 1.1*q[:,0]**2-.192-.02*np.clip((.80-q[:,2])/.3, 0, 1))*t; put(A, q); sew(K, A); T = tree(A); sew(K, pouch(T, (0,-.12,.86), (0,-1,0), .22, .13, .008, tint('pocket2',.93,.92)))
    for k in (1,-1): straps(K, S, [([[k*.085,-.10,n-.12],[k*.095,-.05,n-.03],[k*.085,.02,n+.012],[k*.05,.07,n+.005],[0,.09,n-.002]], lambda p: (p[0]*3,p[1]*7,.8))], tint('tie',.8,.9), .020, .005, .003)
    straps(K, S, [([[math.cos(a)*.21, math.sin(a)*.17, 1.0] for a in np.linspace(-.35,math.pi+.35,40)], lambda p: (p[0],p[1],0))], tint('tie2',.8,.9), .022, .004, .003, back=.09); K.save('apron','top',(7800,2300),'chest belly',cloth=[u])
def top_crew(K):
    o = K.top(.66, arm=[.070,.090,.102], body=(.208,.162), hem=.83); speckle(o, 8, .18, .9, 'pique'); S = tree(o); n = K.neck; collar(K, S, tint('polo',1.35,.92), .006, .034, .004, o=o); sew(K, stripe(S, [[0,-.12,n-.03],[0,-.13,n-.13]], .026, lambda p: (0,-1,.1), tint('placket',1.2,.9), n=14, across=2, thick=.0015))
    for i in range(3): q, m = onto(S, (0,-.12,n-.05-i*.032), (0,-1,.1), .002); follow(bundle('btn', [lathe(q, m, [(0,.0045),(.0012,.0040)], 10)], paint('btn',(.4,.4,.4),.4)), K.b)
    re = paint('reflect2',(.62,.63,.64),.3,.3); sew(K, stripe(S, [[x,.14,1.24] for x in np.linspace(.11,-.11,20)], .046, lambda p: (p[0],1,0), re, n=20, across=2, thick=.001)); sew(K, stripe(S, [[x,-.14,1.23] for x in np.linspace(.05,.10,8)], .020, lambda p: (.3,-1,0), re, n=8, across=2, thick=.001)); K.save('crew','top',(7000,2100),'chest belly',cloth=[o])

# ---- Bottoms ---------------------------------------------------------------
def belt(K, T, z, steel=True):
    lea = paint('leather',(.012,.011,.012),.38); st = paint('steel',(.6,.6,.62),.25,.95); c = [[math.cos(a)*.15, math.sin(a)*.12, z] for a in np.linspace(-math.pi/2,1.5*math.pi,73)]; o = stripe(T, c, .030, lambda p: (p[0],p[1],0), lea, 'belt', n=73, across=2, lift=.002, thick=.0035); B = tree(o); q, _ = onto(B, (0,-.1,z), (0,-1,0), .002); sew(K, o)
    P = [tube([q+Vector((x,0,y)) for x, y in ((-.021,-.019),(.021,-.019),(.021,.019),(-.021,.019))], .0027, 8, closed=True, up=Vector((0,-1,0))), tube([q+Vector((-.021,-.001,0)), q+Vector((.016,-.003,0))], .002, 6)]
    if steel: P += [ring(onto(B, (math.cos(a)*.15, math.sin(a)*.12, z), (math.cos(a),math.sin(a),0), .0008)[0], (math.cos(a),math.sin(a),0), .0042, .0011, 8, 4) for a in np.linspace(0,2*math.pi,30,endpoint=False) if abs(a-1.5*math.pi) > .25]
    bone(bundle('buckle', P, st), 'hips')
def dark(name, k=.5): return tint(name, k, .9)
LONG = 'hips thigh shin'
def bot_jeans(K):
    r = K.rise; o = trousers(K.b, [.105,.122,.142,.158] if K.f else [.112,.130,.145,.155], rise=r); T = tree(o); q = coords(o); n = normals(o); fade = np.exp(-((np.abs(q[:,0])-.13)/.05)**2)*np.clip(-n[:,1]*1.3,0,1)*lerp(q[:,2],[.1,.3,.6,.85,.93],[.35,.7,.9,.5,0]); back = np.clip(n[:,1],0,1)*lerp(q[:,2],[.1,.5,.8,.9],[.2,.55,.6,.1]); k = np.maximum(fade,back*.8)[:,None]; g = np.random.default_rng(1).random((len(q),1)); dress(o, tinted('denim',.88)); tone(o, (np.array([.62,.66,.72])*(1-k)+np.array([2.6,2.3,1.9])*k)*(.9+.2*g)); [sew(K, x) for x in seams(T, K.b, (.03,.04,.06), r)]
    for s in (1,-1): sew(K, stripe(T, [[s*.085,-.1,r-.02],[s*.10,-.1,r-.05],[s*.15,-.08,r-.07]], .0035, lambda p, s=s: (s*.35,-1,0), dark('thread',.4), n=16, across=1, thick=.0012), decal(T, [[(Vector((s*(.045+.075*u),.1,.87-.085*v-(.018*(1-abs(2*u-1)) if v == 1 else 0))),(0,1,0)) for u in np.linspace(0,1,7)] for v in np.linspace(0,1,7)], tint('patch',.85,.9), 'patch', .001, .0022))
    belt(K, T, r-.015); K.save('jeans','bottom',(7200,2100),LONG,cloth=[o])
def bot_cargo(K):
    o = trousers(K.b, [.112,.128,.128,.116], rise=.95, grow=.06, drop=.04); speckle(o, 4, .15, .86, 'twill'); T = tree(o); a = cargo(K.b, T, (1,1,1), True); [x.data.materials[0].__setitem__('tint',1) for x in a[:2]]; [sew(K, x) for x in a+seams(T, K.b, (.6,.6,.6), .95)]; [x.data.materials[0].__setitem__('tint',1) for x in bpy.context.scene.objects if x.name.startswith('stripe') and x.name not in K.before]; belt(K, T, .935, False); K.save('cargo','bottom',(7200,2100),LONG,cloth=[o])
def bot_jog(K):
    o = trousers(K.b, [.104,.108,.098,.074], rise=.95, grow=.02, drop=.01, hem=.11, cuff=.035, boots=.012); dress(o, tint('nylon2',1,.45)); T = tree(o); iv = paint('ivory4',(.72,.70,.66),.6)
    for k in (1,-1):
        for s in (-1,0,1): sew(K, stripe(T, [[k*.17,s*.016,.93],[k*(K.b.j['knee'][0]+.08),K.b.j['knee'][1]+s*.016,.5],[k*(K.b.j['ankle'][0]+.05),K.b.j['ankle'][1]+s*.014,.15]], .0075, lambda p, k=k: (k,0,0), iv, n=56, across=1, thick=.001, lift=.0024, far=.13))
        sew(K, tubeobj([(k*.018,-.115,.93),(k*.024,-.128,.88),(k*.020,-.130,.83)], .0022, iv, T))
    sew(K, stripe(T, [[math.cos(a)*.15, math.sin(a)*.12, .933] for a in np.linspace(0,2*math.pi,60)], .032, lambda p: (p[0],p[1],0), tint('waist',.8,.7), 'waist', n=60, across=2, thick=.003)); K.save('jog','bottom',(7200,2100),LONG,cloth=[o])
def tubeobj(pts, w, mat, T): return bundle('cord', [tube([onto(T, p, (0,-1,0), w)[0] for p in pts], w, 6)], mat)
def bot_linen(K):
    o = trousers(K.b, [.104,.114,.114,.108], rise=.965, grow=.0, drop=.0, hem=.105, boots=.018); dress(o, tint('wool',1,.88)); T = tree(o)
    for k in (1,-1):
        for y, out in ((-.12,-1),(.12,1)): sew(K, stripe(T, [[k*.105,y,.88],[k*K.b.j['knee'][0],y,.5],[k*K.b.j['ankle'][0],y,.13]], .005, lambda p, out=out: (0,out,0), tint('crease',1.25,.8), n=56, across=1, lift=.0022, thick=.0006))
    belt(K, T, .945, False); K.save('linenPants','bottom',(6400,1900),LONG,cloth=[o])
def bot_shorts(K):
    o = trousers(K.b, [.114,.150,.165,.17], rise=.95, grow=.01, drop=.0, hem=.50, boots=.001); speckle(o, 7, .2, .9, 'short'); T = tree(o); [sew(K, tubeobj([(k*.018,-.115,.93),(k*.026,-.128,.88),(k*.020,-.130,.83)], .0022, paint('cord',(.6,.58,.54),.8), T)) for k in (1,-1)]
    sew(K, stripe(T, [[math.cos(a)*.15, math.sin(a)*.12, .933] for a in np.linspace(0,2*math.pi,60)], .032, lambda p: (p[0],p[1],0), tint('waist2',.85,.9), 'waist', n=60, across=2, thick=.003)); K.save('shorts','bottom',(3800,900),'hips thigh',cloth=[o])
def bot_wrap(K):
    b = K.b; n, m = 72, 30; v, f = [], []; hull = tree(b.mesh)
    for i in range(m):
        z = .955-i/(m-1)*.50
        for k in range(n):
            a = 2*math.pi*k/n; d = Vector((math.cos(a), math.sin(a), 0)); c = Vector((0,-.005,z)); h = hull.ray_cast(c+d*.232, -d, .232); r = (h[0]-c).length if h[0] else .1; r = max(r+.008, lerp(z,[.45,.75,.90,.955],[.235,.195,.165,.10])); v.append(c+d*r)
    for i in range(m-1):
        for k in range(n): f.append([i*n+k, i*n+(k+1)%n, (i+1)*n+(k+1)%n, (i+1)*n+k])
    o = mesh('skirt', v, f, tint('viscose',1,.75)); follow(o, b); drape(o, coords(o)[:,2] > .935, frames=45, grow=.05, levels=1); settle(o); T = tree(o)
    sew(K, stripe(T, [[.06,-.12,.945],[.075,-.14,.80],[.115,-.15,.62],[.16,-.14,.475]], .010, lambda p: (p[0]*2,-1,0), tint('edge',1.3,.75), n=40, across=1, lift=.003, thick=.002)); sew(K, stripe(T, [[math.cos(a)*.15, math.sin(a)*.12, .942] for a in np.linspace(0,2*math.pi,60)], .026, lambda p: (p[0],p[1],0), tint('sash',.8,.8), 'waist', n=60, across=2, thick=.004)); q, _ = onto(T, (.075,-.12,.94), (.5,-1,0), .008)
    bone(bundle('knot', [lathe(q, (.4,-1,0), [(-.008,.012),(0,.016),(.010,.010)], 10), tube([q, q+Vector((.012,-.010,-.05)), q+Vector((.02,-.008,-.12))], .0075, 6, .35), tube([q, q+Vector((-.010,-.010,-.045)), q+Vector((-.012,-.006,-.095))], .0075, 6, .35)], tint('knot',.8,.8)), 'hips'); K.save('wrap','bottom',(5200,1200),'hips',cloth=[o])

# ---- Shoes -----------------------------------------------------------------
def feet(K):
    b = K.b
    def mk(names_): [o.data.materials[0].__setitem__('tint',1) for o in bpy.context.scene.objects if o.name not in K.before and o.type == 'MESH' and o.name.split('.')[0] in names_]
    shoes(b, (1,1,1), (.70,.68,.63), (.7,.68,.64)); mk(('shoe',)); K.save('runner','shoes',(3400,760),'foot',cover=False)
    shoes(b, (1,1,1), (.022,.021,.021), (1,1,1), chunky=True); mk(('shoe',)); [bpy.data.objects.remove(o) for o in list(bpy.context.scene.objects) if o.name.startswith('laces') and o.name not in K.before]; K.save('loafer','shoes',(2600,620),'foot',cover=False)
    shoes(b, (1,1,1), (.015,.015,.016), (.02,.02,.02), chunky=True); mk(('shoe',))
    for s in (1,-1):  # the shaft climbs the shin
        k, a = [Vector(b.j[x]) for x in ('knee','ankle')]; k.x *= s; a.x *= s; d = (k-a).normalized(); P = b.P[(b.P[:,0]*s > 0)&(b.P[:,2] < .4)]; v, f = [], []; n = 22; hs = [.055,.085,.12,.155,.19,.215,.217,.190]
        for i, z in enumerate(hs):
            sec = P[np.abs(P[:,2]-z) < .012]; c = (sec.max(0)+sec.min(0))/2; r = (sec.max(0)-sec.min(0))/2+(.014 if i < 7 else .004)
            if z < .11: c[1] = c[1]*.4+(a.y+.004)*.6; r[1] = min(r[1], .066)
            for q in range(n): t = 2*math.pi*q/n; v.append(Vector((c[0]+math.cos(t)*r[0]*(1.06 if i in (5,6) else 1), c[1]+math.sin(t)*r[1]*(1.06 if i in (5,6) else 1), z)))
        for i in range(len(hs)-1):
            for q in range(n): f.append([i*n+q, i*n+(q+1)%n, (i+1)*n+(q+1)%n, (i+1)*n+q])
        o = bone(mesh('shaft', v, f, tint('shaft',1,.42)), 'shin'+('.L' if s > 0 else '.R')); T = tree(o); lac = [tube([onto(T, (a.x+x*s, -.1, z), (0,-1,0), .002)[0] for x in (-.016,0,.016)], .0024, 5, .6) for z in (.115,.135,.155,.175,.195)]; bone(bundle('lace2', lac, paint('lc',(.02,.02,.02),.8)), 'shin'+('.L' if s > 0 else '.R'))
    K.save('boots','shoes',(4200,900),'foot',cover=False)
    S = K.skin
    for s in (1,-1):
        P = b.P; f = P[(b.w('foot') > .6)&(P[:,0]*s > 0)&(P[:,2] < .10)]; h, e = [Vector((*p[:2],0)) for p in (f[f[:,1].argmax()], f[f[:,1].argmin()])]; d = (e-h).normalized(); w = Vector((-d.y,d.x,0)); L = (e-h).length+.03; h = h-d*.014; half = lambda u: np.interp(u, [0,.04,.15,.35,.55,.75,.88,.96,1],[.020,.032,.039,.038,.043,.050,.044,.030,.012]); v, fc = [], []; m = 36; prof = [(0,.9),(.003,1.02),(.014,1.04),(.018,.99)]
        for z, r in prof:
            for q in range(m): a = 2*math.pi*q/m; u = .5-.5*math.cos(a); v.append(h+d*(u*L)+w*(half(u)*r*(1 if a < math.pi else -1))+Vector((0,0,z-.012)))
        fc = [[i*m+q, i*m+(q+1)%m, (i+1)*m+(q+1)%m, (i+1)*m+q] for i in range(len(prof)-1) for q in range(m)]+[list(range(m)), [(len(prof)-1)*m+q for q in range(m)]]; side = '.L' if s > 0 else '.R'; bone(mesh('slide', v, fc, tint('foam',.9,.7)), 'foot'+side)
        c = h+d*L*.64; pts = [c+w*(math.cos(t)*.048)+Vector((0,0,.03+math.sin(t)*.04)) for t in np.linspace(math.pi,0,17)]; bone(stripe(S, pts, .062, lambda p, c=c: Vector(p)-c-Vector((0,0,.012)), tint('band',1,.6), 'band', n=20, across=4, lift=.003, thick=.005), 'foot'+side)
    K.save('slides','shoes',(2200,560),'',cover=False)

# ---- Everything on the head ------------------------------------------------
def dome(b, line, lift, mat):
    F = FACE[b.sex]; o = carve(b, [line(b.P), .8-b.w('head')], 'dome'); even(o, b, 700); q = coords(o); c = np.array(F['c']); d = q-c; d /= np.linalg.norm(d,axis=1)[:,None]; put(o, q+d*lift); settle(o, 4); m = o.modifiers.new('s','SOLIDIFY'); m.thickness = .003; m.offset = 1; activate(o); bpy.ops.object.modifier_apply(modifier='s'); o.data.shade_smooth(); dress(o, mat); return bone(o, 'head')
def rim(o, c, a, w=.12):
    """The lower edge of a dome in one direction (a = 0 is the face)."""
    q = coords(o); az = np.arctan2(q[:,0]-c[0], -(q[:,1]-c[1])); d = np.abs((az-a+math.pi)%(2*math.pi)-math.pi); k = q[d < w]; e = k[np.argsort(k[:,2])[:6]]; return Vector((c[0]+math.sin(a)*np.hypot(e[:,0]-c[0], e[:,1]-c[1]).mean(), c[1]-math.cos(a)*np.hypot(e[:,0]-c[0], e[:,1]-c[1]).mean(), e[:,2].mean()))
def headband(K, S, z0, slope, w, mat, lift=.004, thick=.003, n=64):
    F = FACE[K.sex]; c = F['c']; return bone(stripe(S, [[math.sin(a)*.1, c[1]-math.cos(a)*.11, z0-slope*(.5-.5*math.cos(a))] for a in np.linspace(0,2*math.pi,n)], w, lambda p: (p[0], p[1]-c[1], 0), mat, 'headband', n=n, across=2, lift=lift, thick=thick), 'head')
def head(K):
    b, S = K.b, K.skin; F = FACE[K.sex]; ex, ez = F['eye']; c = F['c']; line = lambda P: F['brow']+.026-.52*np.clip(P[:,1]+.07,0,.14)-P[:,2]
    o = dome(b, line, .024, tint('cap',1,.85)); T = tree(o); st = [stripe(T, [[math.sin(a)*x, c[1]-math.cos(a)*x, c[2]+math.cos(x/.1*1.25)*.11] for x in np.linspace(.01,.098,10)], .003, lambda p: (p[0],p[1]-c[1],(p[2]-c[2])), tint('stitch',.7,.9), n=14, across=1, thick=.001) for a in np.linspace(0,2*math.pi,6,endpoint=False)]; [bone(x,'head') for x in st]; q, n = onto(T, (c[0],c[1],c[2]+.2), (0,0,1), 0); bone(bundle('knob', [lathe(q, (0,0,1), [(-.002,.008),(.003,.006),(.005,.002)], 10)], tint('knob',.8,.8)), 'head')
    v, f = [], []; m, r = 21, 6; rims = [rim(o, c, math.pi-(k/(m-1)-.5)*1.9)+Vector((0,-.002,.004)) for k in range(m)]  # the peak points backwards
    for i in range(r):
        for k in range(m): a = (k/(m-1)-.5)*1.9; p = rims[k]; L = .068*i/(r-1)*(1-.55*abs(a/.95)**3); v.append(p+Vector((math.sin(a)*L*.35, L, -.20*L-.035*(a/.95)**2*i/(r-1)*.6)))
    for i in range(r-1):
        for k in range(m-1): f.append([i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k])
    p = mesh('peak', v, f, tint('peak',.9,.85)); md = p.modifiers.new('s','SOLIDIFY'); md.thickness = .004; activate(p); bpy.ops.object.modifier_apply(modifier='s'); bone(p,'head'); K.save('cap','hat',(2600,560),cover=False)
    o = dome(b, line, .025, tint('bucket',1,.9)); T = tree(o); v, f = [], []; m = 48; rims = [rim(o, c, 2*math.pi*k/m) for k in range(m)]
    for i in range(7):
        for k in range(m): a = 2*math.pi*k/m; d = Vector((math.sin(a), -math.cos(a), 0)); p = rims[k]; u = i/6; v.append(p+d*(.052*u-.001)+Vector((0,0,.004-.042*u+.0025*math.sin(a*5)*u)))
    for i in range(6):
        for k in range(m): f.append([i*m+k,i*m+(k+1)%m,(i+1)*m+(k+1)%m,(i+1)*m+k])
    p = mesh('brim', v, f, tint('brim',1,.9)); md = p.modifiers.new('s','SOLIDIFY'); md.thickness = .003; activate(p); bpy.ops.object.modifier_apply(modifier='s'); bone(p,'head'); K.save('bucket','hat',(2600,560),cover=False)
    X = tree(b.mesh, K.tee); random.seed(3); parts = []; n_ = b.j['neck']
    for j in range(4):
        pts = []
        for i in range(48): a = 2*math.pi*i/48; R = .070+.012*(j%2)+(.010 if K.f else .017); z = n_[2]+.038+.018*j-.030*max(0,-math.sin(a))*(1.6-j*.35)+.006*math.sin(3*a+j*2); q, m_ = onto(X, (math.cos(a)*R, n_[1]-.018+math.sin(a)*R, z), (math.cos(a),math.sin(a),.25), .012); g = Vector((math.cos(a)*R, n_[1]-.018+math.sin(a)*R*1.05, z)); pts.append(g if (g-Vector((0,n_[1]-.018,z))).length > (q-Vector((0,n_[1]-.018,z))).length else q)
        parts.append(tube(pts, lambda t, j=j: .0165+.003*math.sin(t*31+j)+.002*math.sin(t*67), 9, .8, closed=True))
    bone(bundle('scarf', parts, tint('gauze',1,.95)), 'chest'); rows = []
    for v_ in np.linspace(0,1,14): z = n_[2]+.012-v_*.20; w = .135*(1-v_)**.8+.004; rows.append([(Vector((x*w,-.11,z)), Vector((x*.5,-1,.2))) for x in np.linspace(-1,1,13)])
    o = decal(X, rows, tint('gauze2',.93,.95), 'tail', .012, .003); settle(o, 3); q = coords(o); q[:,1] -= .004*np.sin(q[:,0]*90+q[:,2]*40); put(o, q); bone(o,'chest'); K.save('scarf','hat',(4600,900),cover=False)
    headband(K, S, F['brow']+.040, .02, .024, paint('elastic',(.03,.03,.032),.9), .020, .003); q = Vector((0, onto(S,(0,-.1,F['brow']+.042),(0,-1,0),.024)[0].y, F['brow']+.042)); bone(bundle('lamp', [lathe(q, (0,-1,-.15), [(-.006,.018),(.0,.022),(.016,.022),(.020,.019)], 18), lathe(q+Vector((0,.2,-.02)), (0,1,0), [(-.02,.02),(.0,.024),(.014,.02)], 8)], paint('lampbody',(.03,.03,.032),.4)), 'head'); bone(bundle('bulb', [lathe(q, (0,-1,-.15), [(.019,.0175),(.0215,.016),(.022,.004)], 18)], paint('bulb',(.9,.9,.86),.15)), 'head'); K.save('lamp','hat',(1500,400),cover=False)
    # Eyes.
    shades(b, (1,1,1)); [o.data.materials[0].__setitem__('tint',1) for o in bpy.context.scene.objects if o.name.startswith('shades') and o.name not in K.before]; K.save('ovalShades','eyes',(1900,420),cover=False)
    specs(b, (1,1,1)); [o.data.materials[0].__setitem__('tint',1) for o in bpy.context.scene.objects if o.name.startswith('specs') and o.name not in K.before]; K.save('specs','eyes',(1500,420),cover=False)
    y0 = onto(S, (0,-.1,ez+.004), (0,-1,0), 0)[0].y-.007
    def shield(h, lift, mat, frame, thick, span=1.05, drop=.0):
        v, f = [], []; m, r = 31, 9; W = F['ear']*.96; D = .072
        for i in range(r):
            for k in range(m): a = (k/(m-1)-.5)*2*span; z = (i/(r-1)-.5)*2; nose = math.exp(-(a/.16)**2)*max(0,-z)*.62; v.append(Vector((math.sin(a)/math.sin(span)*W, y0-lift+D*(1-math.cos(a))/(1-math.cos(span)), ez+drop+h*(z+nose)*(1-.42*abs(a/span)**2.2)+.006*abs(a/span))))
        for i in range(r-1):
            for k in range(m-1): f.append([i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k])
        o = mesh('shield', v, f, mat); md = o.modifiers.new('s','SOLIDIFY'); md.thickness = .002; activate(o); bpy.ops.object.modifier_apply(modifier='s'); bone(o,'head'); rim = [v[k] for k in range(m)]+[v[(r-1)*m+k] for k in range(m-1,-1,-1)]; return bone(bundle('rim', [tube(rim, thick, 7, closed=True, up=Vector((0,-1,0)))], frame), 'head'), v[(r//2)*m], v[(r//2)*m+m-1]
    fr = tint('frame2',1,.3); _, a, e = shield(.0235, .002, paint('visor',(.02,.014,.030),.05,.5), fr, .0022)
    bone(bundle('arms', [tube([p, Vector((s*F['ear']*.95, -.03, ez+.008)), Vector((s*F['ear']*.92, .004, ez+.008)), Vector((s*F['ear']*.90, .026, ez-.008))], .003, 6, 1.6) for s, p in ((-1,a),(1,e))], fr), 'head'); K.save('speed','eyes',(1900,420),cover=False)
    shield(.0330, .010, paint('visor2',(.10,.045,.012),.06,.4), tint('frame3',1,.55), .0075, .92, -.001); headband(K, S, ez+.004, .0, .030, tint('elastic2',.8,.9), .003, .003); K.save('dust','eyes',(2600,560),cover=False)
    # Ears, face, neck and wrists.
    lobe = [Vector((s*(F['ear']*.985), -.006, F['nose']-.004)) for s in (1,-1)]; P = b.P; hd = (b.w('head') > .8)&(np.abs(P[:,0]) > F['ear']*.80)&(np.abs(P[:,2]-F['nose']-.002) < .010); low = P[hd]; low = low[np.argsort(low[:,2])[:12]].mean(0) if hd.any() else np.array(lobe[0]); lp = Vector((abs(low[0]), low[1], low[2]))
    bone(bundle('hoop', [ring(Vector((s*(lp.x+.003), lp.y, lp.z-.015)), (1,.25*s,0), .0155, .0015, 26, 6) for s in (1,-1)], tint('gold',1,.22,.95)), 'head'); K.save('hoops','jewel',(600,240),cover=False)
    ear = [(s, onto(S, (s*.1,-.004,ez-.018), (s,-.12,0), 0)[0]) for s in (1,-1)]; bone(bundle('plug', [lathe(q, (s,-.1,-.1), [(-.008,.004),(.002,.0055),(.007,.0045),(.009,.002)], 10) for s, q in ear], paint('foam2',(.75,.24,.05),.8)), 'head'); K.save('plugs','ears',(240,120),cover=False)
    sh = tint('shell',1,.3,.35); pd = paint('pad',(.015,.015,.017),.75); top = F['crown']+.028; band = [Vector((s*0+math.sin(a)*(F['ear']+.022), -.004, ez-.012+.0+math.cos(a)*(top-ez+.012))) for a in np.linspace(-1.42,1.42,25) for s in (1,)]; bone(bundle('band', [tube(band, .0085, 9, .45, up=Vector((0,1,0)))], sh), 'head')
    bone(bundle('cups', [lathe(Vector((s*(F['ear']+.017),-.004,ez-.016)), (s,0,.06), [(-.002,.034),(.006,.036),(.014,.034),(.018,.027),(.019,.012)], 26) for s in (1,-1)], sh), 'head'); bone(bundle('pads', [lathe(Vector((s*(F['ear']+.017),-.004,ez-.016)), (s,0,.06), [(-.026,.020),(-.025,.030),(-.016,.036),(-.006,.035),(-.002,.032)], 26) for s in (1,-1)], pd), 'head'); K.save('phones','ears',(2200,520),cover=False)
    phones(b, tree(b.mesh, K.tee), (1,1,1), metal=.35); [o.data.materials[0].__setitem__('tint',1) for o in bpy.context.scene.objects if o.name.startswith('phones') and o.name not in K.before]; K.save('neckphones','ears',(2000,520),cover=False)
    random.seed(2); gm = [(s*(.030+.0085*i), F['eye'][1]-.020-.004*math.sin(i*1.1)-.0055*(j%2)*1.0, .0021-.0003*abs(i-1.5)) for s in (1,-1) for i in range(5) for j in range(2)]+[(0,F['brow']+.012,.0026)]; P_ = []
    for x, z, r in gm: q, n = onto(S, (x,-.1,z), (x*6,-1,0), .0004); P_.append(lathe(q, n, [(-.0004,r),(.0006,r),(.0019,r*.45)], 6))
    bone(mesh_flat('gem', P_, tint('gem',1.6,.08,.7)), 'head'); K.save('gems','glitter',(800,260),cover=False)
    necklace(b, tree(b.mesh, K.tee), .085, w=.0019); [o.data.materials[0].__setitem__('tint',1) for o in bpy.context.scene.objects if o.name.startswith('chain') and o.name not in K.before]; retint('chain', K); K.save('chain','jewel',(480,240),cover=False)
    for i, col in enumerate((None,(.75,.12,.35),None,(.8,.62,.05),(.05,.5,.12))): bracelet(b, .955+(i%3)*.028, col or (1,1,1), .0046, s=1 if i < 3 else -1)
    for o in bpy.context.scene.objects:
        if o.name not in K.before and o.name.split('.')[0] == 'band' and tuple(round(x,2) for x in o.data.materials[0].diffuse_color[:3]) == (1,1,1): o.data.materials[0]['tint'] = 1
    K.save('bandsW','jewel',(1000,360),cover=False)
def retint(name, K):
    for o in bpy.context.scene.objects:
        if o.name.startswith(name) and o.name not in K.before: o.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (1,1,1,1)
def mesh_flat(name, parts, mat): o = bundle(name, parts, mat); o.data.shade_flat(); return o
def box(c, s, r=.006, turn=None):
    """A rounded box."""
    m = bmesh.new(); bmesh.ops.create_cube(m, size=1); 
    for v in m.verts: v.co = Vector((v.co.x*s[0], v.co.y*s[1], v.co.z*s[2]))
    bmesh.ops.bevel(m, geom=list(m.edges), offset=min(r, min(s)*.45), segments=2, affect='EDGES', profile=.6)
    m.verts.ensure_lookup_table(); m.verts.index_update(); R = turn or Matrix.Identity(3); out = [Vector(c)+R@v.co for v in m.verts], [[v.index for v in f.verts] for f in m.faces]; m.free(); return out

# ---- Carried ---------------------------------------------------------------
def carried(K):
    b = K.b; X = tree(K.tee, K.legs, b.mesh); n = K.neck; web = tint('web',.7,.8)
    front = [[-.085,.0,n+.005],[-.07,-.09,n-.06],[.0,-.14,1.16],[.11,-.14,1.02],[.185,-.05,.93]]; rear = [[-.085,.0,n+.005],[-.075,.08,n-.05],[.0,.13,1.17],[.11,.12,1.02],[.185,.0,.93]]; fo = lambda p: (p[0]*1.2, p[1]*8, .9 if abs(p[1]) < .05 and p[2] > n-.05 else .05)
    straps(K, X, [(front, fo),(rear, fo)], web, .028, .010, .003, 50); q, m_ = onto(X, (.10,-.14,1.03), (.35,-1,0), .012); R = Matrix.Rotation(.35,3,'Z')@Matrix.Rotation(-.28,3,'Y'); pc = q+m_*.022
    bone(bundle('bag', [box(pc,(.20,.050,.125),.018,R), box(pc+m_*.027+Vector((0,0,-.018)),(.15,.022,.070),.010,R)], tint('bag',1,.75)), 'spine'); bone(bundle('zip', [box(pc+m_*.026+Vector((0,0,.030)),(.16,.004,.004),.001,R)], paint('zip3',(.5,.5,.52),.3,.9)), 'spine'); K.save('sling','bag',(2400,560),cover=False)
    yb = max(onto(X, (0,.1,z), (0,1,0), 0)[0].y for z in (1.0,1.1,1.2,1.3)); c = Vector((0, yb+.040, n-.215)); bone(bundle('pack', [box(c,(.225,.085,.34),.035), box(c+Vector((0,.045,-.055)),(.17,.030,.18),.014)], tint('pack',1,.7)), 'chest')
    for s in (1,-1): straps(K, X, [([[s*.085,.09,n-.07],[s*.095,.03,n-.005],[s*.10,-.04,n-.02],[s*.105,-.10,n-.12],[s*.13,-.09,1.12],[s*.165,.0,1.04],[s*.12,.10,1.02]], lambda p, s=s: (s*(1.6 if p[2] < 1.12 else .1), p[1]*8, .9 if p[2] > n-.06 else 0))], web, .036, .009, .005, 56)
    h = [onto(X, p, d, .018)[0] for p, d in (((.09,.05,n-.01),(.2,.4,1)),((.10,-.05,n-.03),(.1,-.6,.8)),((.10,-.11,n-.13),(.1,-1,0)),((.115,-.12,1.18),(.2,-1,0)))]; bone(bundle('hose', [tube(h+[h[-1]+Vector((-.01,-.012,-.03))], .0045, 7)], paint('hose',(.05,.25,.42),.35)), 'chest'); K.save('waterpack','bag',(3000,680),cover=False)
    q, m_ = onto(X, (0,-.14,1.06), (0,-1,0), .008); cc = q+Vector((0,-.026,0))
    for s in (1,-1): straps(K, X, [([[0,.07,n+.015],[s*.07,.04,n+.018],[s*.092,-.02,n+.0],[s*.080,-.09,n-.09],[s*.060,-.14,1.13],[s*.062,-.14,1.085]], lambda p, s=s: (s*.4, p[1]*8, .9 if p[2] > n-.05 else 0))], paint('strap2',(.02,.02,.022),.7), .020, .007, .002, 44)
    bone(bundle('camera', [box(cc,(.125,.042,.078),.010), box(cc+Vector((0,.0,.046)),(.045,.038,.026),.008), box(cc+Vector((-.045,-.012,-.004)),(.030,.040,.072),.010), lathe(cc, (0,-1,0), [(.018,.031),(.024,.033),(.060,.032),(.082,.035),(.086,.032),(.080,.026)], 26)], tint('camera',1,.5)), 'spine'); bone(bundle('glass', [lathe(cc, (0,-1,0), [(.076,.027),(.079,.020),(.080,.005)], 20)], paint('glass',(.02,.02,.05),.04,.3)), 'spine'); K.save('camera','bag',(2200,520),cover=False)
    # The right hand's palm, in the resting pose. Things are held upright along the forearm's side.
    W, T_ = [Vector(b.j[k]) for k in ('wrist','tip')]; W.x *= -1; T_.x *= -1; d = (T_-W).normalized(); P = b.P[(b.w('hand') > .6)&(b.P[:,0] < 0)]; pal = Vector(P[np.abs((P-np.array(W))@np.array(d)-(T_-W).length*.48) < .014].mean(0)); inn = (Vector((1,0,.0))-d*d.x).normalized(); fw = d.cross(inn).normalized(); fw = fw if fw.y < 0 else -fw; g = pal+inn*.030; R = Matrix((inn, d, fw)).transposed(); up = fw; hb = lambda o: bone(o, 'hand.R')
    # `fw` points out of the fist on the thumb side: up, once the elbow is bent.
    hb(bundle('phone', [box(g+up*.030-inn*.008,(.0085,.072,.150),.006,R)], tint('phone',1,.25))); hb(bundle('screen', [box(g+up*.030-inn*.0032,(.0012,.064,.140),.0005,R)], paint('screen',(.10,.16,.24),.08))); K.save('phone','hand',(420,200),cover=False)
    hb(bundle('bottle', [lathe(g-up*.055, up, [(0,.022),(.004,.030),(.05,.031),(.075,.029),(.10,.031),(.135,.031),(.160,.020),(.168,.013),(.176,.013)], 20)], tint('water',1.1,.12))); hb(bundle('lid', [lathe(g-up*.055, up, [(.176,.0145),(.190,.0145),(.191,.012)], 14)], paint('lid',(.72,.72,.72),.5))); K.save('bottle','hand',(700,240),cover=False)
    ribs = []; n_ = 13; v, f = [], []
    for k in range(n_*2+1): a = (k/(n_*2)-.5)*2.5; r0 = up*math.cos(a)+d*math.sin(a); v += [g+r0*.075+inn*(.004 if k%2 else -.004), g+r0*.215+inn*(.007 if k%2 else -.007)]
    for k in range(n_*2): f.append([k*2,k*2+1,k*2+3,k*2+2])
    o = mesh('fan', v, f, tint('silk',1,.6), smooth=False); hb(o); hb(bundle('ribs', [tube([g-up*.03, g+(up*math.cos(a)+d*math.sin(a))*.205], .0021, 4) for a in np.linspace(-1.25,1.25,n_+1)], tint('rib2',.35,.5))); K.save('fan','hand',(900,360),cover=False)
    pole = [g-up*.30, g+up*.95]; hb(bundle('pole', [tube(pole, .009, 8)], paint('pole',(.30,.30,.31),.35,.6))); v, f = [], []; m, r = 20, 12
    for i in range(r):
        for k in range(m): u = k/(m-1); v.append(g+up*(.93-.40*i/(r-1)-.05*u*u)+d*0-inn*0+(d*-1)*(u*.58)+inn*(.045*math.sin(u*8+i*.25)*u**.6))
    for i in range(r-1):
        for k in range(m-1): f.append([i*m+k,i*m+k+1,(i+1)*m+k+1,(i+1)*m+k])
    hb(mesh('flag', v, f, tint('flag',1,.75))); K.save('flag','hand',(620,300),cover=False)
    hb(bundle('radio', [box(g+up*.015,(.034,.056,.125),.008,R), tube([g+up*.075+d*.016, g+up*.215+d*.016], .0055, 7), lathe(g+up*.077-d*.014, up, [(0,.008),(.014,.008),(.015,.005)], 10)], tint('radio',1,.6))); hb(bundle('led', [box(g+up*.055+inn*.017,(.002,.036,.020),.0008,R)], paint('led',(.30,.42,.30),.3))); K.save('radio','hand',(700,260),cover=False)
    hb(bundle('shaker', [lathe(g-up*.075, up, [(0,.026),(.003,.029),(.10,.039),(.103,.041),(.112,.041),(.150,.031),(.158,.020),(.185,.018),(.192,.012)], 22)], tint('shaker',1,.18,.95))); K.save('shaker','hand',(620,240),cover=False)

TOPS = [top_tee, top_tank, top_cut, top_racer, top_jersey, top_linen, top_mesh, top_leather, top_track, top_vest, top_apron, top_crew]; BOTS = [bot_jeans, bot_cargo, bot_jog, bot_linen, bot_shorts, bot_wrap]
GROUPS = dict(skin=[skin], faces=[faces], hair=[hairs], feet=[feet], head=[head], carried=[carried], **{f.__name__: [f] for f in TOPS+BOTS})
if __name__ == '__main__':
    sex, groups, base, out = sys.argv[-4:]; bpy.ops.wm.read_factory_settings(use_empty=True); os.makedirs(out, exist_ok=True); K = Kit(sex, base, out); _ = K.tee if groups == 'fit' else None
    import traceback
    for g in groups.split(','):
        for fn in GROUPS.get(g, []):
            t = time.time()
            try: fn(K)
            except Exception: traceback.print_exc(); print('FAILED', sex, g); [bpy.data.objects.remove(x) for x in list(bpy.context.scene.objects) if x.name not in K.before]
            print('TIME', sex, g, round(time.time()-t))
