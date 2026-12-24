"""blender --background --python tools/people/pack.py -- <folder with .npz> <out folder>
Joins the pieces of each body into one gzipped file: a JSON header, then every array."""
import sys, os, json, struct, gzip, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from build import *
from details import *

def fingers(sex, P, idx, wt):
    """Two extra joints let the hands curl: weight moves from the hand to them along the fingers."""
    out_i, out_w = idx.copy(), wt.copy()
    for s, side in ((1,'.L'),(-1,'.R')):
        h = ORDER.index('hand'+side); W, T = [np.array(J[sex][k])*[s,1,1] for k in ('wrist','tip')]; d = T-W; L = np.linalg.norm(d); t = (P-W)@d/(L*L); rows, cols = np.nonzero((idx == h)&(wt > 0)); lat = P-(W+np.outer(t, d)); thumb = lat[:,1] < -.030
        for r, c in zip(rows, cols):
            if thumb[r]: continue
            a = float(np.clip((t[r]-.62)/.12, 0, 1)); b = float(np.clip((t[r]-.86)/.10, 0, 1)); w = wt[r,c]; free = [k for k in range(4) if k != c and out_w[r,k] < 1e-6]
            if a <= 0 or len(free) < 2: continue
            out_w[r,c] = w*(1-a); out_i[r,free[0]] = len(ORDER)+(0 if s > 0 else 2); out_w[r,free[0]] = w*(a-b*a); out_i[r,free[1]] = len(ORDER)+(1 if s > 0 else 3); out_w[r,free[1]] = w*a*b
    k = np.argsort(-out_w, axis=1, kind='stable'); return np.take_along_axis(out_i, k, 1), np.take_along_axis(out_w, k, 1)
def neckline(sex, P, idx, wt):
    """A raised arm must not drag the collar along: close to the neck everything belongs to the chest."""
    x, z = J[sex]['shoulder'][0], J[sex]['shoulder'][2]; k = np.clip((np.abs(P[:,0])-(x-.10))/.06, 0, 1); k = np.where(P[:,2] > z-.14, k*k*(3-2*k), 1)
    chest = ORDER.index('chest'); arm = np.isin(idx, [i for i, n in enumerate(ORDER) if n.split('.')[0] in ('upper','fore','hand')]); idx, wt = idx.copy(), wt.copy(); lost = (wt*arm).sum(1)*(1-k); wt[arm] *= np.repeat(k[:,None], wt.shape[1], 1)[arm]
    for i in np.nonzero(lost > .004)[0]:
        j = next((j for j in range(4) if idx[i,j] == chest and wt[i,j] > 0), None)
        if j is None: j = int(np.argmin(wt[i])); idx[i,j] = chest; wt[i,j] = 0
        wt[i,j] += lost[i]
    none = wt.sum(1) < 1e-6; idx[none,0] = ORDER.index('hips'); wt[none,0] = 1; wt /= wt.sum(1, keepdims=True); o = np.argsort(-wt, 1, kind='stable'); return np.take_along_axis(idx, o, 1), np.take_along_axis(wt, o, 1)
def delta(a):
    """Differences, small ones first (0,-1,1,-2...), and for words all the low bytes before all the high ones."""
    if a.dtype.itemsize == 1: return np.concatenate([a[:1], np.diff(a)]).astype(a.dtype)
    d = np.diff(a.astype(np.int32), prepend=0).astype(np.int16).astype(np.int32); z = ((d << 1)^(d >> 15)).astype(np.uint16); return np.concatenate([(z&255).astype(np.uint8), (z>>8).astype(np.uint8)])
def pack(sex, src, out):
    scale = 1.05 if sex == 'female' else 1.06; j = J[sex]; par = {n: p for n, _, _, p in BONES}; ends = {n: (np.array(j[a]), np.array(j[z])) for n, a, z, _ in BONES}
    for s, k in ((1,'.L'),(-1,'.R')):
        m = np.array([s,1,1])
        for n, a, z, p in SIDE: par[n+k] = p if p in ('chest','hips') else p+k; ends[n+k] = (np.array(j[a])*m, np.array(j[z])*m)
    order = list(ORDER)
    for k in ('.L','.R'): W, T = ends['hand'+k]; par['finger'+k] = 'hand'+k; ends['finger'+k] = (W+(T-W)*.66, W+(T-W)*.88); par['tip'+k] = 'finger'+k; ends['tip'+k] = (W+(T-W)*.88, T); order += ['finger'+k, 'tip'+k]
    g = lambda v: [round(float(x), 5) for x in (v[0]*scale, v[2]*scale, -v[1]*scale)]
    head = dict(bones=[dict(name=n, parent=order.index(par[n]) if par[n] else -1, head=g(ends[n][0]), tail=g(ends[n][1])) for n in order], pieces=[]); body = []
    for f in sorted(glob.glob(f'{src}/{sex}-*.npz')):
        d = np.load(f); p = dict(slot=str(d['slot']), name=str(d['name']), hide=str(d['hide']).split(), levels=[])
        for i in (0,1):
            P, N, alb, srf, idx, wt, tri = [d[f'{k}{i}'] for k in 'P N alb srf idx wt tri'.split()]; t = tri.reshape(-1,3); n = len(P)
            if 'reg0' in d.files: ends_ = np.r_[0, np.cumsum(d[f'reg{i}'])]; groups = [t[a:b] for a, b in zip(ends_, ends_[1:])]
            else: groups = [t]
            # Points in the order the triangles use them, and triangles from low to high, squeeze better.
            groups = [q[np.argsort(q.min(1), kind='stable')] for q in groups]; al = np.concatenate(groups).ravel(); _, first = np.unique(al, return_index=True); used = al[np.sort(first)]; new = np.full(n, -1); new[used] = np.arange(len(used)); al = new[al]; P, N, alb, srf, idx, wt = [x[used] for x in (P, N, alb, srf, idx, wt)]; n = len(P)
            idx, wt = fingers(sex, P, *neckline(sex, P, idx, wt)); w = np.round(wt*21)*12; w[:,0] += 255-w.sum(1); idx = np.where(w > 0, idx, 0)
            Q = np.stack([P[:,0],P[:,2],-P[:,1]],1)*scale; M = np.stack([N[:,0],N[:,2],-N[:,1]],1); assert n < 65536
            for a in (np.round(Q*4000).astype('<i2'), (np.round(M*31)*2).astype('i1'), (np.round(np.sqrt(np.clip(alb,0,1))*63)*2).astype('u1'), (np.round(np.clip(srf,0,1)*[15,15,31,1,31])*[8,8,2,1,4]).astype('u1'), idx.astype('u1'), w.astype('u1')):
                for c in range(a.shape[1]): body.append(delta(a[:,c]).tobytes())
            body.append(delta(al.astype('<u2')).tobytes()); lv = dict(verts=n, index=len(al))
            if 'reg0' in d.files: lv['regions'] = [len(q)*3 for q in groups]
            p['levels'].append(lv)
        head['pieces'].append(p)
    h = json.dumps(head, separators=(',',':')).encode(); raw = struct.pack('<I', len(h))+h+b''.join(body); z = gzip.compress(raw, 9, mtime=0); open(f'{out}/{sex}.bin','wb').write(z); print('PACK', sex, len(head['pieces']), 'pieces', len(raw), '->', len(z))

# ---- The middle of the crowd -----------------------------------------------
# One figure for each pose of the crowd, melted into a single skin and simplified. Order follows CROWD_POSES.
FIGURES = dict(idle='male hair/crop top/tee bottom/jeans shoes/runner', oneArm='male hair/crop top/tank bottom/shorts shoes/runner', bothArms='female hair/bob top/racer bottom/jeans shoes/runner', phone='female hair/waves top/tank bottom/jeans shoes/runner',
    clap='male hair/curls top/tee bottom/jog shoes/runner', longHair='female hair/waves top/tank bottom/cargo shoes/boots', cap='male hat/cap top/tee bottom/shorts shoes/runner', curly='female hair/curls top/tank bottom/jog shoes/runner', bun='female hair/bun top/racer bottom/cargo shoes/boots',
    hood='male hat/bucket top/track bottom/cargo shoes/boots', capCalm='male hat/cap top/tee bottom/cargo shoes/runner', curlyCalm='female hair/curls top/tee bottom/wrap shoes/runner')
CODE = dict(skin=0, top=1, bottom=2, hair=3, hat=1, brows=3, shoes=5)
def figure(src, spec, targets=(1500, 560, 260)):
    from mathutils.kdtree import KDTree
    sex, *parts = spec.split(); P, C, I, W, T = [], [], [], [], []; k = 0; body = []
    for n in ['skin/skin','skin/eyes','brows/brows']+parts:
        slot, name = n.split('/'); d = np.load(f'{src}/{sex}-{slot}-{name}.npz'); p, alb, srf, t = d['P0'], d['alb0'], d['srf0'], d['tri0'].reshape(-1,3); tinted = srf[:,3] > .5; tone = np.where(tinted, alb.mean(1)*3, alb.mean(1))*(.3+.7*srf[:,2]); code = np.where(tinted, CODE[slot], 5)
        if slot == 'brows' or name == 'eyes': code, tone = np.zeros(len(p)), np.full(len(p), .42)  # from here eyes are a shadow, not a feature
        if slot == 'shoes': tone = np.where(tinted, .035, tone)
        P.append(p); C.append(np.stack([code, np.clip(tone,0,1.5)],1)); I.append(d['idx0']); W.append(d['wt0']); bpy.ops.object.select_all(action='DESELECT'); o = mesh('p', p, t.tolist(), paint('x',(1,1,1))); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0); b.to_mesh(o.data); b.free(); body.append(o)
    # Skin under cloth must not vote for the colour of the cloth.
    cloth = KDTree(sum(len(p) for p, c in zip(P, C) if c[0,0] in (1,2))); n = 0
    for p, c in zip(P, C):
        if c[0,0] in (1,2):
            for v in p: cloth.insert(v, n); n += 1
    cloth.balance(); keep = np.array([cloth.find(v)[2] > .030 for v in P[0]]); P[0], C[0], I[0], W[0] = P[0][keep], C[0][keep], I[0][keep], W[0][keep]
    P, C, I, W = [np.concatenate(x) for x in (P, C, I, W)]; o = join('figure', body); o.data.remesh_voxel_size = .0085; o.data.remesh_voxel_adaptivity = 0; activate(o); bpy.ops.object.voxel_remesh(); o.modifiers.clear(); m = o.modifiers.new('s','SMOOTH'); m.factor = .5; m.iterations = 2; bpy.ops.object.modifier_apply(modifier='s')
    tree_ = KDTree(len(P)); [tree_.insert(p, i) for i, p in enumerate(P)]; tree_.balance()
    # Decide what every point is made of on the dense skin, cut it along those seams, and only then simplify: hems stay straight.
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); kind = [int(np.bincount(C[[j for _, j, _ in tree_.find_n(v.co, 10)],0].astype(int), minlength=6).argmax()) for v in b.verts]
    for _ in range(4):
        new = []
        for v in b.verts: c = np.bincount([kind[v.index]]+[kind[e.other_vert(v).index] for e in v.link_edges], minlength=6); new.append(kind[v.index] if c[kind[v.index]] == c.max() else int(c.argmax()))
        kind = new
    for f in b.faces: c = np.bincount([kind[v.index] for v in f.verts], minlength=6); f.material_index = int(c.argmax())
    seam = [e for e in b.edges if len(e.link_faces) == 2 and e.link_faces[0].material_index != e.link_faces[1].material_index]; at = {}
    for e in seam:
        for v in e.verts: at.setdefault(v, []).append(e.other_vert(v))
    for _ in range(12):
        new = {v: sum((k.co for k in ks), Vector())/len(ks) for v, ks in at.items() if len(ks) == 2}
        for v, c in new.items(): v.co = v.co.lerp(c, .5)
    bmesh.ops.split_edges(b, edges=seam); b.to_mesh(o.data); b.free()
    while len(o.data.materials) < 6: o.data.materials.append(paint(f'k{len(o.data.materials)}', (1,1,1)))
    out = []; total = sum(len(f.vertices)-2 for f in o.data.polygons)
    for t in targets:
        c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); m = c.modifiers.new('d','DECIMATE'); m.ratio = t/total; m.use_collapse_triangulate = True; c.modifiers.new('t','TRIANGULATE'); activate(c); [bpy.ops.object.modifier_apply(modifier=x.name) for x in list(c.modifiers)]; c.data.shade_smooth()
        q = coords(c); tri = np.empty(len(c.data.polygons)*3, np.int32); c.data.polygons.foreach_get('vertices', tri); mat = np.empty(len(c.data.polygons), np.int32); c.data.polygons.foreach_get('material_index', mat); code = np.zeros(len(q), int); code[tri] = np.repeat(mat, 3)
        # Both sides reach a little under each other, or the ground would glint through the seams.
        bm = bmesh.new(); bm.from_mesh(c.data)
        for v in bm.verts:
            if v.is_boundary:
                d = v.co-sum((f.calc_center_median() for f in v.link_faces), Vector())/max(1, len(v.link_faces)); q[v.index] += np.array(d.normalized())*(.009 if t > 1000 else .014)
        bm.free()
        # Light runs smoothly over the seam: normals come from the whole surface, not from the cut pieces.
        fn = np.cross(q[tri[1::3]]-q[tri[0::3]], q[tri[2::3]]-q[tri[0::3]]); vn = np.zeros((len(q),3)); [np.add.at(vn, tri[e::3], fn) for e in range(3)]; own = KDTree(len(q)); [own.insert(p, i) for i, p in enumerate(q)]; own.balance(); n = np.array([vn[[j for _, j, _ in own.find_range(p, .02 if t > 1000 else .03)]].sum(0) for p in q]); n /= np.linalg.norm(n, axis=1, keepdims=True)+1e-9
        one, tone = [], []
        for v, k in zip(q, code):
            near = [j for _, j, _ in tree_.find_n(v, 10)]; mine = [j for j in near if C[j,0] == k]; one.append(near[0]); tone.append(C[mine,1].mean() if mine else 1.)
        used, tri = np.unique(tri, return_inverse=True); one = np.array(one)[used]; out.append((q[used], n[used], code[used], np.array(tone)[used], I[one], W[one], tri.reshape(-1).astype(np.int32))); bpy.data.objects.remove(c)
    bpy.data.objects.remove(o); return sex, out
def crowd(src, out):
    head, body = [], []
    for name, spec in FIGURES.items():
        sex, levels = figure(src, spec); scale = 1.05 if sex == 'female' else 1.06; item = dict(name=name, sex=sex, levels=[])
        for P, N, code, tone, idx, wt, tri in levels:
            n = len(P); idx, wt = fingers(sex, P, *neckline(sex, P, idx, wt)); w = np.round(wt*21)*12; w[:,0] += 255-w.sum(1); idx = np.where(w > 0, idx, 0); Q = np.stack([P[:,0],P[:,2],-P[:,1]],1)*scale; M = np.stack([N[:,0],N[:,2],-N[:,1]],1)
            for a in (np.round(Q*4000).astype('<i2'), (np.round(M*31)*2).astype('i1'), np.stack([code, np.round(np.clip(tone/1.5,0,1)*127)],1).astype('u1'), idx.astype('u1'), w.astype('u1')):
                for c in range(a.shape[1]): body.append(delta(a[:,c]).tobytes())
            body.append(delta(tri.astype('<u2')).tobytes()); item['levels'].append(dict(verts=n, index=len(tri)))
        head.append(item)
    h = json.dumps(head, separators=(',',':')).encode(); raw = struct.pack('<I', len(h))+h+b''.join(body); z = gzip.compress(raw, 9, mtime=0); open(f'{out}/crowd.bin','wb').write(z); print('PACK crowd', [[x['index']//3 for x in i['levels']] for i in head], len(z))

if __name__ == '__main__':
    src, out = sys.argv[-2:]
    if '--crowd' in sys.argv: bpy.ops.wm.read_factory_settings(use_empty=True); crowd(src, out); raise SystemExit
    for sex in ('female','male'):
        if glob.glob(f'{src}/{sex}-*.npz'): pack(sex, src, out)
