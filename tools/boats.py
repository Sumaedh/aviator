# The boats: python3 boats.py <folder: paint.png, planks.png, kit.png from boatpaint.py> <container_ship.glb> <out.glb>   (bpy package)
# Trawler, yacht (moored, and under sail), launch and dinghy are built here from their lines; the container ship is a downloaded hull that gets paint, windows and its cargo here.
# Axes while building: x across, f forward, h up from the waterline, metres. In the file a boat's front looks along +z, as the stock wants it. A material's name says how stock.mjs treats it:
# O owner's paint on steel, Y owner's paint on smooth plastic, P painted steel, W deck planks, K from the kit, C cut out of the kit, G panes, L lamp, F flat colour; the rest of the name is only there to tell them apart.
import bpy, sys, math, random, numpy as np
SRC, SHIP, OUT = sys.argv[1:4]; random.seed(4); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; MATS = {}; IMG = {}
KIT = dict(side=(0, 0, 512, 110), side2=(0, 110, 512, 110), roof=(0, 220, 512, 110), door=(512, 0, 110, 110), end=(622, 0, 110, 110), pane=(0, 330, 64, 128), sk47=(512, 112, 256, 100), sk112=(768, 112, 256, 100), net=(516, 516, 504, 504), rope=(512, 212, 256, 256), sail=(0, 512, 512, 512), ring=(768, 212, 128, 128), white=(904, 220, 100, 100))
def mat(name, tint=(1, 1, 1), rough=.6, metal=0.):
    if name in MATS: return name
    m = MATS[name] = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Base Color'].default_value = (*tint, 1); pic = {'O': 'paint', 'P': 'paint', 'W': 'planks', 'K': 'kit', 'C': 'kit', 'G': 'kit', 'L': 'kit', 'Y': 'kit'}.get(name[0])
    if pic:
        IMG.setdefault(pic, None) or IMG.__setitem__(pic, bpy.data.images.load(f'{SRC}/{pic}.png')); i = nt.nodes.new('ShaderNodeTexImage'); i.image = IMG[pic]; x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*tint, 1); nt.links.new(i.outputs[0], x.inputs[6]); nt.links.new(x.outputs[2], b.inputs['Base Color'])
    return name
O = mat('O', rough=.42); GLOSS = mat('Y', rough=.2); WHITE = mat('P white', (.80, .80, .77), .45); CREAM = mat('P cream', (.72, .66, .50), .5); RED = mat('P red', (.22, .035, .025), .75); BOOT = mat('F boot', (.75, .75, .72), .5); BLACK = mat('F black', (.012, .012, .013), .7); GREY = mat('P grey', (.33, .35, .36), .6); STEEL = mat('P steel', (.42, .43, .43), .4, .5); GALV = mat('F galv', (.42, .44, .45), .38, .7)
DECK = mat('P deck', (.12, .19, .15), .85); PLANK = mat('W plank', (.62, .6, .55), .85); TEAK = mat('W teak', (1, .8, .55), .75); OAK = mat('W oak', (.75, .52, .31), .6); NET = mat('K net', rough=.95); ROPE = mat('K rope', rough=.95); ORANGE = mat('F orange', (.75, .13, .02), .5); PANE = mat('G pane', rough=.07); LAMP = mat('L lamp', (1, .93, .8), .2); LED = mat('F led', (.5, .55, .58), .3, .2); GEL = mat('F gel', (.84, .85, .84), .22); NAVY = mat('F navy', (.02, .035, .09), .85); SAIL = mat('K sail', rough=.8); ALLOY = mat('F alloy', (.62, .64, .66), .32, .75); WIRE = mat('F wire', (.3, .31, .32), .35, .8); RING = mat('K ring', rough=.6); YEL = mat('F yellow', (.62, .36, .02), .55); BLUEBOX = mat('F blue', (.03, .1, .3), .6)
S = {'O': 6, 'P': 6, 'W': 2}   # metres of a picture that repeats
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
class Boat:
    def __init__(s, name): s.name, s.V, s.F, s.M, s.U = name, [], [], [], []
    def face(s, pts, m, uv=None):
        i = len(s.V); s.V += [tuple(p) for p in pts]; s.F.append(tuple(range(i, i + len(pts)))); s.M.append(m)
        if uv is None:
            a, b, c = (np.array(pts[k], float) for k in (0, 1, 2)); n = np.cross(b - a, c - a); n = n if np.abs(n).max() > 1e-9 else np.array([0, 0, 1.]); k = int(np.abs(n).argmax()); z = S.get(m[0], 1); uv = [((p[1], p[2]), (p[0], p[2]), (p[0], p[1]))[k] for p in pts]
            if m[0] == 'W' and k == 2: uv = [(p[0], p[1]) for p in pts]
            elif m[0] == 'W': uv = [(p[2], p[1] if k == 0 else p[0]) for p in pts]
            uv = [(u / z, v / z) for u, v in uv]
            if m[0] == 'F': uv = [(0, 0)] * len(pts)
            if m[0] in 'KCGLY': uv = s.fit(uv, 'net' if m == NET else 'rope' if m == ROPE else 'sail' if m == SAIL else 'white')
        s.U.append(uv)
    def fit(s, uv, region): return [s.at(region, u - math.floor(min(q[0] for q in uv)), v - math.floor(min(q[1] for q in uv))) for u, v in uv]
    @staticmethod
    def at(region, u, v): x, y, w, h = KIT[region]; return ((x + 1.5 + (w - 3) * min(1, max(0, u))) / 1024, 1 - (y + h - 1.5 - (h - 3) * min(1, max(0, v))) / 1024)   # u, v from the bottom left of the region
    def pic(s, a, b, c, d, m, region, back=False): s.face([a, b, c, d], m, [s.at(region, *q) for q in ((0, 0), (1, 0), (1, 1), (0, 1))])
    def grid(s, G, m, uv=None, close=False):   # rows of points
        for i in range(len(G) - 1):
            R, Q = G[i], G[i + 1]; n = len(R)
            for j in range(n if close else n - 1):
                k = (j + 1) % n; p = [R[j], R[k], Q[k], Q[j]]; q = []; [q.append(x) for x in p if x not in q]
                if len(q) > 2: s.face(q, m(i, j) if callable(m) else m, None if uv is None else [uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)][:len(q)])
    def box(s, x0, x1, f0, f1, h0, h1, m, b=0., turn=0., tilt=0., top=None, at=None):   # b: how much is taken off the edges; tilt: leans about x; top: another material on top
        c = at or ((x0 + x1) / 2, (f0 + f1) / 2, (h0 + h1) / 2); C, D, E, G = math.cos(turn), math.sin(turn), math.cos(tilt), math.sin(tilt)
        def P(p): x, f, h = (p[i] - c[i] for i in range(3)); f, h = f * E - h * G, f * G + h * E; return (c[0] + x * C - f * D, c[1] + x * D + f * C, c[2] + h)
        lo, hi = (x0, f0, h0), (x1, f1, h1)
        if not b:
            for k in range(3):
                for e in (0, 1):
                    i, j = (k + 1) % 3, (k + 2) % 3; q = []
                    for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)): p = [0, 0, 0]; p[k] = (lo, hi)[e][k]; p[i] = (lo, hi)[u][i]; p[j] = (lo, hi)[v][j]; q.append(P(p))
                    s.face(q if e else q[::-1], top if top and k == 2 and e else m)
            return
        w = lambda k, a, e: (lo[k] + b * e if a == 0 else hi[k] - b * e)   # a: which end; e: drawn in
        def v(k, a): return {t: P([w(i, a[i], i != t) for i in range(3)]) for t in range(3)}   # a corner's three points, each on one face
        K = {a: v(0, a) for a in ((i, j, l) for i in (0, 1) for j in (0, 1) for l in (0, 1))}
        for k in range(3):
            i, j = (k + 1) % 3, (k + 2) % 3
            for e in (0, 1):
                q = []
                for u, w_ in ((0, 0), (1, 0), (1, 1), (0, 1)): a = [0, 0, 0]; a[k], a[i], a[j] = e, u, w_; q.append(K[tuple(a)][k])
                s.face(q if e else q[::-1], top if top and k == 2 and e else m)
            for u in (0, 1):
                for w_ in (0, 1):   # the edge along k
                    a = [0, 0, 0]; a[i], a[j] = u, w_; c0, c1 = list(a), list(a); c0[k], c1[k] = 0, 1; A, B = K[tuple(c0)], K[tuple(c1)]; q = [A[i], B[i], B[j], A[j]]; s.face(q if u != w_ else q[::-1], m)
        for a, t in K.items(): q = [t[0], t[1], t[2]]; s.face(q if sum(a) % 2 else q[::-1], m)
    def tube(s, pts, r, m, seg=6, caps=True, r1=None, close=False):
        P = [np.array(p, float) for p in pts]; n = len(P); rings = []; up = None
        for i, p in enumerate(P):
            t = (P[(i + 1) % n] - P[i - 1]) if close else P[min(n - 1, i + 1)] - P[max(0, i - 1)]; t /= np.linalg.norm(t) + 1e-9
            if up is None: up = np.array([0, 0, 1.]) if abs(t[2]) < .9 else np.array([1., 0, 0])
            a = np.cross(t, up); a /= np.linalg.norm(a) + 1e-9; up = np.cross(a, t); q = r if r1 is None else r + (r1 - r) * i / (n - 1); rings.append([tuple(p + q * (math.cos(2 * math.pi * k / seg) * a + math.sin(2 * math.pi * k / seg) * up)) for k in range(seg)])
        if close: rings.append(rings[0])
        L = [0.]; [L.append(L[-1] + float(np.linalg.norm(np.array(rings[i + 1][0]) - rings[i][0]))) for i in range(len(rings) - 1)]
        uv = (lambda i, j: s.at('rope', j / seg, L[i] / (L[-1] + 1e-6))) if m == ROPE else (lambda i, j: s.at('ring', (i * 4 / (len(rings) - 1)) % 1.0001, .5)) if m == RING else None
        s.grid([q[::-1] for q in rings], m, uv, True)
        if caps and not close: s.face(rings[0], m); s.face(rings[-1][::-1], m)
    def cyl(s, p, q, r, m, seg=10, r1=None): s.tube([p, q], r, m, seg, True, r1)
    def turned(s, c, prof, m, seg=16, axis='h', region=None):   # prof: (radius, along)
        def P(r, a, k): u, v = r * math.cos(k), r * math.sin(k); return (c[0] + u, c[1] + v, c[2] + a) if axis == 'h' else (c[0] + a, c[1] + u, c[2] + v) if axis == 'x' else (c[0] + v, c[1] + a, c[2] + u)
        G = [[P(r, a, 2 * math.pi * k / seg) for k in range(seg)] for r, a in prof]; s.grid(G, m, (lambda i, j: s.at(region, j / seg * 2 % 1.0001 if region == 'net' else j / seg, i / (len(prof) - 1))) if region else None, True)
    def rail(s, path, high, gap, m=GALV, r=.022, bars=2, seg=5):   # along a path of deck points
        for b in range(bars): h = high * (b + 1) / bars; s.tube([(x, f, z + h) for x, f, z in path], r, m, seg)
        for a, b in zip(path, path[1:]):
            L = math.dist(a, b); n = max(1, round(L / gap))
            for i in range(n + (b == path[-1])): t = i / n; p = [a[k] + (b[k] - a[k]) * t for k in range(3)]; s.tube([p, (p[0], p[1], p[2] + high)], r, m, seg, False)
    def windows(s, a, b, up, n, gap=.12, lift=.03, frame=BLACK):   # n panes along a..b (outdoors to the right of that way seen from above), up: the vector of their height
        a, b, up = (np.array(v, float) for v in (a, b, up)); d = (b - a) / n; w = d / np.linalg.norm(d); out = np.cross(w, up); out /= np.linalg.norm(out)
        if frame: q = [a - w * gap * .3 - up * .06, b + w * gap * .3 - up * .06, b + w * gap * .3 + up * 1.06, a - w * gap * .3 + up * 1.06]; s.face([tuple(p + out * lift * .5) for p in q], frame)
        for i in range(n):
            p, q = a + d * i + w * gap / 2 + out * lift, a + d * (i + 1) - w * gap / 2 + out * lift; k = random.randrange(8); x, y, W, H = KIT['pane']; x += k * 64; s.face([tuple(p), tuple(q), tuple(q + up), tuple(p + up)], PANE, [((x + u * 60 + 2) / 1024, 1 - (y + (1 - v) * 120 + 4) / 1024) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])
    def done(s, angle=38):
        me = bpy.data.meshes.new(s.name); key = {}; idx = []; V = []
        for v in s.V: k = tuple(round(c * 2000) for c in v); idx.append(key.setdefault(k, len(V))); (len(V) == key[k]) and V.append((v[0], -v[1], v[2]))
        F = []; keep = []
        for i, f in enumerate(s.F):
            g = [idx[j] for j in f][::-1]
            if len(set(g)) == len(g): F.append(g); keep.append(i)
        me.from_pydata(V, [], F); names = sorted(set(s.M)); [me.materials.append(MATS[n]) for n in names]; me.polygons.foreach_set('material_index', [names.index(s.M[i]) for i in keep]); L = me.uv_layers.new(name='UVMap'); L.data.foreach_set('uv', [c for i in keep for uv in s.U[i][::-1] for c in uv])
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); o = bpy.data.objects.new(s.name, me); sc.collection.objects.link(o); print(s.name, sum(len(f) - 2 for f in F), 'triangles', [round(float(v), 2) for v in np.ptp(np.array(V), 0)]); return o

class Lines:   # a hull from its lines, t from 0 at the stern to 1 at the bow
    def __init__(s, L, half, keel, sheer, full, flare, rake, stern=0., wl=(.1, .26)): s.__dict__.update(locals())
    def rows(s, t): k, h = s.keel(t), s.sheer(t); a, b = s.wl; return [k, k + (a - k) * .12, k + (a - k) * .3, k + (a - k) * .55, k + (a - k) * .8, a, b, *[b + (h - b) * q for q in (.2, .42, .64, .84, 1)]]
    def x(s, t, h): u = min(1, max(0, (h - s.keel(t)) / (s.sheer(t) - s.keel(t)))); p, g = s.full(t), s.flare(t); return s.half(t) * ((1 - g) * (1 - (1 - u) ** p) ** (1 / p) + g * u ** 1.7)
    def f(s, t, h): u = min(1, max(0, (h - s.keel(t)) / (s.sheer(t) - s.keel(t)))); return -s.L / 2 + s.L * t - s.rake * (1 - u) ** 1.4 * smooth(.62, 1, t) - s.stern * (1 - u) * smooth(.12, 0, t)
    def P(s, t, h, side=1, inn=0.): return (side * max(0, s.x(t, h) - inn), s.f(t, h), h)
    def t_at(s, f): return (f + s.L / 2) / s.L
    def build(s, o, deck, n=34, wall=.07, top=None, inside=WHITE, boards=PLANK, m=O, under=RED, boot=BOOT, ts=None):
        T = ts or [1 - (1 - i / (n - 1)) ** 1.25 for i in range(n)]; row = lambda i, j: under if j < 5 else boot if j == 5 else m; uv = lambda sd, G: (lambda i, j: (G[i][min(j, len(G[i]) - 1)][1] / 6, G[i][min(j, len(G[i]) - 1)][2] / 6))
        for sd in (1, -1):
            G = [[s.P(t, h, sd) for h in s.rows(t)] for t in T]
            for i in range(len(T) - 1):
                for j in range(11):
                    q = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]]; r = []; [r.append(p) for p in q if p not in r]
                    if len(r) > 2: mm = row(i, j); o.face(r if sd < 0 else r[::-1], mm, [(p[1] / 6, p[2] / 6) for p in (r if sd < 0 else r[::-1])] if mm[0] in 'OP' else None)
            H = [[s.P(t, s.sheer(t), sd), s.P(t, s.sheer(t) + .03, sd, wall * .2), s.P(t, s.sheer(t) + .03, sd, wall), s.P(t, deck(t), sd, wall)] for t in T]
            for i in range(len(T) - 1):
                for j in range(3): q = [H[i][j], H[i + 1][j], H[i + 1][j + 1], H[i][j + 1]]; r = []; [r.append(p) for p in q if p not in r]; len(r) > 2 and o.face(r if sd < 0 else r[::-1], (top or m) if j < 2 else inside)
        for i in range(len(T) - 1):   # the deck
            a, b = T[i], T[i + 1]
            for sd in (1, -1): A, B, C, D = s.P(a, deck(a), sd, wall), s.P(b, deck(b), sd, wall), (0, s.f(b, deck(b)), deck(b) + .05), (0, s.f(a, deck(a)), deck(a) + .05); r = []; [r.append(p) for p in ([A, B, C, D] if sd < 0 else [D, C, B, A]) if p not in r]; len(r) > 2 and o.face(r, boards)
        h = s.rows(0); R = [s.P(0, z, 1) for z in h]; Q = [s.P(0, z, -1) for z in h]   # the stern
        for j in range(11): q = [Q[j], R[j], R[j + 1], Q[j + 1]]; r = []; [r.append(p) for p in q if p not in r]; len(r) > 2 and o.face(r[::-1], row(0, j))
        z = s.sheer(0); d = deck(0); a, b = s.P(0, d, 1, wall), s.P(0, d, -1, wall); c, e = s.P(0, z, 1), s.P(0, z, -1); k = wall; o.face([(a[0], a[1] + k, d), (b[0], b[1] + k, d), (e[0] + k, e[1] + k, z + .03), (c[0] - k, c[1] + k, z + .03)], inside); o.face([(c[0], c[1], z), (e[0], e[1], z), (e[0] + k, e[1] + k, z + .03), (c[0] - k, c[1] + k, z + .03)][::-1], top or m)
    def strake(s, o, drop, r, m, t0=0., t1=1., n=26, seg=6):   # a rubbing strake so far under the rail
        for sd in (1, -1): o.tube([s.P(t, s.sheer(t) - drop, sd, -r * .3) for t in [t0 + (t1 - t0) * i / (n - 1) for i in range(n)]], r, m, seg)

def lifebuoy(o, c, r=.36, flat='x'): k = [i / 16 * 2 * math.pi for i in range(16)]; o.tube([(c[0], c[1] + r * math.cos(a), c[2] + r * math.sin(a)) if flat == 'x' else (c[0] + r * math.cos(a), c[1], c[2] + r * math.sin(a)) for a in k], .075, RING, 6, close=True)
def tyre(o, c, r=.34): k = [i / 12 * 2 * math.pi for i in range(12)]; o.tube([(c[0], c[1] + r * math.cos(a), c[2] + r * math.sin(a)) for a in k], .1, BLACK, 6, close=True)
def bollard(o, x, f, h, s=1.): [o.cyl((x, f + d * s, h), (x, f + d * s, h + .34 * s), .06 * s, GREY, 7) for d in (-.16, .16)]; o.cyl((x, f - .3 * s, h + .24 * s), (x, f + .3 * s, h + .24 * s), .035 * s, GREY, 6)
def flood(o, x, f, h, way=1): o.box(x - .13, x + .13, f - .06, f + .06, h - .09, h + .09, BLACK); o.face([(x - .11 * way, f + .062 * way, h - .07), (x - .11 * way, f + .062 * way, h + .07), (x + .11 * way, f + .062 * way, h + .07), (x + .11 * way, f + .062 * way, h - .07)], LAMP)
def heap(o, x, f, h, a, b, c, m=NET, seed=1, n=13):   # what lies in a heap
    r = random.Random(seed); w = [(r.uniform(1, 3), r.uniform(0, 6)) for _ in range(5)]; H = lambda u, v: max(0, 1 - (u * u + v * v)) ** .6 * (1 + .18 * sum(math.sin(k * 2.2 * u + p) * math.cos(k * 1.9 * v + p * 1.7) for k, p in w) / 1.6); G = [[(x + a * (u := i / (n - 1) * 2 - 1) * math.sqrt(1 - .5 * (v := j / (n - 1) * 2 - 1) ** 2), f + b * v * math.sqrt(1 - .5 * u * u), h + c * H(u * math.sqrt(1 - .5 * v * v), v * math.sqrt(1 - .5 * u * u))) for i in range(n)] for j in range(n)]
    o.grid(G, m, lambda i, j: o.at('net' if m == NET else 'rope', j / (n - 1), i / (n - 1)))

# ---------------------------------------------------------------- the trawler: 18 m of steel that has worked for its living
def trawler():
    o = Boat('trawler'); half = lambda t: 2.9 * (.86 + .14 * smooth(0, .3, t)) * (1 - max(0, (t - .5) / .5) ** 2.3) ** .72 if t < 1 else 0.; sheer = lambda t: 1.72 + .22 * max(0, (.4 - t) / .4) ** 2 + 2.05 * max(0, (t - .4) / .6) ** 1.9
    H = Lines(18, half, lambda t: -2.05 + .55 * smooth(.25, 0, t) + 1.0 * smooth(.86, 1, t), sheer, lambda t: 2.9 - 1.75 * smooth(.45, .97, t), lambda t: .42 * smooth(.6, .97, t), 2.3, .55); FD = .70; deck = lambda t: .92 + .1 * max(0, .4 - t) if t < FD else sheer(t) - .16
    ts = [i / 30 for i in range(22)]; ts = [t for t in ts if t < FD - .012] + [FD - .001, FD + .001] + [FD + (1 - FD) * (1 - (1 - i / 13) ** 1.3) for i in range(1, 14)]; H.build(o, deck, ts=ts, wall=.09, boards=DECK, top=WHITE); H.strake(o, .5, .085, BLACK, 0, .985); H.strake(o, 1.02, .05, BLACK, 0, .72)
    f = H.f(FD, 1.5); w = H.x(FD, 1) - .05; o.face([(-w, f - .02, .9), (w, f - .02, .9), (H.x(FD, 2.2) - .02, f - .02, deck(FD + .01)), (-H.x(FD, 2.2) + .02, f - .02, deck(FD + .01))], WHITE); o.box(-.36, .36, f - .1, f - .02, .98, 2.05, GREY, .02)
    # deckhouse and wheelhouse
    a, b, W = -.6, f - .75, 2.0; o.box(-W, W, a, b, .92, 3.15, WHITE, .06); o.box(-W - .12, W + .12, a - .5, b + .15, 3.12, 3.24, GREY, .03)
    for sd in (1, -1):
        for x in (.5, 1.75, 2.9): c = (sd * (W + .035), a + x * .95 + .35, 2.35); o.turned(c, [(.2, 0), (.235, .02 * sd), (.2, .035 * sd)], GALV, 12, 'x'); o.turned(c, [(.0, .012 * sd), (.19, .012 * sd)], mat('F port', (.02, .025, .03), .06), 12, 'x')
        o.box(sd * (W + .02) - .03, sd * (W + .02) + .03, a + .1, a + .12, .95, 2.8, GREY)
    o.box(-.95, -.2, a - .05, a, .98, 2.85, GREY, .02); o.box(.35, 1.5, a - .035, a, 1.75, 2.5, BLACK); a2, b2, X, h0, h1 = .55, b - .15, 1.72, 3.24, 5.35
    o.box(-X, X, a2, b2, h0, 4.25, WHITE, .05); lean = .32   # the front windows lean outward at the top
    o.grid([[(-X, a2, 4.2), (X, a2, 4.2), (X, b2, 4.2), (-X, b2, 4.2), (-X, a2, 4.2)], [(-X, a2, h1), (X, a2, h1), (X, b2 + lean, h1), (-X, b2 + lean, h1), (-X, a2, h1)]][::-1], WHITE)
    n = np.array((0, lean, h1 - 4.2)); n = n / np.linalg.norm(n) * .82; q = n * .28; o.windows((X - .1, b2 + q[1] - .03, 4.2 + q[2]), (-X + .1, b2 + q[1] - .03, 4.2 + q[2]), n, 5, .13)
    for sd in (1, -1): p, q = (sd * X, a2 + .15, 4.44), (sd * X, b2 - .05, 4.44); o.windows(*((p, q) if sd > 0 else (q, p)), (0, 0, .78), 4, .13)
    o.windows((-X + .2, a2, 4.44), (X - .2, a2, 4.44), (0, 0, .78), 3, .2); o.box(-X - .22, X + .22, a2 - .3, b2 + lean + .42, h1, h1 + .13, WHITE, .04, top=GREY)
    for sd in (1, -1): x = sd * (X + .012); q = [(x, a2 + .25, 3.42), (x, a2 + 1.75, 3.42), (x, a2 + 1.75, 3.98), (x, a2 + .25, 3.98)]; o.pic(*(q if sd > 0 else [q[1], q[0], q[3], q[2]]), mat('C name', (.03, .04, .06), .5), 'sk47')
    r = h1 + .13; o.rail([(-1.75, a2 - .15, r), (1.75, a2 - .15, r)], .55, .9, r=.018, seg=4); [o.rail([(sd * 1.8, a2 - .15, r), (sd * 1.8, b2 + .2, r)], .55, 1, r=.018, seg=4) for sd in (1, -1)]
    o.turned((1.05, 1.3, r + .32), [(0, -.55), (.24, -.55), (.29, -.45), (.29, .45), (.24, .55), (0, .55)], GEL, 12, 'f'); o.box(.8, 1.3, .95, 1.05, r, r + .2, GALV); o.box(.8, 1.3, 1.55, 1.65, r, r + .2, GALV)   # liferaft
    m0, m1 = (0, 1.55, r), (0, 1.35, r + 4.1); o.tube([m0, m1], .1, YEL, 8, r1=.055); [o.tube([(sd * .85, .75, r), (0, 1.42, r + 2.6)], .045, YEL, 6) for sd in (1, -1)]; o.box(-.95, .95, 1.3, 1.42, r + 2.95, r + 3.03, YEL); o.box(-.16, .16, 1.45, 1.75, r + 1.9, r + 1.98, YEL); o.box(-.75, .75, 1.52, 1.66, r + 2.05, r + 2.17, GEL, .03); o.cyl((0, 1.6, r + 1.95), (0, 1.6, r + 2.06), .08, BLACK, 8)   # radar
    o.turned((-.95, 2.1, r + .2), [(0, .62), (.2, .56), (.29, .36), (.29, .1), (.2, 0), (.05, -.2)], GEL, 12); [o.cyl((x, 1.36, r + 3.0), (x, 1.34, r + 3.0 + h), .012, BLACK, 4) for x, h in ((-.9, 2.3), (.9, 1.7), (.45, 1.1), (-.42, .8))]; [flood(o, x, 1.5, r + 2.8, 1) for x in (-.6, .6)]; [flood(o, x, 1.2, r + 2.75, -1) for x in (-.7, .7)]; [o.cyl((0, 1.5, r + h), (0, 1.5, r + h + .14), .06, LAMP, 6) for h in (3.35, 3.65)]
    o.turned((-1.15, -.05, 3.2), [(.3, 0), (.3, 1.45), (.24, 1.5), (.2, 1.5), (.2, 1.3)], O, 12); o.turned((-1.15, -.05, 3.2), [(.31, 1.02), (.31, 1.24)], BLACK, 12); o.tube([(-1.15, -.05, 4.5), (-1.15, -.05, 4.95), (-1.15, -.3, 5.1)], .09, BLACK, 7)
    lifebuoy(o, (W + .1, 1.5, 1.9)); lifebuoy(o, (-W - .1, 1.5, 1.9)); o.box(.55, 1.55, -.95, -.25, 3.24, 3.7, ORANGE, .03)
    # foredeck: windlass, anchor, rail along the bow
    fd = sheer(.78) - .1; o.box(-.75, .75, 5.0, 5.35, fd - .05, fd + .12, GREY); [o.turned((x, 5.17, fd + .42), [(0, -.2), (.3, -.2), (.3, -.15), (.15, -.14), (.15, .14), (.3, .15), (.3, .2), (0, .2)], GREY, 12, 'x') for x in (-.45, .45)]; o.box(-.14, .14, 4.95, 5.4, fd + .1, fd + .75, O, .03); o.cyl((-.8, 5.17, fd + .42), (.8, 5.17, fd + .42), .05, STEEL, 7); heap(o, .1, 6.2, sheer(.84) - .13, .4, .5, .2, ROPE, 3, 8)
    [bollard(o, sd * .95, 5.9, sheer(.83) - .14) for sd in (1, -1)]; [o.rail([H.P(t, sheer(t) + .02, sd, .06) for t in (.72, .79, .86, .92, .965, .995)], .8, 1.0) for sd in (1, -1)]; o.cyl((.35, 8.05, 3.1), (.95, 7.35, 2.2), .05, GREY, 6); o.box(.62, 1.05, 7.2, 7.3, 1.7, 2.3, GREY, .02, .5)
    # working deck: winch, hatch, fish boxes, the gantry at the stern with its net drum and the trawl doors
    d = .95; o.box(-1.5, 1.5, -2.05, -1.25, d, d + .22, GREY)
    for x in (-.95, .95): o.turned((x, -1.65, d + .62), [(0, -.42), (.46, -.42), (.46, -.37), (.2, -.36), (.2, .36), (.46, .37), (.46, .42), (0, .42)], GREY, 14, 'x'); o.turned((x, -1.65, d + .62), [(.21, -.35), (.36, -.33), (.37, .33), (.21, .35)], ROPE, 14, 'x', 'rope')
    o.cyl((-1.6, -1.65, d + .62), (1.6, -1.65, d + .62), .06, STEEL, 7); [o.box(x - .07, x + .07, -2.0, -1.3, d + .1, d + 1.0, O, .02) for x in (-1.5, 0, 1.5)]; o.box(-.7, .7, -4.15, -2.9, d, d + .38, WHITE, .05, top=GREY)
    for i in range(12): k, l = i % 4, i // 4; o.box(-2.25, -1.5, -4.4 + k * .52, -3.94 + k * .52, d + l * .29, d + .26 + l * .29, (BLUEBOX, YEL, LED)[(i * 5 + l) % 3], .02) if not (l == 2 and k in (0, 3)) else None
    heap(o, 1.45, -3.6, d, .85, 1.35, .75, NET, 5); heap(o, -.3, -5.35, d, 1.1, .75, .38, NET, 8)
    g = -7.35; [o.box(sd * 2.2 - .13, sd * 2.2 + .13, g - .15, g + .15, d, 5.0, YEL, .03) for sd in (1, -1)]; o.box(-2.5, 2.5, g - .16, g + .16, 4.85, 5.15, YEL, .03); [o.tube([(sd * 2.2, g + .1, 4.7), (sd * 2.2, g + 2.2, d + .1)], .07, YEL, 7) for sd in (1, -1)]; o.box(-2.2, 2.2, g - .06, g + .06, 3.35, 3.5, YEL)
    [o.tube([(sd * 1.55, g, 4.85), (sd * 1.55, g, 4.45)], .03, STEEL, 5) for sd in (1, -1)]; [o.turned((sd * 1.55, g, 4.3), [(0, -.07), (.2, -.07), (.15, 0), (.2, .07), (0, .07)], GREY, 10, 'x') for sd in (1, -1)]; [flood(o, x, g + .22, 5.0, 1) for x in (-1.2, 1.2)]
    o.turned((0, g + 1.15, d + .85), [(0, -1.45), (.75, -1.45), (.75, -1.38), (.25, -1.37), (.25, 1.37), (.75, 1.38), (.75, 1.45), (0, 1.45)], GREY, 16, 'x'); o.turned((0, g + 1.15, d + .85), [(.26, -1.35), (.55, -1.2), (.62, -.5), (.58, .2), (.63, .8), (.52, 1.25), (.26, 1.35)], NET, 16, 'x', 'net'); [o.box(x - .06, x + .06, g + .75, g + 1.55, d, d + 1.0, GREY) for x in (-1.6, 1.6)]
    for sd in (1, -1):   # trawl doors hang outside the gantry
        o.box(sd * 2.62 - .05, sd * 2.62 + .05, g - .75, g + .85, 1.95, 3.15, mat('P rust', (.26, .13, .07), .85, .2), .04, tilt=.12); [o.box(sd * 2.7 - .04, sd * 2.7 + .04, g - .7, g + .8, h, h + .08, GREY, tilt=.12, at=(sd * 2.62, g + .05, 2.55)) for h in (2.2, 2.55, 2.9)]; o.tube([(sd * 2.5, g, 4.85), (sd * 2.62, g + .05, 3.1)], .02, WIRE, 4)
    o.tube([(0, 1.36, r + 3.4), (0, g, 5.15)], .013, WIRE, 4); [o.tube([(0, 1.36, r + 3.2), (sd * 2.2, g, 5.1)], .013, WIRE, 4) for sd in (1, -1)]; o.tube([(0, 1.36, r + 3.6), (0, 8.7, 3.8)], .013, WIRE, 4); [o.tube([(sd * .95, -1.65, d + .95), (sd * 1.55, g, 4.3)], .014, WIRE, 4) for sd in (1, -1)]
    [tyre(o, H.P(t, 1.0, sd, -.1)) for sd in (1, -1) for t in (.2, .42, .62)]; [bollard(o, sd * 2.45, x, d) for sd in (1, -1) for x in (-6.0,)]; o.turned((0, -8.3, -1.35), [(0, -.05), (.12, -.05), (.12, .25), (0, .3)], STEEL, 8, 'f'); o.box(-.05, .05, -9.2, -8.5, -1.95, -.1, RED, .02)
    return o.done()

# ---------------------------------------------------------------- the yacht: 12 m, white, with her sails down (a cover on the boom) or up
def yacht(sail):
    o = Boat('yacht_sail' if sail else 'yacht'); half = lambda t: 1.92 * (.74 + .26 * smooth(0, .42, t)) * (1 - max(0, (t - .42) / .58) ** 1.9) ** .86 if t < 1 else 0.; sheer = lambda t: 1.12 + .3 * t * t; H = Lines(12.2, half, lambda t: -.62 * (1 - abs(t * 2 - .98) ** 2.6) ** .8 + .05 if 0 < t < .98 else .05, sheer, lambda t: 1.75 - .5 * smooth(.5, 1, t), lambda t: .1 * smooth(.6, 1, t), .75, -.5, (.07, .16)); deck = lambda t: sheer(t) - .04
    cock = [(-4.9, -1.75, .72)]; H.build(o, deck, n=30, wall=.1, top=GEL, inside=GEL, boards=TEAK, m=GLOSS, under=mat('F under', (.02, .03, .07), .7), boot=mat('F stripe', (.02, .04, .13), .4)); H.strake(o, .07, .022, OAK, 0, .99)
    # keel and rudder show through clear water
    o.grid([[(.0, 1.1 - k * .5, -.5 - k * 1.35), (.13, .4 - k * .35, -.5 - k * 1.35), (.0, -.75 - k * .1, -.5 - k * 1.35), (-.13, .4 - k * .35, -.5 - k * 1.35)] for k in (0, 1)], MATS and 'F under', None, True); o.turned((0, .1, -1.95), [(0, -1), (.15, -.7), (.2, 0), (.12, .7), (0, 1.05)], 'F under', 10, 'f'); o.box(-.035, .035, -5.5, -5.05, -1.35, -.1, 'F under', .02)
    # coachroof: a low house with rounded ends and a strip of dark glass
    top = lambda f: 1.62 + .05 * (1 - abs(f - .5) / 3); hw = lambda f: 1.12 * (1 - max(0, (f - .2) / 3.2) ** 2.4) ** .7 if f < 3.4 else 0.; fs = [-1.7, -1.2, -.5, .3, 1.0, 1.7, 2.3, 2.8, 3.15, 3.38]; dk = lambda f: deck(H.t_at(f)) + .04
    G = [[(w * (hw(f) + .06), f + .06 * e, dk(f)) if k == 0 else (w * hw(f), f, dk(f) + (top(f) - dk(f)) * .8 * smooth(3.5, 2.3, f) + .02) if k == 1 else (w * hw(f) * .88, f, dk(f) + (top(f) - dk(f)) * smooth(3.55, 2.2, f) + .03) for w, k in ((-1, 0), (-1, 1), (-1, 2), (0, 2), (1, 2), (1, 1), (1, 0))] for f in fs for e in (0,)]; o.grid(G, GEL); o.face([G[0][k] for k in range(7)][::-1], GEL)
    for sd in (1, -1):
        for f0, f1 in ((-1.35, .05), (.2, 1.25), (1.4, 2.1)):
            q = [(sd * (hw(f) + .025 + .06 * (1 - (h - .1) / .8)), f, dk(f) + (top(f) - dk(f)) * h) for f, h in ((f0, .28), (f1, .32), (f1, .66), (f0, .72))]; o.face(q if sd > 0 else q[::-1], mat('F smoke', (.012, .014, .016), .05))
        o.tube([(sd * .85, -1.3, 1.72), (sd * .9, .2, 1.76), (sd * .75, 1.8, 1.7)], .022, OAK, 5)
    for f in (1.55, 2.75): o.box(-.27, .27, f - .27, f + .27, top(f) - .02, top(f) + .07, 'F smoke', .03)
    # cockpit: well, seats, wheel, sprayhood
    o.box(-1.3, 1.3, -5.2, -1.72, 1.1, 1.38, GEL, .05); o.box(-1.02, 1.02, -5.0, -1.8, 1.2, 1.392, TEAK); o.box(-.42, .42, -4.95, -1.85, 1.2, 1.4, mat('F shade', (.05, .045, .04), .8)); o.cyl((0, -4.2, 1.0), (0, -4.2, 1.95), .06, GEL, 8); k = [i / 18 * 2 * math.pi for i in range(18)]; o.tube([(.5 * math.cos(a), -4.32, 1.95 + .5 * math.sin(a)) for a in k], .018, ALLOY, 5, close=True); [o.tube([(0, -4.32, 1.95), (.5 * math.cos(a), -4.32, 1.95 + .5 * math.sin(a))], .008, ALLOY, 3, False) for a in k[::3]]
    hood = [[(1.15 * math.cos(b) * s1, f, 1.42 + .95 * math.sin(b) * s2) for b in [math.pi * i / 10 for i in range(11)]] for f, s1, s2 in ((-1.95, 1, 1), (-1.5, 1, .98), (-1.05, .98, .75), (-.72, .95, .3))]; o.grid(hood, NAVY)
    # rails
    pts = lambda sd, T: [H.P(t, sheer(t) + .02, sd, .07) for t in T]; [o.tube([(x, f, h + k) for x, f, h in pts(sd, (.1, .2, .32, .45, .58, .7, .8, .88))], .007, WIRE, 3, False) for sd in (1, -1) for k in (.32, .62)]; [o.tube([p, (p[0], p[1], p[2] + .64)], .013, ALLOY, 4) for sd in (1, -1) for p in pts(sd, (.2, .32, .45, .58, .7, .8))]
    for k in (.33, .65): o.tube([(x, f, h + k) for x, f, h in pts(1, (.88, .94, .985)) + pts(-1, (.985, .94, .88))], .015, ALLOY, 5); [o.tube([(x, f, h + k) for x, f, h in [(sd * .6, -5.95, sheer(0))] + pts(sd, (.015, .06, .1))], .015, ALLOY, 5) for sd in (1, -1)]
    [o.tube([p, (p[0], p[1], p[2] + .65)], .015, ALLOY, 4) for sd in (1, -1) for p in pts(sd, (.88, .955, .06, .1))]; lifebuoy(o, (1.0, -5.98, 1.55), .28, 'f')
    # mast, boom, standing rigging
    M, hd = 1.0, 16.4; o.tube([(0, M, 1.55), (0, M, hd)], .085, ALLOY, 8, r1=.06); o.tube([(0, M - .1, 2.55), (0, -3.6 if not sail else -3.55, 2.62)] if not sail else [(0, M - .1, 2.55), (-.95, -3.45, 2.62)], .065, ALLOY, 7); [o.tube([(-.72, M - .12, h), (0, M, h), (.72, M - .12, h)], .025, ALLOY, 5) for h in (6.4, 10.9)]
    bow, stern = (0, 5.95, sheer(1) + .02), (0, -6.0, sheer(0)); [o.tube(p, .008, WIRE, 3, False) for p in ([bow, (0, M, hd - .1)], [stern, (0, M, hd)])]
    for sd in (1, -1): c = H.P(H.t_at(M - .1), deck(.58), sd, .12); o.tube([c, (sd * .72, M - .12, 6.4), (sd * .72, M - .12, 10.9), (0, M, hd - .3)], .008, WIRE, 3, False); o.tube([c, (0, M, 6.3)], .008, WIRE, 3, False)
    o.cyl((0, M, hd), (0, M, hd + .5), .008, BLACK, 4); o.cyl((0, M, hd), (0, M, hd + .09), .04, LAMP, 6); o.turned((.0, M + .12, 7.6), [(0, -.12), (.2, -.12), (.2, .12), (0, .12)], GEL, 10)
    if not sail:   # the cover on the boom, the foresail rolled round its stay
        o.tube([(0, M - .15, 2.95), (0, .3, 2.88), (0, -1.6, 2.78), (0, -3.45, 2.72)], .2, NAVY, 8, r1=.11); a, b = np.array(bow), np.array((0, M, hd - .1)); o.tube([a + (b - a) * k for k in (.04, .3, .6, .93)], .075, NAVY, 6, r1=.03); return o.done()
    def cloth(P0, P1, Q0, Q1, belly, side, n=9, k=8):   # luff P0..P1, leech Q0..Q1, bellied out to one side
        P0, P1, Q0, Q1 = (np.array(p, float) for p in (P0, P1, Q0, Q1)); G = []
        for i in range(n):
            v = i / (n - 1); a, b = P0 + (P1 - P0) * v, Q0 + (Q1 - Q0) * v; w = np.linalg.norm(b - a); G.append([tuple(a + (b - a) * u + np.array([side, .12, 0]) * belly * w * (2.6 * u * (1 - u) ** 1.35) * (.55 + .9 * v * (1 - v) * 2) + np.array([side * .22 * v * v * u * w * .35, 0, 0])) for u in [j / (k - 1) for j in range(k)]])
        o.grid(G, SAIL, lambda i, j: o.at('sail', j / (k - 1), i / (n - 1)))
    cloth((0, M - .1, 2.75), (0, M - .1, hd - .35), (-.93, -3.4, 2.78), (-.18, M - .55, hd - .35), .13, -1); cloth(np.array(bow) + (0, -.05, .55), (0, M + .22, hd - 1.2), (-1.5, .1, 1.75), (-.1, M + .12, hd - 1.2), .16, -1)
    return o.done()

# ---------------------------------------------------------------- small boats
def launch():
    o = Boat('launch'); half = lambda t: 1.12 * (.88 + .12 * smooth(0, .35, t)) * (1 - max(0, (t - .45) / .55) ** 2.2) ** .75 if t < 1 else 0.; sheer = lambda t: .68 + .42 * max(0, (t - .3) / .7) ** 1.8; H = Lines(6.4, half, lambda t: -.42 + .3 * smooth(.75, 1, t), sheer, lambda t: 1.9 - .8 * smooth(.4, 1, t), lambda t: .35 * smooth(.6, 1, t), .85, .12, (.05, .13))
    deck = lambda t: .18 if t < .62 else sheer(t) - .05; ts = [i / 24 for i in range(15)] + [.619, .621] + [.62 + .38 * (1 - (1 - i / 9) ** 1.3) for i in range(1, 10)]; H.build(o, deck, ts=ts, wall=.07, boards=mat('F sole', (.42, .43, .41), .8), m=GLOSS, top=GEL, inside=GEL); H.strake(o, .06, .035, BLACK, 0, .99)
    f = H.f(.62, .5); o.face([(-H.x(.62, .15) + .05, f - .01, .15), (H.x(.62, .15) - .05, f - .01, .15), (H.x(.62, .8) - .05, f - .01, sheer(.62) - .04), (-H.x(.62, .8) + .05, f - .01, sheer(.62) - .04)], GEL)
    # a small wheelhouse open behind
    a, b, X, h = -.35, 1.05, .82, 2.02; o.box(-X, X, b - .06, b, .18, 1.25, GEL, .02); [o.box(sd * X - .03, sd * X + .03, a, b, .18, 1.2, GEL, .01) for sd in (1, -1)]; o.box(-X - .1, X + .1, a - .25, b + .25, h, h + .06, GEL, .02); [o.box(sd * X - .03, sd * X + .03, f0, f0 + .06, 1.2, h, GEL) for sd in (1, -1) for f0 in (a, b - .06)]
    q = .06; o.windows((X - .05, b - .02, 1.27), (-X + .05, b - .02, 1.27), (0, .02, .72), 2, .06, .02); [o.windows(*(((sd * X, a + .08, 1.24), (sd * X, b - .08, 1.24)) if sd > 0 else ((sd * X, b - .08, 1.24), (sd * X, a + .08, 1.24))), (0, 0, .72), 1, .04, .02) for sd in (1, -1)]
    o.box(-.7, .7, .55, 1.0, .9, 1.22, GEL, .03); k = [i / 12 * 2 * math.pi for i in range(12)]; o.tube([(.3 + .17 * math.cos(t), .5, 1.1 + .17 * math.sin(t)) for t in k], .014, BLACK, 4, close=True); o.box(.05, .55, -.3, .1, .18, .72, NAVY, .04); o.box(-.75, .75, -2.55, -2.15, .18, .6, GEL, .03, top=NAVY)
    o.box(-.21, .21, -3.72, -3.2, .72, 1.18, mat('F engine', (.03, .032, .035), .3), .07); o.box(-.09, .09, -3.6, -3.35, -.55, .75, 'F engine', .03); o.turned((0, -3.5, -.52), [(0, -.3), (.07, -.24), (.08, .1), (0, .28)], 'F engine', 8, 'f'); o.box(-.18, .18, -3.32, -3.12, .45, .8, GALV)
    o.rail([H.P(t, sheer(t), sd, .05) for sd, T in ((1, (.66, .78, .9, .985)), (-1, (.985, .9, .78, .66))) for t in T], .34, .9, ALLOY, .014, 1, 5); heap(o, .1, 1.9, sheer(.8) - .06, .3, .3, .1, ROPE, 2, 7); [o.box(x - .19, x + .19, -1.9, -1.35, .19, .47, c, .02) for x, c in ((-.5, BLUEBOX), (-.08, ORANGE))]; o.turned((.55, -1.6, .2), [(0, .3), (.2, .28), (.2, 0)], ORANGE, 10); o.cyl((-.5, .3, h + .05), (-.52, .3, h + 1.5), .01, BLACK, 4); o.cyl((.0, .35, h + .05), (.0, .35, h + .4), .015, ALLOY, 5); o.cyl((0, .35, h + .4), (0, .35, h + .47), .035, LAMP, 6)
    [o.turned((sd * (H.x(t, .5) + .11), H.f(t, .5), .12), [(0, 0), (.09, .06), (.1, .4), (.03, .5), (0, .52)], GEL, 8) for sd in (1, -1) for t in (.25, .5)]; return o.done()
def dinghy():
    o = Boat('dinghy'); half = lambda t: .74 * (.72 + .28 * smooth(0, .4, t)) * (1 - max(0, (t - .5) / .5) ** 2.1) ** .7 if t < 1 else 0.; sheer = lambda t: .42 + .12 * (2 * t - .9) ** 2 * (1.6 if t > .45 else .5); H = Lines(3.5, half, lambda t: -.16 + .06 * smooth(.3, 0, t) + .08 * smooth(.8, 1, t), sheer, lambda t: 1.9 - .6 * smooth(.4, 1, t), lambda t: .15 * smooth(.6, 1, t), .4, .12, (.02, .05)); H.build(o, lambda t: -.02 + .04 * smooth(.7, 1, t), n=20, wall=.035, boards=OAK, top=OAK, inside=OAK, under=O, boot=O)
    [o.tube([H.P(t, sheer(t) - z, sd, -.002) for t in [i / 15 for i in range(16)]], .009, O, 3, False) for sd in (1, -1) for z in (.09, .19, .29)]; H.strake(o, .02, .022, OAK, 0, .99, 18, 5)
    for f0, h in ((-1.45, .3), (-.25, .3), (.85, .33)): t = H.t_at(f0 + .1); w = H.x(t, h) - .02; o.box(-w, w, f0, f0 + .26, h, h + .03, OAK)
    [o.tube([(sd * .3, -1.45, .36), (sd * .4, -.2, .36), (sd * .3, .75, .39)], .021, OAK, 6) for sd in (1, -1)]; [o.box(sd * .29 - .07, sd * .29 + .07, .6, 1.12, .375, .39, OAK) for sd in (1, -1)]; heap(o, 0, .55, .0, .2, .2, .08, ROPE, 4, 7); return o.done()

# ---------------------------------------------------------------- the container ship: hull and frames as downloaded (LavaWave, CC BY 4.0), 200 m at this scale
def ship():
    was = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=SHIP); src = [q for q in bpy.data.objects if q not in was]; q = [q for q in src if q.type == 'MESH'][0]; me = q.data; me.calc_loop_triangles(); M = np.array(q.matrix_world); V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; T = np.array([t.vertices[:] for t in me.loop_triangles]); Lp = np.array([t.loops[:] for t in me.loop_triangles]); uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); c = uv.reshape(-1, 2)[Lp].mean(1) % 1
    im = [i for i in bpy.data.images if i.size[0] and i.name not in ('paint.png', 'planks.png', 'kit.png')][0]; W, H = im.size; px = np.array(im.pixels[:]).reshape(H, W, 4); col = px[(c[:, 1] * H).astype(int).clip(0, H - 1), (c[:, 0] * W).astype(int).clip(0, W - 1), :3]
    K, WL, CUT = .8, -8.7, .5; V = np.c_[V[:, 0], -V[:, 1], V[:, 2] - WL] * K; o = Boat('freighter'); red = col[:, 0] > col[:, 1] * 2; dark = (col.max(1) < .25) & ~red
    HULL, FRAME, FLOOR, SUP = mat('O'), mat('P frame', (.17, .18, .18), .6), mat('P floor', (.20, .075, .05), .85), WHITE; S['O'] = S['P'] = 12
    for i, t in enumerate(T):
        P = V[t]; z = P[:, 2]
        if z.max() < -1.6: continue
        n = np.cross(P[1] - P[0], P[2] - P[0]); a = np.linalg.norm(n)
        if a < 1e-6: continue
        n /= a; z0 = z.mean()
        if z.min() < CUT:   # the red of the bottom ends in a straight line
            for up in (0, 1):
                q = []
                for A, B in zip(P, np.roll(P, -1, 0)):
                    ina, inb = (A[2] >= CUT) == up, (B[2] >= CUT) == up; ina and q.append(tuple(A)); ina != inb and q.append(tuple(A + (B - A) * (CUT - A[2]) / (B[2] - A[2])))
                len(q) > 2 and o.face(q, HULL if up else RED)
            continue
        o.face([tuple(p) for p in P], HULL if dark[i] else SUP if not red[i] else FLOOR if n[2] > .9 else HULL if abs(n[2]) < .6 and a > 40 and z0 < 7 else FRAME)
    y0 = lambda y: -y * K; top = lambda z: (z - WL) * K; [bpy.data.objects.remove(q) for q in src]
    # windows: rows across the front and back of the house, and the bridge from wing to wing
    for z in (1.6, 4.0, 6.4, 8.8, 11.2, 13.3):
        for x in np.arange(-9.9, 10, 2.2): x *= K; h = top(z); o.windows((x + .5, y0(-31.5), h), (x - .5, y0(-31.5), h), (0, 0, .85), 1, .04, .06, None); 
        for x in np.arange(-13.2, 13.3, 2.4): x *= K; h = top(z); o.windows((x - .5, y0(-26.6), h), (x + .5, y0(-26.6), h), (0, 0, .85), 1, .04, .06, None)
    # cargo: stacks between the frames, each box its own colour
    HUES = [(.30, .06, .04), (.05, .12, .26), (.10, .22, .30), (.36, .15, .04), (.09, .18, .10), (.48, .47, .44), (.16, .04, .05), (.42, .31, .10), (.07, .09, .12), (.28, .30, .31)]; CM = [mat(f'K box{i}', h, .6) for i, h in enumerate(HUES)]; r = random.Random(7)
    bays = [(-95.5, -87.5), (-86.6, -78.1), (-77.1, -69.2), (-68.2, -60.3), (-59.3, -50.8), (-49.8, -41.9), (-40.9, -33.0), (-26, -17.6), (-16.6, -8.7), (-7.7, .2), (1.2, 9.7), (10.7, 18.6), (19.6, 27.5), (28.5, 37), (37.9, 45.9), (46.9, 54.8), (55.8, 64.2), (64.7, 73.2), (74.2, 82.1), (87, 95), (96, 103.9), (104.9, 113.3), (113.8, 122.3)]
    base, w, h, l = top(.35), 2.44, 2.6, 6.06; lod = []
    for bi, (a, b) in enumerate(bays):
        c = y0((a + b) / 2); n = 11 if a > -90 else 9; most = [1, 2, 2, 2, 3, 3, 3][bi] if bi < 7 else r.choice([3, 4, 4, 5]); high = [max(0, most - r.choice([0, 0, 0, 1, 1, 2])) for _ in range(n)]; lod.append((c, n, high)); f0, f1 = c - l / 2, c + l / 2
        for k in range(n):
            x0 = (k - n / 2) * 2.52 + .04; x1 = x0 + w
            for j in range(high[k]):
                m = CM[int(r.random() ** 1.3 * 10)]; z0, z1 = base + j * h, base + (j + 1) * h - .02; d = r.random() < .5
                o.pic((x1, f1, z0), (x0, f1, z0), (x0, f1, z1), (x1, f1, z1), m, 'door' if d else 'end'); o.pic((x0, f0, z0), (x1, f0, z0), (x1, f0, z1), (x0, f0, z1), m, 'end' if d else 'door')
                if j == high[k] - 1: o.pic((x0, f0, z1), (x1, f0, z1), (x1, f1, z1), (x0, f1, z1), m, 'roof')
                if k == n - 1 or high[k + 1] <= j: o.pic((x1, f0, z0), (x1, f1, z0), (x1, f1, z1), (x1, f0, z1), m, 'side')
                if k == 0 or high[k - 1] <= j: o.pic((x0, f1, z0), (x0, f0, z0), (x0, f0, z1), (x0, f1, z1), m, 'side2')
    r = o.done(30); S['O'] = S['P'] = 6; return r

# --- What marks a race gate: a tethered balloon and the winch raft it is moored to, and a cone of cloth on a float for a low, narrow gate.
CLOTH = mat('K cloth', (.92, .93, .95), .62); GLOW = mat('K cloth orange', (.84, .17, .02), .6)
def aerostat():   # its middle (0, 0, 0) is where the cable takes hold; nose forward
    o = Boat('aerostat'); L, R, N, up = 36., 6.5, 14, 17.5; q = lambda t: R * ((1 - ((.37 - t) / .37) ** 2) ** .56 if t < .37 else 1 - .93 * ((t - .37) / .63) ** 1.9)
    T = [0, .004, .015, .035, .06, .1, .15, .2, .25, .3, .3701, .44, .46, .52, .58, .64, .68, .72, .76, .82, .88, .93, .97, 1]; seg = N * 4; f = lambda t: L * (.47 - t)
    def P(t, a, more=0.): r = q(t) * (1 - .045 * (1 - abs(math.sin(a * N / 2))) ** 2 * smooth(0, .12, t)) + more; return (r * math.sin(a), f(t), up + r * math.cos(a))
    band = lambda i: GLOW if T[i] < .06 or .3 <= T[i] < .44 or .68 <= T[i] < .82 else CLOTH; cloth = lambda i, j: o.at('sail', .06 + .88 * (i % 4) / 4, .05 + .9 * (j % 8) / 8)
    for i in range(len(T) - 1):
        for j in range(seg):
            a, b = 2 * math.pi * j / seg, 2 * math.pi * (j + 1) / seg; p = [P(T[i], a), P(T[i + 1], a), P(T[i + 1], b), P(T[i], b)]; u = [(i % 4, j % 8), (i % 4 + 1, j % 8), (i % 4 + 1, j % 8 + 1), (i % 4, j % 8 + 1)]
            if i == 0: p, u = p[1:], u[1:]
            o.face(p, band(i), [cloth(*k) if max(k) < 9 else cloth(3.9, 7.9) for k in [(min(x, 3.99), min(y, 7.99)) for x, y in u]])
    o.face([P(1, 2 * math.pi * j / seg) for j in range(seg)], GLOW, [o.at('sail', .5, .5)] * seg)
    for a in (0, math.radians(118), math.radians(-118)):   # three fins, each a row of air tubes side by side
        c, d = math.sin(a), math.cos(a); G = []
        for k, v in enumerate((0, .2, .42, .64, .82, .93, 1)):
            f0, f1 = f(.7) - 5.2 * v ** 1.15, f(.985) - 1.2 * v; mid, half = (f0 + f1) / 2, (f0 - f1) / 2 * (1 if v < .82 else math.sqrt(max(.02, 1 - ((v - .82) / .185) ** 2))); far = 1.2 + 7.6 * v; row = []
            for e in range(33):
                w = math.cos(math.pi * e / 16); side = 1 if e <= 16 else -1; thick = (.62 - .3 * v) * math.sqrt(max(0, 1 - w ** 8)) * (.78 + .22 * abs(math.sin(w * math.pi * 2.5))) * (1 if v < .93 else .45); row.append((c * far + d * side * thick, mid + half * w, up + d * far - c * side * thick))
            G.append(row)
        for i in range(6):
            for j in range(32): o.face([G[i][j], G[i][j + 1], G[i + 1][j + 1], G[i + 1][j]], GLOW if i < 4 else CLOTH, [o.at('sail', .08 + .8 * (j % 8 + y) / 9, .08 + .8 * (i % 4 + x) / 5) for x, y in ((0, 0), (0, 1), (1, 1), (1, 0))])
        o.face(G[-1], CLOTH, [o.at('sail', .5, .5)] * 33)
    for k in range(10): a = 2 * math.pi * k / 10; o.tube([P(t, a, .05) for t in (.001, .015, .035, .06, .1)], .07, GREY, 5)   # battens that keep the nose from being blown in
    o.turned((0, f(0) - .25, up), [(0.01, .55), (.4, .5), (.55, .2), (.5, 0)], STEEL, 12, 'f')
    for sd in (1, -1):   # the harness: patches on the belly, lines down to the cable
        for t in (.14, .26, .38, .5, .62): a = sd * math.radians(122); p = P(t, a, .03); o.tube([P(t - .012, a, .02), p, P(t + .012, a, .02)], .16, GREY, 5); o.tube([p, (0, 0, 0)], .035, BLACK, 4, False)
    o.tube([P(.02, math.pi, .05), (0, 0, 0)], .035, BLACK, 4, False); o.turned((0, f(.5), up - R - .5), [(.55, -.5), (.5, .1), (.62, .9)], CLOTH, 12)
    o.box(-.45, .45, -.7, .7, -1.1, -.35, GREY, .06); o.cyl((0, 0, -.4), (0, 0, .15), .06, STEEL, 6); o.face([(.46, .3, -.95), (.46, .3, -.55), (.46, -.3, -.55), (.46, -.3, -.95)][::-1], LAMP); o.face([(-.46, .3, -.95), (-.46, .3, -.55), (-.46, -.3, -.55), (-.46, -.3, -.95)], LAMP); o.box(-.12, .12, -.12, .12, -1.4, -1.1, LAMP)
    return o.done(30)
def winch():   # floats on the sea, or stands on its runners on land; the cable leaves it at (0, 0, 2.3)
    o = Boat('winch'); [o.tube([(x, -4.4, 0), (x, -4.1, 0), (x, 4.1, 0), (x, 4.4, 0)], .58, ORANGE, 12) for x in (-1.75, 1.75)]; [o.cyl((x, f, 0), (x, f + e, 0), .6, BLACK, 12) for x in (-1.75, 1.75) for f, e in ((-4.45, .12), (4.33, .12), (-1.5, .1), (1.4, .1))]
    o.box(-2.3, 2.3, -4.3, 4.3, .56, .72, O, .02, top=DECK); [o.box(x - .08, x + .08, -.75, .75, .72, 1.9, GREY, .02) for x in (-1, 1)]; o.turned((-.95, 0, 1.35), [(.86, 0), (.86, .06), (.62, .07)], STEEL, 18, 'x'); o.turned((-.88, 0, 1.35), [(.62, 0), (.64, .4), (.64, 1.3), (.62, 1.76)], ROPE, 18, 'x', 'rope'); o.turned((.88, 0, 1.35), [(.62, 0), (.86, .01), (.86, .07)], STEEL, 18, 'x')
    for a, b in (((-.9, -1.2), (0, 0)), ((.9, -1.2), (0, 0)), ((-.9, 1.2), (0, 0)), ((.9, 1.2), (0, 0))): o.tube([(*a, .72), (*b, 2.25)], .06, GREY, 6)
    o.turned((-.06, 0, 2.3), [(.02, 0), (.2, 0), (.16, .06), (.2, .12), (.02, .12)], STEEL, 12, 'x'); o.box(-1.3, 1.3, 2.0, 3.7, .72, 1.95, CREAM, .05); o.box(-1.1, 1.1, 3.7, 3.73, .95, 1.7, BLACK); o.cyl((.8, 2.4, 1.95), (.8, 2.4, 2.5), .07, BLACK, 8); o.box(-.8, .2, 2.3, 3.3, 1.95, 2.02, BLACK)
    o.rail([(-2.2, -4.2, .72), (2.2, -4.2, .72), (2.2, 4.2, .72), (-2.2, 4.2, .72), (-2.2, -4.2, .72)], 1.05, 1.5); o.cyl((-1.9, -3.8, .72), (-1.9, -3.8, 4.2), .05, GALV, 6); o.box(-2.02, -1.78, -3.92, -3.68, 4.2, 4.45, LAMP); lifebuoy(o, (2.24, -2.2, 1.25)); [bollard(o, x, f, .72, .8) for x in (-1.9, 1.9) for f in (-3.4, 3.4) if (x, f) != (-1.9, -3.4)]
    return o.done(35)
def pylon():
    o = Boat('pylon'); H, n, seg = 24., 9, 24; r = lambda h: 2.7 + (.5 - 2.7) * (h - .7) / (H - .7)
    for i in range(n):
        a, b = .7 + (H - .7) * i / n, .7 + (H - .7) * (i + 1) / n; m = GLOW if i % 2 == 0 else CLOTH; G = [[((r(h) + s * .11) * math.sin(k * 2 * math.pi / seg), (r(h) + s * .11) * math.cos(k * 2 * math.pi / seg), h) for k in range(seg)][::-1] for h, s in ((a, 0), (a + (b - a) * .22, .75), (a + (b - a) * .5, 1), (a + (b - a) * .78, .75), (b, 0))]
        o.grid(G, m, lambda i, j: o.at('sail', .06 + .88 * (j % 12) / 12, .06 + .88 * i / 4), True)
    o.turned((0, 0, H), [(.5, 0), (.42, .18), (.01, .25)], GLOW, 12); o.cyl((0, 0, H + .2), (0, 0, H + .6), .13, LAMP, 8)
    k = [i / 28 * 2 * math.pi for i in range(28)]; o.tube([(3.5 * math.cos(a), 3.5 * math.sin(a), .12) for a in k], .85, ORANGE, 12, close=True); o.turned((0, 0, .5), [(3.4, 0), (2.6, .25), (.1, .25)], DECK, 24); o.box(2.2, 3.5, -.6, .6, .8, 1.6, GREY, .05); o.cyl((2.3, 0, 1.2), (1.6, 0, 1.4), .22, BLACK, 8)
    for i in range(8): a = i / 8 * 2 * math.pi + .2; o.tube([(3.5 * math.cos(a), 3.5 * math.sin(a), .98), (2.55 * math.cos(a), 2.55 * math.sin(a), 2.6)], .03, BLACK, 4, False)
    return o.done(35)


trawler(); yacht(False); yacht(True); launch(); dinghy(); aerostat(); winch(); pylon(); ship()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True, export_image_format='AUTO')
