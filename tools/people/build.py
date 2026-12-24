"""blender --background --python tools/people/build.py -- <look> <base .blend> <out folder>
Writes <look>.bin: a JSON header, then positions, normals, colours, surfaces, bone weights and triangles for each level of detail."""
import sys, os, json, struct, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from looks import *

ORDER = [n for n, *_ in BONES]+[n+s for s in ('.L','.R') for n, *_ in SIDE]
def gather(b):
    """One mesh in the rest pose with colour, surface and weights on every point."""
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.hide_render]; w = None
    for o in objs:
        for m in list(o.modifiers): o.modifiers.remove(m)
        o.parent = None; me = o.data; n = len(me.vertices); mat = me.materials[0].node_tree.nodes['Principled BSDF'].inputs; c = np.tile(np.array(mat['Base Color'].default_value[:3]), (n,1))
        if 'Tone' in me.color_attributes: a = np.empty(n*4, np.float32); me.color_attributes['Tone'].data.foreach_get('color', a); c = a.reshape(-1,4)[:,:3]
        for a in list(me.color_attributes): me.color_attributes.remove(a)
        for name, val in (('Alb', c), ('Srf', np.tile([mat['Roughness'].default_value, mat['Metallic'].default_value, 1.], (n,1)))):
            a = me.color_attributes.new(name,'FLOAT_COLOR','POINT'); a.data.foreach_set('color', np.concatenate([val, np.ones((n,1))],1).astype(np.float32).ravel())
        for g in ORDER:
            if g not in o.vertex_groups: o.vertex_groups.new(name=g)
    o = join('person', objs); return o
def occlude(o, rays=28, reach=.22):
    """Darkens folds, armpits and everything tucked under something else."""
    t = tree(o); P, N = coords(o), normals(o); rng = np.random.default_rng(1); d = rng.normal(size=(rays,3)); d /= np.linalg.norm(d,axis=1)[:,None]; out = np.zeros(len(P))
    for i in range(len(P)):
        p, n = Vector(P[i]), Vector(N[i]); q = p+n*.004; hit = tot = 0.
        for r in d:
            v = Vector(r); k = v.dot(n)
            if k < 0: v = -v; k = -k
            tot += k; h = t.ray_cast(q, v, reach)
            if h[0]: hit += k*(1-h[3]/reach)**.5
        out[i] = 1-hit/tot
    return np.clip(out, 0, 1)
def level(o, ratio):
    c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c)
    if ratio < 1: m = c.modifiers.new('d','DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    m = c.modifiers.new('t','TRIANGULATE'); activate(c)
    for m in list(c.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    me = c.data; n = len(me.vertices); P, N = coords(c), normals(c)
    def attr(k): a = np.empty(n*4, np.float32); me.color_attributes[k].data.foreach_get('color', a); return a.reshape(-1,4)[:,:3]
    alb, srf = attr('Alb'), attr('Srf'); names = [g.name for g in c.vertex_groups]; idx = np.zeros((n,4),np.uint8); wt = np.zeros((n,4))
    for v in me.vertices:
        g = sorted(((e.weight, ORDER.index(names[e.group])) for e in v.groups if names[e.group] in ORDER and e.weight > 0), reverse=True)[:4]
        for k, (w, i) in enumerate(g): idx[v.index,k] = i; wt[v.index,k] = w
    wt /= np.maximum(wt.sum(1,keepdims=True),1e-6); wt = np.round(wt*255); wt[:,0] += 255-wt.sum(1); tri = np.empty(len(me.polygons)*3, np.int32); me.polygons.foreach_get('vertices', tri); bpy.data.objects.remove(c)
    return P, N, alb, srf, idx, wt.astype(np.uint8), tri
def write(path, b, o, scale, ratios):
    head = dict(scale=scale, bones=[], levels=[]); par = {n: p for n, _, _, p in BONES}; ends = {n: (a, z) for n, a, z, _ in BONES}
    for s in ('.L','.R'):
        for n, a, z, p in SIDE: par[n+s] = p if p in ('chest','hips') else p+s; ends[n+s] = (a, z)
    g = lambda v, s=1: [round(x, 5) for x in (v[0]*s*scale, v[2]*scale, -v[1]*scale)]
    for n in ORDER: s = -1 if n.endswith('.R') else 1; head['bones'].append(dict(name=n, parent=ORDER.index(par[n]) if par[n] else -1, head=g(b.j[ends[n][0]], s), tail=g(b.j[ends[n][1]], s)))
    body = b''
    for r in ratios:
        P, N, alb, srf, idx, wt, tri = level(o, r); n = len(P); P = np.stack([P[:,0],P[:,2],-P[:,1]],1)*scale; N = np.stack([N[:,0],N[:,2],-N[:,1]],1); wide = n > 65535
        for a in (np.round(P*16000).astype('<i2'), np.zeros((n%2),'<i2'), np.concatenate([np.round(N*127),np.zeros((n,1))],1).astype('i1'), np.concatenate([np.round(np.sqrt(np.clip(alb,0,1))*255),np.round(srf[:,:1]*255)],1).astype('u1'), np.concatenate([idx,wt],1), np.concatenate([np.round(srf[:,1:3]*255),np.zeros((n,2))],1).astype('u1'), tri.astype('<u4' if wide else '<u2')): body += a.tobytes()
        body += b'\0'*(-len(body)%4); head['levels'].append(dict(verts=n, index=len(tri), wide=wide))
    h = json.dumps(head, separators=(',',':')).encode(); h += b' '*(-len(h)%4); open(path,'wb').write(struct.pack('<I', len(h))+h+body)

if __name__ == '__main__':
    who, base, out = sys.argv[-3:]; t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); sex, shape, make = LOOKS[who]; b = Body(base, sex, shape); collide(b.mesh); bpy.ops.mesh.primitive_plane_add(size=4); fl = bpy.context.object; collide(fl); tr, tp = make(b, fl); bpy.data.objects.remove(fl)
    rigged(b); finish(tr); finish(tp); o = gather(b); ao = occlude(o); a = np.empty(len(ao)*4, np.float32); at = o.data.color_attributes['Srf']; at.data.foreach_get('color', a); a = a.reshape(-1,4); a[:,2] = ao; at.data.foreach_set('color', a.ravel())
    write(f'{out}/{who}.bin', b, o, 1.05 if sex == 'female' else 1.06, (.55, .16)); print('TIME', who, round(time.time()-t0), os.path.getsize(f'{out}/{who}.bin'))
