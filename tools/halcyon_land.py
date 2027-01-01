# The island of Halcyon: draws it into the sea (coast, temple hill, ridges, gullies cut by rain), levels the ground under the terraces and stairs of halcyon.js, and writes assets/relief.png and assets/relief_n.webp (see terrain.py).
# Runs after fjord.py, always from the relief before release 61: git show 463ec73:assets/relief.png > <folder>/relief.png, the same for relief_n.webp.
# From the repository, with node, numpy and cv2: ERODE=<compiled erode.c> python3 tools/halcyon_land.py <folder> [preview.jpg], then ONLY=4880,7160,-9208,-7096 python3 tools/shore.py and python3 tools/halcyon_rocks.py      about 10 s
import subprocess, json, sys, os, numpy as np, cv2
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC, UNIT, F = sys.argv[1], .05, 4
for f in ('relief.png', 'relief_n.webp'): open(f'{A}/assets/{f}', 'wb').write(open(f'{SRC}/{f}', 'rb').read())
def node(s): return subprocess.run(['node', '--input-type=module', '-e', s], cwd=A, check=True, capture_output=True, text=True).stdout
P = json.loads(node("import { ISLE, X, Z, PADS, FLIGHTS, ROUND } from './halcyon.js'; import { RELIEF as R } from './terrain.js'; console.log(JSON.stringify({ ISLE, X, Z, pads: Object.values(PADS), flights: FLIGHTS, round: ROUND, x0: R.x0, z0: R.z0, cell: R.cell }))"))
cell, B = P['cell'], P['ISLE']; I0, J0, N, M = round((B['x'] - P['x0']) / cell), round((B['z'] - P['z0']) / cell), round(B['w'] / cell), round(B['d'] / cell); fine = cell / F; n, m = N * F, M * F
# What was there: the sea bed of the formula and the relief together (terrain.js already has the flat bed here, so the box is asked just beside it and the old bed is read from the formula)
node("""import './tests/relief.mjs'; import { terrainHeight, RELIEF as R } from './terrain.js'; import { ISLE } from './halcyon.js'; import fs from 'fs'; ISLE.w = 0; const H = new Float32Array(%d); for (let j = 0; j < %d; j++) for (let i = 0; i < %d; i++) H[j * %d + i] = terrainHeight(R.x0 + (%d + i + .5) * R.cell, R.z0 + (%d + j + .5) * R.cell); fs.writeFileSync('/tmp/halcyon.f32', H);""" % (N * M, M, N, N, I0, J0))
old = np.fromfile('/tmp/halcyon.f32', np.float32).reshape(M, N); print('sea bed before', old.min(), old.max())
U, V = np.meshgrid((B['x'] - P['X'] + (np.arange(n) + .5) * fine).astype(np.float32), (B['z'] - P['Z'] + (np.arange(m) + .5) * fine).astype(np.float32))
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(size, seed): r = np.random.default_rng(seed); g = r.standard_normal((int(m * fine / size) + 4, int(n * fine / size) + 4)).astype(np.float32); return cv2.resize(g, (n, m), interpolation=cv2.INTER_CUBIC) * .6
def fbm(size, seed, k=4): return sum(noise(size / 2 ** i, seed * 10 + i) * .5 ** i for i in range(k)) / sum(.5 ** i for i in range(k))
hill = np.hypot(np.maximum(np.maximum(-40 - U, U - 380), 0), np.maximum(np.maximum(-120 - V, V - 150), 0)); wild = smooth(0, 90, hill)          # 0 on the temple hill, where everything has its place
# The coast, by hand, frayed
C = np.array([(-12, -26), (6, -80), (-10, -130), (48, -225), (120, -262), (150, -345), (270, -372), (380, -452), (560, -470), (700, -415), (860, -395), (930, -300), (1060, -240), (1085, -60), (1030, 40), (1095, 190), (1000, 330), (880, 372), (800, 480), (640, 505), (560, 430), (455, 420), (380, 500), (250, 480), (190, 380), (80, 330), (55, 225), (-20, 160), (-28, 90), (-10, 26)], np.float32)
c = np.concatenate([np.stack([.5 * (2 * C[i] + (C[(i + 1) % len(C)] - C[i - 1]) * t + (2 * C[i - 1] - 5 * C[i] + 4 * C[(i + 1) % len(C)] - C[(i + 2) % len(C)]) * t * t + (3 * C[i] - C[i - 1] - 3 * C[(i + 1) % len(C)] + C[(i + 2) % len(C)]) * t ** 3) for t in np.linspace(0, 1, 12, endpoint=False)]) for i in range(len(C))])
mask = np.zeros((m, n), np.uint8); cv2.fillPoly(mask, [np.round((c - [U[0, 0], V[0, 0]]) / fine).astype(np.int32)], 1)
d = (cv2.distanceTransform(mask, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - mask, cv2.DIST_L2, 5)) * fine + (fbm(190, 1) * 42 + fbm(46, 2, 3) * 16) * (.12 + .88 * wild)
# The hill of the temples climbs as the stairs do; ridges lead away from it
line = np.interp(U, [-60, -14, 8, 40, 58, 98, 142, 184, 210, 262, 366, 430, 500, 560, 700], [-20, -3, 1, 16, 19, 41, 43, 64, 67, 94, 97, 136, 168, 176, 150]).astype(np.float32)
temple = line - 34 * smooth(90, 330, np.abs(V - 8)) ** 1.2 * (line / 90).clip(.2, 2) - 17 * np.exp(-((U - 66) / 34) ** 2 - ((V - 66) / 36) ** 2) - 9 * np.exp(-((U - 62) / 30) ** 2 - ((V + 52) / 26) ** 2) - 8 * np.exp(-((U - 20) / 26) ** 2 - ((V - 48) / 26) ** 2) - 10 * np.exp(-((U - 232) / 26) ** 2 - ((V - 62) / 30) ** 2)
def ridge(p, slope):                                                                                                                    # the crest from point to point (u, v, h), and a slope either side of it
    h = np.full((m, n), -99, np.float32)
    for (a, b, h0), (c_, e, h1) in zip(p, p[1:]): du, dv = c_ - a, e - b; t = np.clip(((U - a) * du + (V - b) * dv) / (du * du + dv * dv), 0, 1); h = np.maximum(h, h0 + (h1 - h0) * t - slope * np.hypot(U - a - du * t, V - b - dv * t))
    return h
def soft(a, b, k=14.): return np.maximum(a, b) + np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)
h = temple * (1 - smooth(560, 760, U)) - 60 * smooth(560, 760, U)
for p, s in (([(520, -40, 188), (610, -20, 196), (720, 30, 158), (860, 60, 112), (980, 120, 62)], .46), ([(540, -60, 176), (470, -190, 118), (330, -250, 84), (200, -240, 52), (90, -190, 26)], .42), ([(590, 20, 176), (560, 170, 112), (500, 300, 74), (350, 390, 46)], .42), ([(720, 30, 150), (760, -170, 102), (700, -320, 62)], .5), ([(760, 60, 136), (840, 220, 84), (760, 380, 52)], .5)): h = soft(h, ridge(p, s))
h += (fbm(150, 3) * 17 + np.abs(fbm(70, 4, 3)) * 13 - 5) * smooth(15, 120, h) * wild + fbm(30, 5, 2) * 2.2 * (.35 + .65 * wild)
# The shore: cliffs where the land is high behind it, beaches in two bays, and the quay's own
bay = np.exp(-(((U - 90) / 110) ** 2 + ((V - 300) / 90) ** 2)) + np.exp(-(((U - 1060) / 90) ** 2 + ((V - 30) / 90) ** 2)); foot = (6 + 24 * np.clip(fbm(260, 6, 2) + .55, 0, 1.3)) * (1 - np.clip(bay, 0, 1)) * (.25 + .75 * wild)
lid = np.where(d > 0, foot * smooth(0, 20, d) + d * (.75 - .45 * np.clip(bay, 0, 1)), 0); h = np.where(d > 0, np.minimum(h, lid), 0); h = np.maximum(h, np.minimum(d * .12, 1.6))
if os.environ.get('ERODE'):
    T = '/tmp/halcyon_'; h.astype(np.float32).tofile(T + 'h'); ((d < 6) | (wild < .5)).astype(np.uint8).tofile(T + 'lock'); subprocess.run([os.environ['ERODE'], 'erode', T + 'h', T + 'lock', str(n), str(m), str(fine), str(int(n * m * .45)), T + 'e'], check=True); e = np.fromfile(T + 'e', np.float32).reshape(m, n); h = h + (e - h) * wild
# Under water: a shelf that shelves away, then the old bed again before the box ends
bed = cv2.resize(old, (n, m), interpolation=cv2.INTER_CUBIC); o = -d; sea = -np.minimum(o * .22 + .3, 9 + (o - 40).clip(0) * .5) - (o - 90).clip(0) * .35 * smooth(90, 400, o) + fbm(120, 7) * 7 * smooth(20, 120, o); rim = np.minimum.reduce([U - U[0, 0], U[0, -1] - U, V - V[0, 0], V[-1, 0] - V]); sea = sea + (bed - sea) * np.maximum(smooth(260, 620, o), 1 - smooth(30, 260, rim))
h = np.where(d > 0, np.maximum(h, .1), np.minimum(sea, -.15)).astype(np.float32); final = h.reshape(M, F, N, F).mean((1, 3)).astype(np.float64)
# Under the terraces and the stairs the land has to lie below their floors, as it is drawn: straight from cell to cell. Each point of a floor that pokes out pushes its four cells down by the least it takes.
Cu, Cv = B['x'] - P['X'] + cell / 2, B['z'] - P['Z'] + cell / 2; S = []
for a, b, c_, e, y in P['pads']: u, v = np.meshgrid(np.append(np.arange(a + 1, b, 3.), [b] + [b + 3] * (y >= 44)), np.arange(c_, e + 1, 3.)); S += [(p, q, y - (.9 if y > 3 else .6)) for p, q in zip(u.ravel(), v.ravel())]
for a, b, mid, w, lo, hi in P['flights']: u, v = np.meshgrid(np.arange(a, b + 1, 2.), np.arange(mid - w - 2, mid + w + 3, 3.)); S += [(p, q, lo + (hi - lo) * (p - a) / (b - a) - 1.6) for p, q in zip(u.ravel(), v.ravel())]
S = np.array(S); fx, fy = (S[:, 0] - Cu) / cell, (S[:, 1] - Cv) / cell; i, j = np.floor(fx).astype(int), np.floor(fy).astype(int); fx -= i; fy -= j; W = np.stack([(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], 1); K = np.stack([j * N + i, j * N + i + 1, (j + 1) * N + i, (j + 1) * N + i + 1], 1); g = final.ravel(); before = g.copy()
for _ in range(400):
    over = (g[K] * W).sum(1) - S[:, 2]; bad = over > .01
    if not bad.any(): break
    push, hit = np.zeros_like(g), np.zeros_like(g); np.add.at(push, K[bad], (over[bad] / (W[bad] ** 2).sum(1))[:, None] * W[bad] * W[bad]); np.add.at(hit, K[bad], W[bad]); g -= np.where(hit > 0, push / hit.clip(1e-9), 0)
print('cells pushed down', int((before - g > .05).sum()), 'by at most %.1f m' % (before - g).max(), 'left over %.2f' % ((g[K] * W).sum(1) - S[:, 2]).max()); final = np.where((final > 0) & (g.reshape(M, N) < .4), .4, g.reshape(M, N)).astype(np.float32)
Q = np.round((final - B['bed']) / UNIT).astype(np.int32) + 32768; assert Q.min() >= 0 and Q.max() < 65536; final = ((Q - 32768) * UNIT + B['bed']).astype(np.float32)
blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s); away = (cv2.distanceTransform((final > 0).astype(np.uint8), cv2.DIST_L2, 5) - cv2.distanceTransform((final <= 0).astype(np.uint8), cv2.DIST_L2, 5)) * cell; away = blur(np.where(away > 0, away - cell / 2, away + cell / 2), 1.2)
gx, gz = (cv2.Sobel(final, cv2.CV_32F, a, 1 - a, ksize=3) / (8 * cell) for a in (1, 0)); l = np.sqrt(gx * gx + gz * gz + 1); s = smooth(20, 60, np.abs(away)); edge = np.clip(final / np.sqrt(gx * gx + gz * gz).clip(.02), -60, 60) * (1 - s) + away * s
R = cv2.imread(f'{A}/assets/relief.png'); box = np.s_[J0:J0 + M, I0:I0 + N]; near = np.abs(away) < 250; R[box] = np.dstack([np.where(near, np.clip(np.round(edge / 2) + 128, 1, 255), R[box][..., 0]), Q & 255, Q >> 8]).astype(np.uint8); cv2.imwrite(f'{A}/assets/relief.png', R, [cv2.IMWRITE_PNG_COMPRESSION, 9])
final.tofile('/tmp/halcyon_final'); subprocess.run([os.environ['ERODE'], 'ao', '/tmp/halcyon_final', str(N), str(M), str(cell), '/tmp/halcyon_ao'], check=True) if os.environ.get('ERODE') else None; sky = np.fromfile('/tmp/halcyon_ao', np.uint8).reshape(M, N)
G = cv2.imread(f'{A}/assets/relief_n.webp'); g = np.dstack([sky, np.clip(-gz / l * 127.5 + 127.5, 0, 255), np.clip(-gx / l * 127.5 + 127.5, 0, 255)]).astype(np.uint8); G[box] = np.where((away > -200)[..., None], g, G[box]); cv2.imwrite(f'{A}/assets/relief_n.webp', G, [cv2.IMWRITE_WEBP_QUALITY, 95])
whole = "import './tests/relief.mjs'; import { terrainHeight, RELIEF as R } from './terrain.js'; import fs from 'fs'; const H = new Float32Array(R.nx * R.nz); for (let j = 0; j < R.nz; j++) for (let i = 0; i < R.nx; i++) H[j * R.nx + i] = terrainHeight(R.x0 + (i + .5) * R.cell, R.z0 + (j + .5) * R.cell); fs.writeFileSync('/tmp/coast.f32', H); console.log(R.nx, R.nz);"
w, e = map(int, node(whole).split()); np.savez('/tmp/coast.npz', final=np.fromfile('/tmp/coast.f32', np.float32).reshape(e, w))                 # what shore.py lays its rocks by
print('highest', final.max(), 'land', int((final > 0).sum()) * cell ** 2 / 1e6, 'km2')
if len(sys.argv) > 2:
    k = 8; f = cv2.resize(final, None, fx=k, fy=k, interpolation=cv2.INTER_LINEAR); a, b = np.gradient(f, cell / k); l = np.sqrt(a * a + b * b + 1); s = np.clip((.62 + b * .5 - a * .62) / l, .08, 1.25); u = np.where(f[..., None] > 0, np.where((np.hypot(a, b) > .75)[..., None], (150, 160, 168), (95, 150, 130)) * s[..., None], np.array([150, 110, 50]) * np.exp(f.clip(-60, 0) / 40)[..., None] + 20)
    for lev in range(10, 200, 10): cv2.drawContours(u, cv2.findContours((f > lev).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0], -1, (60, 60, 60) if lev % 50 else (20, 20, 120), 1)
    at = lambda u_, v_: (int((u_ - Cu + cell / 2) / cell * k), int((v_ - Cv + cell / 2) / cell * k))
    for p in P['pads']: cv2.rectangle(u, at(p[0], p[2]), at(p[1], p[3]), (255, 255, 255), 1)
    for a_, b_, mid, w_, *_ in P['flights']: cv2.rectangle(u, at(a_, mid - w_), at(b_, mid + w_), (200, 255, 255), 1)
    cv2.imwrite(sys.argv[2], u.clip(0, 255).astype(np.uint8))
