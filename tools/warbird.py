# The two propeller fighters, cut out of downloaded models and unwrapped anew.   python3 warbird.py <swift|marlin> <folder written by birdump.mjs>
# Writes /tmp/bake/<name>_parts.npz (the painted skin, its glass, and what is coloured by vertex: hub, blades, legs, engine ...), all in the flight model's own axes: metres, nose -z, the propeller's axis at y 0, the wing where the physics has it.
# Ailerons, elevators and rudder are cut free along their hinges: every point of the skin carries the number of the part it moves with (M: 1 right aileron, 2 left aileron, 3 elevator, 4 rudder), the hinges are in `hinge`.
# Next: warpaint.py (paints it), then warbird.mjs (packs it), then lod.mjs.   Needs numpy, scipy, opencv, numba, xatlas.
import sys, os, json, subprocess, numpy as np, cv2, xatlas, scipy.sparse as sp, scipy.sparse.csgraph as cg
name, src = sys.argv[1:3]
def load(d):
    out = {}
    for l in json.load(open(d + '/list.json')):
        r = lambda e, t, w: np.fromfile(f"{d}/{l['id']}.{e}", t).reshape(-1, w); out[l['id']] = dict(l, P=r('P', np.float32, 3).astype(float), N=r('N', np.float32, 3).astype(float), U=r('U', np.float32, 2).astype(float), T=r('I', np.uint32, 3).astype(int))
    return out
def join(L):
    n = 0; o = dict(P=[], N=[], U=[], T=[])
    for m in L: [o[k].append(m[k]) for k in 'PNU']; o['T'].append(m['T'] + n); n += len(m['P'])
    return {k: np.vstack(v) for k, v in o.items()}
def part(m, keep): T = m['T'][keep]; u, i = np.unique(T, return_inverse=True); return dict({k: m[k][u] for k in m if k not in ('T',) and isinstance(m[k], np.ndarray) and len(m[k]) == len(m['P'])}, T=i.reshape(-1, 3))
def loose(m):   # a number for each loose part, per triangle
    s = np.ptp(m['P'], 0).max(); _, W = np.unique(np.round(m['P'] / s * 1e5).astype(np.int64), axis=0, return_inverse=True); t = W.ravel()[m['T']]; n = t.max() + 1
    return cg.connected_components(sp.coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (n, n)), False)[1][t[:, 0]]
def move(m, f, R=np.eye(3)): return dict(m, P=f(m['P']), N=m['N'] @ R.T)
def cut(m, f):   # every triangle crossed by f = 0 (f is linear over it) becomes three, none of them crossed
    P, N, U, T = m['P'], m['N'], m['U'], m['T']; v = f(P); v = np.where(np.abs(v) < 1e-5, 1e-5, v); s = v[T] > 0; k = s.sum(1); hit = (k == 1) | (k == 2)
    if not hit.any(): return m
    t = T[hit]; lone = np.where(k[hit] == 1, s[hit].argmax(1), (~s[hit]).argmax(1)); a, b, c = (t[np.arange(len(t)), (lone + i) % 3] for i in range(3)); new = {}; n = len(P); X = []
    def at(i, j):
        key = (min(i, j), max(i, j))
        if key not in new: new[key] = n + len(X); i, j = key; w = v[i] / (v[i] - v[j]); X.append(np.r_[P[i] + (P[j] - P[i]) * w, N[i] + (N[j] - N[i]) * w, U[i] + (U[j] - U[i]) * w])
        return new[key]
    q = [r for i, j, l in zip(a, b, c) for e, g in [(at(i, j), at(i, l))] for r in ((i, e, g), (e, j, l), (e, l, g))]; X = np.array(X); nn = X[:, 3:6] / np.linalg.norm(X[:, 3:6], axis=1, keepdims=True)
    return dict(P=np.vstack([P, X[:, :3]]), N=np.vstack([N, nn]), U=np.vstack([U, X[:, 6:]]), T=np.vstack([T[~hit], q]))
mid = lambda m: m['P'][m['T']].mean(1)
def inside(poly, x, y): p = np.array(poly, np.float32).reshape(-1, 1, 2); return np.array([cv2.pointPolygonTest(p, (float(a), float(b)), True) for a, b in zip(x, y)])   # metres to the outline, positive inside
def tint(m, img): h, w = img.shape[:2]; c = m['U'] % 1; return (img[(c[:, 1] * h).astype(int) % h, (c[:, 0] * w).astype(int) % w, 2::-1] / 255.0) ** 2.2
def flatten(m, col):   # colours by triangle: every triangle its own corners
    I = m['T'].ravel(); return dict(P=m['P'][I], N=m['N'][I], T=np.arange(len(I)).reshape(-1, 3), C=np.repeat(col, 3, 0))
def weld(m, tol=1e-5):   # points that share place and normal become one
    q, i, j = np.unique(np.round(np.hstack([m['P'] / tol / 10, m['N'] * 50])).astype(np.int64), axis=0, return_index=True, return_inverse=True); T = j.ravel()[m['T']]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; return dict({k: v[i] for k, v in m.items() if k != 'T'}, T=T)
def thin(m, most, err=0.0004):
    m = weld(m); f = f'/tmp/bake/{name}_thin.bin'; open(f, 'wb').write(np.array([len(m['P']), len(m['T'])], np.int32).tobytes() + m['P'].astype(np.float32).tobytes() + m['N'].astype(np.float32).tobytes() + m['T'].astype(np.uint32).tobytes())
    subprocess.run(['node', os.environ.get('THIN', 'thin.mjs'), f, str(most), str(err)], check=True); m = dict(m, T=np.fromfile(f + '.idx', np.uint32).reshape(-1, 3).astype(int)); return part(m, np.ones(len(m['T']), bool))
# plain shapes for what the models lack: engine, legs, guns, exhausts
import trimesh; tm = trimesh.creation; black, alu, steel, dark, chrome, rubber = [0.035, 0.036, 0.038], [0.42, 0.43, 0.44], [0.3, 0.3, 0.31], [0.012, 0.012, 0.012], [0.6, 0.61, 0.62], [0.02, 0.02, 0.021]
class Kit(list):
    def add(k, o, c, rot=0, at=(0, 0, 0)): o = o.copy(); o.apply_transform(trimesh.transformations.rotation_matrix(rot, [0, 0, 1])); o.apply_translation(at); k.append(dict(P=np.array(o.vertices), T=np.array(o.faces), C=np.tile(np.array(c, float), (len(o.vertices), 1)))); return k
    def rod(k, a, b, r, c, r1=None, n=10):   # a round bar from a to b
        a, b = np.array(a, float), np.array(b, float); d = b - a; l = np.linalg.norm(d); o = turned([(0, 0), (0, r), (l, r if r1 is None else r1), (l, 0)], n); o.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], d / l)); return k.add(o, c, 0, a)
    def box(k, size, at, c, turn=None): o = tm.box(size); turn is not None and o.apply_transform(trimesh.transformations.rotation_matrix(turn[0], turn[1])); return k.add(o, c, 0, at)
    def wheel(k, at, r, w, c=alu):   # a tyre with a tread and a hub, its axle along x
        t = [(-0.5, 0.0), (-0.5, 0.42), (-0.4, 0.5), (-0.44, 0.6), (-0.5, 0.72), (-0.46, 0.87), (-0.33, 0.965)] + [q for i in range(5) for q in ((-0.29 + i * 0.13, 0.995), (-0.2 + i * 0.13, 0.995), (-0.19 + i * 0.13, 0.97), (-0.17 + i * 0.13, 0.97))][:-2] + [(0.33, 0.965), (0.46, 0.87), (0.5, 0.72), (0.44, 0.6), (0.4, 0.5), (0.5, 0.42), (0.5, 0.0)]
        o = turned([(x * w, y * r) for x, y in t], 28); rad = np.hypot(o.vertices[:, 0], o.vertices[:, 1]); o.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [0, 1, 0])); k.add(o, rubber, 0, at); k[-1]['C'][rad < r * 0.55] = c; return k
    def done(k, deg=38): m = join([dict(x, N=np.zeros_like(x['P']), U=np.zeros((len(x['P']), 2))) for x in k]); m['C'] = np.vstack([x['C'] for x in k]); return soft(m, deg)
def up(o): o.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0])); return o   # z to y
def turned(pts, n=28):   # a turned part about the z axis: [(z, radius), ...]
    p = np.array(pts, float); a = np.linspace(0, 2 * np.pi, n, endpoint=False); V = np.stack([np.outer(p[:, 1], np.cos(a)), np.outer(p[:, 1], np.sin(a)), np.repeat(p[:, :1], n, 1)], -1).reshape(-1, 3); T = [q for i in range(len(p) - 1) for j in range(n) for k in [(j + 1) % n] for q in ((i * n + j, i * n + k, (i + 1) * n + j), (i * n + k, (i + 1) * n + k, (i + 1) * n + j))]; T = np.array(T); q = V[T]; return trimesh.Trimesh(V, T[np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-9], process=False)
def soft(m, deg=38):   # normals from the triangles, creased where they meet at more than deg
    P, T = m['P'], m['T']; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); u = fn / (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-20); _, W = np.unique(np.round(P * 2e4).astype(np.int64), axis=0, return_inverse=True); W = W.ravel()[T]; by = [[] for _ in range(W.max() + 1)]; c = np.cos(np.radians(deg)); [by[v].append(t) for t in range(len(T)) for v in W[t]]
    N = np.array([(fn[by[W[t, k]]] * (u[by[W[t, k]]] @ u[t] > c)[:, None]).sum(0) for t in range(len(T)) for k in range(3)]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20; I = T.ravel(); V = np.hstack([P[I], N, m['C'][I]]); q, i, j = np.unique(np.round(V, 4), axis=0, return_index=True, return_inverse=True); return dict(P=V[i, :3], N=V[i, 3:6], C=V[i, 6:], T=j.reshape(-1, 3))
E = {}
if name == 'swift':
    L = {p['node'].split('_')[0]: p for p in load(src).values()}; s = 11.2 / 101.5; AFT = 1.45; f = lambda P: (P - [-0.13, 5.9, 0]) * s * [-1, 1, -1] + [0, 0, AFT]; R = np.diag([-1, 1, -1.0]); g = lambda k: move(L[k], f, R)
    body, glass, tub, prop = g('Plane.004'), g('Glass'), g('Interior'), g('Helix'); body = {k: body[k] for k in 'PNUT'}
    c = loose(prop); big = np.bincount(c).argmax(); hub, blades = part(prop, c == big), part(prop, c != big); at = np.array([0, 0, -4.26 + AFT]); R0 = 1.62
    wires = g('Cables'); b2 = blades['P'] - at; k = R0 / np.hypot(b2[:, 0], b2[:, 1]).max(); blades['P'] = b2 * [k, k, 1] + at
    E['tub'] = dict(tub, C=np.clip(tint(tub, cv2.imread(f'{src}/../Interior_col.png')), 0.012, 1)); wires['C'] = np.full_like(wires['P'], 0.03)
else:
    L = load(src); a = join([L[0], L[1]]); s = 28.365327; th = np.radians(14); R = np.array([[1, 0, 0], [0, np.cos(th), np.sin(th)], [0, -np.sin(th), np.cos(th)]]); AFT = -3.0; a = move(a, lambda P: (P * s - [0, 2.8, -6.0]) @ R.T + [0, 0, AFT], R); c = loose(a); order = np.argsort(-np.bincount(c)); rank = np.argsort(order)[c]
    body = part(a, rank == 0); m = mid(body); r = np.hypot(m[:, 0], m[:, 1]); at = np.array([0, 0, AFT]); R0 = 1.85
    body = part(body, ~((m[:, 2] < AFT + 0.62) & (r < 0.415)))   # the hub and the picture of an engine: a real one stands there
    blades = part(a, np.isin(rank, [1, 5])); q = blades['P'] - at; tilt = np.radians(1.7); q = q @ np.array([[1, 0, 0], [0, np.cos(tilt), -np.sin(tilt)], [0, np.sin(tilt), np.cos(tilt)]]); q[:, 2] -= 0.02; k = R0 / np.hypot(q[:, 0], q[:, 1]).max(); blades['P'] = q * [k, k, 1] + at
    tub = part(a, np.isin(rank, [9, 10, 11])); Z = lambda p: p[:, 2] - AFT
    # the canopy: one smooth shell in the file. Its panes are cut out along straight edges; what is left between them is the frame
    pane = [(3.68, 1.4), (3.68, 0.79), (3.80, 0.65), (3.98, 0.50), (4.16, 0.43), (4.60, 0.42), (4.90, 0.47), (5.02, 0.58), (5.04, 1.4)]; bows = [(4.17, 0.32, 0.05), (4.60, 0.0, 0.035)]; near = lambda p: (Z(p) > 3.5) & (Z(p) < 5.2) & (p[:, 1] > 0.3)
    zone = near(mid(body)); rest, cap = part(body, ~zone), part(body, zone); cap = cut(cap, lambda p: inside(pane, Z(p), p[:, 1]))
    for z0, lean, w in bows:
        for e in (-w / 2, w / 2): cap = cut(cap, lambda p: Z(p) + lean * (p[:, 1] - 0.75) - z0 + e)
    for x0, w in ((0.2, 0.032),):
        for e in (-w / 2, w / 2):
            for sd in (-1, 1): cap = cut(cap, lambda p: p[:, 0] * sd - x0 + e)
    m = mid(cap); clear = inside(pane, Z(m), m[:, 1]) > 0
    for z0, lean, w in bows: clear &= np.abs(Z(m) + lean * (m[:, 1] - 0.75) - z0) > w / 2
    clear &= np.abs(np.abs(m[:, 0]) - 0.2) > 0.016; glass = part(cap, clear); body = join([rest, part(cap, ~clear)])
    # a two-row radial engine behind an open cowling, the reduction gear and the propeller's hub, from plain shapes
    X = Kit(); add = lambda o, c, rot=0, z=0.0: X.add(o, c, rot, (0, 0, AFT + z))
    for row, z in ((0, 0.68), (1, 0.92)):
        for i in range(9):
            a0 = (i + row / 2) / 9 * 2 * np.pi
            for f_ in range(13):
                y0 = 0.27 + f_ * 0.021; d = tm.cylinder(0.082 if f_ % 2 == 0 else 0.066, 0.0085 if f_ % 2 == 0 else 0.0335, sections=14); d = up(d); d.apply_translation([0, y0, 0]); (row == 0 or f_ > 6) and add(d, black if f_ % 2 == 0 else [0.09, 0.09, 0.095], a0, z)
            h = tm.box([0.13, 0.05, 0.15]); h.apply_translation([0, 0.555, 0]); add(h, black, a0, z)
            if row == 0:
                for sx in (-1, 1): t = up(tm.cylinder(0.011, 0.34, sections=8)); t.apply_translation([sx * 0.045, 0.39, -0.1]); add(t, alu, a0, z)
                for sx in (-1, 1): t = tm.icosphere(1, 0.028); t.apply_translation([sx * 0.05, 0.56, -0.085]); add(t, black, a0, z)
    add(turned([(0.36, 0.05), (0.36, 0.1), (0.40, 0.155), (0.47, 0.19), (0.54, 0.2), (0.545, 0.225), (0.565, 0.225), (0.57, 0.205), (0.80, 0.26)]), [0.25, 0.26, 0.28])
    for i in range(18): t = tm.cylinder(0.011, 0.02, sections=6); t.apply_translation([0.213, 0, 0]); add(t, alu, i / 18 * 2 * np.pi, 0.542)
    add(turned([(0.55, 0.32), (0.553, 0.33), (0.56, 0.33), (0.565, 0.32)], 36), steel)   # the ignition ring
    add(turned([(1.16, 0.0), (1.15, 0.6), (0.6, 0.55), (0.44, 0.415)], 36), dark); E['engine'] = X.done(); X.clear()
    add(turned([(-0.36, 0.0), (-0.355, 0.03), (-0.335, 0.052), (-0.2, 0.06), (-0.17, 0.085), (-0.12, 0.105), (0.1, 0.115), (0.13, 0.09), (0.16, 0.05), (0.38, 0.05)], 24), alu)
    q = blades['P'] - at; q = q[np.hypot(q[:, 0], q[:, 1]) > R0 * 0.75]; a = np.arctan2(-q[:, 0], q[:, 1]); ang = [a[0] + np.angle(np.exp(3j * (a - a[0])).mean()) / 3]   # which way the blades point, a third of a turn apart
    for j in range(3): t = up(tm.cylinder(0.062, 0.2, sections=16)); t.apply_translation([0, 0.13, 0]); add(t, alu, ang[0] + j * 2 * np.pi / 3); t = up(tm.cylinder(0.075, 0.03, sections=16)); t.apply_translation([0, 0.2, 0]); add(t, steel, ang[0] + j * 2 * np.pi / 3)
    hub = X.done(); E['tub'] = dict(tub, C=np.tile([0.1, 0.12, 0.075], (len(tub['P']), 1)))
if name == 'marlin': body, blades, E['tub'] = thin(body, 26000), thin(blades, 2700, 0.002), thin(E['tub'], 2200, 0.002)
else:
    r = lambda m: np.hypot(m['P'][:, 0], m['P'][:, 1]); hub['C'] = np.tile([0.62, 0.58, 0.45], (len(hub['P']), 1))
rad = lambda P: np.hypot(P[:, 0], P[:, 1]) - R0 + 0.16; blades = cut(blades, rad); blades = flatten(blades, np.where((rad(mid(blades)) > 0)[:, None], [0.62, 0.42, 0.03], [0.022, 0.022, 0.024]))
# the surfaces that move. (number, where to look, the edges that cut it free: positive on its own side, hinge from and to, direction of its thickness). The hinge edge comes first.
line = lambda x0, z0, x1, z1, sd: lambda p: p[:, 2] - z0 - (p[:, 0] * sd - x0) * (z1 - z0) / (x1 - x0)
FREE = dict(swift=[(1, lambda m: (m[:, 0] > 2.7) & (m[:, 2] > 0.2), [line(2.95, 0.8, 5.2, 0.55, 1), lambda p: p[:, 0] - 2.95, lambda p: 5.2 - p[:, 0]], (2.95, 0.8), (5.2, 0.55), 1), (2, lambda m: (m[:, 0] < -2.7) & (m[:, 2] > 0.2), [line(2.95, 0.8, 5.2, 0.55, -1), lambda p: -p[:, 0] - 2.95, lambda p: 5.2 + p[:, 0]], (-2.95, 0.8), (-5.2, 0.55), 1),
                   (3, lambda m: (np.abs(m[:, 0]) > 0.13) & (m[:, 2] > 5.3) & (np.abs(m[:, 1] - 0.47) < 0.17), [lambda p: p[:, 2] - 5.55, lambda p: np.abs(p[:, 0]) - 0.2], (-2.24, 5.55), (2.24, 5.55), 1), (4, lambda m: (np.abs(m[:, 0]) < 0.12 - 0.05 * (np.abs(m[:, 1] - 0.45) < 0.17)) & (m[:, 2] > 5.5), [lambda p: p[:, 2] - 5.75], (0.0, 5.75), (1.82, 5.75), 0)],
            marlin=[(1, lambda m: (m[:, 0] > 3.0) & (m[:, 2] > 0.2), [line(3.35, 0.83, 5.7, 0.5, 1), lambda p: p[:, 0] - 3.35, lambda p: 5.7 - p[:, 0]], (3.35, 0.83), (5.7, 0.5), 1), (2, lambda m: (m[:, 0] < -3.0) & (m[:, 2] > 0.2), [line(3.35, 0.83, 5.7, 0.5, -1), lambda p: -p[:, 0] - 3.35, lambda p: 5.7 + p[:, 0]], (-3.35, 0.83), (-5.7, 0.5), 1),
                    (3, lambda m: (np.abs(m[:, 0]) > 0.13) & (m[:, 2] > 5.8) & (np.abs(m[:, 1]) < 0.3), [lambda p: p[:, 2] - 6.1, lambda p: np.abs(p[:, 0]) - 0.2], (-2.48, 6.1), (2.48, 6.1), 1), (4, lambda m: (np.abs(m[:, 0]) < 0.25) & (m[:, 2] > 5.3) & (m[:, 1] > 0.05), [lambda p: p[:, 2] - 5.55, lambda p: p[:, 1] - 0.22], (0.22, 5.55), (1.97, 5.55), 0)])[name]
moved, fills, hinge = [], [], []
def edge(m, f, t):   # the points of m on the edge f = 0, those of its upper (or right) face and those of its lower (or left) one
    k = np.abs(f(m['P'])) < 2e-4; q, n = m['P'][k], m['N'][k][:, t]; return q[n > 0.05], q[n < -0.05]
def face(A, B, n, M, flip):   # a strip between two rows of points
    k = len(A); P = np.vstack([A, B]); T = np.array([q for i in range(k - 1) for q in ((i, i + 1, k + i), (i + 1, k + i + 1, k + i))]); T = T[:, ::-1] if flip else T; return dict(P=P, N=np.vstack([n, n]) if n.ndim == 2 and len(n) == k else np.tile(n, (2 * k, 1)), T=T, M=np.full(2 * k, M), Q=np.vstack([A, A]))
lerp = lambda q, k, at: np.stack([np.interp(at, *(lambda o: (q[o, k], q[o, c]))(np.argsort(q[:, k]))) for c in range(3)], 1)
for no, zone, edges, h0, h1, t in FREE:
    k = zone(mid(body)); rest, loc = part(body, ~k), part(body, k)
    for f in edges: loc = cut(loc, f)
    k = np.all([f(mid(loc)) > 0 for f in edges], 0); mv, body = part(loc, k), join([rest, part(loc, ~k)]); s_ = 1 - t; hi_, lo_ = edge(mv, edges[0], t); a0, a1 = sorted((h0[0], h1[0])); at_ = np.linspace(max(hi_[:, s_].min(), lo_[:, s_].min()), min(hi_[:, s_].max(), lo_[:, s_].max()), 14 if no != 3 else 30)
    if no == 3: at_ = np.linspace(0.2, min(-at_[0], at_[-1]), 15); at_ = np.r_[-at_[::-1], at_]
    A, B = lerp(hi_, s_, at_), lerp(lo_, s_, at_); c, r = (A + B) / 2, (A - B) / 2; rows = []   # a round nose along the hinge, so that no gap opens as it moves
    for j in range(7): w = j / 6 * np.pi; rows.append((c + r * np.cos(w) - np.array([0, 0, 1.0]) * np.linalg.norm(r, axis=1, keepdims=True) * np.sin(w), r / np.linalg.norm(r, axis=1, keepdims=True) * np.cos(w) - np.array([0, 0, 1.0]) * np.sin(w)))
    for j in range(6):
        for seg in ([slice(0, None)] if no != 3 else [at_ < 0, at_ > 0]): (p0, n0), (p1, n1) = rows[j], rows[j + 1]; q = face(p0[seg], p1[seg], n0[seg], no, t == 0); q['N'] = np.vstack([n0[seg], n1[seg]]); q['Q'] = np.vstack([A[seg], A[seg]]); fills.append(q)
    for f, sd in zip(edges[1:], (-1, 1)):   # both faces of the slots at its ends
        for sg in ((1, -1) if no == 3 else (1,)):
            for piece, who, n in ((mv, no, sd), (body, 0, -sd)):
                u_, l_ = edge(piece, f, t); ok = lambda q: (q[:, 0] * sg > 0 if no == 3 else q[:, 0] * (1 if no != 2 else -1) > -9) & (edges[0](q) > -2e-4) & zone(q) if len(q) else np.zeros(0, bool); u_, l_ = u_[ok(u_)], l_[ok(l_)]
                if len(u_) < 2 or len(l_) < 2: continue
                z_ = np.linspace(max(u_[:, 2].min(), l_[:, 2].min()), min(u_[:, 2].max(), l_[:, 2].max()), 12); d = np.zeros(3); d[s_] = n * (sg if no == 3 else -1 if no == 2 else 1); U_, L_ = lerp(u_, 2, z_), lerp(l_, 2, z_); q = face(U_, L_, d, who, False); fn = np.cross(q['P'][q['T'][:, 1]] - q['P'][q['T'][:, 0]], q['P'][q['T'][:, 2]] - q['P'][q['T'][:, 0]]).sum(0)
                if fn @ d < 0: q['T'] = q['T'][:, ::-1]
                fills.append(q)
    moved.append(dict(mv, M=np.full(len(mv['P']), no))); i0, i1 = c[0 if h0[0] < h1[0] else -1], c[-1 if h0[0] < h1[0] else 0]; hinge.append(np.r_[i0, (i1 - i0) / np.linalg.norm(i1 - i0)]); print(no, len(mv['T']), 'triangles, hinge', hinge[-1].round(3).tolist(), 'half thickness', np.linalg.norm(r, axis=1).round(3)[[0, -1]].tolist())
M_ = np.r_[np.zeros(len(body['P']), int), np.concatenate([m['M'] for m in moved])]; body = join([body, *moved]); body['M'] = M_
# legs, guns, exhausts
def flip(m): return dict(m, P=m['P'] * [-1, 1, 1], N=m['N'] * [-1, 1, 1], T=m['T'][:, ::-1])
X, G, W = Kit(), Kit(), Kit(); grey, olive = [0.2, 0.22, 0.22], [0.16, 0.2, 0.1]
if name == 'swift':   # each leg about its own hinge, as it stands: x right, y up, z aft
    skin_under = [0.36, 0.41, 0.42]; HINGE = np.array([1.42, -0.5, -0.62]); foot = np.array([1.3, -1.75, -0.75]); r, w = 0.33, 0.19; ax = foot + [0, r, 0] - HINGE; top = np.array([0, 0.05, 0])
    X.rod(top, ax * 0.52 + [0.03, 0, 0], 0.052, grey, n=14).rod(ax * 0.5 + [0.03, 0, 0], ax + [0.075, 0.0, 0], 0.036, chrome, n=12).rod(ax + [0.11, 0, 0], ax + [-0.09, 0, 0], 0.03, steel).rod(top + [-0.1, 0, 0.0], top + [0.1, 0, 0.0], 0.05, grey).wheel(ax, r, w, [0.16, 0.24, 0.13])
    X.rod(ax * 0.5 + [0.03, 0, -0.05], ax * 0.72 + [0.03, 0, -0.14], 0.013, grey).rod(ax * 0.72 + [0.03, 0, -0.14], ax * 0.93 + [0.07, 0, -0.04], 0.013, grey).rod(ax * 0.52 + [0.06, 0, 0.045], ax * 0.97 + [0.1, 0, 0.04], 0.007, black).rod(top + [-0.02, -0.12, 0.03], [-0.3, 0.12, 0.05], 0.022, grey)
    for y0, y1, z0, z1 in ((-0.02, -0.62, -0.15, 0.15), (-0.62, -0.88, -0.11, 0.13)): X.box([0.012, y0 - y1, z1 - z0], [0.105 - 0.03 * (y0 < -0.5), (y0 + y1) / 2, (z0 + z1) / 2 - 0.05], skin_under)
    TAILH = np.array([0, -0.16, 4.72]); tf = np.array([0, -0.5, 4.9]); tr = 0.13; ta = tf + [0, tr, 0] - TAILH; G.rod([0, 0.06, 0], ta * 0.5, 0.032, grey).rod(ta * 0.5 + [-0.06, 0, 0], ta * 0.5 + [0.06, 0, 0], 0.02, grey).rod(ta * 0.5 + [0.055, 0, 0], ta + [0.055, 0, 0], 0.016, grey).rod(ta * 0.5 + [-0.055, 0, 0], ta + [-0.055, 0, 0], 0.016, grey).wheel(ta, tr, 0.075, grey)
    for sd in (-1, 1):
        for x, y, z in ((2.1, -0.335, -0.62), (2.6, -0.28, -0.62)): W.rod([x * sd, y, z], [x * sd, y, z - 0.42], 0.017, black, n=10).rod([x * sd, y, z], [x * sd, y, z - 0.2], 0.03, steel, 0.024)
        for y, x in ((-0.01, 0.738), (0.07, 0.738), (0.15, 0.726), (0.23, 0.7), (0.31, 0.655)): W.rod([sd * (x - 0.02), y, -1.24], [sd * (x + 0.012), y, -0.96], 0.031, [0.09, 0.065, 0.05], 0.03, 12).rod([sd * (x + 0.008), y, -1.0], [sd * (x + 0.0125), y, -0.956], 0.023, dark, n=12)   # from behind the plate that shields them
    W.rod([-4.7, 0.0, -0.3], [-4.7, -0.02, -1.0], 0.014, steel, 0.009); WELL = [(1.05, -0.57), (1.05, -0.94), (1.62, -0.9), (1.62, -0.57)], [(0.12, -0.22), (0.12, -0.98), (0.75, -1.0), (1.05, -0.94), (1.05, -0.4), (0.75, -0.2)]
else:
    skin_under = [0.46, 0.49, 0.5]; HINGE = np.array([1.9, -0.86, -0.72]); foot = np.array([1.9, -2.05, -0.8]); r, w = 0.39, 0.23; ax = foot + [0, r, 0] - HINGE; top = np.array([0, 0.05, 0]); out = np.array([0.17, 0, 0])
    X.rod(top + out * 0.5, ax * 0.55 + out, 0.066, grey, n=14).rod(ax * 0.5 + out, ax + out, 0.047, chrome, n=12).rod(ax + out * 1.25, ax - out * 0.6, 0.036, steel).rod(top + [-0.14, 0, 0], top + [0.2, 0, 0], 0.06, grey).wheel(ax, r, w, alu)
    X.rod(ax * 0.5 + out + [0, 0, -0.06], ax * 0.75 + out + [0, 0, -0.17], 0.016, grey).rod(ax * 0.75 + out + [0, 0, -0.17], ax * 0.96 + out + [0, 0, -0.05], 0.016, grey).rod(ax * 0.5 + out + [0.05, 0, 0.05], ax + out + [0.04, 0, 0.04], 0.008, black).rod(top + [0.05, -0.2, 0.05], [0.05, 0.05, 0.55], 0.028, grey)
    X.box([0.44, 0.6, 0.014], [0.03, -0.3, -0.16], skin_under, (-0.08, [1, 0, 0])).box([0.012, 0.34, 0.6], [0.33, 0.0, 0.25], skin_under).box([0.012, 0.34, 0.6], [-0.3, 0.0, 0.25], skin_under)
    TAILH = np.array([0, -0.36, 5.1]); tf = np.array([0, -0.7, 5.4]); tr = 0.15; ta = tf + [0, tr, 0] - TAILH; G.rod([0, 0.08, 0], ta * 0.6, 0.036, grey).rod(ta * 0.6 + [-0.07, 0, 0], ta * 0.6 + [0.07, 0, 0], 0.024, grey).rod(ta * 0.6 + [0.065, 0, 0], ta + [0.065, 0, 0], 0.02, grey).rod(ta * 0.6 + [-0.065, 0, 0], ta + [-0.065, 0, 0], 0.02, grey).wheel(ta, tr, 0.09, alu).rod([0, 0.02, 0.35], [0, -0.17, 1.15], 0.024, black)
    for sd in (-1, 1):
        for x, y in ((2.35, -0.72), (2.62, -0.665)): W.rod([x * sd, y, -0.8], [x * sd, y, -1.42], 0.02, black, n=10).rod([x * sd, y, -0.8], [x * sd, y, -1.16], 0.036, steel, 0.028)
        for i in range(3): a = np.radians(118 + i * 12); q = np.array([np.sin(a) * sd, np.cos(a), 0]); W.rod(q * 0.6 + [0, 0, -1.72], q * 0.735 + [0, 0, -1.34], 0.047, [0.09, 0.065, 0.05], 0.045, 12).rod(q * 0.72 + [0, 0, -1.38], q * 0.738 + [0, 0, -1.336], 0.036, dark, n=12)
    W.rod([-4.9, -0.3, -0.5], [-4.9, -0.32, -1.25], 0.015, steel, 0.01).rod([0, 0.9, 2.25], [0, 1.42, 2.3], 0.022, [0.03, 0.045, 0.06], 0.012).rod([0, 1.41, 2.3], [0, 1.96, 5.2], 0.0035, black, n=4); WELL = [(1.62, -0.98), (2.2, -0.96), (2.2, 0.32), (1.62, 0.32)],
E['leg'] = X.done(); E['tail'] = G.done(); E['trim'] = W.done()
if name == 'swift': n0 = len(E['trim']['P']); E['trim'] = dict(P=np.vstack([E['trim']['P'], wires['P']]), N=np.vstack([E['trim']['N'], wires['N']]), C=np.vstack([E['trim']['C'], wires['C']]), T=np.vstack([E['trim']['T'], wires['T'] + n0]))
low = part(body, (mid(body)[:, 1] < 0.2) & (np.cross(body['P'][body['T'][:, 1]] - body['P'][body['T'][:, 0]], body['P'][body['T'][:, 2]] - body['P'][body['T'][:, 0]])[:, 1] < 0) & (mid(body)[:, 2] < 1.2)); wells = []   # the open wheel wells: the belly inside their outline, a finger's breadth below the skin, dark. Shown while the legs are down
for poly in WELL:
    for sd in (1, -1):
        q = part(low, mid(low)[:, 0] * sd > 0)
        for (xa, za), (xb, zb) in zip(poly, poly[1:] + poly[:1]): q = cut(q, lambda p: (p[:, 0] * sd - xa) * (zb - za) - (p[:, 2] - za) * (xb - xa))
        q = part(q, inside(poly, mid(q)[:, 0] * sd, mid(q)[:, 2]) > 0); d = inside(poly, q['P'][:, 0] * sd, q['P'][:, 2]); wells.append(dict(q, P=q['P'] + q['N'] * 0.006, C=np.clip(0.02 + np.array([0.05, 0.06, 0.035]) * (1 - np.clip(d / 0.16, 0, 1))[:, None], 0, 1)))
n0 = np.cumsum([0] + [len(q['P']) for q in wells]); E['well'] = dict(P=np.vstack([q['P'] for q in wells]), N=np.vstack([q['N'] for q in wells]), C=np.vstack([q['C'] for q in wells]), T=np.vstack([q['T'] + k for q, k in zip(wells, n0)]))
at_leg = dict(leg=HINGE, tail=TAILH); print(name, {k: (len(v['T']), v['P'].min(0).round(2).tolist(), v['P'].max(0).round(2).tolist()) for k, v in dict(body=body, glass=glass, hub=hub, blades=blades, **E).items()})
# the unwrap: the skin is laid flat along whichever of the six axes it faces most, in few large pieces with calm edges, all at the same scale (xatlas only packs them: its own pieces came out ragged)
def unwrap(m, size=2048, pad=5):
    P, T = m['P'], m['T']; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); area = np.linalg.norm(fn, axis=1); u = fn / (area[:, None] + 1e-20); _, W = np.unique(np.round(P * 2e4).astype(np.int64), axis=0, return_inverse=True); t = W.ravel()[T]; nt = len(T)
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); f = np.tile(np.arange(nt), 3); o = np.lexsort(e.T[::-1]); e, f = e[o], f[o]; same = np.all(e[1:] == e[:-1], 1); a, b = f[:-1][same], f[1:][same]; lie = (u[a] * u[b]).sum(1); ok = lie > 0.8
    gs = cg.connected_components(sp.coo_matrix((np.ones(ok.sum()), (a[ok], b[ok])), (nt, nt)), False)[1]; pt = np.zeros((t.max() + 1, 3)); pt[t] = P[T]; le = np.linalg.norm(pt[e[:-1][same][:, 0]] - pt[e[:-1][same][:, 1]], axis=1); rim = np.bincount(gs, np.linalg.norm(pt[t] - pt[np.roll(t, -1, 1)], axis=2).sum(1)) - 2 * np.bincount(gs[a[ok]], le[ok], gs.max() + 1)
    c = P[T].mean(1); w = (np.bincount(gs, area) / np.maximum(rim, 1e-9))[gs]; step = w < np.where(np.abs(c[:, 2] + 2.137) < 0.032, 0.05, np.where((np.abs(c[:, 0]) < 2.2) & (np.abs(c[:, 2] + 0.25) < 0.86) & (c[:, 1] < -0.3) | (np.abs(c[:, 2] + 1.61) < 0.09), 0.021, 0.0085)) * (1 if name == 'swift' else 0) + 0.0085 * (name != 'swift'); print(name, 'edges of steps in the sheet:', step.sum(), 'triangles,', round(area[step].sum() / 2 / 0.005, 1), 'metres or so'); ok = (lie > 0.6) & ~step[a] & ~step[b]; a, b = a[ok], b[ok]   # those stay pieces of their own: warpaint.py gives them one dark texel
    wt = np.r_[area[b], area[a]]; A = sp.coo_matrix((wt, (np.r_[a, b], np.r_[b, a])), (nt, nt)).tocsr() + sp.diags(area); n = u.copy()
    for _ in range(14): n = A @ n; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-20
    D = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], float); own, calm = u @ D.T, n @ D.T; lab = np.where((own[np.arange(nt), calm.argmax(1)] > 0.2), calm.argmax(1), own.argmax(1)); L = sp.coo_matrix((np.ones(len(a) * 2), (np.r_[a, b], np.r_[b, a])), (nt, nt)).tocsr()
    def groups(lab): k = lab[a] == lab[b]; return cg.connected_components(sp.coo_matrix((np.ones(k.sum()), (a[k], b[k])), (nt, nt)), False)[1]
    for _ in range(12):   # pieces under a tenth of a square metre join the neighbour they share most with, where that does not fold them
        g = groups(lab); ga = np.bincount(g, area / 2); small = ga[g] < 0.1; new = lab.copy(); H = sp.csr_matrix((np.ones(nt), (np.arange(nt), g)), (nt, g.max() + 1)); V = np.stack([(H.T @ (L @ (lab == k).astype(float)[:, None])).ravel() for k in range(6)], 1); low = np.full((g.max() + 1, 6), 9.0); [np.minimum.at(low[:, k], g, own[:, k]) for k in range(6)]
        mine = np.zeros(g.max() + 1, int); mine[g] = lab; V[np.arange(len(V)), mine] = 0; V[low < 0.12] = 0; to = np.where(V.max(1) > 0, V.argmax(1), mine); new[small] = to[g[small]]
        if (new == lab).all(): break
        lab = new
    g = groups(lab); ax = np.array([[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]])[lab]; flip = np.array([1, -1, 1, -1, 1, -1])[lab]; I = T.ravel(); key = np.c_[I, np.repeat(g, 3)]; q, i, j = np.unique(key, axis=0, return_index=True, return_inverse=True); Tn = j.ravel().reshape(-1, 3); vi = q[:, 0]; k = np.repeat(ax, 3, 0)[i]; uv = np.stack([P[vi, k[:, 0]] * np.repeat(flip, 3)[i], P[vi, k[:, 1]]], 1)
    off = np.zeros((g.max() + 1, 2)) + 1e9; np.minimum.at(off, q[:, 1], uv); uv = uv - off[q[:, 1]]; at_ = xatlas.Atlas(); at_.add_uv_mesh(uv.astype(np.float32), Tn.astype(np.uint32)); pk = xatlas.PackOptions(); pk.padding = pad; pk.resolution = size
    at_.generate(xatlas.ChartOptions(), pk); V, T2, UV = at_[0]; w, h = at_.width, at_.height; UV = UV * [w, h] / max(w, h); print(f'{name}: {area.sum() / 2:.1f} square metres in {g.max() + 1} pieces ({(np.bincount(g, area / 2) > 0.3).sum()} large), used {at_.utilization:.2f}, {w} by {h}'); return vi[V], T2.astype(int), UV
q = body['P'][body['T']]; body['T'] = body['T'][np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 4e-7]   # slivers: xatlas leaves them out and their corners at 0
V, T, UV = unwrap(body); assert (UV != 0).any(1).all(); P, N, O, M = body['P'][V], body['N'][V], body['U'][V], body['M'][V]
from scipy.spatial import cKDTree
for q in fills:   # noses and slot faces take the paint of the nearest skin of their own part
    k = np.nonzero(M == q['M'][0])[0]; i = k[cKDTree(P[k]).query(q['Q'])[1]]; T = np.vstack([T, q['T'] + len(P)]); P, N, O, UV, M = np.vstack([P, q['P']]), np.vstack([N, q['N']]), np.vstack([O, O[i]]), np.vstack([UV, UV[i]]), np.r_[M, q['M']]
np.savez(f'/tmp/bake/{name}_parts.npz', P=P, N=N, O=O, U=UV, T=T, M=M, skin=len(V), hinge=np.array(hinge), at=at, R=R0, leg_at=HINGE, tail_at=TAILH, **{f'{k}_{e}': v[e] for k, v in dict(glass=glass, hub=hub, blades=blades, **E).items() for e in ('P', 'N', 'T') + (('C',) if 'C' in v else ())})
