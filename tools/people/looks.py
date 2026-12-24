"""The three people of the first proof, as on the concept sheets."""
from details import *

def full(b, p):
    z = p[:,2]; t = b.w('hips','spine','chest','thigh','upper'); f = 1+.17*t*lerp(z,[.3,.8,1.0,1.2,1.35,1.4],[.4,1,1.35,.9,.35,0]); q = p.copy(); arm = b.w('upper','fore'); q[:,1] *= f
    q[:,0] = np.where(arm > .5, p[:,0]+np.sign(p[:,0])*.02*lerp(z,[.9,1.1,1.3],[1,1,.4]), p[:,0]*(1+(f-1)*.75))
    # Softer cheeks and jaw.
    F = FACE['female']; c = np.exp(-((np.abs(p[:,0])-.045)/.022)**2-((z-F['lip']-.008)/.026)**2)*(b.w('head') > .5)*(p[:,1] < -.02); q[:,0] += np.sign(p[:,0])*.0055*c; q[:,1] -= .003*c; return q
def lean(b, p):
    F = FACE['female']; z = p[:,2]; h = b.w('head') > .5; q = p.copy(); c = np.exp(-((np.abs(p[:,0])-.05)/.02)**2-((z-F['lip']-.004)/.022)**2)*h*(p[:,1] < -.02); q[:,0] -= np.sign(p[:,0])*.0045*c
    w = np.exp(-(p[:,0]/F['lipw'])**4-((z-F['lip'])/.010)**2)*h*(p[:,1] < -.09); q[:,1] -= .0022*w; return q
def outfront(p): return (p[0]*.6, -1, 0)

def festival(b, floor):
    tr = trousers(b, [.105,.122,.142,.158], rise=.965); collide(tr); tp = shirt(b, 1.115, 1.385, 1.95, None, tight=True, grow=.03, frames=30); t = face(b, (.62,.36,.26), (.36,.05,.06), (.13,.03,.03), scalp=(.12,.01,.015)); eyes(b, (.09,.045,.02))
    q = coords(tr); n = normals(tr); fade = np.exp(-((np.abs(q[:,0])-.13)/.05)**2)*np.clip(-n[:,1]*1.3,0,1)*lerp(q[:,2],[.1,.3,.6,.85,.93],[.35,.7,.9,.5,0]); back = np.clip(n[:,1],0,1)*lerp(q[:,2],[.1,.5,.8,.9],[.2,.55,.6,.1]); k = np.maximum(fade, back*.8)[:,None]; g = np.random.default_rng(1).random((len(q),1))
    dress(tr, toned('denim',.88)); tone(tr, (np.array([.045,.075,.125])*(1-k)+np.array([.26,.29,.31])*k)*(.9+.2*g)); dress(tp, paint('jersey',(.40,.012,.022),.62)); s = tree(tp, b.mesh); T = tree(tr)
    ivory = paint('ivory',(.62,.55,.42),.65); thread = paint('thread',(.022,.035,.06),.9); sew = []
    for k in (1,-1):
        A, E, W = [np.array(b.j[x])*[k,1,1] for x in ('shoulder','elbow','wrist')]; out = lambda p, k=k: (k, 0, .75)
        sew.append(stripe(s, [A+[k*-.045,0,.03], A+[k*.02,0,0], E, E+(W-E)*.86], .030, out, ivory, n=56)); sew.append(stripe(s, [A+[k*-.03,-.06,.03], [k*.075,-.12,1.30], [k*.028,-.14,1.262]], .026, lambda p: (0,-1,.25), ivory, n=30)); sew.append(stripe(s, [A+[k*-.03,.05,.03], [k*.075,.08,1.31], [k*.03,.09,1.27]], .022, lambda p: (0,1,.2), ivory, n=30))
        sew.append(stripe(T, [[k*.165,0,.93],[k*.19,.0,.5],[k*.23,.02,.12]], .004, lambda p, k=k: (k,0,0), thread, n=60, across=1, thick=.0012))
        sew.append(stripe(T, [[k*.085,-.1,.945],[k*.10,-.1,.915],[k*.15,-.08,.895]], .0035, lambda p, k=k: (k*.35,-1,0), thread, n=16, across=1, thick=.0012))
        sew.append(decal(T, [[(Vector((k*(.045+.075*u), .1, .87-.085*v-(.018*(1-abs(2*u-1)) if v == 1 else 0))), (0,1,0)) for u in np.linspace(0,1,7)] for v in np.linspace(0,1,7)], paint('denimpatch',(.07,.10,.155),.9), 'patch', .001, .0022))
    sew.append(stripe(s, [[0,-.12,1.372],[0,-.14,1.27],[0,-.14,1.12]], .0065, lambda p: (0,-1,0), paint('zip',(.55,.55,.57),.3,.9), n=40, across=2, thick=.002)); sew.append(bone(bundle('pull', [tube([(0,-.0,0)]*1+[(0,0,-.018)], .003, 6)], paint('zip2',(.6,.6,.62),.3,.9)),'chest')); pz, _ = onto(s, (0,-.12,1.345), (0,-1,0), .005); coords_ = coords(sew[-1]); put(sew[-1], coords_+np.array(pz)); sew.append(stripe(T, [[0,-.12,.93],[0.004,-.13,.86],[0,-.12,.82]], .004, lambda p: (0,-1,0), thread, n=16, across=1, thick=.0012))
    # Belt with eyelets.
    circle = [[math.cos(a)*.15, math.sin(a)*.12, .950] for a in np.linspace(-math.pi/2, 1.5*math.pi, 73)]; leather = paint('leather',(.012,.011,.012),.38); steel = paint('steel',(.6,.6,.62),.25,.95); sew.append(stripe(T, circle, .030, lambda p: (p[0],p[1],0), leather, 'belt', n=73, across=2, lift=.002, thick=.0035)); B = tree(sew[-1]); q, _ = onto(B, (0,-.1,.95), (0,-1,0), .002)
    sew.append(bone(bundle('buckle', [tube([q+Vector((x,0,z)) for x, z in ((-.021,-.019),(.021,-.019),(.021,.019),(-.021,.019))], .0027, 8, closed=True, up=Vector((0,-1,0))), tube([q+Vector((-.021,-.001,0)), q+Vector((.016,-.003,0))], .002, 6)]+[ring(onto(B, (math.cos(a)*.15, math.sin(a)*.12, .95), (math.cos(a),math.sin(a),0), .0008)[0], (math.cos(a),math.sin(a),0), .0042, .0011, 10, 4) for a in np.linspace(0,2*math.pi,34,endpoint=False) if abs(a-1.5*math.pi) > .25], steel), 'hips'))
    sew.append(stripe(T, [[.055,-.12,.945],[.068,-.13,.88],[.066,-.13,.73]], .024, lambda p: (.25,-1,0), leather, 'tail', n=24, across=2, lift=.004, thick=.003))
    bob(b, t, (.40,.012,.025)); shades(b); phones(b, s, (.55,.55,.57), metal=.6); [follow(o, b) for o in sew if o.name.split('.')[0] in ('stripe','belt','tail','patch')]
    for i, c in enumerate(((.05,.5,.12),(.75,.12,.35),(.08,.16,.6),(.8,.62,.05))): bracelet(b, .955+i*.028 if i < 2 else .955+(i-2)*.028, c, .0042, s=1 if i < 2 else -1)
    shoes(b, (.40,.015,.022), (.72,.70,.66), (.7,.68,.64)); hide(b, .965 if b.sex == 'female' else .95); return tr, tp

def tattoo(b, col):
    P = b.P; u, f = b.along('shoulder','elbow'), b.along('elbow','wrist'); A = np.abs(P); arm = (b.arms > .6)&(b.w('hand') < .3); a = np.arctan2(P[:,1], P[:,2]*0+A[:,0]-.3); k = np.sin(38*P[:,2]+5*np.sin(31*P[:,1]+2.2*np.sign(P[:,0])))+np.sin(57*P[:,1]-29*P[:,2]+3*np.sin(40*A[:,0])); m = np.clip(k*1.5-.05, 0, 1)*arm*np.clip((u-.25)*6, 0, 1)*np.clip((.86-f)*12, 0, 1); left = P[:,0] > 0; m = np.where(left, m, m*np.clip((f+.02)*9, 0, 1)); m = m[:,None]*.72; return col*(1-m)+np.array([.035,.038,.045])*m
def cargo(b, T, color, straps, puff=.020, z=.60):
    out = []; m = paint('pocket', color, .86)
    for k in (1,-1): x = b.j['thigh'][0]; out.append(pouch(T, (k*(x+.02), .005, z), (k, -.12, 0), .150, .165, puff, m)); 
    if straps:
        for k in (1,-1): out.append(stripe(tree(*out[:2]), [[k*.24,-.045,z+.075],[k*.24,-.047,z-.078]], .018, lambda p, k=k: (k,-.35,0), paint('strap',(.012,.012,.013),.6), 'strap', n=16, across=2, lift=.002))
    return out
def seams(T, b, color, rise):
    th = paint('thread', color, .9); r = [stripe(T, [[0,-.12,rise-.015],[.003,-.13,rise-.08],[0,-.12,rise-.125]], .004, lambda p: (0,-1,0), th, n=16, across=1, thick=.0012)]
    for k in (1,-1): r.append(stripe(T, [[k*.17,0,rise-.03],[k*(b.j['knee'][0]+.08),b.j['knee'][1],.5],[k*(b.j['ankle'][0]+.07),b.j['ankle'][1],.12]], .004, lambda p, k=k: (k,0,0), th, n=60, across=1, thick=.0012, far=.15))
    return r
def techno(b, floor):
    tr = trousers(b, [.112,.128,.128,.116], rise=.95, grow=.06, drop=.04); collide(tr); tp = shirt(b, .80, 1.418, .10, (.222,.160), grow=.02); t = face(b, (.40,.215,.135), (.27,.10,.085), (.016,.011,.009), scalp=(.02,.014,.012), stubble=(.022,.015,.012), ink=tattoo, blush=.6); eyes(b, (.05,.025,.012))
    rng = np.random.default_rng(2); q = coords(tp); w = .5+.5*np.sin(q[:,0]*47+3*np.sin(q[:,2]*31))*np.sin(q[:,2]*39+2*np.sin(q[:,1]*27)); dress(tp, toned('washed',.9)); tone(tp, np.array([.040,.040,.042])*(.65+.9*w+.25*rng.random(len(q)))[:,None]); dress(tr, paint('twill',(.017,.017,.018),.84)); T = tree(tr); s = tree(tp, b.mesh); sew = cargo(b, T, (.020,.020,.021), True)+seams(T, b, (.05,.05,.052), .95)
    # The back print: one line drawn as five waves.
    ink_ = paint('print',(.50,.46,.38),.9); B = tree(tp)
    for i in range(6): sew.append(stripe(B, [[x, .12, 1.235-i*.017+.030*math.sin(x*31+i*.35)+.016*math.sin(x*67+i*.6)+x*.12] for x in np.linspace(-.10,.10,60)], .0042, lambda p: (0,1,0), ink_, 'print', n=90, across=1, lift=.0012, thick=.0008)); sew.append(stripe(B, [[x, .12, 1.055-i*.013+.026*math.sin(x*27+1.4+i*.4)+.018*math.sin(x*59+i*.5)+x*.1] for x in np.linspace(-.12,.12,60)], .0038, lambda p: (0,1,0), ink_, 'print', n=90, across=1, lift=.0012, thick=.0008))
    # A raw hem.
    e = [v.co.copy() for v in tp.data.vertices if v.co.z < .83][::5]; random.seed(4); fr = follow(bundle('fray', [tube([p, p+Vector((random.uniform(-.004,.004),random.uniform(-.004,.004),-random.uniform(.006,.016)))], .0006, 3) for p in e if p.z < min(x.z for x in e)+.02], paint('fray',(.09,.09,.09),.9)), b)
    crop(b, t, (.020,.014,.012)); shades(b); phones(b, s, (.016,.016,.018)); necklace(b, s, .085); [follow(o, b) for o in sew if o.name.split('.')[0] != 'dring']; bracelet(b, .95, (.6,.6,.62), .0026, .9); bracelet(b, .97, (.6,.6,.62), .0022, .9, s=-1); shoes(b, (.014,.014,.015), (.018,.018,.019), (.03,.03,.03), chunky=True); hide(b, .965 if b.sex == 'female' else .95); return tr, tp

def resident(b, floor):
    tr = trousers(b, [.115,.128,.122,.106], rise=.95, grow=.06, drop=.04); collide(tr); tp = shirt(b, .81, 1.385, .72, (.222,.172), arm=[.075,.098,.112], grow=.02); t = face(b, (.42,.225,.14), (.33,.085,.085), (.018,.012,.01), scalp=(.02,.014,.012), blush=1.1); eyes(b, (.045,.022,.011))
    rng = np.random.default_rng(6); q = coords(tp); w = .5+.5*np.sin(q[:,0]*43+3*np.sin(q[:,2]*37))*np.sin(q[:,2]*33+2*np.sin(q[:,1]*29)); dress(tp, toned('cotton',.92)); tone(tp, np.array([.165,.018,.036])*(.82+.4*w+.15*rng.random(len(q)))[:,None]); dress(tr, paint('canvas',(.205,.155,.085),.9)); T = tree(tr); s = tree(tp, b.mesh); sew = cargo(b, T, (.215,.163,.09), False, .022, .57)+seams(T, b, (.12,.09,.05), .95)
    c = [[math.cos(a)*.075, math.sin(a)*.07-.002, 1.383+.35*(math.sin(a)*.07-.002)-.006] for a in np.linspace(0,2*math.pi,49)]; sew.append(stripe(tree(tp), c, .015, lambda p: (p[0],p[1],.12), paint('rib',(.15,.015,.03),.92), 'rib', n=49, across=2, lift=.0008, thick=.002))
    updo(b, t, (.022,.014,.012)); specs(b); phones(b, s, (.016,.016,.018)); [follow(o, b) for o in sew]
    bracelet(b, .96, (.6,.6,.62), .0022, .9); shoes(b, (.018,.018,.02), (.72,.68,.58), (.7,.68,.62)); hide(b, .965 if b.sex == 'female' else .95); return tr, tp
LOOKS = dict(festival=('female', lean, festival), techno=('male', None, techno), resident=('female', full, resident))
