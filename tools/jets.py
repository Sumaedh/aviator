#!/usr/bin/env python3
"""The jets, reworked in Blender's geometry tools: what moves on a real one moves (tailplanes, flaps, ailerons, rudders), a nozzle with petals in place of a cone, and the shade between the parts.
  node jetdump.mjs <packed.glb of release 69> <dump>      git show 69876ac:assets/peregrine.glb (or condor.glb)
  BAKE=<compiled bake.c> python3 jets.py <peregrine|condor> <dump> <out>
  node jets.mjs <packed.glb of release 69> <out> assets/<name>.glb
Metres in the model's own frame (nose -z, up +y); SKIN in models.js moves it to where the flight model wants it. What is printed at the end as `cone` and `vanes` goes with the file."""
import json, os, subprocess, sys
import bpy  # noqa: F401  (brings mathutils)
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

key, src, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
NAMES = ('P', 'N', 'U', 'C')
# z0: where the cone is cut and the petals hang. L, r0, r1: a petal's length, the cone's radius there and at its end. n petals. x, y: the pipe's middle
CONE = dict(peregrine=dict(x=[0], y=-1.05, z0=5.8, L=1.1, r0=0.605, r1=0.352, n=14), condor=dict(x=[0.535, -0.535], y=-1.005, z0=7.84, L=0.96, r0=0.512, r1=0.28, n=12))[key]


def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def load(node):
    S = []
    for l in json.load(open(src + '/list.json')):
        if l['node'] != node: continue
        g = {k: np.fromfile(f"{src}/{l['id']}.{k}", np.float32).reshape(l['nv'], -1).astype(float) for k in NAMES if os.path.exists(f"{src}/{l['id']}.{k}")}
        g['I'] = np.fromfile(f"{src}/{l['id']}.I", np.uint32).reshape(-1, 3).astype(int); g['mat'] = l['mat']; S.append(g)
    return S


def pieces(g):
    """Which loose piece each triangle belongs to, and the box round each piece."""
    q = np.round(g['P'] * 500).astype(int); u, inv = np.unique(q, axis=0, return_inverse=True); J = inv.ravel()[g['I']]
    n, lab = connected_components(coo_matrix((np.ones(len(J) * 2), (np.r_[J[:, 0], J[:, 1]], np.r_[J[:, 1], J[:, 2]])), shape=(len(u), len(u))), directed=False)
    t = lab[J[:, 0]]; lo = np.full((n, 3), 1e9); hi = np.full((n, 3), -1e9)
    for k in range(3): v = g['P'][g['I'][:, k]]; np.minimum.at(lo, t, v); np.maximum.at(hi, t, v)
    return t, lo, hi


def part(g, mask):
    """The triangles of a mask, as a shape of their own."""
    I = g['I'][mask]; u, J = np.unique(I, return_inverse=True)
    return dict({k: g[k][u] for k in NAMES if k in g}, I=J.reshape(-1, 3), mat=g['mat'])


def join(l):
    l = [g for g in l if g is not None and len(g['I'])]; o = dict(mat=l[0]['mat']); at = np.cumsum([0] + [len(g['P']) for g in l])
    for k in NAMES:
        if all(k in g for g in l): o[k] = np.concatenate([g[k] for g in l])
    o['I'] = np.concatenate([g['I'] + a for g, a in zip(l, at)]); return o


def cut(g, mask, planes, gap=(), cap=True):
    """Take what lies inside all the planes (n, d: inside where n.p > d) out of the masked triangles. Gives back what stays and what comes off, both closed where they were cut; gap: how far what comes off is trimmed back from each plane."""
    ks = [k for k in NAMES if k in g]; w = [g[k].shape[1] for k in ks]; A = np.concatenate([g[k] for k in ks], 1).astype(np.float64); at = {k: slice(sum(w[:i]), sum(w[:i + 1])) for i, k in enumerate(ks)}
    planes = [(unit(n), float(d)) for n, d in planes]

    def split(poly, n, d):
        s = [float(n @ v[:3]) - d for v in poly]; a, b = [], []
        for i, v in enumerate(poly):
            j = (i + 1) % len(poly); u = poly[j]
            if s[i] >= 0: a.append(v)
            if s[i] <= 0: b.append(v)
            if s[i] * s[j] < 0: m = v + (u - v) * (s[i] / (s[i] - s[j])); a.append(m); b.append(m)
        return a if len(a) > 2 else None, b if len(b) > 2 else None

    def run(pl, want):
        inside, rest = [], []
        for t in g['I'][mask]:
            p = [A[i] for i in t]
            for n, d in pl:
                p, q = split(p, n, d)
                if q is not None: rest.append(q)
                if p is None: break
            if p is not None: inside.append(p)
        keep = inside if want else rest; fan = [np.array([p[0], p[i], p[i + 1]]) for p in keep for i in range(1, len(p) - 1)]
        for (n, d) in pl if cap else []:   # close it: the outline the cut left in each plane, filled
            E = [(p[i], p[(i + 1) % len(p)]) for p in inside for i in range(len(p)) if abs(n @ p[i][:3] - d) < 1e-6 and abs(n @ p[(i + 1) % len(p)][:3] - d) < 1e-6]
            for n2, d2 in pl:   # where two cuts meet, the outline of each runs from the upper skin straight to the lower one
                if n2 is n: continue
                c = [v for e in E for v in e if abs(n2 @ v[:3] - d2) < 1e-6]; t = np.cross(n, n2)
                if c: c.sort(key=lambda v: t @ v[:3]); c = [v for i, v in enumerate(c) if not i or t @ (v - c[i - 1])[:3] > 1e-5]; E += [(c[i], c[i + 1]) for i in range(0, len(c) - 1, 2)]
            if len(E) < 3: continue
            e1 = unit(np.cross(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0])); e2 = np.cross(n, e1); V = [v for e in E for v in e]; two = np.array([[e1 @ v[:3], e2 @ v[:3]] for v in V]); two = [Vector(two[np.argmax(np.linalg.norm(two - p, axis=1) < 5e-4)]) for p in two]   # the shells have hairline gaps
            r = delaunay_2d_cdt(two, [(2 * i, 2 * i + 1) for i in range(len(E))], [], 1, 1e-5); m = -n if want else n; full = 0
            for f in r[2]:
                q = np.array([V[r[3][i][0]].copy() if r[3][i] else np.r_[e1 * r[0][i][0] + e2 * r[0][i][1] + n * d, V[0][3:]] for i in f]); q[:, at['N']] = m
                if np.dot(np.cross(q[1, :3] - q[0, :3], q[2, :3] - q[0, :3]), m) < 0: q = q[[0, 2, 1]]
                fan.append(q); full += np.linalg.norm(np.cross(q[1, :3] - q[0, :3], q[2, :3] - q[0, :3])) / 2
            print('   cap', 'moving' if want else 'fixed', 'n', n.round(2), len(E), 'edges', len(r[2]), 'triangles', round(full, 4), 'm2')
        if not fan: return None
        F = np.concatenate(fan); u, J = np.unique(np.round(F * 4096).astype(np.int64), axis=0, return_inverse=True); first = np.full(len(u), -1); first[J.ravel()[::-1]] = np.arange(len(F))[::-1]; F = F[first]
        o = {k: F[:, at[k]] for k in ks}; o['N'] = unit(o['N']); J = J.reshape(-1, 3); o['I'] = J[(J[:, 0] != J[:, 1]) & (J[:, 1] != J[:, 2]) & (J[:, 2] != J[:, 0])]; o['mat'] = g['mat']; return o
    stay = run(planes, False); off = run([(n, d + (gap[i] if i < len(gap) else 0)) for i, (n, d) in enumerate(planes)], True)
    return join([part(g, ~mask), stay]), off


mirror = lambda p: [-p[0], *p[1:]]


def vane(name, g, at, axis, **turn): g = dict(g); g['P'] = g['P'] - at; print(name, 'at', np.round(at, 3), 'axis', unit(axis).round(3), len(g['I']), 'triangles'); return dict(name=name, g=g, at=[float(v) for v in at], axis=[float(v) for v in unit(axis)], turn=turn)


def coned(S):
    """Cut the tail cone off at z0, close what is left with a ring, and keep the cone: the shadow and what the aircraft runs into still need it."""
    off = []
    for s, g in enumerate(S):
        if g['mat'] != 'flat': continue
        for x in CONE['x']:
            c = g['P'][g['I']].mean(1); r = np.hypot(c[:, 0] - x, c[:, 1] - CONE['y']); t, lo, hi = pieces(g); m = (r < 0.78) & (c[:, 2] > CONE['z0'] - 0.8)
            if key == 'peregrine': m &= (hi[t][:, 0] < 0.8) & (lo[t][:, 1] < -1.5)
            g, o = cut(g, m, [((0, 0, 1), CONE['z0'])], cap=False); off.append(o)
        S[s] = g
    return join(off)


# ---------------------------------------------------------------- the nozzle
def petal(fine=True):
    """One petal of the nozzle and the seals that reach under its neighbours, standing at its hinge: x outward, z aft, closed as at cruising power."""
    n, r0, r1, L = CONE['n'], CONE['r0'] - 0.012, CONE['r1'], CONE['L']; phi = np.pi / n; P, N, C, A, I = [], [], [], [], []
    sm = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    outer = lambda s: r0 + (r1 - r0) * (0.35 * s + 0.65 * s ** 1.9)                                     # the cone's own line: full at the hinge, steeper toward the end
    inner = lambda s: np.interp(s, [0, 0.08, 0.2, 0.3, 0.36, 0.42, 0.5, 1], [r0 - 0.035, r0 - 0.05, r0 * 0.76, r0 * 0.585, r0 * 0.535, r0 * 0.53, r0 * 0.54, r1 - 0.045])   # in to the throat, then out again
    so = np.array([0, 0.03, 0.15, 0.32, 0.5, 0.68, 0.85, 0.96, 1]) if fine else np.array([0, 0.35, 0.7, 1]); si = np.array([0, 0.1, 0.2, 0.3, 0.36, 0.43, 0.6, 0.8, 0.95, 1]) if fine else np.array([0, 0.22, 0.38, 1])
    rnd = np.random.default_rng(5)

    def sheet(grid, want, col, ao):                                                                       # a grid of points [along][across] with its normals turned to `want`
        g = np.array(grid); du = np.gradient(g, axis=0); dv = np.gradient(g, axis=1); m = unit(np.cross(du, dv)); flip = np.sum(m * want(g)) < 0; m = -m if flip else m; a, b = g.shape[:2]; k = len(P)
        for i in range(a):
            for j in range(b): P.append(g[i, j]); N.append(m[i, j]); C.append(col(i, j)); A.append(ao(i, j))
        for i in range(a - 1):
            for j in range(b - 1): q = [k + i * b + j, k + (i + 1) * b + j, k + (i + 1) * b + j + 1, k + i * b + j + 1]; q = q if not flip else q[::-1]; I.extend([[q[0], q[1], q[2]], [q[0], q[2], q[3]]])
    pt = lambda r, th, s: [r * np.cos(th) - (CONE['r0'] - 0.012), r * np.sin(th), s * L]
    steel = np.array([0.155, 0.148, 0.142]); straw = np.array([0.21, 0.165, 0.11]); blue = np.array([0.105, 0.115, 0.15]); soot = np.array([0.035, 0.032, 0.03]); clay = np.array([0.33, 0.29, 0.24])

    def outside(s, edge): c = steel + (straw - steel) * 0.75 * np.exp(-((s - 0.42) / 0.13) ** 2) + (blue - steel) * 0.9 * np.exp(-((s - 0.66) / 0.12) ** 2); return (c + (soot - c) * (0.85 * sm(0.74, 1, s) + 0.25 * sm(0.1, 0, s))) * (0.82 if edge else 1)
    inside = lambda s: clay * 0.75 + (soot - clay * 0.75) * (sm(0.97, 0.4, s) * 0.8 + 0.18 * sm(0.9, 1, s))    # pale lining, blackened toward the throat
    deep = lambda s: 0.05 + 0.5 * sm(0.34, 1, s) ** 1.3
    # [from, to] in half pitches at the hinge and at the end, how far under the petal's face, points across
    bars = [((-0.8, 0.8), (-0.8, 0.8), 0, 5 if fine else 2), ((-1.12, -0.7), (-1.6, -0.6), 0.008, 2), ((0.7, 1.12), (0.6, 1.6), 0.0145, 2)]
    for (a0, b0), (a1, b1), d, m in bars:
        lz = 1 - 2 * d                                                                                  # the seals end a little short of the petals: two end faces in one plane flicker
        for s, R, sg, col, ao in ((so, outer, -1, outside, None), (si, inner, 1, lambda s, e: inside(s), deep)):
            grid = []; u = np.linspace(0, 1, m) if m != 5 else np.array([0, 0.07, 0.5, 0.93, 1])
            for q in s: a, b = a0 + (a1 - a0) * q, b0 + (b1 - b0) * q; grid.append([pt(R(q) + sg * (d + (0.006 if m == 5 and j in (0, 4) else 0)), (a + (b - a) * v) * phi, q * lz) for j, v in enumerate(u)])
            sheet(grid, lambda g, sg=sg: np.stack([np.full(g.shape[:2], -sg), 0 * g[..., 0], 0 * g[..., 0]], -1), lambda i, j, s=s, col=col, d=d: col(s[i], d > 0) * (0.9 if d else 1), (lambda i, j, s=s, ao=ao, d=d: ao(s[i]) * (0.7 if d else 1)) if ao else (lambda i, j, d=d: 0.55 if d else 0.95))
        for end in (0, 1):                                                                              # its two long edges
            if d and end == (0 if a0 > 0 else 1): continue                                              # the seal's inner edge is hidden under the petal
            s = np.union1d(so, si); th = [((a0, b0)[end] + ((a1, b1)[end] - (a0, b0)[end]) * q) * phi for q in s]; grid = [[pt(outer(q) - d - (0 if d else 0.006), t, q * lz), pt(inner(q) + d + (0 if d else 0.006), t, q * lz)] for q, t in zip(s, th)]
            sheet(grid, lambda g, e=end: np.stack([0 * g[..., 0], np.full(g.shape[:2], 1 if e else -1), 0 * g[..., 0]], -1), lambda i, j: soot * 1.5, lambda i, j: 0.3)
        e = [[pt(outer(1) - d, v * phi, lz) for v in np.linspace(a1, b1, m)], [pt(inner(1) + d, v * phi, lz) for v in np.linspace(a1, b1, m)]]; sheet(e, lambda g: np.stack([0 * g[..., 0], 0 * g[..., 0], np.ones(g.shape[:2])], -1), lambda i, j: soot * 1.3 if i == 0 else soot * 2, lambda i, j: 0.7)
    return dict(P=np.array(P), N=np.array(N), C=np.c_[np.array(C), np.ones(len(C))], A=np.array(A), I=np.array(I), mat='nozzle')


def collar(x, fine=True):
    """What the petals hang in: a band round the cut, and the wall behind it, so that nobody looks past the petals into an empty fuselage."""
    k = 48 if fine else 20; r = CONE['r0']; ring = [(r + 0.004, -0.05, 1, 0, 0.9), (r + 0.004, 0.018, 1, 0, 0.9), (r - 0.004, 0.024, 0.7, 0.7, 0.8), (r - 0.03, 0.01, 0, 1, 0.3), (r - 0.075, -0.06, 0, 1, 0.08)]; P, N, C, A, I = [], [], [], [], []
    for i in range(k):
        t = i / k * 2 * np.pi
        for rr, z, nr, nz, a in ring: P.append([x + rr * np.cos(t), CONE['y'] + rr * np.sin(t), CONE['z0'] + z]); N.append([nr * np.cos(t), nr * np.sin(t), nz]); C.append([0.12, 0.115, 0.11, 1]); A.append(a)
        for j in range(len(ring) - 1): a, b = i * len(ring) + j, (i + 1) % k * len(ring) + j; I += [[a, b + 1, a + 1], [a, b, b + 1]]
    return dict(P=np.array(P), N=unit(N), C=np.array(C), A=np.array(A), I=np.array(I), mat='nozzle')


def ringed(p):
    """All petals in their places, for the shade they throw on one another and on the tail."""
    l = []
    for x in CONE['x']:
        for i in range(CONE['n']): t = i / CONE['n'] * 2 * np.pi; c, s = np.cos(t), np.sin(t); M = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); l.append(dict(P=(p['P'] + [CONE['r0'] - 0.012, 0, 0]) @ M.T + [x, CONE['y'], CONE['z0']], N=p['N'] @ M.T, I=p['I'], mat='nozzle'))
    return join(l)


# ---------------------------------------------------------------- shade
def bake(P, N, I, rays=192, reach=3.0):
    f = f'{out}/_bake.bin'
    with open(f, 'wb') as o: np.array([len(P), len(I)], np.int32).tofile(o); P.astype(np.float32).tofile(o); N.astype(np.float32).tofile(o); np.zeros((len(P), 2), np.float32).tofile(o); I.astype(np.uint32).tofile(o)
    subprocess.run([os.environ['BAKE'], f, f'{out}/_bake', str(rays), str(reach)], check=True, stdout=subprocess.DEVNULL); return np.fromfile(f'{out}/_bake.ao', np.float32)


def painted(C, N):
    """The condor's two greys (`repaint` in sketchfab.mjs) laid on anew: the sheets that were inside out had the underside's on top, and the rear deck came in no paint at all."""
    two = np.array([[0.188, 0.216, 0.243], [0.353, 0.38, 0.408]]); k = np.any([np.abs(C[:, :3] - c).max(1) < 0.01 for c in (*two, 0.8)], 0); C[k, :3] = two[(N[k, 1] < -0.25).astype(int)]


def outward(S):
    """Turn round what is inside out: the condor's leading-edge extensions and tailplanes, the frame of the peregrine's canopy. A sheet whose back sees far more sky than its front was put in the wrong way, and came out lit from below and black in the shade."""
    W = join([dict(P=g['P'], N=g['N'], I=g['I'], mat='') for g in S if g['mat'] not in ('canopy_glass', 'side_color')])
    for g in S:
        _, inv = np.unique(np.round(g['P'] * 500).astype(int), axis=0, return_inverse=True); J = inv.ravel()[g['I']]; n = len(J); d = {}   # triangles hang together where they share an edge and run the same way round
        for k in range(3):
            for t in range(n): d.setdefault((J[t, k], J[t, (k + 1) % 3]), []).append(t)
        two = [(k[0], m[0]) for (a, b), k in d.items() for m in [d.get((b, a), ())] if len(k) == len(m) == 1]; r, c = np.array(two or [(0, 0)]).T; _, lab = connected_components(coo_matrix((np.ones(len(r)), (r, c)), shape=(n, n)), directed=False)
        T = g['P'][g['I']]; x = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); area = np.linalg.norm(x, axis=1) / 2; x = unit(x); mid = T.mean(1); ao = bake(np.concatenate([W['P'], mid, mid]), np.concatenate([W['N'], x, -x]), W['I'], 64)[len(W['P']):]
        size = np.bincount(lab, area) + 1e-12; gain = np.bincount(lab, area * (ao[n:] - ao[:n])) / size; m = ((gain > 0.3) & (size > 0.35))[lab]
        if not m.any(): continue
        print('   turned round:', g['mat'], m.sum(), 'triangles', area[m].sum().round(1), 'm2'); q = part(g, m); q['N'] = -q['N']; q['I'] = q['I'][:, ::-1]; g.update(join([part(g, ~m), q]))


def calm(g, lo, hi, r=0.22):
    """The peregrine's intake is a fan of long thin triangles whose normals jump by up to 24 degrees from one to the next. Inside the box each takes the mean of the surface round it, edges left alone. (The dark stripes once seen there were the sun's shadow map, see cast() in gfx.js, not these.)"""
    P, N = g['P'], g['N']; near = np.nonzero(((np.abs(P) * [1, 0, 0] + P * [0, 1, 1] > np.array(lo) - r) & (np.abs(P) * [1, 0, 0] + P * [0, 1, 1] < np.array(hi) + r)).all(1))[0]
    if not len(near): return
    T = P[g['I']]; x = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); w = np.zeros(len(P)); [np.add.at(w, g['I'][:, k], np.linalg.norm(x, axis=1)) for k in range(3)]; out_ = N.copy(); p, n, w = P[near], N[near], w[near]; q = np.abs(p) * [1, 0, 0] + p * [0, 1, 1]; most = 0
    for i in np.nonzero(((q > lo) & (q < hi)).all(1))[0]: k = w * np.exp(-((p - p[i]) ** 2).sum(1) / (r * r / 4)) * (n @ n[i] > 0.9); out_[near[i]] = unit((n * k[:, None]).sum(0) + n[i] * 1e-9); most = max(most, np.degrees(np.arccos(min(1, out_[near[i]] @ n[i]))))
    g['N'] = out_; print('   calmed:', g['mat'], len(near), 'points, at most', round(most, 1), 'degrees')


def shaded(S, world, rounds=0, tol=0.1, short=0.07):
    """Each shape's share of open sky, point by point; an edge is halved where the shade in its middle is not what its two ends say (256 rays: with 96 their own scatter halved a quarter of all edges for nothing)."""
    W = join([dict(P=g['P'], N=g['N'], I=g['I'], mat='') for g in world])
    for r in range(rounds + 1):
        last = r == rounds; ext, n0 = [], 0; E = []
        for g in S:
            e = np.sort(np.concatenate([g['I'][:, [0, 1]], g['I'][:, [1, 2]], g['I'][:, [2, 0]]]), 1); e = np.unique(e, axis=0); E.append(e)
            ext.append((g['P'], g['N'])); ext.append(((g['P'][e[:, 0]] + g['P'][e[:, 1]]) / 2, unit(g['N'][e[:, 0]] + g['N'][e[:, 1]])))
        ao = bake(np.concatenate([W['P']] + [p for p, _ in ext]), np.concatenate([W['N']] + [n for _, n in ext]), W['I'], 256); at = len(W['P'])
        for s, g in enumerate(S):
            n, e = len(g['P']), E[s]; a = ao[at:at + n]; m = ao[at + n:at + n + len(e)]; at += n + len(e); g['A'] = a
            if last: continue
            # the middle is judged where edges meet: points that stand in one place count as one, or the surface would tear
            key3 = np.round((g['P'][e[:, 0]] + g['P'][e[:, 1]]) / 2 * 2000).astype(int); _, inv = np.unique(key3, axis=0, return_inverse=True); inv = inv.ravel()
            bad = (np.abs(m - (a[e[:, 0]] + a[e[:, 1]]) / 2) > tol) & (np.linalg.norm(g['P'][e[:, 0]] - g['P'][e[:, 1]], axis=1) > short * 2); any_ = np.zeros(inv.max() + 1, bool); np.logical_or.at(any_, inv, bad); bad = any_[inv]
            mid = {}; new = []
            for i in np.nonzero(bad)[0]: mid[(e[i, 0], e[i, 1])] = n + len(new); new.append(i)
            if not new: continue
            for k in NAMES:
                if k in g: v = (g[k][e[new, 0]] + g[k][e[new, 1]]) / 2; g[k] = np.concatenate([g[k], unit(v) if k == 'N' else v])
            J = []
            for t in g['I']:
                q = [mid.get((min(t[i], t[(i + 1) % 3]), max(t[i], t[(i + 1) % 3]))) for i in range(3)]; c = sum(v is not None for v in q)
                if c == 0: J.append(t)
                elif c == 3: J += [[t[0], q[0], q[2]], [q[0], t[1], q[1]], [q[2], q[1], t[2]], [q[0], q[1], q[2]]]
                elif c == 1: i = next(i for i in range(3) if q[i] is not None); J += [[t[i], q[i], t[(i + 2) % 3]], [q[i], t[(i + 1) % 3], t[(i + 2) % 3]]]
                else: i = next(i for i in range(3) if q[i] is None); a_, b_, c_ = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; m1, m2 = q[(i + 1) % 3], q[(i + 2) % 3]; J += [[a_, b_, m1], [a_, m1, m2], [m2, m1, c_]]
            g['I'] = np.array(J)
        print('   shade', r, 'triangles', sum(len(g['I']) for g in S))
    return S


# ---------------------------------------------------------------- the two aircraft
def peregrine_parts(S):
    """Tailplanes, rudder and flaperons are loose pieces of this model: take them out whole."""
    s = next(i for i, g in enumerate(S) if g['mat'] == 'flat'); g = S[s]; t, lo, hi = pieces(g); V = []; c = (lo + hi) / 2
    R = (lo[:, 0] > 1.0) & (lo[:, 2] > 4.4) & (hi[:, 1] < -0.85); L = (hi[:, 0] < -1.0) & (lo[:, 2] > 4.4) & (hi[:, 1] < -0.85); F = (np.abs(c[:, 0]) < 0.05) & (lo[:, 2] > 5.6) & (lo[:, 1] > -0.1); big = lambda m: np.nonzero(m)[0][np.argmax((hi - lo)[m].prod(1) + (hi - lo)[m].max(1) * 1e-3)]
    fr = (lo[:, 0] > 1.0) & (np.abs(lo[:, 2] - 2.57) < 0.1) & (hi[:, 0] > 3.3); fl = (hi[:, 0] < -1.0) & (np.abs(lo[:, 2] - 2.57) < 0.1) & (lo[:, 0] < -3.3)
    for name, m, sg in (('tail_r', R, 1), ('tail_l', L, -1)):
        q = part(g, m[t]); b = big(m); i = np.abs(q['P'][:, 0]); root, tip = q['P'][i < 1.2], q['P'][(i > 2.5) & (i < 2.72)]; at = np.array([sg * 1.06, root[:, 1].mean(), root[:, 2].min() + 0.52 * np.ptp(root[:, 2])]); V.append(vane(name, q, at, [1, sg * (tip[:, 1].mean() - root[:, 1].mean()) / 1.55, 0], de=-1, da=-0.5 * sg))
    q = part(g, F[t]); y = q['P'][:, 1]; a, b = q['P'][y < y.min() + 0.12], q['P'][y > y.max() - 0.12]; a, b = a[a[:, 2].argmin()], b[b[:, 2].argmin()]; V.append(vane('rudder', q, np.array([0, a[1], a[2] + 0.03]), [0, b[1] - a[1], b[2] - a[2]], dr=1))
    for name, m, sg in (('flap_r', fr, 1), ('flap_l', fl, -1)):
        q = part(g, m[t]); i = np.abs(q['P'][:, 0]); a, b = q['P'][i < i.min() + 0.05], q['P'][i > i.max() - 0.05]; a0, b0 = a[:, 2].min(), b[:, 2].min(); V.append(vane(name, q, np.array([a[0, 0], a[:, 1].mean(), a0 + 0.03]), sg * np.array([b[0, 0] - a[0, 0], b[:, 1].mean() - a[:, 1].mean(), b0 - a0]), da=-sg, flaps=0.35))
    for v in V: m = {'tail_r': R, 'tail_l': L, 'rudder': F, 'flap_r': fr, 'flap_l': fl}[v['name']]; assert m.any(), v['name']
    S[s] = part(g, ~(R | L | F | fr | fl)[t]); return S, V


def condor_parts(S):
    """This model is a few large shells: flaps, ailerons, rudders and tailplanes are cut out of them along the joints its paint shows (panels.js, `joints`)."""
    s = next(i for i, g in enumerate(S) if g['mat'] == 'flat'); g = S[s]; V = []
    def strip(g, name, sg, pts, mask, gap, turn):   # pts: the two ends of a hinge; everything aft of it between them comes off
        a, b = (np.array(p, float) for p in pts); along = unit(b - a); n = np.array([-along[2], 0, along[0]]) if abs(along[1]) < 0.5 else np.array([0, -along[2], along[1]]); n = unit(n)
        T = g['P'][g['I']] * [sg, 1, 1]; turned = lambda v: np.array(v) * [sg, 1, 1]
        g, o = cut(g, mask(T), [(turned(n), n @ a), (turned(along), along @ a), (turned(-along), -along @ b)], gap); q = o['P'] * [sg, 1, 1]; f = q[q @ n - n @ a < gap[0] + 0.02]; u = f @ along   # the front face of what came off: the hinge runs through its middle
        p0, p1 = ((e.max(0) + e.min(0)) / 2 for e in (f[u < u.min() + 0.04], f[u > u.max() - 0.04])); ax = (p1 - p0) * [1, sg, sg] if n[1] == 0 else (p1 - p0) * [sg, 1, 1]
        V.append(vane(name, o, p0 * [sg, 1, 1] + [0, 0, 0.012], ax, **turn)); return g
    wing = lambda T: (T[..., 0].max(1) > 1.45) & (T[..., 1].max(1) < -0.45) & (T[..., 1].min(1) > -1.1) & (T[..., 2].max(1) > 3.5) & (T[..., 2].min(1) > 1.5) & (T[..., 2].max(1) < 5.3)
    fin = lambda T: (T[..., 1].max(1) > -0.5) & (T[..., 1].min(1) > -0.75) & (T[..., 2].max(1) > 6.2) & (T[..., 0].min(1) > 0.9)
    for sg, k in ((1, 'r'), (-1, 'l')):
        g = strip(g, 'flap_' + k, sg, [(1.62, 0, 3.62), (4.9, 0, 3.72)], wing, (0.012, 0.008, 0.008), dict(da=-0.35 * sg, flaps=0.55))
        g = strip(g, 'aileron_' + k, sg, [(4.96, 0, 3.725), (6.7, 0, 3.85)], wing, (0.012, 0.008, 0.008), dict(da=-sg, flaps=0.25))
        g = strip(g, 'rudder_' + k, sg, [(0, -0.3, 6.353), (0, 1.62, 6.9)], fin, (0.012, 0.008, 0.008), dict(dr=1))
        T = g['P'][g['I']] * [sg, 1, 1]; g, o = cut(g, (T[..., 2].min(1) > 5.5) & (T[..., 1].max(1) < -0.84) & (T[..., 1].min(1) > -1.06) & (T[..., 0].max(1) > 1.19), [((sg, 0, 0), 1.19)], (0.015,)); q = o['P'] * [sg, 1, 1]; root, tip = q[q[:, 0] < 1.25], q[q[:, 0] > 3.5]
        V.append(vane('tail_' + k, o, np.array([sg * 1.19, root[:, 1].mean(), root[:, 2].min() + 0.5 * np.ptp(root[:, 2])]), [1, sg * (tip[:, 1].mean() - root[:, 1].mean()) / (tip[:, 0].mean() - 1.2), 0], de=-1, da=-0.5 * sg))
    S[s] = g; return S, V


def write(tag, g):
    d = {}
    for k in ('P', 'N', 'U', 'C', 'A'):
        if k in g: np.ascontiguousarray(g[k] if k != 'C' else g[k][:, :3], np.float32).tofile(f'{out}/{tag}.{k}'); d[k] = 1
    np.asarray(g['I'], np.uint32).tofile(f'{out}/{tag}.I'); return dict(tag=tag, mat=g['mat'], has=d)


if __name__ == '__main__':
    head = dict(cone=CONE, prims=[], vanes=[]); see = lambda S: [g for g in S if g['mat'] not in ('canopy_glass', 'side_color')]; P_ = petal(), petal(False)
    for w, node in enumerate(('hi', 'lo', 'far')):
        S = load(node); outward(S); [calm(g, (0.3, -2.3, -3.6), (1.3, -0.95, 0.2)) for g in S if key == 'peregrine']; [painted(g['C'], g['N']) for g in S if key == 'condor']; V = []; cone = None; print('==', node, sum(len(g['I']) for g in S))
        if node != 'far': cone = coned(S)
        if node == 'hi': S, V = globals()[key + '_parts'](S)
        rings = [collar(x, node == 'hi') for x in CONE['x']] if cone else []; world = see(S) + [dict(v['g'], P=v['g']['P'] + v['at']) for v in V] + rings + ([ringed(P_[1])] if cone else [])
        moved = [dict(v['g'], P=v['g']['P'] + v['at']) for v in V]; shaded(see(S) + moved, world, 4 if node == 'hi' else 0)
        for v, m in zip(V, moved): v['g'] = dict(m, P=m['P'] - v['at'])
        for i, g in enumerate(S + ([join(rings)] if rings else [])):
            if 'A' not in g: g['A'] = np.ones(len(g['P']))
            if g['mat'] == 'nozzle': g['A'] = np.concatenate([r['A'] for r in rings])
            head['prims'].append(dict(write(f'{node}{i}', g), node=node))
        if node == 'lo': head['prims'].append(dict(write('cone', cone), node='cone'))
        for v in V: head['vanes'].append(dict(write('v_' + v['name'], v['g']), **{k: v[k] for k in ('name', 'at', 'axis', 'turn')}))
    for n, p in zip(('petal_hi', 'petal_lo'), P_): head['prims'].append(dict(write(n, p), node=n)); print(n, len(p['I']))
    json.dump(head, open(f'{out}/head.json', 'w')); print(json.dumps(dict(cone=CONE)))
