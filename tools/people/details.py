"""Hair, faces, shoes and everything worn. Shapes follow the finished surface by casting rays onto it."""
from clothes import *
import random
from mathutils.bvhtree import BVHTree
from mathutils import Matrix, Quaternion

FACE = {'female': dict(eye=(.0345,1.534), brow=1.5545, lip=1.4665, lipw=.0255, chin=1.426, nose=1.496, crown=1.641, c=(0,-.045,1.55), ear=.088),
        'male': dict(eye=(.034,1.572), brow=1.590, lip=1.500, lipw=.029, chin=1.455, nose=1.534, crown=1.684, c=(0,-.045,1.588), ear=.092)}

def tree(*objs):
    v, f = [], []
    for o in objs:
        k = len(v); v += [x.co.copy() for x in o.data.vertices]; f += [[k+i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(v, f)
def mesh(name, v, f, mat, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(x) for x in v], [], f); m.validate(); m.update(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); m.materials.append(mat)
    b = bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free()
    if smooth: m.shade_smooth()
    return o
def join(name, objs):
    activate(objs[0]); [o.select_set(True) for o in objs]; bpy.ops.object.join(); objs[0].name = name; return objs[0]
def bone(o, n): o.vertex_groups.clear(); o.vertex_groups.new(name=n).add(list(range(len(o.data.vertices))), 1, 'REPLACE'); return o
def tone(o, colors):
    """Per-vertex colour multiplied into the material."""
    a = o.data.color_attributes.get('Tone') or o.data.color_attributes.new('Tone','FLOAT_COLOR','POINT'); a.data.foreach_set('color', np.concatenate([colors, np.ones((len(colors),1))],1).astype(np.float32).ravel())
def toned(name, rough=.8, metal=0.):
    m = paint(name, (1,1,1), rough, metal); n = m.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'Tone'; m.node_tree.links.new(n.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); return m

def tube(points, radius, sides=8, flat=1., closed=False, up=Vector((0,0,1)), caps=True):
    p = [Vector(x) for x in points]; n = len(p); v, f = [], []; r = radius if callable(radius) else (lambda t: radius)
    side0 = None
    for i, c in enumerate(p):
        a, b = p[(i-1)%n] if closed or i else c, p[(i+1)%n] if closed or i < n-1 else c; d = (b-a).normalized()
        if side0 is None:
            s = d.cross(up)
            if s.length < .05: s = d.orthogonal()
        else:
            s = side0-d*side0.dot(d)
            if s.length < 1e-4: s = d.orthogonal()
        s.normalize(); side0 = s; u = s.cross(d); w = r(i/max(1,n-1))
        for k in range(sides): a_ = 2*math.pi*k/sides; v.append(c+s*math.cos(a_)*w+u*math.sin(a_)*w*flat)
    for i in range(n if closed else n-1):
        for k in range(sides): f.append([i*sides+k, i*sides+(k+1)%sides, ((i+1)%n)*sides+(k+1)%sides, ((i+1)%n)*sides+k])
    if caps and not closed: f += [list(range(sides))[::-1], [(n-1)*sides+k for k in range(sides)]]
    return v, f
def bundle(name, parts, mat):
    v, f = [], []
    for a, b in parts: k = len(v); v += a; f += [[k+i for i in x] for x in b]
    return mesh(name, v, f, mat)
def ring(c, axis, r, w, n=32, sides=10, flat=1., arc=1., start=0.):
    axis = Vector(axis).normalized(); a = axis.orthogonal().normalized(); b = axis.cross(a)
    return tube([Vector(c)+(a*math.cos(2*math.pi*(start+arc*i/n))+b*math.sin(2*math.pi*(start+arc*i/n)))*r for i in range(n if arc == 1. else n+1)], w, sides, flat, closed=arc == 1., up=axis)
def lathe(c, axis, profile, n=28):
    axis = Vector(axis).normalized(); a = axis.orthogonal().normalized(); b = axis.cross(a); v = [Vector(c)+axis*h+(a*math.cos(2*math.pi*k/n)+b*math.sin(2*math.pi*k/n))*r for h, r in profile for k in range(n)]
    f = [[i*n+k, i*n+(k+1)%n, (i+1)*n+(k+1)%n, (i+1)*n+k] for i in range(len(profile)-1) for k in range(n)]; return v, f+[list(range(n)), [(len(profile)-1)*n+k for k in range(n)]]

def onto(t, p, d, lift, far=.35, back=0):
    """Where a ray that comes from outside along -d first meets the surface."""
    # Keep far short where an arm, a head or the other leg could be in the way; with back the ray leaves from inside instead.
    d = Vector(d).normalized(); p = Vector(p); h = t.ray_cast(p-d*back, d, back+.25) if back else t.ray_cast(p+d*far, -d, far*2)
    if not h[0]: h = t.find_nearest(p)
    n = h[1] if h[1].dot(d) > 0 else -h[1]; return h[0]+n*lift, n
def decal(t, rows, mat, name, lift=.0016, thick=.0025, **far):
    """rows: list of rows of (point, outward direction). A thin sheet sewn onto the surface with real edges."""
    n = len(rows[0]); v, f = [], []
    for r in rows:
        for p, d in r: v.append(onto(t, p, d, lift, **far)[0])
    for i in range(len(rows)-1):
        for k in range(n-1): f.append([i*n+k, i*n+k+1, (i+1)*n+k+1, (i+1)*n+k])
    o = mesh(name, v, f, mat); m = o.modifiers.new('s','SOLIDIFY'); m.thickness = thick; m.offset = 1; activate(o); bpy.ops.object.modifier_apply(modifier='s'); o.data.shade_smooth(); return o
def stripe(t, path, width, out, mat, name='stripe', n=40, across=4, lift=.0016, thick=.002, **far):
    """A band along a path. out(point) gives the outward direction."""
    p = np.array(path, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; u = np.linspace(0, d[-1], n); p = np.stack([np.interp(u, d, p[:,i]) for i in range(3)], 1); rows = []
    for i in range(n):
        g = Vector(p[min(n-1,i+1)]-p[max(0,i-1)]).normalized(); o = Vector(out(p[i])).normalized(); s = g.cross(o).normalized(); rows.append([(Vector(p[i])+s*width*(k/across-.5), o) for k in range(across+1)])
    return decal(t, rows, mat, name, lift, thick, **far)
def pouch(t, c, out, w, h, puff, mat, name='pocket', n=9):
    """A stuffed pocket with a flap."""
    out = Vector(out).normalized(); s = out.cross(Vector((0,0,1))).normalized(); parts = []
    for (cz, hh, pf, ww) in ((0, h, puff, w), (h*.42, h*.26, puff+.007, w*1.06)):
        v, f = [], []
        for i in range(n+1):
            for k in range(n+1):
                x, z = k/n*2-1, i/n*2-1; q, m = onto(t, Vector(c)+s*x*ww/2+Vector((0,0,cz+z*hh/2)), out, 0); e = (1-abs(x)**6)*(1-abs(z)**6); v.append(q+out*(pf*e**.5-.001))
        for i in range(n):
            for k in range(n): a = i*(n+1)+k; f.append([a, a+1, a+n+2, a+n+1])
        parts.append((v, f))
    return bundle(name, parts, mat)

# ---- Heads ---------------------------------------------------------------
def eyes(b, iris):
    for o in (b.eyeL, b.eyeR):
        # Rebuild the ball so the iris has clean rings facing the front.
        p = coords(o); c = (p.max(0)+p.min(0))/2; r = (p.max(0)-p.min(0)).max()/2; prof = [(0,.02),(.12,.12),(.24,.24),(.27,.27),(.4,.4),(.52,.52),(.58,.58),(.8,.8),(1.1,1.1),(1.5,1.5),(2.2,2.2)]; v, col = [], []
        # Look slightly inwards so both eyes meet the viewer.
        ax = Vector((-.04*np.sign(c[0]), -1, .0)).normalized(); u = ax.orthogonal().normalized(); w = ax.cross(u); n = 24
        for ang, _ in prof:
            for k in range(n): a = 2*math.pi*k/n; v.append(Vector(c)+(ax*math.cos(ang)+(u*math.cos(a)+w*math.sin(a))*math.sin(ang))*r)
            streak = [.8+.4*random.random() for _ in range(n)]
            base = (.008,)*3 if ang <= .25 else iris if ang <= .53 else (.62,.58,.55); rim = .45 if .5 < ang < .53 else 1; col += [[x*rim*(s if .25 < ang < .53 else 1) for x in base] for s in streak]
        f = [[i*n+k, i*n+(k+1)%n, (i+1)*n+(k+1)%n, (i+1)*n+k] for i in range(len(prof)-1) for k in range(n)]+[list(range(n))]; m = mesh('eye', v, f, toned('eye', .12)); tone(m, np.array(col)); o.hide_render = True; m['keep'] = 1; bone(m, 'head')

def face(b, skin, lips, brow, scalp=None, stubble=None, lash=(.012,.008,.007), blush=1., ink=None):
    """Skin with warm cheeks, lips, a shadow of hair and a painted beard. Returns brows and lashes."""
    F = FACE[b.sex]; P, N = b.P, normals(b.mesh); col = np.tile(np.array(skin, float), (len(P),1)); x, y, z = np.abs(P[:,0]), P[:,1], P[:,2]; front = N[:,1] < .1; rng = np.random.default_rng(3)
    g = lambda dx, dz, sx, sz: np.exp(-(dx/sx)**2-(dz/sz)**2)*front*(z > F['chin']-.03)
    mix = lambda col, c, a: col*(1-a[:,None])+np.array(c)*a[:,None]
    warm = np.array(skin)*[1.18,.72,.66]; col = mix(col, warm, .5*blush*g(x-.045, z-F['nose']-.004, .022, .018)); col = mix(col, warm, .5*blush*g(x, z-F['nose']-.006, .014, .012)); ears = np.clip((x-F['ear']*.87)/.01, 0, 1)*(z > F['nose']-.02)*(b.w('head') > .8); col = mix(col, warm, .4*ears)
    col = mix(col, np.array(skin)*.62, .5*g(x-F['eye'][0], z-F['eye'][1]-.004, .02, .009))
    w = F['lipw']; top = .0075*(1-.25*np.exp(-(x/.004)**2))*np.sqrt(np.clip(1-(x/w)**2, 0, 1)); low = .0095*np.sqrt(np.clip(1-(x/w)**1.8, 0, 1)); dz = z-F['lip']; a = np.where(dz > 0, 1-dz/np.maximum(top,1e-5), 1+dz/np.maximum(low,1e-5)); col = mix(col, lips, np.clip(a*2.2, 0, 1)*front*(x < w))
    if stubble:
        jaw = np.clip((F['nose']-.004-z)/.006, 0, 1)*np.clip((z-F['chin']+.03)/.015, 0, 1)*(b.w('head')+b.w('neck') > .8); side_ = np.clip((x-.052)/.01, 0, 1)*np.clip((F['eye'][1]+.0-z)/.01, 0, 1)*np.clip((.02-y)/.02, 0, 1)*(b.w('head') > .6); near = np.clip((-y-.02)/.04, 0, 1); m = np.maximum(jaw*np.maximum(near, side_), side_*(x < F['ear']*.9)); m *= 1-np.clip(a*3+.6, 0, 1)*(x < w); chin = g(x, z-F['chin']-.012, .022, .018); mo = g(x, z-(F['lip']+F['nose'])/2-.001, .026, .006)
        col = mix(col, stubble, np.clip(m*(.5+.12*rng.random(len(P)))+.35*chin+.3*mo, 0, .8)*front)
    if scalp: 
        C = np.array(F['c']); hl = np.clip((z-(F['brow']+.040+.02*0)+.55*np.clip(y+.06, 0, .06))/.012, 0, 1)*(b.w('head') > .8)*(1-ears); col = mix(col, scalp, hl*.85)
    if ink: col = ink(b, col)
    dress(b.mesh, toned('skin', .52)); tone(b.mesh, col); t = tree(b.mesh); parts = []; ex, ez = F['eye']
    for s in (1,-1):
        for i in range(64):  # brow hairs lie outwards
            u = i/63; px = .012+u*.036; pz = F['brow']+.0035*math.sin(min(1,u*1.35)*2.1)-.005*max(0,u-.65)/.35; hw = (.0040 if b.sex == 'female' else .0052)*(1-.65*u); q = [onto(t, (s*(px+k*.0075), -.1, pz-hw*.6+random.random()*hw*1.3+k*(.004 if u < .6 else -.001)), (0,-1,0), .0009)[0] for k in (0,.5,1)]; parts.append(tube(q, lambda k: .0010*(1-.6*k), 4))
    br = bone(bundle('brows', parts, paint('brow', brow, .8)), 'head'); parts = []
    lid = tree(b.mesh)
    for s in (1,-1):  # lash line: the lid's lower rim, found by probing down until the eye opens
        rim = []
        for i in range(13):
            u = i/12*2-1; px = s*(ex+u*.0122); best = None
            for k in range(40):
                h = lid.ray_cast(Vector((px,-.3,ez+.012-k*.0005)), Vector((0,1,0)), .5)
                if not h[0]: break
                if best and h[0].y-best.y > .0022: break
                best = h[0]
            if best: rim.append(best+Vector((0,-.0008,0)))
        rim = [p for i, p in enumerate(rim) if 0 < i < len(rim)-1 and p.z > (rim[i-1].z+rim[i+1].z)/2-.0012 and p.z > max(k.z for k in rim)-.0075]
        if len(rim) > 5: parts.append(tube(rim, lambda k: .0009+.0006*math.sin(k*math.pi), 5))
        for i, r in enumerate(rim[2:]): d = Vector((s*(i/12-.25)*.004, -.0045, .0028)); parts.append(tube([r, r+d*.6, r+d+Vector((0,0,.0012))], lambda k: .00045*(1-.8*k), 3))
    if stubble:
        hairs = []; random.seed(9)
        for i in range(1000):
            s_ = random.choice((1,-1)); m_ = i < 560
            if m_: u = random.random(); px = .003+u*.031; pz = F['lip']+.0115+(1-u)*.0045+random.uniform(-.0035,.0045)-.010*max(0,u-.7)/.3; dx, dz = .004+.003*u, -.0045
            else: u = random.random()**.7; px = u*.024; pz = F['chin']+.006+random.random()*.022*(1-.4*u); dx, dz = .001+.002*u, -.007
            q, n = onto(t, (s_*px, -.1, pz), (0,-1,0), .0003); e = q+Vector((s_*dx, -.0022, dz)); hairs.append(tube([q, (q+e)/2+Vector((0,-.0011,0)), e], lambda k: .00075*(1-.6*k), 3))
        bone(bundle('beard', hairs, paint('beard', stubble, .98)), 'head')
    if parts: bone(bundle('lashes', parts, paint('lash', lash, .7)), 'head')
    return t

def lock(path, w, flat=.45, sides=6, tip=.25, root=.55): return tube(path, lambda t: w*(root+(1-root)*min(1,t*4))*(1-(1-tip)*max(0,t-.6)/.4), sides, flat)
def cap(b, line, mat, lift=.007):
    """The hair under the locks, so the scalp never shows."""
    F = FACE[b.sex]; P = b.P; o = carve(b, [line(P), .8-b.w('head')], 'cap'); q = coords(o); put(o, q+normals(o)*lift); dress(o, mat); bone(o, 'head'); return o
def shade(c, k): return tuple(min(1,x*k) for x in c)
def strands(name, groups, color, rough=.42):
    """Several shades of the same hair, so locks read apart."""
    out = []; m = toned(name, rough)
    for i, g in enumerate(groups):
        if g: o = bundle(name, g, m); tone(o, np.tile(np.array(shade(color, (.6,.85,1.1,1.4)[i%4])), (len(o.data.vertices),1))); out.append(o)
    return bone(join(name, out), 'head')

def bob(b, t, color):
    F = FACE[b.sex]; C = Vector(F['c']); random.seed(5); g = [[],[],[],[]]; crown = Vector((0, .02, 1))
    for layer, (count, off, w) in enumerate(((54,.011,.0125),(62,.017,.0115),(40,.021,.0085))):
        for i in range(count):
            a = 2*math.pi*(i+random.random()*.6)/count; f = abs(((a+math.pi)%(2*math.pi))-math.pi); fringe = f < .80; path = []; end = F['brow']+.006+random.random()*.005 if fringe else F['lip']-.028+.012*math.cos(f)+random.uniform(-.008,.006)
            for k in range(9):
                ph = .12+k/8*(1.62 if not fringe else 1.22); d = Vector((math.sin(a)*math.sin(ph), -math.cos(a)*math.sin(ph)+.10*math.cos(ph), math.cos(ph))); q, n = onto(t, C, d, 0); q = C+(q-C)*(1+off/(q-C).length)
                if path and q.z < end+.02: break
                path.append(q)
            last = path[-1]; out = Vector((last.x, last.y-C.y, 0)).normalized(); steps = 3 if fringe else 6
            for k in range(1, steps+1):
                u = k/steps; path.append(Vector((last.x, last.y, last.z+(end-last.z)*u))+out*(.006*math.sin(u*2.4)-.013*u*u*(0 if fringe else 1)))
            g[(i+layer)%4].append(lock(path, w*random.uniform(.85,1.15), .38))
    cap(b, lambda P: F['brow']+.03-.0*P[:,1]-P[:,2]-np.clip(P[:,1]+.07,0,.12)*.9, paint('capb', shade(color,.45), .6)); return strands('bob', g, color, .5)
def crop(b, t, color):
    """Short dark curls, tighter at the sides."""
    F = FACE[b.sex]; C = Vector(F['c']); random.seed(8); g = [[],[],[],[]]; made = 0
    for i in range(420):
        u = (i+.5)/420; ph = math.acos(1-1.12*u); a = i*2.39996; d = Vector((math.sin(a)*math.sin(ph), -math.cos(a)*math.sin(ph), math.cos(ph))); q, n = onto(t, C, d, 0)
        hair_z = F['brow']+.046-.75*max(0, min(.09, q.y+.075))
        if q.z < hair_z or abs(q.x) > F['ear']*.9: continue
        hi = max(0, min(1, (q.z-F['brow']-.045)/.035)); r = .0045+.0045*hi; s = n.orthogonal().normalized(); s.rotate(Quaternion(n, random.random()*6.28)); w = n.cross(s); turns = random.uniform(.8,1.3); pts = [q+n*(.001+k/7*(.006+.014*hi))+(s*math.cos(k/7*6.28*turns)+w*math.sin(k/7*6.28*turns))*r for k in range(8)]; g[i%4].append(tube(pts, lambda k: .0036*(1-.5*k), 5)); made += 1
    cap(b, lambda P: F['brow']+.046-.75*np.clip(P[:,1]+.075,0,.09)-P[:,2], paint('capc', shade(color,.6), .8), .0035); return strands('crop', g, color, .78)
def updo(b, t, color):
    """Pulled up into a loose bun, with curls left out at the temples."""
    F = FACE[b.sex]; C = Vector(F['c']); random.seed(11); g = [[],[],[],[]]; B = Vector((0, .012, F['crown']+.022))
    for layer in range(2):
        for i in range(84):
            a = 2*math.pi*(i+.5*layer+random.random()*.5)/84; f = abs(((a+math.pi)%(2*math.pi))-math.pi); ph0 = lerp(f, [0,.9,1.5,2.2,3.15], [.86,1.05,1.42,1.95,2.05])+random.uniform(-.07,.05); path = []
            for k in range(9):
                ph = ph0*(1-k/8)+.10; d = Vector((math.sin(a)*math.sin(ph), -math.cos(a)*math.sin(ph)+.18*(1-ph/2), math.cos(ph))); q, n = onto(t, C, d, 0); path.append(q+n*(-.0016+.0083*min(1,k/3)+.004*layer*min(1,k/3)+.0015*math.sin(k*1.7+i)))
            path.append(B+(path[-1]-B)*.35); g[(i+layer)%4].append(lock(path, .0068, .55, tip=.8, root=.06))
    for i in range(46):  # the bun: loops wound around a ball
        ax = Vector((random.uniform(-1,1), random.uniform(-1,1), random.uniform(-.7,.7))).normalized(); s = ax.orthogonal().normalized(); w = ax.cross(s); r = random.uniform(.032,.047); a0 = random.random()*6.28; span = random.uniform(2.5,5); g[i%4].append(lock([B+Vector((0,0,.004))+(s*math.cos(a0+k/11*span)+w*math.sin(a0+k/11*span))*r+ax*random.uniform(-.004,.004)+ax*.012*math.sin(i) for k in range(12)], .0075, .6, tip=.3))
    g[0].append(lathe(B-Vector((0,0,.03)), (0,0,1), [(k/8*.062, .034*math.sin(math.pi*(.12+.76*k/8))) for k in range(9)], 14))
    for i in range(34):
        s = random.choice((-1,1)); q0, n = onto(t, C, (s*random.uniform(.75,1), -random.uniform(.35,.8), random.uniform(.2,.75)), .004); L = random.uniform(.05,.105); tw = random.uniform(2,3.4); path = [q0+Vector((s*.010*k/10, -.006*k/10, .010*math.sin(k/10*3)-L*(k/10)**1.3))+Vector((math.cos(k*tw/3+i), math.sin(k*tw/3+i), 0))*.0045*min(1,k/3) for k in range(12)]; g[i%4].append(lock(path, .0026, .8, 4))
    for i in range(16):
        d = Vector((random.uniform(-1,1), random.uniform(-.6,1), random.uniform(.1,1))).normalized(); q0 = B+d*.040; g[i%4].append(lock([q0+d*.03*k/6+Vector((math.sin(k+i),math.cos(k*1.3+i),0))*.005-Vector((0,0,.0035*k*k/6)) for k in range(7)], .0024, .8, 4))
    cap(b, lambda P: F['brow']+.066-6*P[:,0]**2-1.0*np.clip(P[:,1]+.07,0,.11)-P[:,2], paint('capu', shade(color,.6), .7), .004); return strands('updo', g, color, .62)

def shades(b, color=(.008,.008,.01), slim=True):
    F = FACE[b.sex]; ex, ez = F['eye']; parts = []; lens = []; t = tree(b.mesh); y0 = onto(t, (0,-.1,ez+.004), (0,-1,0), 0)[0].y-.004; m = paint('frame', color, .18)
    for s in (1,-1):
        out = []; n = 28
        for i in range(n):
            a = 2*math.pi*i/n; ca, sa = math.cos(a), math.sin(a); x = .0275*np.sign(ca)*abs(ca)**.8; z = .0150*np.sign(sa)*abs(sa)**.9*(1 if sa > 0 else 1.08); cx = ex+.002+x; out.append(Vector((s*cx, y0-.004+.34*max(0,cx-.022)**1.0*max(0,cx-.0)*9, ez+.002+z+.10*x)))
        parts.append(tube(out, .0024, 8, closed=True, up=Vector((0,-1,0)))); c = sum(out, Vector())/n+Vector((0,-.0025,0)); v = [c]+[c+(p-c)*.55+Vector((0,-.0004,0)) for p in out]+out; f = [[0,1+i,1+(i+1)%n] for i in range(n)]+[[1+i,1+n+i,1+n+(i+1)%n,1+(i+1)%n] for i in range(n)]; lens.append((v,f)); e = max(out, key=lambda p: p.x*s); ear = Vector((s*(F['ear']*.90), .000, ez+.008)); parts.append(tube([e, e+Vector((s*.004,.010,.001)), (e+ear)/2+Vector((s*.004,0,.003)), ear, ear+Vector((-s*.002,.022,-.016))], .0021, 6, 1.5))
    parts.append(tube([Vector((-.012,y0-.0045,ez+.006)), Vector((0,y0-.0065,ez+.0085)), Vector((.012,y0-.0045,ez+.006))], .0022, 7)); return bone(bundle('shades', parts, m), 'head'), bone(bundle('lens', lens, paint('lens', (.006,.006,.009), .06)), 'head')
def specs(b, color=(.62,.60,.58)):
    F = FACE[b.sex]; ex, ez = F['eye']; t = tree(b.mesh); y0 = onto(t, (0,-.1,ez+.002), (0,-1,0), 0)[0].y-.004; parts = []
    for s in (1,-1): c = Vector((s*(ex+.001), y0-.003, ez-.002)); parts.append(ring(c, (s*.16,-1,.08), .0225, .0011, 36, 6)); e = c+Vector((s*.0225,.003,.005)); ear = Vector((s*F['ear']*.90, 0, ez+.008)); parts.append(tube([e, e+Vector((s*.005,.012,.002)), ear, ear+Vector((-s*.002,.022,-.016))], .0011, 6))
    parts.append(tube([Vector((-.0125,y0-.004,ez+.004)), Vector((0,y0-.007,ez+.007)), Vector((.0125,y0-.004,ez+.004))], .0011, 6)); return bone(bundle('specs', parts, paint('wire', color, .25, .9)), 'head')

def phones(b, t, shell, pad=(.015,.015,.017), metal=0.):
    """Headphones resting around the neck."""
    k = b.j['neck']; z = k[2]+(.030 if b.sex == 'female' else .032); c = Vector((0, k[1]-.022, z)); parts, pads = [], []; R = .076 if b.sex == 'female' else .083; band = []
    for i in range(25):
        a = math.radians(-32)+math.radians(244)*i/24; band.append(c+Vector((math.cos(a)*R, math.sin(a)*R*.92+.008, .012*math.sin(a)+.004)))
    parts.append(tube(band, .0085, 10, .5)); 
    for s, e in ((1, band[0]), (-1, band[-1])):
        q, n = onto(t, e+Vector((s*.012,-.030,-.055)), (s*.25,-1,.45), .024); ax = Vector((s*.55,-.75,.30)).normalized(); parts.append(tube([e, (e+q)/2+Vector((s*.012,-.008,.006)), q+ax*.004+Vector((0,0,.034))], .0055, 8, .7)); parts.append(lathe(q, ax, [(-.006,.030),(-.002,.0355),(.008,.036),(.015,.033),(.018,.026),(.0185,.012)])); pads.append(lathe(q, ax, [(-.024,.020),(-.023,.029),(-.017,.0345),(-.009,.034),(-.005,.030)]))
    return bone(bundle('phones', parts, paint('shell', shell, .3, metal)), 'chest'), bone(bundle('pads', pads, paint('pad', pad, .75)), 'chest')
def necklace(b, t, drop, color=(.62,.62,.64), w=.0014):
    k = b.j['neck']; pts = []
    for i in range(41):
        a = 2*math.pi*i/40-math.pi/2; f = max(0,-math.sin(a)); z = k[2]+.012-drop*f**2.2; q, n = onto(t, (0, k[1]-.012, z), (math.cos(a), math.sin(a), .25), .002); pts.append(q)
    return bone(bundle('chain', [tube(pts[:-1], w, 6, closed=True)], paint('silver', color, .25, .9)), 'chest')
def bracelet(b, at, color, w=.0035, metal=0., s=1, flat=.6):
    A, B = np.array(b.j['elbow']), np.array(b.j['wrist']); d0 = B-A; k_ = np.abs((b.fold-A)@d0/(d0@d0)-.92) < .02; k_ &= b.arms > .6; sec = b.fold[k_]; c = Vector(sec.mean(0)+d0*(at-.92)); r = float(np.linalg.norm(np.cross(sec-sec.mean(0), d0/np.linalg.norm(d0)), axis=1).mean())*1.12+w*.5; c.x *= s; d = Vector(d0); d.x *= s; return bone(bundle('band', [ring(c, d, r, w, 24, 8, flat)], paint('band', color, .4, metal)), 'fore'+('.L' if s > 0 else '.R'))

def shoes(b, upper, sole, lace, chunky=False):
    """A trainer lofted along the foot."""
    j = b.j; out = []; P = b.P
    for s in (1,-1):
        f = P[(b.w('foot') > .6)&(P[:,0]*s > 0)&(P[:,2] < .10)]; heel = f[f[:,1].argmax()]; toe = f[f[:,1].argmin()]; h, e = Vector((heel[0],heel[1],0)), Vector((toe[0],toe[1],0)); d = (e-h).normalized(); w = Vector((-d.y,d.x,0)); L = (e-h).length; h = h-d*.014; L += .034; k = 1.12 if chunky else 1.; sz = .034 if chunky else .025
        half = lambda u: k*np.interp(u, [0,.04,.15,.35,.55,.75,.88,.96,1], [.018,.030,.037,.036,.041,.047,.041,.028,.010]); mid = lambda u: np.interp(u, [0,.5,.8,1], [0,.001,.004,.000])*s
        top = lambda u: np.interp(u, [0,.06,.2,.32,.45,.65,.85,.95,1], [.090,.100,.098,.096,.086,.066,.052,.042,.030])+(.008 if chunky else 0)
        us = np.linspace(0,1,26); v, fc = [], []; n = 20
        for u in us:
            for q in range(n): a = 2*math.pi*q/n; ca, sa = math.cos(a), math.sin(a); hh = top(u); x = half(u)*np.sign(ca)*abs(ca)**.75*(1-.25*max(0,sa)**2); z = sz*.6+(hh-sz*.6)*max(0,sa)**.8 if sa > 0 else sz*.6; v.append(h+d*(u*L)+w*(x+mid(u))+Vector((0,0,z)))
        fc = [[i*n+q, i*n+(q+1)%n, (i+1)*n+(q+1)%n, (i+1)*n+q] for i in range(len(us)-1) for q in range(n)]+[list(range(n)), [(len(us)-1)*n+q for q in range(n)]]; U = bone(mesh('shoe', v, fc, paint('upper', upper, .6)), 'foot'+('.L' if s > 0 else '.R'))
        v = []; m = 36; prof = [(0,.86),(.004,1.02),(sz*.55,1.09),(sz*.92,1.06),(sz,1.0)]
        for z, r in prof:
            for q in range(m):
                a = 2*math.pi*q/m; u = .5-.5*math.cos(a); v.append(h+d*((.5+(u-.5)*(1+.03*(r-.9)))*L)+w*(half(min(1,max(0,u)))*r*(1 if a < math.pi else -1)*1.03+mid(u))+Vector((0,0,z+.012*max(0,u-.86)/.14*(z < sz*.5))))
        fc = [[i*m+q, i*m+(q+1)%m, (i+1)*m+(q+1)%m, (i+1)*m+q] for i in range(len(prof)-1) for q in range(m)]+[list(range(m)), [(len(prof)-1)*m+q for q in range(m)]]; S = bone(mesh('sole', v, fc, paint('sole', sole, .7)), 'foot'+('.L' if s > 0 else '.R'))
        parts = []; T = tree(U)
        for i in range(5): u = .40+i*.055; parts.append(tube([onto(T, h+d*((u+.015*(1 if q > 0 else 0))*L)+w*(q*half(u)*.5+mid(u)), (0,0,1), .0015)[0] for q in (-1,-.5,0,.5,1)], .0026, 5, .5))
        out += [U, S, bone(bundle('laces', parts, paint('lace', lace, .8)), 'foot'+('.L' if s > 0 else '.R'))]
    return out

def follow(o, body):
    """Bone weights for something sewn onto cloth."""
    from mathutils.kdtree import KDTree
    t = KDTree(len(body.P)); [t.insert(p, i) for i, p in enumerate(body.P)]; t.balance(); o.vertex_groups.clear(); g = [o.vertex_groups.new(name=n) for n in body.names]
    for v in o.data.vertices:
        near = t.find_n(v.co, 6); k = np.array([1/(d+1e-3) for _, _, d in near]); w = (k[:,None]*body.W[[i for _, i, _ in near]]).sum(0)/k.sum()
        for n in np.nonzero(w > .01)[0]: g[n].add([v.index], float(w[n]), 'REPLACE')
    return o
def rigged(b):
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH' and not o.hide_render:
            for m in list(o.modifiers): o.modifiers.remove(m)
            o.parent = None; m = o.modifiers.new('rig','ARMATURE'); m.object = b.rig
def turn(b, name, axis, deg):
    """Turn a bone around a world axis."""
    p = b.rig.pose.bones[name]; r = Matrix.Rotation(math.radians(deg), 4, axis); m = p.matrix.copy(); h = m.translation.copy(); p.matrix = Matrix.Translation(h)@r@Matrix.Translation(-h)@m; bpy.context.view_layer.update()
def stand(b):
    for t, s in (('.L',1),('.R',-1)): turn(b, 'upper'+t, 'Y', s*(15 if b.sex == 'female' else 14)); turn(b, 'fore'+t, 'Y', s*5); turn(b, 'fore'+t, 'X', -4)

def hide(b, waist):
    """Skin that clothes and shoes cover is never seen: drop it."""
    P, foot = b.P, b.w('foot'); gone = ((P[:,2] < .105)&(foot > .3))|((P[:,2] > .24)&(P[:,2] < waist-.05)&(b.arms < .3)); m = bmesh.new(); m.from_mesh(b.mesh.data); m.verts.ensure_lookup_table(); bmesh.ops.delete(m, geom=[f for f in m.faces if all(gone[v.index] for v in f.verts)], context='FACES'); m.to_mesh(b.mesh.data); m.free()
