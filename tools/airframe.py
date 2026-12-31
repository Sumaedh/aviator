# What the aircraft tools share (warbird.py, warpaint.py, bomber.py, bomberpaint.py): reading a dumped model, cutting and joining shapes, plain shapes, the unwrap, texels and noise.
import os, json, subprocess, numpy as np, cv2, xatlas, scipy.sparse as sp, scipy.sparse.csgraph as cg, numba as nb, trimesh; tm = trimesh.creation
black, alu, steel, dark, chrome, rubber = [0.035, 0.036, 0.038], [0.42, 0.43, 0.44], [0.3, 0.3, 0.31], [0.012, 0.012, 0.012], [0.6, 0.61, 0.62], [0.02, 0.02, 0.021]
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
    m = weld(m); f = f'/tmp/bake/{os.getpid()}_thin.bin'; open(f, 'wb').write(np.array([len(m['P']), len(m['T'])], np.int32).tobytes() + m['P'].astype(np.float32).tobytes() + m['N'].astype(np.float32).tobytes() + m['T'].astype(np.uint32).tobytes())
    subprocess.run(['node', os.environ.get('THIN', 'thin.mjs'), f, str(most), str(err)], check=True); m = dict(m, T=np.fromfile(f + '.idx', np.uint32).reshape(-1, 3).astype(int)); return part(m, np.ones(len(m['T']), bool))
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
def flip(m): return dict(m, P=m['P'] * [-1, 1, 1], N=m['N'] * [-1, 1, 1], T=m['T'][:, ::-1])
# (xatlas joins pieces whose corners share a place on the sheet, such as a part and its mirror image: each piece is handed over in a square of its own)
def unwrap(m, size=2048, pad=5, narrow=lambda c: 0.0085):   # narrow: how thin the edge of a step in the sheet may be before it is one, in metres
    P, T = m['P'], m['T']; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); area = np.linalg.norm(fn, axis=1); u = fn / (area[:, None] + 1e-20); _, W = np.unique(np.round(P * 2e4).astype(np.int64), axis=0, return_inverse=True); t = W.ravel()[T]; nt = len(T)
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); f = np.tile(np.arange(nt), 3); o = np.lexsort(e.T[::-1]); e, f = e[o], f[o]; same = np.all(e[1:] == e[:-1], 1); a, b = f[:-1][same], f[1:][same]; lie = (u[a] * u[b]).sum(1); ok = lie > 0.8
    gs = cg.connected_components(sp.coo_matrix((np.ones(ok.sum()), (a[ok], b[ok])), (nt, nt)), False)[1]; pt = np.zeros((t.max() + 1, 3)); pt[t] = P[T]; le = np.linalg.norm(pt[e[:-1][same][:, 0]] - pt[e[:-1][same][:, 1]], axis=1); rim = np.bincount(gs, np.linalg.norm(pt[t] - pt[np.roll(t, -1, 1)], axis=2).sum(1)) - 2 * np.bincount(gs[a[ok]], le[ok], gs.max() + 1)
    c = P[T].mean(1); w = (np.bincount(gs, area) / np.maximum(rim, 1e-9))[gs]; step = w < narrow(c); print('edges of steps in the sheet:', step.sum(), 'triangles,', round(area[step].sum() / 2 / 0.005, 1), 'metres or so'); ok = (lie > 0.6) & ~step[a] & ~step[b]; a, b = a[ok], b[ok]   # those stay pieces of their own: warpaint.py gives them one dark texel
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
    off = np.zeros((g.max() + 1, 2)) + 1e9; np.minimum.at(off, q[:, 1], uv); side_ = int(np.ceil(np.sqrt(g.max() + 1))); uv = uv - off[q[:, 1]] + np.stack([q[:, 1] % side_, q[:, 1] // side_], 1) * 45.0; at_ = xatlas.Atlas(); at_.add_uv_mesh(uv.astype(np.float32), Tn.astype(np.uint32)); pk = xatlas.PackOptions(); pk.padding = pad; pk.resolution = size
    at_.generate(xatlas.ChartOptions(), pk); V, T2, UV = at_[0]; w, h = at_.width, at_.height; UV = UV * [w, h] / max(w, h); print(f'{area.sum() / 2:.1f} square metres in {g.max() + 1} pieces ({(np.bincount(g, area / 2) > 0.3).sum()} large), used {at_.utilization:.2f}, {w} by {h}'); return vi[V], T2.astype(int), UV
@nb.njit(cache=True)
def raster(UV, T, S):   # the triangle under each texel, and where in it; a texel's width past every edge too, where nothing else lies
    who = np.full((S, S), -1, np.int32); wa = np.zeros((S, S), np.float32); wb = np.zeros((S, S), np.float32)
    for grow in (0.0, 0.9):
        for t in range(len(T)):
            a, b, c = UV[T[t, 0]] * S, UV[T[t, 1]] * S, UV[T[t, 2]] * S; det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(det) < 1e-9: continue
            la, lb, lc = np.hypot(b[0] - c[0], b[1] - c[1]) / abs(det) * grow, np.hypot(a[0] - c[0], a[1] - c[1]) / abs(det) * grow, np.hypot(b[0] - a[0], b[1] - a[1]) / abs(det) * grow
            for y in range(max(0, int(min(a[1], b[1], c[1]) - 1.5)), min(S, int(max(a[1], b[1], c[1]) + 2.5))):
                for x in range(max(0, int(min(a[0], b[0], c[0]) - 1.5)), min(S, int(max(a[0], b[0], c[0]) + 2.5))):
                    if who[y, x] >= 0: continue
                    px, py = x + 0.5 - a[0], y + 0.5 - a[1]; v = (px * (c[1] - a[1]) - py * (c[0] - a[0])) / det; w = (py * (b[0] - a[0]) - px * (b[1] - a[1])) / det; u = 1 - v - w
                    if u >= -la and v >= -lb and w >= -lc: who[y, x] = t; wa[y, x] = v; wb[y, x] = w
    return who, wa, wb
@nb.njit(cache=True, parallel=True, fastmath=True)
def noise(x, y, z, sx, sy, sz, seed):   # smooth noise at a place on the aircraft, 0 to 1; sx, sy, sz: lumps a metre
    np.random.seed(seed); R = np.empty((64, 64, 64), np.float32)
    s = np.uint32(seed * 7919 + 12345)
    for i in range(64):
        for j in range(64):
            for k in range(64): s ^= np.uint32(s << 13); s ^= np.uint32(s >> 17); s ^= np.uint32(s << 5); R[i, j, k] = (s & 0xffffff) / 16777216.0
    o = np.empty(len(x), np.float32)
    for q in nb.prange(len(x)):
        a, b, c = x[q] * sx + 7100.3, y[q] * sy + 7100.7, z[q] * sz + 7100.1; i, j, k = int(a), int(b), int(c); a -= i; b -= j; c -= k; a, b, c = a * a * (3 - 2 * a), b * b * (3 - 2 * b), c * c * (3 - 2 * c); v = 0.0
        for d in range(8): u, w, e = d & 1, (d >> 1) & 1, d >> 2; v += R[(i + u) & 63, (j + w) & 63, (k + e) & 63] * (a if u else 1 - a) * (b if w else 1 - b) * (c if e else 1 - c)
        o[q] = v
    return o
ss = lambda a, b, v: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1)); hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
