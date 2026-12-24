"""Bodies, bones and draped clothes for the Beamkeys people. Runs inside Blender; front is -Y."""
import bpy, math, numpy as np
from mathutils import Vector

J = {
 'female': dict(hips=(0,0,.90), spine=(0,0,1.0), chest=(0,0,1.13), neck=(0,.02,1.36), head=(0,-.02,1.44), top=(0,-.03,1.64),
    shoulder=(.150,.02,1.285), elbow=(.283,.015,.99), wrist=(.368,-.062,.805), tip=(.42,-.07,.68),
    thigh=(.085,-.01,.86), knee=(.107,.008,.46), ankle=(.125,.045,.085), toe=(.15,-.09,.02)),
 'male': dict(hips=(0,0,.90), spine=(0,0,1.0), chest=(0,0,1.15), neck=(0,.03,1.39), head=(0,-.01,1.48), top=(0,-.03,1.68),
    shoulder=(.185,.01,1.32), elbow=(.323,-.008,1.03), wrist=(.397,-.085,.825), tip=(.435,-.12,.70),
    thigh=(.10,-.01,.86), knee=(.136,.015,.46), ankle=(.168,.06,.085), toe=(.205,-.08,.02)),
}
BONES = [('hips','hips','spine',None),('spine','spine','chest','hips'),('chest','chest','neck','spine'),('neck','neck','head','chest'),('head','head','top','neck')]
SIDE = [('upper','shoulder','elbow','chest'),('fore','elbow','wrist','upper'),('hand','wrist','tip','fore'),('thigh','thigh','knee','hips'),('shin','knee','ankle','thigh'),('foot','ankle','toe','shin')]

def activate(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o

def coords(o): 
    a = np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co', a); return a.reshape(-1,3)
def put(o, a): o.data.vertices.foreach_set('co', a.ravel()); o.data.update()

def load(path, sex):
    names = [f'GEO-body_{sex}_realistic'+s for s in ('','.eye.L','.eye.R')]
    with bpy.data.libraries.load(path, link=False) as (src, dst): dst.objects = list(names)
    for n in names: bpy.context.scene.collection.objects.link(bpy.data.objects[n])
    bpy.context.view_layer.update(); base = bpy.data.objects[names[0]]; shift = base.matrix_world.translation.copy(); out = []
    for n in names:
        o = bpy.data.objects[n]; W = o.matrix_world.copy(); o.parent = None
        W.translation -= shift; o.modifiers.clear(); o.data.transform(W); o.matrix_world.identity(); out.append(o)
        for a in ('custom_normal',):
            if a in o.data.attributes: o.data.attributes.remove(o.data.attributes[a])
        o.data.shade_smooth()
    return out

def skeleton(sex):
    j = J[sex]; arm = bpy.data.objects.new('rig', bpy.data.armatures.new('rig')); bpy.context.scene.collection.objects.link(arm)
    activate(arm); bpy.ops.object.mode_set(mode='EDIT'); e = arm.data.edit_bones
    def bone(n, a, b, p):
        k = e.new(n); k.head = a; k.tail = b
        if p: k.parent = e[p]
    for n,a,b,p in BONES: bone(n, j[a], j[b], p)
    for s,t in ((1,'.L'),(-1,'.R')):
        f = lambda v: (v[0]*s, v[1], v[2])
        for n,a,b,p in SIDE: bone(n+t, f(j[a]), f(j[b]), p if p in ('chest','hips') else p+t)
    bpy.ops.object.mode_set(mode='OBJECT'); return arm

def bind(o, arm):
    activate(o); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

def weights(o):
    names = [g.name for g in o.vertex_groups]; W = np.zeros((len(o.data.vertices), len(names)))
    for v in o.data.vertices:
        for g in v.groups: W[v.index, g.group] = g.weight
    return names, W

def part(body, names, W, keep, name):
    """A copy of the body's faces whose every corner passes keep(vertex index)."""
    o = body.copy(); o.data = body.data.copy(); o.name = name; o.parent = None; o.modifiers.clear(); bpy.context.scene.collection.objects.link(o)
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[f for f in b.faces if not all(keep[v.index] for v in f.verts)], context='FACES')
    # Straight hems: drop faces hanging by one edge.
    for _ in range(2): bmesh.ops.delete(b, geom=[f for f in b.faces if sum(e.is_boundary for e in f.edges) >= 3], context='FACES')
    b.to_mesh(o.data); b.free(); return o

def lerp(x, xs, ys): return np.interp(x, xs, ys)

def around(p, a, b, radius, ease=.75):
    """Move points out from the axis a-b until they reach radius(t), keeping a little of the body's shape."""
    a, b = np.array(a), np.array(b); d = b-a; L = np.linalg.norm(d); d = d/L; t = (p-a)@d; c = a+np.outer(t, d); r = p-c
    n = np.linalg.norm(r, axis=1, keepdims=True); R = radius(t/L)[:,None]; want = np.maximum(n+.006, n*(1-ease)+R*ease)
    return c + r/np.maximum(n,1e-6)*want

def collide(o, thick=.004):
    m = o.modifiers.new('collide','COLLISION'); o.collision.thickness_outer = thick; o.collision.cloth_friction = 12; return m

def drape(o, pin, frames=45, grow=.03, stiff=12, bend=.35, mass=.25, gravity=1.0, levels=1, self_hit=True):
    g = o.vertex_groups.new(name='pin')
    for i in np.nonzero(pin)[0]: g.add([int(i)], 1.0, 'REPLACE')
    if levels:
        m = o.modifiers.new('sub','SUBSURF'); m.levels = levels; m.subdivision_type = 'CATMULL_CLARK'; activate(o); bpy.ops.object.modifier_apply(modifier='sub')
    m = o.modifiers.new('cloth','CLOTH'); s = m.settings; c = m.collision_settings
    s.quality = 7; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff*.4; s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 8; s.air_damping = 2; s.shrink_min = -grow; s.shrink_max = -grow
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.effector_weights.gravity = gravity
    c.collision_quality = 3; c.distance_min = .004; c.use_self_collision = self_hit; c.self_distance_min = .004
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames; sc = bpy.context.scene
    for f in range(1, frames+1): sc.frame_set(f)
    activate(o); bpy.ops.object.modifier_apply(modifier='cloth'); sc.frame_set(1)
    o.data.shade_smooth()

def paint(name, color, rough=.8, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*color, 1); return m
def dress(o, m): o.data.materials.clear(); o.data.materials.append(m)

def studio():
    sc = bpy.context.scene; w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.32,.36,.42,1)
    for n,e,r in (('key',3.2,(.9,.15,-.7)),('rim',1.6,(-1.1,0,.5))):
        l = bpy.data.lights.new(n,'SUN'); l.energy = e; l.angle = .15; o = bpy.data.objects.new(n,l); o.rotation_euler = r; sc.collection.objects.link(o)
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); c.data.type = 'ORTHO'; sc.collection.objects.link(c); sc.camera = c; sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'AgX'; return c
def shot(cam, path, z, scale, turn=0., w=420, h=900):
    sc = bpy.context.scene; cam.data.ortho_scale = scale; cam.location = (3*math.sin(turn), -3*math.cos(turn), z); cam.rotation_euler = (math.pi/2, 0, turn)
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.filepath = path; bpy.ops.render.render(write_still=True)

def tint(name, k=1., rough=.8, metal=0.):
    """A surface that takes the colour chosen in the wardrobe; k makes it lighter or darker."""
    m = paint(name, (k,k,k), rough, metal); m['tint'] = 1; return m
