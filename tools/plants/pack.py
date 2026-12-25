"""
Turns a scanned plant into what the game draws: every real leaf as a place, a direction, a size and a colour, plus its wood.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/plants/pack.py -- <folder with the scans> [name...]

The leaves are written in random order. Drawing the first n of them, each a little bigger, gives the same plant for less,
so one list serves every distance. Writes src/assets/plants/<name>.bin; `src/render/plants.ts` reads it.
"""
import bpy, json, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../src/assets/plants')
# name: scan, object (None = all), materials that are leaves, leaves kept, wood triangles near and far
PLANTS = {
    'coast': ('island_tree_02', None, ['island_tree_02_leaves'], 26000, 5200, 700),
    'canopy': ('island_tree_01', None, ['island_tree_01_leaves'], 26000, 4200, 600),
    'bush': ('searsia_lucida', 'searsia_lucida_a_LOD0', ['searsia_lucida_leaves'], 9000, 1600, 200),
}
rng = np.random.default_rng(7)

def pixels(mat):
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and 'diff' in n.image.name:
            w, h = n.image.size; a = np.empty(w * h * 4, np.float32); n.image.pixels.foreach_get(a); return a.reshape(h, w, 4)
    return None
def srgb(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def sample(img, uv):
    h, w = img.shape[:2]; return srgb(img[np.floor((uv[:, 1] % 1) * h).astype(int) % h, np.floor((uv[:, 0] % 1) * w).astype(int) % w, :3])
def arrays(o):
    m = o.data; m.calc_loop_triangles(); T = len(m.loop_triangles); V = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', V)
    tri = np.empty(T * 3, np.int32); m.loop_triangles.foreach_get('vertices', tri); loops = np.empty(T * 3, np.int32); m.loop_triangles.foreach_get('loops', loops)
    mi = np.empty(T, np.int32); m.loop_triangles.foreach_get('material_index', mi); uv = np.empty(len(m.loops) * 2, np.float32); m.uv_layers.active.data.foreach_get('uv', uv)
    # Blender has z up; the game has y up and looks along -z.
    M = np.array(o.matrix_world, np.float32); P = V.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)
    return P, tri.reshape(-1, 3), mi, uv.reshape(-1, 2)[loops].reshape(-1, 3, 2)
def islands(tri, n):
    lab = np.arange(n)
    for _ in range(400):
        low = lab[tri].min(1); new = lab.copy(); np.minimum.at(new, tri.ravel(), np.repeat(low, 3)); new = new[new]
        if (new == lab).all(): break
        lab = new
    return lab
def oct8(v):
    v = v / np.maximum(np.abs(v).sum(1, keepdims=True), 1e-9); x, y = v[:, 0].copy(), v[:, 2].copy(); low = v[:, 1] < 0
    x2, y2 = (1 - np.abs(y)) * np.where(x >= 0, 1, -1), (1 - np.abs(x)) * np.where(y >= 0, 1, -1); x[low], y[low] = x2[low], y2[low]
    return np.stack([np.round((x * .5 + .5) * 255), np.round((y * .5 + .5) * 255)], 1).astype(np.uint8)

def pack(name, root):
    scan, pick, leafy, keep, near, far = PLANTS[name]; bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(root, scan, scan + '.gltf'))
    for o in list(bpy.data.objects):
        if o.type != 'MESH' or (pick and o.name != pick): bpy.data.objects.remove(o)
    o = next(x for x in bpy.data.objects if x.type == 'MESH'); o.location = (0, 0, 0); bpy.context.view_layer.update()
    mats = [m.name for m in o.data.materials]; P, tri, mi, uv = arrays(o); isleaf = np.isin(mi, [i for i, m in enumerate(mats) if m in leafy])
    P -= [0, P[:, 1].min(), 0]
    # Leaves: each loose piece of the leaf mesh.
    T, U = tri[isleaf], uv[isleaf]; used, inv = np.unique(T, return_inverse=True); T = inv.reshape(-1, 3); Q = P[used]; lab = islands(T, len(Q)); _, L = np.unique(lab, return_inverse=True); n = L.max() + 1
    cnt = np.bincount(L, minlength=n)[:, None]; mean = np.stack([np.bincount(L, Q[:, k], n) for k in range(3)], 1) / cnt; D = Q - mean[L]
    C = np.zeros((n, 3, 3)); [np.add.at(C[:, i, j], L, D[:, i] * D[:, j]) for i in range(3) for j in range(3)]
    _, E = np.linalg.eigh(C / cnt[:, :, None]); axis, side, nor = E[:, :, 2], E[:, :, 1], E[:, :, 0]
    def reach(a): s = (D * a[L]).sum(1); hi = np.full(n, -1e9); lo = np.full(n, 1e9); np.maximum.at(hi, L, s); np.minimum.at(lo, L, s); return hi - lo
    ln, wd = reach(axis), reach(side); tl = L[T[:, 0]]; img = pixels(o.data.materials[mats.index(leafy[0])]); col = sample(img, U.mean(1)); tc = np.bincount(tl, minlength=n)[:, None]; col = np.stack([np.bincount(tl, col[:, k], n) for k in range(3)], 1) / np.maximum(tc, 1)
    mid = np.array([mean[:, 0].mean(), np.percentile(mean[:, 1], 30), mean[:, 2].mean()]); out = mean - mid; nor *= np.where((nor * (out + [0, 1, 0])).sum(1) < 0, -1, 1)[:, None]; axis *= np.where((axis * out).sum(1) < 0, -1, 1)[:, None]
    # Openness: how many leaves lie between this one and the sky, counted in columns that lean a little each way.
    size = mean.max(0) - mean.min(0); g = max(size) / 26; op = np.zeros(n)
    for lean in [(0, 0), (.6, 0), (-.6, 0), (0, .6), (0, -.6)]:
        a = np.floor((mean[:, 0] - lean[0] * mean[:, 1]) / g).astype(int); b = np.floor((mean[:, 2] - lean[1] * mean[:, 1]) / g).astype(int); key = (a - a.min()) * 4096 + (b - b.min()); order = np.lexsort((-mean[:, 1], key)); k2 = key[order]; start = np.r_[True, k2[1:] != k2[:-1]]; first = np.maximum.accumulate(np.where(start, np.arange(n), 0)); above = np.empty(n); above[order] = np.arange(n) - first
        op += np.exp(-above * (ln * wd).mean() * .5 / (g * g) * 0.75) / 5
    area = (ln * wd).sum(); order = rng.permutation(n)[:keep]; k = np.sqrt(n / len(order)); print(f'{name}: {n} leaves, {ln.mean()*100:.1f} x {wd.mean()*100:.1f} cm, tree {size.round(2)}, kept {len(order)} at {k:.2f}x, colour {col.mean(0).round(3)}')
    # Wood: everything else, simplified twice, coloured from its own photograph.
    def wood(target):
        w = o.copy(); w.data = o.data.copy(); bpy.context.collection.objects.link(w); import bmesh
        b = bmesh.new(); b.from_mesh(w.data); li = [i for i, m in enumerate(mats) if m in leafy]; bmesh.ops.delete(b, geom=[f for f in b.faces if f.material_index in li], context='FACES'); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4)
        # Twigs too thin to see go first.
        seen = set(); drop = []
        for v in b.verts:
            if v in seen: continue
            part, todo = [], [v]; seen.add(v)
            while todo:
                q = todo.pop(); part.append(q)
                for e in q.link_edges:
                    r = e.other_vert(q)
                    if r not in seen: seen.add(r); todo.append(r)
            c = np.array([q.co for q in part])
            if (c.max(0) - c.min(0)).max() < (0.12 if target > 1000 else 0.5): drop += part
        bmesh.ops.delete(b, geom=drop, context='VERTS'); b.to_mesh(w.data); b.free(); f = len(w.data.polygons)
        if not f: return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3), np.uint8), np.zeros((0, 3), int)
        d = w.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, target / f); e = w.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = bpy.data.meshes.new_from_object(e); x = bpy.data.objects.new('w', me); PP, tt, mm, uu = arrays(x)
        zmin = min(v.co.z for v in o.data.vertices); PP[:, 1] -= zmin; N = np.zeros_like(PP); fn = np.cross(PP[tt[:, 1]] - PP[tt[:, 0]], PP[tt[:, 2]] - PP[tt[:, 0]]); [np.add.at(N, tt[:, c], fn) for c in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        cc = np.zeros_like(PP); ct = np.zeros(len(PP))
        for i, m in enumerate(o.data.materials):
            s = mm == i
            if s.any() and pixels(m) is not None:
                im = pixels(m)
                for c in range(3): np.add.at(cc, tt[s, c], sample(im, uu[s, c])); np.add.at(ct, tt[s, c], 1)
        cc /= np.maximum(ct, 1)[:, None]; print(f'   wood {f} -> {len(tt)} triangles, colour {cc.mean(0).round(3)}'); return PP, N, np.round(np.sqrt(np.clip(cc, 0, 1)) * 255).astype(np.uint8), tt
    woods = [wood(near), wood(far)]; box = np.abs(P).max(); q16 = lambda v: np.clip(np.round((v / box * .5 + .5) * 65535), 0, 65535).astype('<u2'); blob = b''
    leaf = np.zeros(len(order), [('p', '<u2', 3), ('ln', 'u1'), ('wd', 'u1'), ('a', 'u1', 2), ('n', 'u1', 2), ('c', 'u1', 3), ('o', 'u1')]); big = float(np.percentile(ln, 99.5))
    leaf['p'] = q16(mean[order]); leaf['ln'] = np.clip(ln[order] / big * 255, 1, 255); leaf['wd'] = np.clip(wd[order] / big * 255, 1, 255); leaf['a'] = oct8(axis[order]); leaf['n'] = oct8(nor[order]); leaf['c'] = np.round(np.sqrt(np.clip(col[order], 0, 1)) * 255); leaf['o'] = np.round(op[order] * 255); blob += leaf.tobytes()
    head = {'leaves': len(order), 'of': int(n), 'box': float(box), 'leaf': big, 'height': float(size[1]), 'spread': float(max(size[0], size[2])), 'wood': []}
    for PP, N, cc, tt in woods:
        v = np.zeros(len(PP), [('p', '<u2', 3), ('n', 'u1', 2), ('c', 'u1', 3), ('x', 'u1')]);
        if len(PP): v['p'] = q16(PP); v['n'] = oct8(N); v['c'] = cc
        blob += v.tobytes() + tt.astype('<u2').tobytes(); head['wood'].append([len(PP), len(tt)])
    h = json.dumps(head).encode(); h += b' ' * (-(len(h) + 4) % 4); os.makedirs(OUT, exist_ok=True); path = os.path.join(OUT, name + '.bin'); open(path, 'wb').write(struct.pack('<I', len(h)) + h + blob); print(f'   {os.path.getsize(path)/1e3:.0f} kB')

args = sys.argv[sys.argv.index('--') + 1:]
for name in args[1:] or PLANTS: pack(name, args[0])
