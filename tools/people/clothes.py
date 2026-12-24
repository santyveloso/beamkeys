"""Cuts garments out of the body along clean lines, widens them and lets them fall."""
from rig import *
import bmesh

class Body:
    def __init__(s, path, sex, build=None):
        s.sex, s.j = sex, J[sex]; s.mesh, s.eyeL, s.eyeR = load(path, sex); s.rig = skeleton(sex); bind(s.mesh, s.rig)
        s.names, s.W = weights(s.mesh); s.P = coords(s.mesh)
        if build: s.P = build(s, s.P); put(s.mesh, s.P)
        s.arms = s.w('upper','fore','hand'); s.fold = np.abs(s.P[:,:1])*[1,0,0]+s.P*[0,1,1]
    def w(s, *n): return sum(s.W[:, i] for i, k in enumerate(s.names) if k.split('.')[0] in n)
    def along(s, a, b):
        a, b = np.array(s.j[a]), np.array(s.j[b]); d = b-a; return (s.fold-a)@d/(d@d)

def carve(body, fields, name):
    """Keep the part of the body where every field is below zero, cut along the zero line."""
    o = body.mesh.copy(); o.data = body.mesh.data.copy(); o.name = name; o.parent = None; o.modifiers.clear(); bpy.context.scene.collection.objects.link(o)
    b = bmesh.new(); b.from_mesh(o.data)
    ls = [b.verts.layers.float.new(f'f{i}') for i in range(len(fields))]; b.verts.ensure_lookup_table()
    for l, f in zip(ls, fields):
        for v in b.verts: v[l] = float(f[v.index])
    for l in ls:
        new = []
        for e in list(b.edges):
            p, q = e.verts
            if abs(p[l]) < 1e-5: p[l] = -1e-5
            if abs(q[l]) < 1e-5: q[l] = -1e-5
            if p[l]*q[l] < 0:
                t = p[l]/(p[l]-q[l]); t = min(.97, max(.03, t)); _, n = bmesh.utils.edge_split(e, p, t); n[l] = 0; new.append(n)
        bmesh.ops.connect_verts(b, verts=new); bmesh.ops.delete(b, geom=[v for v in b.verts if v[l] > 1e-6], context='VERTS')
    bmesh.ops.dissolve_degenerate(b, dist=.002, edges=b.edges)
    # Only the piece connected to the largest island is cloth.
    b.verts.ensure_lookup_table(); seen, best = set(), []
    for v in b.verts:
        if v in seen: continue
        stack, isle = [v], []; seen.add(v)
        while stack:
            u = stack.pop(); isle.append(u)
            for e in u.link_edges:
                k = e.other_vert(u)
                if k not in seen: seen.add(k); stack.append(k)
        if len(isle) > len(best): best = isle
    best = set(best); bmesh.ops.delete(b, geom=[v for v in b.verts if v not in best], context='VERTS')
    for l in reversed(range(len(fields))): b.verts.layers.float.remove(b.verts.layers.float[f'f{l}'])
    b.to_mesh(o.data); b.free(); return o

def normals(o):
    n = np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('normal', n); return n.reshape(-1,3)
def side(q): s = np.sign(q[:,0]); s[s==0] = 1; return s
def edge(o, axis=None):
    """Indices on an open edge."""
    b = bmesh.new(); b.from_mesh(o.data); r = np.array([v.is_boundary for v in b.verts]); b.free(); return r

def finish(o, thick=.004):
    """Give every hem a visible thickness."""
    m = o.modifiers.new('hem','SOLIDIFY'); m.thickness = thick; m.offset = -1; m.use_rim_only = True; activate(o); bpy.ops.object.modifier_apply(modifier='hem'); o.data.shade_smooth()

def settle(o, k=3):
    """Iron out the last ripples of the simulation, hems included, and keep it above the floor."""
    b = bmesh.new(); b.from_mesh(o.data)
    for _ in range(k):
        new = {v: sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary or not v.is_boundary), Vector())/max(1, sum(e.is_boundary or not v.is_boundary for e in v.link_edges)) for v in b.verts}
        for v, c in new.items(): v.co = v.co.lerp(c, .45 if v.is_boundary else .3); v.co.z = max(v.co.z, .006)
    b.to_mesh(o.data); b.free()

def clear(o, trees, margin=.008, belt=None, rounds=3, boots=0):
    """Iron the cloth, then lift whatever ended up inside the body, the trousers or the belt."""
    for r in range(rounds):
        settle(o, 5 if r < rounds-1 else 1); p = coords(o)
        for i, v in enumerate(p):
            m = margin+(.012*max(0, 1-(max(0, abs(v[2]-belt)-.02))/.03) if belt else 0)+boots*float(np.clip((.42-v[2])/.10, 0, 1))
            for j, t in enumerate(trees):
                c, n, _, d = t.find_nearest(Vector(v), .06)
                if c is None: continue
                e = (Vector(v)-c).dot(n)
                w = m+.010*(j > 0)  # room for pockets
                if e < w and (e > 0 or d < .04): v += np.array(n)*(w-e)
        put(o, p)
    o.data.shade_smooth()

def even(o, body, faces, smooth=6):
    """Clean, even quads with straight hems; bone weights come back from the body."""
    b = bmesh.new(); b.from_mesh(o.data)
    for _ in range(smooth):  # relax the hem along itself
        e = [v for v in b.verts if v.is_boundary]; new = {v: sum((k.other_vert(v).co for k in v.link_edges if k.is_boundary), Vector())/2 for v in e if sum(k.is_boundary for k in v.link_edges) == 2}
        for v, c in new.items(): v.co = v.co.lerp(c, .5)
    b.to_mesh(o.data); b.free(); activate(o)
    bpy.ops.object.quadriflow_remesh(mode='FACES', target_faces=faces, use_preserve_boundary=True, use_mesh_symmetry=False, use_preserve_sharp=False, smooth_normals=False, seed=1)
    from mathutils.kdtree import KDTree
    t = KDTree(len(body.P)); [t.insert(p, i) for i, p in enumerate(body.P)]; t.balance(); o.vertex_groups.clear(); g = [o.vertex_groups.new(name=n) for n in body.names]
    for v in o.data.vertices:
        near = t.find_n(v.co, 4); k = np.array([1/(d+1e-4) for _, _, d in near]); w = (k[:,None]*body.W[[i for _, i, _ in near]]).sum(0)/k.sum()
        for n in np.nonzero(w > .01)[0]: g[n].add([v.index], float(w[n]), 'REPLACE')

def trousers(b, wide, rise=.985, drop=.03, grow=.045, frames=50, hem=.08, cuff=0, boots=0):
    P = b.P; o = carve(b, [P[:,2]-rise-.12*P[:,1]*0, b.arms-.3, hem-P[:,2]], 'trousers'); even(o, b, 2600); q = coords(o); n = normals(o); s = side(q); m = q.copy(); m[:,0] *= s
    a, k = np.array(b.j['thigh'])+[.012,0,0], np.array(b.j['ankle'])+[.012,-.01,0]
    leg = around(m, a, k, lambda t: lerp(t, [0,.3,.7,1], wide)); bl = np.clip((.87-m[:,2])/.14, 0, 1); bl = (bl*bl*(3-2*bl))[:,None]
    h = q+n*[.012,.012,.003]; h[:,0] *= s; m2 = h*(1-bl)+leg*bl; low = q[:,2] < .79; m2[low,0] = np.maximum(m2[low,0], .007); m2[:,0] *= s
    m2[:,2] -= drop*np.clip((.75-q[:,2])/.65, 0, 1); m2[:,2] = np.maximum(m2[:,2], .014); put(o, m2)
    drape(o, (q[:,2] > rise-.03)|(q[:,2] < hem+cuff-.001), frames=frames, grow=grow); settle(o)
    if boots: clear(o, [body_tree(b)], .007, None, 3, boots)
    return o

def body_tree(b):
    from mathutils.bvhtree import BVHTree
    return BVHTree.FromPolygons([Vector(p) for p in b.P], [tuple(f.vertices) for f in b.mesh.data.polygons])

def shirt(b, hem, neck, sleeve, body, arm=None, scoop=.35, frames=45, grow=.02, tight=False, gap=None, faces=None, levels=1, strap=None, armhole=.10, dip=0):
    """sleeve: length along the upper arm (1 = elbow, 2 = wrist). body: half width and half depth that the hem falls from."""
    P = b.P; ua, fa = b.along('shoulder','elbow'), b.along('elbow','wrist'); arms = b.arms
    cut = np.minimum((ua-sleeve) if sleeve <= 1 else (fa-(sleeve-1)), arms-(.5 if sleeve > .3 else .25))
    if strap:  # no sleeves: the opening runs over the shoulder, not down the arm
        z = b.j['shoulder'][2]; cut = np.maximum(arms-.45, np.abs(P[:,0])-lerp(P[:,2], [z-armhole,z-armhole*.45,z+.02], [.40,strap+.012,strap]))
    u = np.clip((np.abs(P[:,0])-.040)/.032, 0, 1); u = u*u*(3-2*u); low = neck-dip*(1-u)+.045*u if dip else neck  # a deep round neckline that leaves two straps
    front = [np.where((P[:,1] < .0)&(arms < .3), gap(P[:,2])-np.abs(P[:,0]), -1.)] if gap else []
    o = carve(b, front+[np.minimum(hem-P[:,2], .5-arms), np.minimum(P[:,2]-scoop*P[:,1]-low, .45-arms), cut], 'top'); even(o, b, faces or (2600 if sleeve > .3 else 2000)); q = coords(o); n = normals(o); s = side(q)
    g = {x.index: x.name for x in o.vertex_groups}; aw = np.array([sum(e.weight for e in v.groups if g[e.group].split('.')[0] in ('upper','fore','hand')) for v in o.data.vertices]); aw = np.clip(aw, 0, 1)[:,None]
    if tight: m = q+n*.0065
    else:
        t = np.clip((1.34-q[:,2])/.16, 0, 1)[:,None]; m = q+n*[.012,.012,.006]
        ang = np.arctan2(m[:,1]/body[1], m[:,0]/body[0]); e = np.stack([body[0]*np.sign(np.cos(ang))*np.abs(np.cos(ang))**.8, body[1]*np.sign(np.sin(ang))*np.abs(np.sin(ang))**.85, m[:,2]], 1)
        r0 = np.hypot(m[:,0], m[:,1])[:,None]; r1 = np.hypot(e[:,0], e[:,1])[:,None]; e = np.where(r1 > r0, e, m); torso = m*(1-t)+e*t
        if arm:
            f = q.copy(); f[:,0] *= s; A = np.array(b.j['shoulder']); B = np.array(b.j['elbow']); av = around(f, A, B, lambda u: lerp(u, [0,.3,1], arm))
            if sleeve > 1: u = np.clip(((f-A)@(B-A)/((B-A)@(B-A))-.9)/.2, 0, 1)[:,None]; W = np.array(b.j['wrist']); av = av*(1-u)+around(f, B, W, lambda t: lerp(t, [0,.8,1], [arm[2],arm[2]*.92,.045]))*u
            av[:,0] *= s
        else: av = m
        m = torso*(1-aw)+av*aw
    put(o, m); top = q[:,2]-scoop*q[:,1] > neck-.018-dip*.4*(np.abs(q[:,0]) > .05)
    if tight: top |= (q[:,2] < hem+.02) & (aw[:,0] < .3)
    if sleeve > 1: 
        f = np.abs(q[:,:1])*[1,0,0]+q*[0,1,1]; A, B = np.array(b.j['elbow']), np.array(b.j['wrist']); d = B-A; top |= (f-A)@d/(d@d) > sleeve-1-.12
    drape(o, top, frames=frames, grow=grow, bend=.9 if not tight else .15, gravity=1 if not tight else .5, levels=levels); settle(o); return o
