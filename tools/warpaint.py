# Paints the two propeller fighters from nothing: every texel knows where on the aircraft it lies (metres), so panel joints, rivets, chips, soot and markings are worked out there.
#   python3 warpaint.py swift bake          once after warbird.py: which texel lies where, and how much sky it sees (BAKE= the compiled bake.c). Leaves /tmp/bake/swift_texels.npz and shades the vertex-coloured parts
#   python3 warpaint.py swift [scheme ...]  standard: /tmp/bake/swift_{base,normal,orm}.png for warbird.mjs. Any other: assets/skins/swift_<scheme>.webp (OUT= another folder)
import sys, os, json, subprocess, numpy as np, cv2, numba as nb
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
name, what = sys.argv[1], sys.argv[2:] or ['standard']; F = f'/tmp/bake/{name}'; SIZE = 2048; D = dict(np.load(F + '_parts.npz')); swift = name == 'swift'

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
        a, b, c = x[q] * sx + 700.3, y[q] * sy + 700.7, z[q] * sz + 700.1; i, j, k = int(a), int(b), int(c); a -= i; b -= j; c -= k; a, b, c = a * a * (3 - 2 * a), b * b * (3 - 2 * b), c * c * (3 - 2 * c); v = 0.0
        for d in range(8): u, w, e = d & 1, (d >> 1) & 1, d >> 2; v += R[(i + u) & 63, (j + w) & 63, (k + e) & 63] * (a if u else 1 - a) * (b if w else 1 - b) * (c if e else 1 - c)
        o[q] = v
    return o

if what[0] == 'bake':
    T = D['T'][D['T'].max(1) < int(D['skin'])]; m = len(D['P']); cr = lambda P: np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1) / 2
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); g = connected_components(coo_matrix((np.ones(len(e)), e.T), (m, m)), False)[1]; e, k = np.unique(e, axis=0, return_counts=True); e = e[k == 1]
    c = D['P']; w = (2 * np.bincount(g[T[:, 0]], cr(c), m) / np.maximum(np.bincount(g[e[:, 0]], np.linalg.norm(c[e[:, 0]] - c[e[:, 1]], axis=1), m), 1e-9))[g]; thin = w < np.where(np.abs(c[:, 2] + 2.137) < 0.032, 0.05, np.where((np.abs(c[:, 0]) < 2.2) & (np.abs(c[:, 2] + 0.25) < 0.86) & (c[:, 1] < -0.3) | (np.abs(c[:, 2] + 1.61) < 0.09), 0.021, 0.0085)) * (1 if name == 'swift' else 0) + 0.0085 * (name != 'swift'); thin[T] = thin[T] & (thin[T].all(1))[:, None]   # the edges of steps in the sheet, narrower than a texel or two: they all take one dark texel, or they shine as bright hairs
    keep = ~thin[T[:, 0]]; who, wa, wb = raster(D['U'].astype(np.float64), T[keep].astype(np.int64), SIZE); T = T[keep]; free = cv2.distanceTransform(np.pad((who < 0).astype(np.uint8), 1), cv2.DIST_L2, 5)[1:-1, 1:-1]; sy, sx = np.unravel_index(free.argmax(), free.shape); assert free.max() > 10; D['U'][:int(D['skin'])][thin[:int(D['skin'])]] = (np.array([sx, sy]) + 0.5) / SIZE; print('thin edges', thin.sum(), 'points, their texel', sx, sy, free.max())
    iy, ix = np.nonzero(who >= 0); t = T[who[iy, ix]]; b, c = wa[iy, ix][:, None], wb[iy, ix][:, None]
    mix = lambda A: (A[t[:, 0]] * (1 - b - c) + A[t[:, 1]] * b + A[t[:, 2]] * c).astype(np.float32); P, N = mix(D['P']), mix(D['N']); N /= np.linalg.norm(N, axis=1, keepdims=True)
    parts = [k[:-2] for k in D if k.endswith('_C') and k not in ('leg_C', 'tail_C', 'well_C', 'glass_C')]; few = (ix % 2 == 0) & (iy % 2 == 0)   # the sky each point sees: every fourth texel, and every point of the parts coloured by vertex
    Ps, Ns, Ts, n = [D['P'], *[D[k + '_P'] for k in parts], P[few]], [D['N'], *[D[k + '_N'] for k in parts], N[few]], [D['T']], len(D['P'])
    for k in parts: Ts.append(D[k + '_T'] + n if k not in ('blades', 'hub') else np.zeros((0, 3), int)); n += len(D[k + '_P'])
    Ps, Ns, Ts = np.vstack(Ps).astype(np.float32), np.vstack(Ns).astype(np.float32), np.vstack(Ts).astype(np.uint32); open(F + '_sky.bin', 'wb').write(np.array([len(Ps), len(Ts)], np.int32).tobytes() + Ps.tobytes() + Ns.tobytes() + np.zeros((len(Ps), 2), np.float32).tobytes() + Ts.tobytes())
    subprocess.run([os.environ.get('BAKE', './bake'), F + '_sky.bin', F + '_sky', '96', '5'], check=True); ao = np.fromfile(F + '_sky.ao', np.float32); q = len(D['P'])
    for k in parts: m = len(D[k + '_P']); D[k + '_A'] = ao[q:q + m]; q += m
    half = np.zeros((SIZE // 2, SIZE // 2), np.float32); has = half.copy(); half[iy[few] // 2, ix[few] // 2] = ao[q:]; has[iy[few] // 2, ix[few] // 2] = 1; g = lambda a: cv2.GaussianBlur(a, (0, 0), 1.1); full = cv2.resize(g(half) / np.maximum(g(has), 1e-3), (SIZE, SIZE), interpolation=cv2.INTER_LINEAR)
    np.savez(F + '_parts.npz', **D); h, blob = {}, b''   # the same for warbird.mjs, which cannot read numpy's files
    for k, v in D.items(): v = np.atleast_1d(v); v = v.astype(np.uint32 if v.dtype.kind in 'iu' else np.float32); h[k] = [v.dtype.kind, len(blob), v.size]; blob += v.tobytes()
    open(F + '_parts.json', 'w').write(json.dumps(h)); open(F + '_parts.raw', 'wb').write(blob); area = np.linalg.norm(np.cross(D['P'][T[:, 1]] - D['P'][T[:, 0]], D['P'][T[:, 2]] - D['P'][T[:, 0]]), axis=1).sum() / 2; np.savez(F + '_texels.npz', ix=ix, iy=iy, P=P, N=N, M=D['M'][t[:, 0]].astype(np.int8), A=full[iy, ix], t=np.sqrt(area / len(ix)), spot=[sy, sx]); print(name, len(ix), 'texels of', round(1000 * np.sqrt(area / len(ix)), 2), 'mm; sky seen, middle value', np.median(full[iy, ix])); sys.exit()

Q = np.load(F + '_texels.npz'); ix, iy, M, sky, t = Q['ix'], Q['iy'], Q['M'].astype(int), Q['A'], float(Q['t']); (x, y, z), (nx, ny, nz) = Q['P'].T.copy(), Q['N'].T.copy(); ax = np.abs(x); n = len(x); left = x < 0; HG = D['hinge']
ss = lambda a, b, v: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1)); hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255; vn = lambda s, seed: noise(x, y, z, *((s, s, s) if np.isscalar(s) else s), seed); at = lambda v, *p: np.interp(v, *zip(*p)).astype(np.float32)
# --- where on the aircraft
if swift:
    BOT, TOP = at(z, (-2.6, -0.5), (-2, -0.83), (0, -0.84), (1, -0.81), (2, -0.74), (3, -0.66), (4, -0.47), (4.9, -0.27), (6, -0.03)), at(z, (-2.6, 0.5), (-2, 0.74), (0.5, 0.75), (2.4, 0.86), (3, 0.82), (4, 0.74), (6.5, 0.7)); HW = at(z, (-2.6, 0.5), (-2.2, 0.76), (-1, 0.73), (1, 0.61), (2, 0.54), (3, 0.43), (4, 0.31), (4.9, 0.2), (5.7, 0.12), (6.5, 0.03))
    LE, TE = at(ax, (0.7, -1.12), (0.9, -1.08), (1.3, -0.95), (1.8, -0.85), (5.2, -0.5), (5.45, -0.44), (5.6, 0.1)), at(ax, (0.7, 1.8), (0.9, 1.77), (1.3, 1.59), (1.8, 1.43), (5.2, 0.86), (5.45, 0.7), (5.6, 0.2)); TLE, TTE = at(ax, (0.2, 4.78), (1, 4.95), (2.1, 5.3), (2.25, 5.6)), at(ax, (0.3, 6.25), (0.6, 6.25), (2.1, 5.97), (2.25, 5.9))
    fin = (z > 4.2) & (y > 0.8 - 0.04 * (z - 4.2)) & (ax < 0.2); cano = (z > 0.45) & (z < 2.47) & (y > 0.53) & (ax < 0.46); mast = (z > 2.2) & (z < 2.75) & (y > 0.92); GUNS = [(2.1, -0.33), (2.6, -0.28)]; SOOT = (0.75, 0.2, -1.0, 0.16)
else:
    BOT, TOP = at(z, (-2.6, -0.6), (-2, -0.68), (0, -0.78), (2, -0.74), (3, -0.69), (4, -0.61), (4.9, -0.55), (6, -0.43), (6.9, -0.1)), at(z, (-2.6, 0.6), (-2, 0.64), (0.6, 0.72), (2.03, 0.97), (3, 0.82), (4, 0.63), (5, 0.38), (6, 0.18), (6.9, 0)); HW = at(z, (-2.6, 0.62), (2, 0.65), (3, 0.52), (4, 0.42), (4.9, 0.32), (5.5, 0.22), (6, 0.13), (6.8, 0.05))
    LE, TE = at(ax, (0.6, -1.0), (1.9, -1.03), (2.9, -0.95), (4.7, -0.87), (5.75, -0.79), (6.05, -0.6), (6.2, -0.1)), at(ax, (0.6, 1.66), (1.9, 1.6), (2.9, 1.49), (4.1, 1.3), (4.7, 1.19), (5.75, 0.89), (6.05, 0.6), (6.2, 0)); TLE, TTE = at(ax, (0.2, 5.28), (1.9, 5.55), (2.4, 5.75), (2.5, 6.0)), at(ax, (0.2, 6.73), (1.9, 6.5), (2.35, 6.4), (2.5, 6.2))
    fin = (z > 4.35) & (y > TOP + 0.03) & (ax < 0.2); cano = (z > 0.68) & (z < 2.06) & (y > 0.41) & (ax < 0.68); mast = np.zeros(n, bool); GUNS = [(2.35, -0.72), (2.62, -0.665)]; SOOT = (0.6, -0.42, -1.33, 0.2)
wing, tailp = (ax > HW + 0.1) & (z < 2.3) & (z > -1.3) & (y < 0.3), (ax > HW + 0.02) & (z > 4.6) & (np.abs(y - (0.47 if swift else 0.03)) < 0.25) | (M == 3); fin |= M == 4; body = ~(wing | tailp | fin | cano | mast); lift = wing | tailp
le, te = np.where(tailp, TLE, LE), np.where(tailp, TTE, TE); chord = te - le; c = np.clip((z - le) / chord, 0, 1); mid = (BOT + TOP) / 2; rad = np.maximum(np.hypot(x, y - mid), 0.05); ang = np.degrees(np.arctan2(ax, y - mid)); up, dn, side = ss(0.2, 0.6, ny), ss(0.2, 0.6, -ny), ss(0.5, 0.8, np.abs(nx)); top_ = ny > 0
flank = body & (ang > 40) & (ang < 140)
# --- what is let into the skin: H its height (metres), J joints (dark), R rivets, id the panel a texel belongs to
H, J, R, W = (np.zeros(n, np.float32) for _ in range(4)); pid = np.zeros(n, np.int64); cover = lambda d, w: np.clip(np.minimum(d + t / 2, w / 2) - np.maximum(d - t / 2, -w / 2), 0, None) / t
def joint(m, d, s, w=0.0034, deep=0.0011, riv=0.017, pitch=0.042, dark=1.0):   # a gap of width w where d is 0, with a row of rivets on both sides
    k = np.nonzero(m & (np.abs(d) < 0.06))[0] if m.dtype == bool else m[np.abs(d[m]) < 0.06]; e, s = d[k], s[k]; g = cover(e, w); J[k] = np.maximum(J[k], np.minimum(1, g * 1.25) * dark); H[k] -= deep * g; W[k] = np.maximum(W[k], np.exp(-(e / 0.016) ** 2) * dark)
    if riv: rivets(k, np.abs(e) - riv, s, pitch)
def rivets(k, e, s, pitch=0.042, r=0.0036, high=0.0005):
    q = np.exp(-(e ** 2 + ((s / pitch) % 1 - 0.5) ** 2 * pitch ** 2) / (2 * r * r)); R[k] = np.maximum(R[k], q); H[k] += high * q
def near(v, at_): at_ = np.array(sorted(at_), np.float32); i = np.searchsorted((at_[1:] + at_[:-1]) / 2, v); return v - at_[i], np.searchsorted(at_, v)
def box(m, u, v, cu, cv_, hu, hv, r=0.03, w=0.0034, riv=0.014, pitch=0.05, dark=1.0, screws=False):   # a hatch with round corners; u, v are the two directions it lies in
    du, dv = np.abs(u - cu) - hu + r, np.abs(v - cv_) - hv + r; d = np.hypot(np.maximum(du, 0), np.maximum(dv, 0)) + np.minimum(np.maximum(du, dv), 0) - r; k = m & (d < 0.05); joint(k & (d > -0.06), d, u, w, riv=0, dark=dark); pid[m & (d < 0)] += 7777 + int(cu * 100)
    if riv: q = np.nonzero(k & (d > -0.05))[0]; rivets(q, d[q] + riv, np.where(du[q] > dv[q], v[q], u[q]), pitch, 0.005 if screws else 0.0036, -0.0005 if screws else 0.0005)
    return d
arc = np.radians(ang) * rad
if swift: BAYS = [(-2.13, -1.36, (22, 68, 112, 158)), (-1.36, -0.92, (40, 100, 150)), (-0.92, -0.3, (32, 78, 128)), (-0.3, 0.42, (28, 82, 140)), (0.42, 1.12, (96, 146)), (1.12, 1.83, (88, 136)), (1.83, 2.5, (72, 118, 160)), (2.5, 3.1, (30, 84, 132)), (3.1, 3.68, (52, 104, 156)), (3.68, 4.24, (36, 88, 140)), (4.24, 4.78, (62, 118)), (4.78, 5.75, (90, 150))]
else: BAYS = [(-2.45, -1.62, (30, 90, 150)), (-1.62, -1.34, ()), (-1.34, -0.75, (34, 86, 138)), (-0.75, -0.1, (24, 70, 122)), (-0.1, 0.66, (36, 92, 144)), (0.66, 1.4, (100, 150)), (1.4, 2.08, (84, 132)), (2.08, 2.72, (34, 78, 126)), (2.72, 3.36, (52, 100, 152)), (3.36, 3.98, (30, 84, 136)), (3.98, 4.58, (58, 112, 158)), (4.58, 5.2, (90, 140)), (5.2, 6.1, (120,))]
rings = sorted({b[0] for b in BAYS} | {BAYS[-1][1]}); d, i = near(z, rings); joint(body, d, arc); pid[body] = i[body] * 40
for a, b, A in BAYS:
    m = np.nonzero(body & (z > a) & (z < b))[0]
    if len(A): d, i = near(ang, A); joint(m, np.radians(d) * rad, z); pid[m] += i[m]
    d, _ = near(z, np.linspace(a, b, max(2, round((b - a) / 0.2)) + 1)[1:-1]); a > (-1.0) and rivets(m, d[m], arc[m], 0.05)   # frames under the skin
    a > -1.0 and rivets(m, ((ang[m] / 15) % 1 - 0.5) * np.radians(15) * rad[m], z[m], 0.05)                              # and stringers
if not swift:   # cooling flaps round the engine
    m = body & (z > -1.62) & (z < -1.34); joint(m, ((ang / 13) % 1 - 0.5) * np.radians(13) * rad, z, 0.005, riv=0); pid[m] += (ang[m] / 13).astype(int)
RIBS = (0.98, 1.62, 2.32, 2.95, 3.7, 4.45, 5.2) if swift else (0.95, 1.6, 2.2, 2.85, 3.35, 4.1, 4.9, 5.7); ROWS = ((0.1, 0.36, 0.7), (0.1, 0.27, 0.52), (0.1, 0.33, 0.6), (0.1, 0.45), (0.1, 0.3, 0.58), (0.1, 0.42), (0.1, 0.3, 0.62), (0.1, 0.5), (0.12,))
fixed = M == 0; m = wing & fixed; d, i = near(ax, RIBS); joint(m, d, z); pid[m] = 1000 + i[m] * 20 + top_[m] * 10 + left[m] * 500
for k in range(len(RIBS) + 1): q = np.nonzero(m & (i == k))[0]; d, j = near(c, ROWS[k]); joint(q, d * chord, x); pid[q] += j[q]; rivets(q, ((ax[q] / 0.21) % 1 - 0.5) * 0.21, z[q], 0.05); [rivets(q, (c[q] - f) * chord[q], x[q], 0.05) for f in (0.2, 0.4, 0.55, 0.68)]
m = tailp & fixed; d, i = near(ax, (0.28, 0.95, 1.6)); joint(m, d, z); pid[m] = 3000 + i[m] * 4 + top_[m] * 2 + left[m] * 40; rivets(np.nonzero(m)[0], ((ax[m] / 0.2) % 1 - 0.5) * 0.2, z[m], 0.05); joint(m, (c - 0.09) * chord, x)
m = fin & fixed; d, i = near(y, (0.62, 1.02, 1.42)); joint(m, d, z); pid[m] = 4000 + i[m] * 2 + left[m]; rivets(np.nonzero(m)[0], ((y[m] / 0.2) % 1 - 0.5) * 0.2, z[m], 0.05); joint(m, z - (4.98 if swift else 5.0) - 0.25 * (y - 1), y)
# hinges: a wide gap; the surfaces behind them are covered in cloth, its ribs standing out a little under their tapes
cloth = (M > 0).astype(np.float32); pid[M > 0] = 5000 + M[M > 0]; ribs = np.where(M == 4, y, ax); k = np.nonzero(M > 0)[0]; e = ((ribs[k] / 0.19) % 1 - 0.5) * 0.19; H[k] += 0.0014 * np.exp(-(e / 0.007) ** 2) + 0.0004 * (np.abs(e) < 0.02); H[k] -= 0.0008 * np.cos(e / 0.19 * 2 * np.pi) * 0.5
for h, no in zip(HG, (1, 2, 3, 4)):
    o, a = h[:3], h[3:]
    if no < 3: d = (z - o[2] - (x - o[0]) * a[2] / a[0]) / np.hypot(1, a[2] / a[0]); lim = (ax > (2.93 if swift else 3.33)) & (ax < (5.22 if swift else 5.72)) & (left == (no == 2)) & wing; joint(lim, d, x, 0.011, 0.004, 0.02, 0.05); [joint(lim & (d > 0), ax - e, z, 0.008, 0.003, 0) for e in ((2.95, 5.2) if swift else (3.35, 5.7))]
    elif no == 3: joint(tailp, z - o[2], x, 0.011, 0.004, 0.02, 0.05)
    else: joint(fin | body & (z > 5.6) & swift, z - o[2], y, 0.011, 0.004, 0.02, 0.05)
tab = lambda m, u, v, *b: box(m, u, v, *b, r=0.01, w=0.005, riv=0)
tab(M == 3, ax, z, 0.75, 6.12 if swift else 6.6, 0.3, 0.07); tab(M == 4, y, z, 0.75 if swift else 0.85, 6.42 if swift else 5.93, 0.28, 0.07); tab((M == 1) | (M == 2), ax, c, 3.35 if swift else 3.8, 0.96, 0.28, 0.04)
flap = wing & fixed & (ax < (2.95 if swift else 3.35)) & (ax > 0.9); joint(flap, (c - 0.78) * chord, x, 0.008, 0.003); joint(flap & (c > 0.78), near(ax, (2.0,))[0], z, 0.006, 0.002, 0)
# hatches, gun bays, fuel caps, wheel doors
low = dn > 0.5; BAY = box(wing & top_, ax, z, sum(g[0] for g in GUNS) / 2 + 0.02, -0.02 if swift else -0.12, 0.44, 0.3, 0.02, 0.005, 0.018, 0.09, screws=True); joint(wing & top_ & (BAY < 0), z - (-0.02 if swift else -0.12), x, 0.005, riv=0.018, pitch=0.09)
for g, _ in GUNS: box(wing & low, ax, z, g + 0.02, 0.05, 0.025, 0.09, 0.01, 0.012, 0, dark=1.3)
box(body & left & (ang > 45) & (ang < 135), z, y, 3.0 if swift else 2.42, 0.18 if swift else 0.2, 0.26, 0.2, 0.05, 0.005, screws=True); box(body & (ang > 60) & (ang < 125), z, y, 4.45 if swift else 4.3, 0.2 if swift else 0.0, 0.14, 0.09, 0.03, screws=True); box(body & (ang > 150), z, x, 1.4 if swift else 0.9, 0, 0.3, 0.2, 0.03, 0.004, screws=True)
caps = np.minimum(np.hypot(ax - 1.75, z - 0.22) + 9 * ~(wing & top_), np.hypot(x, z - (0.1 if swift else 0.25)) + 9 * ~(body & (ang < 30))); joint(caps < 0.2, caps - 0.062, x, 0.005, riv=0); joint(caps < 0.2, caps - 0.085, x, 0.003, riv=0)
def ring_of(poly, m, w=0.007):   # a door in the belly, drawn shut
    q = np.nonzero(m)[0]; d = np.full(len(q), 9.0)
    for (a, b), (e, f) in zip(poly, poly[1:] + poly[:1]): l = np.hypot(e - a, f - b); s = np.clip(((ax[q] - a) * (e - a) + (z[q] - b) * (f - b)) / l / l, 0, 1); d = np.minimum(d, np.hypot(ax[q] - a - s * (e - a), z[q] - b - s * (f - b)))
    dd = np.full(n, 9.0, np.float32); dd[q] = d; joint(m, dd, x + z, w, 0.002, 0)
for poly in ([(0.12, -0.22), (0.12, -0.98), (0.75, -1.0), (1.05, -0.94), (1.62, -0.9), (1.62, -0.57), (1.05, -0.57), (1.05, -0.4), (0.75, -0.2)],) if swift else ([(1.62, -0.98), (2.2, -0.96), (2.2, 0.32), (1.62, 0.32)],): ring_of(poly, low & (z < 0.6) & (y < 0))
not swift and joint(low & wing & (ax > 1.62) & (ax < 2.2) & (z < 0.32), ax - 1.91, z, 0.005, riv=0)
bold = (body & (z < (-0.92 if swift else -0.75))); q = np.nonzero(bold & (np.abs(near(z, rings)[0]) < 0.05))[0]; rivets(q, np.abs(near(z[q], rings)[0]) - 0.022, arc[q], 0.13, 0.0075, -0.0008)   # the engine's covers are held by turn-buttons
H += ((noise(x, y, z, 5.5, 5.5, 5.5, 41) - 0.5) * 0.0026 + (noise(x, y, z, 13, 13, 13, 42) - 0.5) * 0.0007) * (1 - cloth)   # thin metal is never quite flat
pv = np.sin(pid * 12.9898 + 4.1) * 43758.5453; pv = (pv - np.floor(pv)).astype(np.float32)
# --- wear, the same under every scheme
fine = 0.45 * vn(64, 51) + 0.3 * vn(27, 55) + 0.25 * vn(118, 52); spot = vn(3.2, 53); edge = np.where(lift, ss(0.022, 0.0, c) * 0.56, 0) + np.where(fin & fixed, ss(0.1, 0.02, z - (at(y, (0.8, 4.45), (1.4, 5.1), (1.84, 5.6)) if swift else at(y, (0.5, 4.5), (1, 4.72), (1.7, 5.0), (1.99, 5.3)))) * 0.42, 0) + ss(-2.5, -2.62, z) * body * 0.5
step = np.clip(0.5 - np.maximum.reduce([0.84 - ax, ax - 1.24, (0.2 - c) * chord, (c - 0.76) * chord]) / t, 0, 1) * wing * top_; climb = left & body & (z > 1.2) & (z < 2.3) & (ang > 45) & (ang < 110)
wear = np.clip(edge + W * (0.3 + 0.16 * bold + 0.12 * (BAY < 0.05)) + 0.12 * R + 0.22 * step * ss(0.45, 0.8, vn(2.0, 54)) + 0.3 * climb * ss(0.4, 0.7, spot), 0, 1) * (0.55 + 0.9 * ss(0.3, 0.75, spot)); wear *= 1 - cloth
chip = ss(0.0, 0.05, fine - (1.03 - 0.47 * wear)); prime = ss(0.0, 0.05, fine - (0.985 - 0.47 * wear)); scuff = ss(0.35, 1, wear)
flow = vn((22, 14, 0.55), 61); flow2 = vn((34, 26, 0.9), 62); run = 0.6 * vn((1.5, 0.7, 17), 63) + 0.4 * vn((1.5, 0.9, 7), 64); L = np.maximum(z - SOOT[2], 0); off = np.hypot(ax - SOOT[0] + 0.05 * L * swift, y - SOOT[1] + 0.03 * L * swift); soot = (z > SOOT[2] - 0.05) * np.exp(-(off / (SOOT[3] + 0.09 * L)) ** 2) * np.exp(-L / 1.5) * (0.55 + 0.75 * flow) * ss(-0.08, 0.1, z - SOOT[2])
for g, gy in GUNS: L = np.maximum(z - LE, 0); soot = np.maximum(soot, 0.8 * wing * fixed * np.exp(-((ax - g) / (0.022 + 0.07 * L)) ** 2) * np.exp(-L / 0.42) * (0.5 + 0.8 * flow2))
oil = (z < 4.5) * ss(118, 160, ang) * ss(1.3, 0.8, ax) * ss(-2.0, -1.1, z) * np.exp(-np.maximum(z + 1.3, 0) / 2.2) * ss(0.42, 0.8, 0.6 * flow + 0.4 * flow2); mud = low * wing * ss(0.35, 0.75, c) * ss(2.9, 1.3, ax) * ss(0.5, 0.75, 0.5 * vn(14, 71) + 0.5 * vn(45, 72))
last = lambda v, at_: v - np.array([-9, *sorted(at_)], np.float32)[np.searchsorted(sorted(at_), v)]; behind = np.where(body, last(z, rings), np.where(lift, last(c, (0.1, 0.36, 0.55, 0.78)) * chord, 9)); behind = np.exp(-behind / 0.14) * ss(0.4, 0.9, 0.7 * flow2 + 0.3 * spot) * np.exp(-(np.maximum(0.02 - behind, 0) / 0.012) ** 2)   # dirt drawn back from each joint by the air

# --- schemes. The names and colours match SCHEMES in models.js
SK = dict(standard=dict(), foe=dict(top='#5a4a38', camo='#3b3d31', belly='#a39a86', mark='#e9e4d2', nose='#7d1712', pat='mottle', foe=True),
    arctic=dict(top='#d5dbdf', camo='#9aa6b0', belly='#e4e8ea', mark='#4a6f9c', pat='soft'), desert=dict(top='#b89a6a', camo='#8a6e48', belly='#d8ccb0', mark='#5a3a22', pat='soft'), jungle=dict(top='#3f4f30', camo='#5c5136', third='#2a3324', belly='#a8b0a0', mark='#d8d2b8', pat='hard'),
    ocean=dict(top='#3a5068', camo='#56708a', belly='#c2ccd2', mark='#e4e6e0', pat='soft'), night=dict(top='#1c1f23', camo='#14161a', belly='#1c1f23', mark='#7a1410', pat='plain'), ghost=dict(top='#474e56', camo='#3d444c', belly='#525a62', mark='#69727b', pat='soft'),
    splinter=dict(top='#8a949c', camo='#5d6871', third='#3b444c', belly='#a9b1b7', mark='#d0d4d6', pat='splinter'), aggressor=dict(top='#7fa3c4', camo='#3f6690', third='#27405e', belly='#b4c4d2', mark='#b3201c', pat='splinter'), digital=dict(top='#868f96', camo='#5a646c', third='#b4bbc0', belly='#aab2b8', mark='#2a3038', pat='digital'),
    tiger=dict(top='#d8891e', camo='#141210', belly='#e8d7b0', mark='#141210', pat='tiger', clean=0.5), shark=dict(shark=True), airshow=dict(top='#e9e7e0', camo='#b3201c', third='#1d3f86', belly='#1d3f86', mark='#1d3f86', pat='sweep', clean=0.75), testpilot=dict(top='#e6e4dc', camo='#e8601c', belly='#e6e4dc', mark='#141414', pat='hivis', clean=0.7),
    racer=dict(top='#b3201c', camo='#e9e6dc', third='#f2c230', belly='#e9e6dc', mark='#f2c230', pat='racer', clean=0.8), metal=dict(top='#b4b8bc', camo='#2f3526', belly='#b4b8bc', mark='#1d3f86', pat='metal', orm=True, clean=0.6))
OWN = dict(top='#56644a', camo='#6d6a55', belly='#a7b2b6', mark='#e8e2c8', code='K7') if swift else dict(top='#22374d', camo='#4a6780', belly='#c3c8c8', mark='#e6e4d8', code='31')
def text(s, cu, cv_, h, u, v, flip, font=cv2.FONT_HERSHEY_DUPLEX, bold=9):   # words painted flat: u, v are the two directions they lie in, h their height
    (tw, th), _ = cv2.getTextSize(s, font, 4, bold); im = np.zeros((th + 40, tw + 40), np.uint8); cv2.putText(im, s, (20, th + 20), font, 4, 255, bold, cv2.LINE_AA); k = th / h; im = cv2.GaussianBlur(im, (0, 0), max(0.1, k * t * 0.45))
    px, py = (np.where(flip, -1, 1) * (u - cu)) * k + im.shape[1] / 2, -(v - cv_) * k + im.shape[0] / 2; return np.where((px > 0) & (py > 0) & (px < im.shape[1] - 1) & (py < im.shape[0] - 1), cv2.remap(im, px.astype(np.float32).reshape(-1, 1024) if n % 1024 == 0 else np.resize(px, (n // 1024 + 1, 1024)).astype(np.float32), np.resize(py, (n // 1024 + 1, 1024)).astype(np.float32), cv2.INTER_LINEAR).ravel()[:n], 0).astype(np.float32) / 255
aa = lambda d: np.clip(0.5 - d / t, 0, 1)   # inside where d is below 0
def emblem(u, v, cu, cv_, r, foe):   # our own marks: a ring with a bar through it; the other side's is an open diamond
    a, b = np.abs(u - cu), np.abs(v - cv_); d = np.hypot(a, b)
    if foe: q = a + b; return np.maximum(aa(np.abs(q - r * 0.95) - r * 0.17), aa(q - r * 0.3))
    return np.maximum.reduce([aa(np.abs(d - r * 0.82) - r * 0.14), aa(np.maximum(a - r * 1.75, b - r * 0.17)) * (d > r * 0.95), aa(d - r * 0.3)])
def paint(X):
    S = {**OWN, **X}; pat = X.get('pat'); tc, cc, bc, mk = (hexc(S[k]) for k in ('top', 'camo', 'belly', 'mark')); third = hexc(S['third']) if 'third' in S else cc * 0.8; clean = S.get('clean', 0); b_ = lambda m: m[:, None]; bare = np.zeros(n, np.float32); span = 5.6 if swift else 6.2
    if pat is None and swift: k = b_(ss(0.485, 0.515, vn((0.52, 0.4, 0.5), 3) + 0.1 * (vn(2.2, 4) - 0.5))); col = tc * (1 - k) + cc * k
    elif pat is None: k = b_(np.clip(ss(0.35, 0.85, side) * (body | fin) * ss(0.72, 0.2, (y - mid) / np.maximum(TOP - mid, 0.1) * ~fin) + 0.0, 0, 1)); col = tc * (1 - k) + cc * k   # dark above, a middle blue on the flanks, pale below, each sprayed softly into the next
    elif pat == 'plain': col = np.tile(tc, (n, 1))
    elif pat == 'mottle': k = b_(ss(0.47, 0.55, vn((0.5, 0.4, 0.4), 5) + 0.16 * (vn(2.6, 6) - 0.5))); col = tc * (1 - k) + cc * k
    elif pat == 'soft': k = b_(ss(0.43, 0.57, vn((0.45, 0.4, 0.4), 5) + 0.12 * (vn(2, 6) - 0.5))); col = tc * (1 - k) + cc * k
    elif pat == 'hard': a, b = b_(ss(0.495, 0.505, vn((0.4, 0.3, 0.32), 8))), b_(ss(0.615, 0.625, vn((0.33, 0.3, 0.4), 21))); col = (tc * (1 - a) + cc * a) * (1 - b) + third * b
    elif pat == 'splinter':
        u1, u2 = np.floor((x * 0.82 + z * 0.57 + 40) / 1.15), np.floor((z * 0.87 - x * 0.5 + 40) / 1.55); h = np.sin(u1 * 12.9898 + u2 * 78.233) * 43758.5453; h -= np.floor(h); col = np.where(b_(h < 0.42), tc, np.where(b_(h < 0.74), cc, third))
    elif pat == 'digital': q = [np.floor(v / 0.14).astype(np.float32) * 0.14 for v in (x, y, z)]; v = noise(*q, 0.7, 0.7, 0.7, 5) + 0.35 * (noise(*q, 2.4, 2.4, 2.4, 9) - 0.5); col = np.where(b_(v < 0.44), tc, np.where(b_(v < 0.58), cc, third))
    elif pat == 'tiger': s = np.sin((z + 0.3 * ax) * 6.5 + 5.0 * (vn(0.5, 7) - 0.5)); k = b_(ss(0.0, 0.05, s - 0.45 - 0.7 * (vn(1.1, 11) - 0.5))); col = tc * (1 - k) + cc * k
    elif pat == 'sweep': q = z - 0.62 * ax; r, b = b_(aa(np.abs(q - 0.35) - 0.42)), b_(aa(np.abs(q - 0.93) - 0.1)); f = b_(fin * aa(1.25 - y)); col = (tc * (1 - r) + cc * r) * (1 - b) + third * b; col = col * (1 - f) + third * f
    elif pat == 'hivis': k = b_(np.maximum.reduce([aa(z + 1.36) * body, aa(span * 0.8 - ax), aa(np.abs(z - 3.68) - 0.28) * body, fin * aa(1.2 - y), tailp * aa(1.5 - ax)])); col = tc * (1 - k) + cc * k
    elif pat == 'racer':
        ln = b_(aa(np.abs(y - 0.12) - 0.075) * body * side); col = tc * (1 - ln) + cc * ln; band = body & (np.abs(z - 3.95) < 0.3); par = (np.floor(z / 0.15) + np.where(side > 0.5, np.floor(y / 0.15), np.floor(x / 0.15))) % 2; col = np.where(b_(band), np.where(b_(par > 0), hexc('#101010'), cc), col); k = b_(np.maximum(lift * aa(np.where(tailp, 1.8, span * 0.86) - ax), fin * aa(1.3 - y))); col = col * (1 - k) + third * k
    elif pat == 'metal': col = tc * b_(0.86 + 0.2 * pv); bare = np.ones(n, np.float32) * (1 - cloth)
    col = col.astype(np.float32); w = np.where(tailp | fin, 1, ss(-0.02, 0.14, ax - HW) * (z < 2.3) * (z > -1.3) * (y < 0.3)); bel = w * ss(-0.25, -0.5, ny) + (1 - w) * ss(0.05, -0.05, y - mid + 0.12 - (0.1 if swift else 0.05) * np.sin(z * 1.9 + 0.6) * (pat in ('soft', None, 'hard', 'mottle')) + 0.09 * (not swift)) * ss(0.45, 0.15, ny)   # pale underneath, up to a wavy line along the body; on the wings what looks down; one runs into the other round the wing's root
    if pat in ('racer',): bel *= 0.0
    bel = b_(bel if pat != 'metal' else bel * 0); col = col * (1 - bel) + bc * bel
    def lay(k, colour, metal=0): nonlocal col, bare; k = k.astype(np.float32); col = col * (1 - b_(k)) + colour * b_(k); bare = bare * (1 - k) + metal * k
    if not X or X.get('foe') or pat in ('soft', 'hard', 'metal', 'splinter', 'digital') or X.get('shark'): lay(body * aa(np.maximum(ax - 0.34 + 0.1 * ss(-1, -2.6, z), np.maximum(z - (0.62 if swift else 0.8), -2.5 - z))) * up, hexc('#23261f') * (1 if swift or pat == 'metal' else 0) + tc * 0.62 * (0 if swift or pat == 'metal' else 1))   # a dull strip ahead of the windscreen, against glare
    lay(cano.astype(np.float32), tc * 0.85 if pat != 'metal' else hexc('#8d9296'), float(pat == 'metal'))
    nose = hexc(S['nose']) if 'nose' in S else mk; lay(body * aa(z + ((2.13 if swift else 2.45) if 'nose' in S or pat in ('sweep', 'racer', 'tiger') else 2.52 if swift else 2.57)) * (not X.get('shark')) * (pat not in ('night', 'ghost', 'hivis', 'plain')), nose); lay(body * aa(np.abs(z - (4.55 if swift else 4.28)) - 0.1) * (pat not in ('racer', 'ghost', 'sweep', 'night')), nose)
    foe = X.get('foe'); fz, fy, fr = (3.8, 0.14, 0.27) if swift else (3.52, 0.04, 0.28); m = emblem(ax, z, 3.95 if swift else 4.15, 0.06 if swift else -0.05, 0.46 if swift else 0.52, foe) * wing * np.maximum(up, dn); m = np.maximum(m, emblem(z, y, fz, fy, fr, foe) * flank)
    if foe or not swift or pat in (None,): lay(aa(np.minimum(np.where(wing, np.hypot(ax - (3.95 if swift else 4.15), z - (0.06 if swift else -0.05)) - (0.53 if swift else 0.6), 9), np.where(flank, np.hypot(z - fz, y - fy) - fr * 1.13, 9))) * 0.75, tc * 0.6)   # a darker disc behind it
    code = S['code'] if not foe else ('4' if swift else '9'); m = np.maximum(m, text(code, 2.74 if swift else 2.5, 0.14 if swift else 0.08, 0.38 if swift else 0.42, z, y, ~left) * flank); m = np.maximum(m, text(code, 5.45 if swift else 5.2, 1.18 if swift else 1.45, 0.2, z, y, ~left) * fin * side); lay(m * 0.93, mk)
    small = hexc('#e9e6da') if tc.mean() < 0.45 else hexc('#1c1c1c'); q = np.zeros(n, np.float32)   # small print
    for s, cu, cv_, h, u, v, w, flip in (('NO STEP', 2.3, 0.82, 0.06, ax, -z, wing & top_ & fixed, left), ('LIFT', 4.62, -0.02, 0.06, z, y, flank, ~left), ('EARTH', 0.2, -0.52, 0.05, z, y, flank, ~left), ('OIL 60', -1.72, 0.4, 0.055, z, y, flank, ~left), ('FUEL 100', 1.75, 0.4, 0.05, ax, -z, wing & top_, left), ('CUT HERE', 1.5, 0.36, 0.05, z, y, flank, ~left), ('AIR 45', 2.5, 0.35, 0.05, ax, -z, wing & low, ~left)):
        q = np.maximum(q, text(s, cu, -cv_ if v is not y else cv_, h, u, v, flip, cv2.FONT_HERSHEY_SIMPLEX, 10) * w)
    lay(q * 0.85, np.where(bel > 0.5, hexc('#e9e6da') if bc.mean() < 0.45 else hexc('#1c1c1c'), small)); lay(aa(np.abs(caps - 0.105) - 0.008), hexc('#a02018')); lay(aa(np.hypot(z - 0.2, y + 0.42) - 0.014) * flank, hexc('#a02018')); tip = wing * aa(np.maximum((5.44 if swift else 6.0) - ax, np.abs(z - (0.0 if swift else -0.35)) - 0.1)); lay(tip * left, hexc('#8c1010')); lay(tip * ~left, hexc('#0d6b3a')); lay(step * 0.8 * (clean < 0.6), hexc('#26282a'))
    if X.get('shark'):   # a mouth full of teeth on both sides of the nose, and an eye above it
        a, b = (-2.55, -1.42) if swift else (-2.5, -1.3); u = np.clip((z - a) / (b - a), 0, 1); yc = -0.32 + 0.12 * u; h = 0.21 * np.maximum(np.sin(np.pi * u ** 0.75), 0) ** 0.6; d = np.abs(y - yc); dep = h - d; reg = body & (z > a) & (z < b); tooth = dep - 0.62 * h * (1 - np.abs((u * 8) % 1 - 0.5) * 2)
        lay(reg * aa(-dep - 0.025), hexc('#0c0c0c')); lay(reg * aa(-dep), hexc('#8a1612')); lay(reg * aa(d - 0.3 * h) * (dep > 0), hexc('#1a0a0a')); lay(reg * aa(-dep) * aa(tooth), hexc('#e8e4d8')); e = np.hypot(z - (-1.85), y - 0.28); lay(body * side * aa(e - 0.085), hexc('#e8e4d8')); lay(body * side * aa(np.hypot(z + 1.87, y - 0.275) - 0.04), hexc('#0c0c0c'))
    # what weather and work have done to it
    k = 1 - clean; col *= b_(1 + (0.1 * (pv - 0.5) + 0.07 * (vn(1.3, 81) - 0.5) + 0.05 * (vn(9, 82) - 0.5)) * (1 - 0.7 * clean)); fade = up * (0.02 + 0.05 * ss(0.35, 0.75, vn(0.9, 83))) * k * (1 - bare); g = b_(col.mean(1)); col = col * (1 - b_(fade * 1.3)) + (g * 0.35 + hexc('#b9b6a8') * 0.65) * b_(fade * 1.3)
    rough = np.where(bare > 0.5, 0.26 + 0.14 * pv + 0.1 * (vn(7, 84) - 0.5), (0.5 - 0.12 * clean) + 0.14 * cloth + 0.14 * (vn(3, 85) - 0.5) - 0.1 * scuff * k + 0.05 * (flow2 - 0.5)).astype(np.float32); rough += 0.2 * tip * -1
    dirt = np.clip(0.3 * W * k + 0.42 * behind * k + 0.24 * ss(0.5, 0.85, run) * side * k * (body | fin) + 0.3 * ss(0.55, 0.9, flow) * dn * k, 0, 1); col *= b_(1 - 0.3 * dirt); col = col * (1 - b_(0.46 * J)) + hexc('#16150f') * b_(0.46 * J); col *= b_(1 - 0.12 * R * (1 - bare) - 0.2 * R * bare); rough += 0.18 * J + 0.1 * dirt
    p, h = prime * (k * 0.9 + 0.03) * (1 - bare), chip * (k * 0.95 + 0.05) * (1 - bare); col = col * (1 - b_(p)) + hexc('#7c8a4a' if swift else '#8a8d5c') * b_(p) * 0.9; col = col * (1 - b_(h)) + hexc('#aeb1b3') * b_(h); metal = np.clip(bare + h, 0, 1); rough = rough * (1 - h) + 0.38 * h
    s = np.clip(soot * (1.15 - 0.75 * clean), 0, 0.93); col = col * (1 - b_(s)) + hexc('#171412') * b_(s); o = np.clip(oil * 0.75 * (1 - 0.8 * clean), 0, 1); col = col * (1 - b_(o)) + hexc('#1d160e') * b_(o); d = mud * 0.55 * k; col = col * (1 - b_(d)) + hexc('#6b5a42') * b_(d)
    metal *= (1 - s) * (1 - o) * (1 - d); rough = rough * (1 - s) + 0.85 * s; rough = rough * (1 - o) + 0.25 * o; rough = rough * (1 - d) + 0.9 * d; col *= b_(0.6 + 0.4 * ss(0.1, 0.75, sky)); return np.clip(col, 0, 1), np.clip(rough, 0.08, 1), np.clip(metal, 0, 1)
dark = lambda im, k=1: cv2.circle(im, (int(sx) // k, int(sy) // k), 8 // k, im.shape[2:] and [float(v) for v in ((22, 27, 29) if k == 1 else (0, 220, 255))], -1)   # the texel of the thin edges: dark, dull
mask = np.zeros((SIZE, SIZE), bool); mask[iy, ix] = True; _, lab = cv2.distanceTransformWithLabels((~mask).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[iy, ix]] = np.arange(n); src = idx[lab]   # colours are pushed past the edges of each piece, so that small versions of the picture do not pull grey in
sy, sx = Q['spot']; full = lambda v: v[src]; byte = lambda v: (np.clip(v, 0, 1) * 255 + 0.5).astype(np.uint8); OUT = os.environ.get('OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'skins'))
orm = lambda rough, metal: cv2.resize(byte(np.dstack([full(0.25 + 0.75 * ss(0, 0.85, sky)), full(rough), full(metal)])), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)[..., ::-1].copy()
for sk in what if what != ['all'] else [k for k in SK if k != 'standard']:
    col, rough, metal = paint(SK[sk])
    if sk != 'standard': cv2.imwrite(f'{OUT}/{name}_{sk}.webp', dark(byte(full(col))[..., ::-1].copy()), [cv2.IMWRITE_WEBP_QUALITY, 80]); 'orm' in SK[sk] and cv2.imwrite(f'{OUT}/{name}_{sk}_orm.webp', dark(orm(rough, metal), 2), [cv2.IMWRITE_WEBP_QUALITY, 86]); print(name, sk, flush=True); continue
    cv2.imwrite(F + '_base.png', dark(byte(full(col))[..., ::-1].copy())); cv2.imwrite(F + '_orm.png', dark(orm(rough, metal), 2)); h = full(H - 0.0007 * np.clip(prime * 0.5 + chip * 0.5, 0, 1)).astype(np.float32); gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0, scale=1 / 8) / t, cv2.Sobel(h, cv2.CV_32F, 0, 1, scale=1 / 8) / t; N = np.dstack([-gx, gy, np.ones_like(gx)]); N /= np.linalg.norm(N, axis=2, keepdims=True); N[~(cv2.erode(mask.astype(np.uint8), np.ones((3, 3))) > 0)] = (0, 0, 1)   # glTF's way: green up
    cv2.imwrite(F + '_normal.png', byte(N * 0.5 + 0.5)[..., ::-1]); print(name, sk, 'slope of the relief, 99 of 100 below', np.percentile(np.hypot(gx, gy)[mask], 99).round(3), flush=True)
