# Builds the weapons and what they hang from: shapes in metres, laid out on one sheet and painted there. Nose toward -z, up +y; a store's axis is its origin, a rack's origin is the wing's underside above it.
#   python3 weapons.py <folder written by birdump.mjs for the missile>   shapes, sheet and skylight (THIN=, BAKE= as for warbird.py); then   python3 weapons.py paint   and   node weapons.mjs ../assets/weapons.glb
# The missile's body and fins are a downloaded model (assets/CREDITS.md) with a heat-seeker's nose of our own; the rest is made here. Names and numbers on them are the game's own.
from airframe import *; import sys, shapely
F, SIZE = '/tmp/bake/weapons', 2048
PAINT, FIN, STEEL, GLASS, SOOT, VOID, WAR, FUZE, CABLE, RACK, SLOT = range(11); NAMES = ['aam', 'bomb', 'pod', 'tips', 'rocket', 'rocket0', 'bomb0', 'rail', 'rack', 'twin', 'rack0', 'stub0']; W = {n: i for i, n in enumerate(NAMES)}
WEIGHT = dict(aam=1.25, bomb=1.0, pod=0.95, tips=0.8, rocket=0.95, rocket0=0.95, bomb0=0.9, rail=0.75, rack=0.75, twin=0.62, rack0=0.7, stub0=0.7)   # how fine each is painted
TUBES = [(0, 0)] + [(0.083 * np.cos(a), 0.083 * np.sin(a)) for a in np.arange(6) * np.pi / 3 + np.pi / 6]
nose = lambda R, z0, z1, n=9, p=0.6, r0=0.0: [(z0 + (z1 - z0) * i / n, r0 + (R - r0) * (i / n) ** p) for i in range(n + 1)]
def loft(rings):   # a skin over closed outlines of as many points each
    n = len(rings[0]); V = np.vstack(rings).astype(float); T = [q for i in range(len(rings) - 1) for j in range(n) for k in [(j + 1) % n] for q in ((i * n + j, i * n + k, (i + 1) * n + j), (i * n + k, (i + 1) * n + k, (i + 1) * n + j))]
    e = (len(rings) - 1) * n; T += [q for j in range(1, n - 1) for q in ((0, j + 1, j), (e, e + j, e + j + 1))]
    T = np.array(T); q = V[T]; T = T[np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-10]; o = trimesh.Trimesh(V, T, process=False); vol = np.einsum('ij,ij->i', V[T[:, 0]], np.cross(V[T[:, 1]], V[T[:, 2]])).sum(); return o if vol > 0 else trimesh.Trimesh(V, T[:, ::-1], process=False)
class Arm(Kit):   # a kit whose third 'colour' holds what a point is made of and which weapon it belongs to
    def __init__(k, name): k.w = W[name]; k.name = name
    def put(k, o, mat, rot=0, at=(0, 0, 0)): return k.add(o, (mat, k.w, 0), rot, at)
    def lathe(k, pts, mat, n=24, at=(0, 0, 0)): return k.put(turned(pts, n), mat, 0, at)
    def fins(k, q, n, at, t, mat=FIN):   # q: front and back of the root and of the tip, as (z, radius); a wedge at both edges
        (a, r0), (b, r1), (c, r2), (d, r3) = q; ring = lambda z0, r0_, z1, r1_, t: [(x * t, r0_ + (r1_ - r0_) * s, z0 + (z1 - z0) * s) for s, x in ((0, 0.12), (0.22, 1), (0.8, 1), (1, 0.12), (1, -0.12), (0.8, -1), (0.22, -1), (0, -0.12))]; o = loft([ring(a, r0, d, r3, t), ring(b, r1, c, r2, t * 0.7)])
        for i in range(n): k.put(o, mat, at + i * 2 * np.pi / n)
        return k
    def bar(k, a, b, r, mat, n=8): return k.rod(a, b, r, (mat, k.w, 0), n=n)
    def block(k, size, at, mat, turn=None): return k.box(size, at, (mat, k.w, 0), turn)
    def lug(k, R, z, r=0.022, h=0.05):   # a suspension lug: a bent bar standing on the body
        a = np.linspace(0, np.pi, 7); p = [(0, R - 0.01, z - r)] + [(0, R + h - r + r * np.sin(q), z - r * np.cos(q)) for q in a] + [(0, R - 0.01, z + r)]; [k.bar(u, v, 0.0065, STEEL, 6) for u, v in zip(p, p[1:])]; return k.stand([(0, 0.024), (0.008, 0.024), (0.012, 0.017), (0.012, 0)], STEEL, R - 0.004, z)
    def stand(k, pts, mat, y, z): return k.put(up(turned(pts, 14)), mat, 0, (0, y, z))   # a turned part standing on top
    def plate(k, o, mat, R, a, z=0): o.apply_translation((0, R, z)); return k.put(o, mat, a)   # lies on the body at angle a from the top
    def vane(k, z, r, s=1): k.put(loft([[(-0.006, y, z - 0.002), (0.006, y, z + 0.004), (0.006, y, z + 0.007), (-0.006, y, z + 0.001)] for y in (-r, r)]), FUZE, 0.5 * s); return k.put(loft([[(-0.006, y, z + 0.004), (0.006, y, z - 0.002), (0.006, y, z + 0.001), (-0.006, y, z + 0.007)] for y in (-r, r)]), FUZE, 0.5 * s + np.pi / 2)
def section(z0, z1, w, y, n=9):   # a pylon's outline at height y: round in front, tapering behind
    s = np.r_[0, 0.012, 0.045, 0.1, 0.18, 0.4, 0.66, 0.85, 1][:n]; t = np.where(s < 0.18, np.sqrt(np.maximum(0, 1 - (1 - s / 0.18) ** 2)), np.where(s < 0.66, 1, 1 - 0.8 * (np.maximum(s - 0.66, 0) / 0.34) ** 1.3)) * w; z = z0 + (z1 - z0) * s; return [(a, y, b) for a, b in zip(t, z)] + [(-a, y, b) for a, b in zip(t[::-1], z[::-1])][: -1]
def pylon(k, top, bot, depth, w=0.052):   # top and bot: front and back edge there; it reaches a hand into the wing
    k.put(loft([section(*top, w, 0.07), section(*[a + (b - a) * 0.6 for a, b in zip(top, bot)], w, -depth * 0.6), section(*bot, w, -depth + 0.02), section(bot[0] + 0.02, bot[1] - 0.02, w * 0.82, -depth)]), RACK); return k
def grip(k, y, r, gap, zs=(-0.26, 0.26), wide=0.05, x=0.0, hooks=0.178):   # sway braces: arms down either side onto the store's back, with a screw pad each; hooks between
    ax = y - gap - r
    for z in zs:
        for s in (-1, 1):
            q = np.radians(38); p = np.array([x + s * np.sin(q) * (r + 0.012), ax + np.cos(q) * (r + 0.012), z]); d = np.array([s * np.sin(q), np.cos(q), 0]); top = p + d * 0.052; k.put(loft([[(x + s * wide * 0.6, y + 0.055, z - 0.034), (x + s * wide * 0.6, y + 0.055, z + 0.034), (x + s * wide * 0.6, y + 0.012, z + 0.034), (x + s * wide * 0.6, y + 0.012, z - 0.034)], [tuple(top + v) for v in ((0, 0.016, -0.018), (0, 0.016, 0.018), (0, -0.012, 0.018), (0, -0.012, -0.018))]]), RACK)
            k.bar(p + d * 0.004, p + d * 0.082, 0.0085, STEEL, 8); k.bar(p - d * 0.01, p + d * 0.006, 0.021, STEEL, 12); k.bar(p + d * 0.062, p + d * 0.076, 0.015, STEEL, 6)
    for z in (-hooks, hooks): k.block((0.02, 0.05, 0.05), (x, y - 0.004, z + 0.02), STEEL)
    return k
def missile(d):
    M = load(d)[0]; n = loose(M); size = np.bincount(n)[n]; P = mid(M); keep = size >= 38; M = part(M, keep); M = cut(M, lambda p: p[:, 2] - 1.3); M = part(M, mid(M)[:, 2] < 1.3); s = 0.85; M['P'] = M['P'] * [-s, s, -s]; M['N'] = M['N'] * [-1, 1, -1]; n = loose(M); mat = np.zeros(len(M['T']), int); r = np.hypot(*mid(M)[:, :2].T); z = mid(M)[:, 2]
    for i in np.unique(n):
        k = n == i; q = M['P'][M['T'][k]].reshape(-1, 3); hi = np.hypot(q[:, 0], q[:, 1]).max(); mat[k] = PAINT if k.sum() > 2000 else FIN if hi > 0.13 else CABLE if k.sum() > 500 else STEEL
    fn = np.cross(M['P'][M['T'][:, 1]] - M['P'][M['T'][:, 0]], M['P'][M['T'][:, 2]] - M['P'][M['T'][:, 0]]); inner = (fn[:, :2] * mid(M)[:, :2]).sum(1) < 0; mat[(mat == PAINT) & (z > 1.3) & (r < 0.062) & inner] = SOOT; I = M['T'].ravel(); body = weld(dict(P=M['P'][I], N=M['N'][I], C=np.repeat(np.stack([mat, mat * 0 + W['aam'], mat * 0], 1).astype(float), 3, 0), T=np.arange(len(I)).reshape(-1, 3)))
    k = Arm('aam'); z0 = -1.3 * s; k.lathe([(-1.455, 0.0355), (-1.435, 0.0395)] + [(-1.435 + (z0 + 1.435) * i / 8, 0.0395 + (0.0757 - 0.0395) * (1 - (1 - i / 8) ** 1.75)) for i in range(1, 9)], PAINT, 32); k.lathe([(-1.5, 0.0)] + [(-1.455 - 0.045 * np.cos(a), 0.034 * np.sin(a)) for a in np.linspace(0, np.pi / 2, 7)[1:]], GLASS, 24); k.lathe([(-1.452, 0.034), (-1.458, 0.0375), (-1.45, 0.0385), (-1.44, 0.0392)], STEEL, 24); return k, body
def shapes(d):
    aam, model = missile(d); K = [aam]
    k = Arm('bomb'); R = 0.1365; k.lathe([(-0.985, 0.036)] + [(z, r) for z, r in nose(R, -0.985, -0.3, 11, 0.62, 0.036)][1:] + [(0.27, R), (0.42, 0.131), (0.52, 0.122)], PAINT, 32); k.lathe([(0.522, 0.118), (0.522, 0.128), (0.545, 0.1285), (0.7, 0.105), (0.9, 0.077), (1.075, 0.053), (1.09, 0.047), (1.09, 0.03), (1.05, 0.028), (1.05, 0)], FIN, 28)
    k.lathe([(-1.1, 0), (-1.1, 0.012), (-1.085, 0.02), (-1.05, 0.026), (-1.02, 0.033), (-1.0, 0.0345), (-0.985, 0.038), (-0.97, 0.038)], FUZE, 20); k.vane(-1.108, 0.052); k.bar((0, 0, -1.115), (0, 0, -1.09), 0.006, FUZE); k.bar((0, 0, 1.05), (0, 0, 1.12), 0.012, FUZE); k.vane(1.112, 0.036, -1)
    k.fins([(0.6, 0.11), (0.83, 0.192), (1.075, 0.192), (1.075, 0.045)], 4, np.pi / 4, 0.0065); k.lug(R, -0.178); k.lug(R, 0.178); k.stand([(0, 0.03), (0.006, 0.03), (0.009, 0.024), (0.004, 0.02), (0.004, 0)], STEEL, R - 0.003, 0); K.append(k)
    k = Arm('pod'); R = 0.129; disc = shapely.Point(0, 0).buffer(R - 0.004, 12)
    for p in TUBES: disc = disc.difference(shapely.Polygon([(p[0] + 0.0385 * np.cos(a), p[1] + 0.0385 * np.sin(a)) for a in np.arange(16) * np.pi / 8]))
    V, T = tm.triangulate_polygon(disc, engine='earcut'); face = lambda z, turn: trimesh.Trimesh(np.c_[V, np.full(len(V), z)], T if turn else T[:, ::-1], process=False); a = np.linalg.det(V[T[0]][1:] - V[T[0]][0]) > 0; k.put(face(-0.735, not a), PAINT); k.put(face(0.735, a), SOOT)
    k.lathe([(-0.735, R - 0.005), (-0.745, R - 0.003), (-0.745, R), (-0.68, R + 0.0025), (-0.655, R + 0.0025), (-0.655, R), (-0.3, R), (-0.3, R + 0.003), (-0.27, R + 0.003), (-0.27, R), (0.27, R), (0.27, R + 0.003), (0.3, R + 0.003), (0.3, R), (0.655, R), (0.655, R + 0.0025), (0.7, R + 0.0025), (0.745, R), (0.745, R - 0.003), (0.735, R - 0.005)], PAINT, 32)
    for x, y in TUBES: k.lathe([(-0.42, 0), (-0.42, 0.0372), (-0.742, 0.0372), (-0.742, 0.0392), (-0.733, 0.0392)], VOID, 16, (x, y, 0)); k.lathe([(0.733, 0.0392), (0.75, 0.0392), (0.75, 0.0372), (0.5, 0.0372), (0.5, 0)], VOID, 16, (x, y, 0))
    k.lug(R, -0.178); k.lug(R, 0.178); k.block((0.05, 0.012, 0.08), (0, R + 0.002, -0.02), STEEL); K.append(k)
    k = Arm('tips')   # the seven rockets of a pod as it shows them: a point in front, a nozzle behind; each as many triangles as the next, so that a spent one is simply not drawn
    for x, y in TUBES: k.lathe(nose(0.0335, -0.775, -0.645, 6, 0.62, 0.006) + [(-0.45, 0.0335)], WAR, 14, (x, y, 0)); k.lathe([(-0.79, 0), (-0.79, 0.0045), (-0.775, 0.007), (-0.76, 0.0135)], FUZE, 10, (x, y, 0)); k.lathe([(0.6, 0.0335), (0.69, 0.0335), (0.7, 0.03), (0.7, 0.022), (0.66, 0.012), (0.66, 0)], SOOT, 14, (x, y, 0))
    K.append(k)
    k = Arm('rocket'); R = 0.035; k.lathe(nose(R, -0.685, -0.52, 8, 0.62, 0.008) + [(-0.33, R), (-0.325, R - 0.0015), (-0.32, R)], WAR, 20); k.lathe([(-0.71, 0), (-0.71, 0.0045), (-0.7, 0.007), (-0.685, 0.009), (-0.67, 0.0145)], FUZE, 12); k.lathe([(-0.32, R), (0.6, R), (0.605, R - 0.002), (0.61, R), (0.69, R), (0.7, R - 0.004), (0.7, 0.024), (0.665, 0.013), (0.63, 0.02), (0.63, 0)], PAINT, 20); k.fins([(0.62, 0.03), (0.6, 0.098), (0.665, 0.105), (0.69, 0.03)], 4, 0, 0.003); K.append(k)
    k = Arm('rocket0'); k.lathe([(-0.9, 0.012)] + nose(0.0635, -0.9, -0.66, 9, 0.62, 0.012)[1:] + [(-0.42, 0.0635), (-0.36, 0.06), (-0.3, 0.05), (-0.295, 0.047)], WAR, 26); k.lathe([(-0.93, 0), (-0.93, 0.007), (-0.915, 0.011), (-0.895, 0.0165), (-0.88, 0.021)], FUZE, 14); k.lathe([(-0.31, 0.0475), (-0.27, 0.0475), (-0.265, 0.0445), (0.8, 0.0445), (0.82, 0.047), (0.86, 0.047), (0.87, 0.041), (0.87, 0.036), (0.82, 0.02), (0.76, 0.03), (0.76, 0)], PAINT, 24)
    for z in (-0.3 + 0.12, 0.42): k.lathe([(z - 0.018, 0.0445), (z - 0.018, 0.049), (z + 0.018, 0.049), (z + 0.018, 0.0445)], STEEL, 20); k.block((0.016, 0.03, 0.026), (0, 0.062, z), STEEL); k.bar((0, 0.074, z), (0, 0.084, z), 0.014, STEEL, 10); k.bar((-0.02, 0.052, z), (0.02, 0.052, z), 0.005, STEEL, 6)
    k.fins([(0.56, 0.044), (0.6, 0.2), (0.83, 0.2), (0.83, 0.044)], 4, np.pi / 4, 0.0042); [k.plate(tm.box((0.03, 0.006, 0.2)), STEEL, 0.047, a, 0.7) for a in np.pi / 4 + np.arange(4) * np.pi / 2]
    p = [np.array(q) for q in ((0.0, 0.02, 0.83), (0.0, 0.05, 0.93), (0.0, 0.1, 0.92), (0.0, 0.135, 0.8), (0.0, 0.15, 0.66))]; [k.bar(a, b, 0.0045, CABLE, 6) for a, b in zip(p, p[1:])]; K.append(k)   # the firing lead, up to its socket under the wing
    k = Arm('bomb0'); R = 0.18; k.lathe([(-0.665, 0.03)] + nose(R, -0.665, -0.17, 11, 0.52, 0.03)[1:] + [(0.1, R), (0.2, 0.174), (0.3, 0.156), (0.4, 0.125), (0.47, 0.098)], PAINT, 32); k.lathe([(-0.79, 0), (-0.79, 0.016), (-0.76, 0.024), (-0.72, 0.03), (-0.69, 0.033), (-0.665, 0.04), (-0.65, 0.04)], FUZE, 18); k.vane(-0.797, 0.062); k.bar((0, 0, -0.805), (0, 0, -0.78), 0.008, FUZE)
    k.lathe([(0.465, 0.094), (0.465, 0.106), (0.485, 0.106), (0.66, 0.052), (0.7, 0.046), (0.7, 0)], FIN, 24); k.fins([(0.5, 0.09), (0.56, 0.2), (0.78, 0.232), (0.78, 0.04)], 4, np.pi / 4, 0.004); q = 0.165; [k.plate(tm.box((2 * q + 0.004, 0.004, 0.21)), FIN, q, a, 0.68) for a in np.arange(4) * np.pi / 2]
    k.bar((0, 0, 0.68), (0, 0, 0.8), 0.012, FUZE); k.vane(0.795, 0.045, -1); k.lug(R, -0.178, 0.024, 0.055); k.lug(R, 0.178, 0.024, 0.055); K.append(k)
    # --- what they hang from
    k = Arm('rail'); pylon(k, (-0.78, 0.98), (-0.55, 0.86), 0.165); sec = lambda z, h0, h1, w: [(-w, h0, z), (w, h0, z), (w, h1 + 0.018, z), (w * 0.72, h1, z), (w * 0.3, h1, z), (w * 0.3, h1 + 0.022, z), (-w * 0.3, h1 + 0.022, z), (-w * 0.3, h1, z), (-w * 0.72, h1, z), (-w, h1 + 0.018, z)]
    k.put(loft([sec(-1.2, -0.175, -0.198, 0.018), sec(-1.13, -0.158, -0.222, 0.032), sec(-0.98, -0.155, -0.243, 0.0385), sec(1.18, -0.155, -0.243, 0.0385), sec(1.3, -0.17, -0.236, 0.03)]), RACK); [k.bar((s * 0.036, -0.2, z), (s * 0.0405, -0.2, z), 0.01, STEEL, 8) for s in (-1, 1) for z in (-0.8, -0.35, 0.1, 0.55, 1.0)]; k.block((0.05, 0.02, 0.12), (0, -0.236, -0.78), STEEL); k.bar((0.02, -0.17, 1.28), (0.02, -0.15, 1.36), 0.006, CABLE, 6); K.append(k)
    k = Arm('rack'); pylon(k, (-0.95, 1.1), (-0.72, 0.9), 0.26); grip(k, -0.26, 0.1365, 0.015); k.bar((0.02, -0.25, 0.62), (0.02, -0.29, 0.74), 0.006, CABLE, 6); K.append(k)
    k = Arm('twin'); pylon(k, (-0.85, 1.05), (-0.62, 0.86), 0.17); k.put(loft([[(-0.05, -0.15, z), (0.05, -0.15, z), (0.215, -0.2, z), (0.215, -0.245, z), (0.17, -0.262, z), (-0.17, -0.262, z), (-0.215, -0.245, z), (-0.215, -0.2, z)] for z in (-0.36, 0.36)]), RACK)
    [grip(k, -0.262, 0.129, 0.015, (-0.24, 0.24), 0.04, s * 0.17) for s in (-1, 1)]
    K.append(k)
    k = Arm('rack0'); k.put(loft([section(-0.5, 0.52, 0.05, 0.05), section(-0.5, 0.52, 0.055, -0.03), section(-0.42, 0.44, 0.045, -0.07)]), RACK); grip(k, -0.07, 0.18, 0.015, (-0.3, 0.27), 0.07); K.append(k)
    k = Arm('stub0'); [k.put(loft([section(z - 0.07, z + 0.09, 0.02, 0.05), section(z - 0.05, z + 0.06, 0.014, -0.045), section(z - 0.055, z + 0.065, 0.02, -0.075)]), RACK) for z in (-0.18, 0.42)]; k.bar((0, 0.03, 0.66), (0, -0.012, 0.66), 0.016, STEEL, 10); K.append(k); return K, model

if sys.argv[1] != 'paint':
    K, model = shapes(sys.argv[1]); L, own = [], []
    for k in K:
        m = k.done(33)
        if k.name == 'aam': m = {q: (np.vstack([m[q], model[q]]) if q != 'T' else np.vstack([m['T'], model['T'] + len(m['P'])])) for q in 'PNCT'}
        assert k.name != 'tips' or len(m['T']) % 7 == 0; print(k.name, len(m['T']), 'triangles', m['P'].min(0).round(3), m['P'].max(0).round(3)); L.append(m)
    n = np.cumsum([0] + [len(m['P']) for m in L]); P, N, C = (np.vstack([m[q] for m in L]) for q in 'PNC'); T = np.vstack([m['T'] + o for m, o in zip(L, n)]); w = C[:, 1].astype(int); far = np.stack([w % 4 * 1.3, w // 4 * 1.3, w * 0.0], 1); big = (np.array([WEIGHT[x] for x in NAMES])[w] * np.where(C[:, 0] == VOID, 0.35, 1))[:, None] * 5   # laid side by side, out of each other's light
    vi, T2, UV = unwrap(dict(P=(P + far) * big, T=T), SIZE, 4, lambda c: 0.0); D = dict(P=P[vi] + far[vi], N=N[vi], U=UV, T=T2)
    who, wa, wb = raster(D['U'].astype(np.float64), T2.astype(np.int64), SIZE); iy, ix = np.nonzero(who >= 0); t = T2[who[iy, ix]]; b, c = wa[iy, ix][:, None], wb[iy, ix][:, None]; mix = lambda A: (A[t[:, 0]] * (1 - b - c) + A[t[:, 1]] * b + A[t[:, 2]] * c).astype(np.float32); p, q = mix(D['P']), mix(D['N']); q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9
    few = (ix % 3 == 1) & (iy % 3 == 1); Ps, Ns = np.vstack([D['P'], p[few]]).astype(np.float32) * 8, np.vstack([D['N'], q[few]]).astype(np.float32); f = F + '_sky'; open(f + '.bin', 'wb').write(np.array([len(Ps), len(T2)], np.int32).tobytes() + Ps.tobytes() + Ns.tobytes() + np.zeros((len(Ps), 2), np.float32).tobytes() + T2.astype(np.uint32).tobytes())   # eight times as large: bake.c starts its rays 2 cm off the surface
    subprocess.run([os.environ.get('BAKE', './bake'), f + '.bin', f, '96', '4'], check=True); ao = np.fromfile(f + '.ao', np.float32)[len(D['P']):]; S = SIZE // 3 + 1; part_ = np.zeros((S, S), np.float32); has = part_.copy(); part_[iy[few] // 3, ix[few] // 3] = ao; has[iy[few] // 3, ix[few] // 3] = 1; g = lambda a: cv2.GaussianBlur(a, (0, 0), 0.8); full = cv2.resize(g(part_) / np.maximum(g(has), 1e-3), (S * 3, S * 3), interpolation=cv2.INTER_LINEAR)
    pt = p - far[vi][t[:, 0]]; wt = C[vi][t[:, 0]]; area = np.linalg.norm(np.cross(D['P'][T2[:, 1]] - D['P'][T2[:, 0]], D['P'][T2[:, 2]] - D['P'][T2[:, 0]]), axis=1) / 2; aw = np.bincount(wt[:, 1].astype(int)); at = np.bincount(C[vi][T2[:, 0], 1].astype(int), area); size = np.sqrt(at / aw); print({n: (round(1000 * float(a), 2)) for n, a in zip(NAMES, size)}, 'mm a texel')
    np.savez(F + '_texels.npz', ix=ix, iy=iy, P=pt, N=q, W=wt[:, 1].astype(np.int8), M=wt[:, 0].astype(np.int8), A=full[iy, ix], t=size[wt[:, 1].astype(int)].astype(np.float32)); h, blob = {}, b''
    for n, i in W.items():
        k = np.nonzero(C[vi][T2[:, 0], 1] == i)[0]; u, j = np.unique(T2[k], return_inverse=True)
        for a, v in dict(P=D['P'][u] - far[vi][u], N=D['N'][u], U=D['U'][u], I=j.reshape(-1)).items(): v = v.astype(np.uint32 if a == 'I' else np.float32); h[f'{n}.{a}'] = [a, len(blob), v.size]; blob += v.tobytes()
    open(F + '.json', 'w').write(json.dumps(h)); open(F + '.raw', 'wb').write(blob); sys.exit()

# --- paint: every texel knows its weapon, what it is made of and where on it it lies
Q = np.load(F + '_texels.npz'); ix, iy, G, M, sky, t = (Q[k] for k in ('ix', 'iy', 'W', 'M', 'A', 't')); (x, y, z), (nx, ny, nz) = Q['P'].T.copy(), Q['N'].T.copy(); n = len(x); b_ = lambda m: m[:, None]; ON = {k: G == i for k, i in W.items()}
vn = lambda s, seed: noise(x + G * 3.7, y, z, *((s, s, s) if np.isscalar(s) else s), seed); aa = lambda d: np.clip(0.5 - d / t, 0, 1); cover = lambda d, w: np.clip(np.minimum(d + t / 2, w / 2) - np.maximum(d - t / 2, -w / 2), 0, None) / t
r = np.maximum(np.hypot(x, y), 0.02); el = np.arcsin(np.clip(y / r, -1, 1)) * r; arc = np.arctan2(x, y) * r; side = ss(0.25, 0.5, np.abs(nx)); body = np.isin(M, (PAINT, WAR)); fin = M == FIN; rack = M == RACK   # el: up the flank from the middle; arc: right round from the top
H, J, R, near_ = (np.zeros(n, np.float32) for _ in range(4)); col = np.full((n, 3), 0.3, np.float32); rough, metal, bare = (np.full(n, v, np.float32) for v in (0.55, 0, 0))
def lay(k, c, ro=None, me=None):
    global col, rough, metal; k = np.asarray(k, np.float32); col = col * (1 - b_(k)) + (hexc(c) if isinstance(c, str) else np.asarray(c, np.float32)) * b_(k)
    if ro is not None: rough = rough * (1 - k) + ro * k
    if me is not None: metal = metal * (1 - k) + me * k
def joint(m, d, s=None, w=0.003, dark=1.0, screws=0, off=0.012, size=0.0042, deep=0.0012):   # a seam at d = 0, with screws along s
    g = cover(d, w) * m; J[:] = np.maximum(J, g * dark); H[:] -= deep * g; near_[:] = np.maximum(near_, np.exp(-(d / 0.012) ** 2) * dark * m)
    if screws: e = (s / screws - np.round(s / screws)) * screws; k = ss(size + t / 2, size - t / 2, np.hypot(e, np.abs(d) - off)) * m; R[:] = np.maximum(R, k); H[:] -= 0.0005 * k
def text(s, m, zc, vc, h, u, v, flip=None):   # letters h metres high, their middle at (zc, vc)
    f = nx > 0 if flip is None else flip; v = v - vc; vc = 0; bold = 10 if h > 0.011 else 7; (tw, th), _ = cv2.getTextSize(s, cv2.FONT_HERSHEY_DUPLEX, 4, bold); im = np.zeros((th + 60, tw + 40), np.uint8); cv2.putText(im, s, (20, th + 20), cv2.FONT_HERSHEY_DUPLEX, 4, 255, bold, cv2.LINE_AA); k = th / h; q = np.nonzero(m & (np.abs(u - zc) < (tw + 40) / k / 2) & (np.abs(v - vc) < 0.7 * h))[0]; o = np.zeros(n, np.float32)
    if not len(q): return o
    im = cv2.GaussianBlur(im, (0, 0), max(0.1, k * float(t[q[0]]) * 0.4)); px, py = np.where(f, -1, 1)[q] * (u[q] - zc) * k + im.shape[1] / 2, -(v[q] - vc) * k + im.shape[0] / 2; g = (px > 0) & (py > 0) & (px < im.shape[1] - 1) & (py < im.shape[0] - 1); o[q[g]] = im[py[g].astype(int), px[g].astype(int)] / 255.0; return o
lumps, fine, spot, flow = vn(9, 1), 0.5 * vn(210, 2) + 0.3 * vn(90, 3) + 0.2 * vn(34, 4), vn(5, 5), vn((70, 70, 3), 6); band = lambda m, a, b: m * aa(a - z) * aa(z - b)
INK = '#22252a'
# the missile: seeker section in bare metal, guidance section darker, warhead and motor in light grey, fins in unpainted metal
m = ON['aam']; P = m & body; lay(P, '#9b9fa0', 0.5); lay(P * aa(z + 1.105), '#77797a', 0.34, 0.75); lay(band(P, -1.105, -0.742), '#7f8688', 0.46); lay(band(P, 1.02, 1.6), '#8b8f90', 0.45, 0.2); lay(m & fin, '#7d7b77', 0.42, 0.55)
for a, w, s in ((-1.105, 0.004, 0.028), (-0.94, 0.0025, 0), (-0.742, 0.004, 0.036), (-0.525, 0.003, 0.05), (-0.29, 0.003, 0), (0.12, 0.004, 0.04), (0.62, 0.0025, 0), (1.02, 0.004, 0.032), (1.22, 0.003, 0), (1.44, 0.003, 0.05)): joint(P, z - a, arc, w, 1, s)
lay(band(P, -0.42, -0.375), '#b98a1d', 0.5); [lay(band(P, a, a + 0.05), '#6d3a26', 0.5) for a in (0.2, 0.86)]
for s, zc, v, h in (('GG-4   SER 00417', -0.02, 0.012, 0.021), ('MISSILE GUIDED  AIR INTERCEPT', -0.02, -0.012, 0.0085), ('LOT 36-114   MFD 03/36', -0.02, -0.027, 0.0085), ('ROCKET MOTOR', 0.42, 0.012, 0.015), ('DO NOT HANDLE BY FINS', 0.42, -0.01, 0.008), ('SEEKER HEAD  FRAGILE', -0.98, 0.014, 0.0085), ('NO LIFT', -0.87, 0.006, 0.014), ('GUIDANCE  C-2', -0.64, 0.006, 0.013), ('CG', 0.075, -0.03, 0.012), ('NO LIFT', 1.32, 0.012, 0.012)): lay(text(s, P, zc, v, h, z, el) * 0.86, INK)
out = np.maximum(r, 0.076); lay(text('NO STEP', m & fin & (z > 1), 1.43, 0.152, 0.017, z, out, (nx * y - ny * x) > 0) * 0.8, INK)
# the bomb: thick rough paint over a casting, two yellow bands, a tail of thinner metal
m = ON['bomb']; P = m & body; lay(P, '#4c5038', 0.74); lay(m & fin, '#575a45', 0.6); [lay(band(P, a, a + 0.045), '#b08a24', 0.68) for a in (-0.79, -0.7)]; joint(P, z + 0.93, arc, 0.004, 1); joint(P, z - 0.27, arc, 0.003, 0.7); joint(m & fin, z - 0.545, arc, 0.004, 1); joint(m & fin & (r < 0.13), z - 0.585, arc, 0.002, 0.4, 0.05, 0.0, 0.006); H[P] += ((0.0010 * (vn(26, 31) - 0.5) + 0.0008 * (vn(75, 32) - 0.5)) * 1.6)[P]
for s, zc, v, h in (('BOMB GP LD 500 LB', 0.0, 0.03, 0.026), ('FILLED  LOT 36-0881', 0.0, -0.005, 0.017), ('GROSS WT 531 LB   HAZARD 1.1', 0.0, -0.032, 0.012), ('CG', 0.0, 0.085, 0.02), ('FIN ASSY', 0.42, 0.01, 0.014)): lay(text(s, P, zc, v, h, z, el) * 0.8, '#c0a13a')
# the rocket pod: dull white, its mouth scorched, soot behind
m = ON['pod']; P = m & body; lay(P, '#a3a5a0', 0.6); lay(m & (M == SOOT), '#3a3733', 0.75, 0.3); [joint(P, z - a, arc, 0.003, 0.9, 0.045, 0.014) for a in (-0.655, 0.655)]; [joint(P, z - a, arc, 0.002, 0.6) for a in (-0.3, -0.27, 0.27, 0.3)]; joint(P & (y < 0), arc - np.sign(arc) * np.pi * r, z, 0.004, 0.8, 0.06, 0.012)
for s, zc, v, h in (('LAUNCHER ROCKET ACFT', 0.0, 0.028, 0.017), ('7 TUBE   2.75 IN', 0.0, 0.0, 0.017), ('SER 2206   LOT 36-40', 0.0, -0.024, 0.01), ('NO STEP', 0.48, 0.0, 0.016), ('WARNING  KEEP CLEAR', -0.47, 0.02, 0.014), ('BLAST AREA', -0.47, -0.005, 0.014)): lay(text(s, P, zc, v, h, z, el) * 0.85, '#7d1f18' if zc == -0.47 else INK)
burn = np.clip(ss(-0.52, -0.75, z + 0.08 * (flow - 0.5)) * 0.75 + ss(0.4, 0.75, z + 0.15 * (flow - 0.5)) * 0.8, 0, 0.92) * (m & body)
# rockets, new and old, and their points
for name in ('tips', 'rocket', 'rocket0'):
    m = ON[name]; lay(m & (M == WAR), '#474c35', 0.6); lay(m & (M == PAINT), '#8f9391' if name == 'rocket' else '#6e7270', 0.5, 0.0 if name == 'rocket' else 0.35); lay(m & fin, '#77797a', 0.45, 0.6); lay(m & (M == SOOT), '#46433f', 0.6, 0.4)
m = ON['tips']; lay(band(m & (M == WAR), -0.665, -0.645), '#b08a24', 0.6); m = ON['rocket']; lay(band(m & (M == WAR), -0.44, -0.415), '#b08a24', 0.6); joint(m, z + 0.52, arc, 0.002, 0.8); joint(m, z + 0.32, arc, 0.003, 1); lay(text('ROCKET MOTOR 2.75 IN', m & body, 0.1, 0.0, 0.014, z, el) * 0.85, INK); lay(text('WARHEAD HE', m & (M == WAR), -0.38, 0.0, 0.009, z, el) * 0.8, '#c0a13a')
m = ON['rocket0']; lay(band(m & (M == WAR), -0.62, -0.585), '#b08a24', 0.6); joint(m & body, z + 0.66, arc, 0.003, 0.9); joint(m & body, z + 0.4, arc, 0.003, 0.7, 0.05, 0.0); joint(m & body, z - 0.8, arc, 0.003, 0.9); lay(text('ROCKET AC 5 IN  LOT 7-44', m & body, 0.12, 0.0, 0.017, z, el) * 0.8, '#d2cdbb'); lay(text('HE', m & (M == WAR), -0.51, 0.0, 0.03, z, el) * 0.8, '#c0a13a')
# the old bomb: a welded case, box tail, yellow at both ends
m = ON['bomb0']; P = m & body; lay(P, '#50523a', 0.68); lay(m & fin, '#585b45', 0.55); [lay(band(P, a, a + 0.03), '#b08a24', 0.65) for a in (-0.56, 0.4)]; joint(P, z + 0.17, arc, 0.006, 0.45, 0, deep=-0.0014); joint(P, z - 0.1, arc, 0.006, 0.45, 0, deep=-0.0014); joint(P & (y < 0), arc - np.sign(arc) * np.pi * r, z, 0.008, 0.4, 0, deep=-0.0016); joint(m & fin, z - 0.485, arc, 0.003, 1, 0.05); H[P] += (0.0016 * (vn(18, 33) - 0.5))[P]
for s, zc, v, h in (('BOMB 500 LB GP', -0.03, 0.035, 0.032), ('FILLED 9-44  LOT 1187', -0.03, -0.008, 0.02)): lay(text(s, P, zc, v, h, z, el) * 0.8, '#c0a13a')
# racks: a pale grey that the aircraft's own paint is laid over (weapons.js multiplies it), panel lines, screws, a dark slot
P = rack & (np.abs(nx) > 0.5); lay(rack, '#d2d3d2', 0.55); m = P & (ON['rail'] | ON['rack'] | ON['twin']) & (np.abs(x) < 0.06); d0 = np.where(ON['rack'], 0.26, np.where(ON['rail'], 0.165, 0.17))
joint(m, y + d0 * 0.72, z, 0.002, 0.8, 0.09, 0.014, 0.004); joint(m & (y > -d0 * 0.72), z + 0.42, y, 0.002, 0.8, 0.045, 0.012, 0.004); joint(m & (y > -d0 * 0.72), z - 0.5, y, 0.002, 0.8, 0.045, 0.012, 0.004); q = np.hypot(z - 0.08, y + d0 * 0.36) ; joint(m, q - 0.035, None, 0.002, 0.9); lay(text('NO STEP', m, -0.2, -0.05, 0.014, z, y) * 0.7, INK); lay(text('SAFETY PIN', m & ~ON['twin'], 0.3, -d0 * 0.86, 0.008, z, y) * 0.7, '#8b1d16')
m = ON['rail'] & rack & (y < -0.15); [joint(m & (np.abs(nx) > 0.5), z - a, y, 0.002, 0.8, 0.03, 0.012, 0.0035) for a in (-0.98, -0.6, 0.35, 0.9)]; lay((ON['rail'] & (np.abs(x) < 0.0125) & (y < -0.19)) * 1.0, '#1a1b1c', 0.6); lay(band(m, -1.21, -1.05), '#4a4c4e', 0.6); lay(text('LAUNCHER GM  NO LIFT', m & (np.abs(nx) > 0.5), -0.12, -0.2, 0.011, z, y) * 0.75, INK)
for k, c, ro, me in ((STEEL, '#7b7e80', 0.38, 0.85), (GLASS, '#0b0d11', 0.05, 0), (VOID, '#141312', 0.8, 0.2), (FUZE, '#8d8a80', 0.36, 0.85), (CABLE, '#1b1c1d', 0.6, 0)): lay(M == k, c, ro, me)
k = ON['aam'] & (M == CABLE); lay(k, '#858a8b', 0.5); lay(ON['aam'] & (M == SOOT), '#54402f', 0.45, 0.75)
# --- wear: shade between panels, grease and dust behind joints, scuffs where hands and chains go, chips to bare metal or primer at edges, burnt powder
soft_ = body | fin | rack; col *= b_(1 + soft_ * (0.12 * (lumps - 0.5) + 0.1 * (vn(34, 11) - 0.5) + 0.05 * (vn(120, 12) - 0.5))); rough += soft_ * (0.16 * (vn(22, 13) - 0.5) + 0.08 * (fine - 0.5))
dirt = np.clip(0.55 * near_ + 0.5 * ss(0.5, 0.85, flow) * ss(0.35, 0.7, spot) + 0.2 * ss(0.62, 0.3, sky), 0, 1) * soft_; col = col * (1 - b_(0.42 * dirt)) + hexc('#231f19') * b_(0.42 * dirt); rough += 0.1 * dirt
grab = np.exp(-(z / 0.25) ** 2) * 0.35 + 0.65 * ss(0.55, 0.8, spot); lead = fin * (np.abs(nz) > 0.25); edge = np.clip(lead * 0.8 + (ny > 0.8) * ss(0.12, 0.0, np.abs(x)) * body * 0.25 * grab + near_ * 0.22 + grab * 0.1, 0, 1); chip = ss(0.0, 0.05, fine - (0.80 - 0.26 * edge)) * soft_ * (metal < 0.5); lay(chip * 0.85 * ss(0.25, 0.55, sky), '#8b8d8e', 0.4, 0.8)
line = vn((420, 420, 9), 21) * vn((60, 60, 14), 22); scratch = ss(0.62, 0.7, line) * soft_ * grab; col += b_(scratch * 0.12); rough -= 0.08 * scratch; H -= 0.0002 * scratch
lay(burn, '#1d1a17', 0.85, 0.0); k = ON['aam'] & body; lay(k * ss(1.36, 1.56, z + 0.1 * (flow - 0.5)) * 0.55, '#2a2521', 0.7); k = ON['rocket0'] & ~fin; lay(k * ss(0.72, 0.88, z + 0.1 * (flow - 0.5)) * 0.4, '#241f1b', 0.75); heat = ON['aam'] & (M == SOOT); lay(heat * ss(0.4, 0.8, spot) * 0.5, '#241d18', 0.7)
col = col * (1 - b_(0.72 * J)) + hexc('#131312') * b_(0.72 * J); col *= b_(1 - 0.35 * R); rough += 0.12 * J; lay(R * (1 - J) * 0.35, '#5d6062', 0.45, 0.5); col *= b_(np.where(M == GLASS, 1, 0.5 + 0.5 * ss(0.05, 0.75, sky)))
H += soft_ * 0.0004 * (vn(14, 41) - 0.5)
# --- pictures
mask = np.zeros((SIZE, SIZE), bool); mask[iy, ix] = True; _, lab = cv2.distanceTransformWithLabels((~mask).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[iy, ix]] = np.arange(n); src = idx[lab]; full = lambda v: v[src]; byte = lambda v: (np.clip(v, 0, 1) * 255 + 0.5).astype(np.uint8)
cv2.imwrite(F + '_base.png', byte(full(col))[..., ::-1]); cv2.imwrite(F + '_orm.png', cv2.resize(byte(np.dstack([full(0.25 + 0.75 * ss(0, 0.85, sky)), full(rough), full(metal)])), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)[..., ::-1])
h, tt = full(H).astype(np.float32), full(t); gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0, scale=1 / 8) / tt, cv2.Sobel(h, cv2.CV_32F, 0, 1, scale=1 / 8) / tt; k = np.minimum(1, 0.9 / np.maximum(np.hypot(gx, gy), 1e-6)); N = np.dstack([-gx * k, gy * k, np.ones_like(gx)]); N /= np.linalg.norm(N, axis=2, keepdims=True); N[~(cv2.erode(mask.astype(np.uint8), np.ones((3, 3))) > 0)] = (0, 0, 1); cv2.imwrite(F + '_normal.png', byte(N * 0.5 + 0.5)[..., ::-1]); print('slope of the relief, 99 of 100 below', np.percentile(np.hypot(gx, gy)[mask], 99).round(3))
