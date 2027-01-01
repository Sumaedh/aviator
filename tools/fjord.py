# The fjord of chapter 9: cuts a winding arm of the sea into the mountains of the enemy island, a step at its head, a bowl behind it and a notch in the last wall, over which one comes out above the airfield.
# Writes assets/relief.png and assets/relief_n.webp (see terrain.py). Runs after coast.py, always from the relief before release 50: git show 4e9f7d3:assets/relief.png > <folder>/relief.png, the same for relief_n.webp.
# From the repository, with node, numpy and cv2: ERODE=<compiled erode.c> python3 tools/fjord.py <folder> [preview.jpg], then ONLY=-9700,8400,-48700,-34700 python3 tools/shore.py      about 40 s
import subprocess, json, sys, os, numpy as np, cv2
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC, UNIT, F = sys.argv[1], .05, 2
for f in ('relief.png', 'relief_n.webp'): open(f'{A}/assets/{f}', 'wb').write(open(f'{SRC}/{f}', 'rb').read())
dump = """import './tests/relief.mjs'; import { terrainHeight, RELIEF as R } from './terrain.js'; import { WAY, NOTCH, DOOR } from './fjord.js'; import fs from 'fs'; const H = new Float32Array(%d * %d);
for (let j = 0; j < %d; j++) for (let i = 0; i < %d; i++) H[j * %d + i] = terrainHeight(R.x0 + (%d + i + .5) * R.cell, R.z0 + (%d + j + .5) * R.cell); fs.writeFileSync('/tmp/fjord.f32', H); console.log(JSON.stringify({ x0: R.x0, z0: R.z0, cell: R.cell, way: WAY, notch: NOTCH, door: DOOR }));"""
I0, J0, N, M = 510, 260, 760, 590                                                                                     # cells: x from -9760 to 8480, z from -48760 to -34600
D = json.loads(subprocess.run(['node', '--input-type=module', '-e', dump % (N, M, M, N, N, I0, J0)], cwd=A, check=True, capture_output=True, text=True).stdout); cell = D['cell']; fine = cell / F
h0 = np.fromfile('/tmp/fjord.f32', np.float32).reshape(M, N); X0, Z0 = D['x0'] + I0 * cell, D['z0'] + J0 * cell; n, m = N * F, M * F
X, Z = np.meshgrid((X0 + (np.arange(n) + .5) * fine).astype(np.float32), (Z0 + (np.arange(m) + .5) * fine).astype(np.float32)); old = cv2.resize(h0, (n, m), interpolation=cv2.INTER_CUBIC)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(size, seed): r = np.random.default_rng(seed); g = r.standard_normal((int(m * fine / size) + 4, int(n * fine / size) + 4)).astype(np.float32); return cv2.resize(g, (n, m), interpolation=cv2.INTER_CUBIC) * .6
def fbm(size, seed, k=4): return sum(noise(size / 2 ** i, seed * 10 + i) * .5 ** i for i in range(k)) / sum(.5 ** i for i in range(k))
# The way: x, z, height of the floor, half its width. Drawn as a smooth curve, then for every point of the land the nearest place on it.
def curve(P):
    P = np.array(P, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); t = np.linspace(0, 1, 40, endpoint=False)[:, None]
    return [.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in (P[i:i + 4] for i in range(len(P) - 3))] + [P[-2:-1]]
C = np.vstack(curve(D['way']) + curve(D['notch'])).astype(np.float32); bx, bz = X + fbm(620, 1) * 130 + fbm(140, 2, 3) * 26, Z + fbm(620, 3) * 130 + fbm(140, 4, 3) * 26      # the walls are bent and frayed, the way is not
low = np.full((m, n), 1e9, np.float32)
sheer, upper, brow = 1.75 + .7 * fbm(420, 5, 3), .98 + .28 * fbm(900, 7, 2), (230 + 260 * fbm(760, 8, 3)).clip(40)   # a wall is bare cliff as far up as its brow (50 to 65 degrees), and a slope above
for x, z, y, w in C[::2]:
    d = np.hypot(bx - x, bz - z) - w; e = d.clip(0); low = np.minimum(low, y + np.minimum(e * sheer, brow + (e - brow / sheer) * upper) * smooth(-30, 60, d))
ledge = fbm(210, 6, 3); low = low + np.where(low > 40, 34 * ledge * smooth(40, 200, low), 0)                              # ribs and ledges
k = 90.; cut = np.minimum(old, low) - (k - np.abs(old - low)).clip(0) ** 2 / (4 * k); rim = np.minimum.reduce([X - X0, X0 + n * fine - X, Z - Z0, Z0 + m * fine - Z]); hold = smooth(60, 500, rim) * smooth(-35330, -35700, Z); h = old * (1 - hold) + np.minimum(old, cut) * hold
if os.environ.get('ERODE'):                                                                                            # rain cuts gullies into the new walls, and nowhere else
    new = smooth(4, 60, old - h); T = '/tmp/fjord_'; h.astype(np.float32).tofile(T + 'h'); ((h < 4) | (new < .05)).astype(np.uint8).tofile(T + 'lock'); subprocess.run([os.environ['ERODE'], 'erode', T + 'h', T + 'lock', str(n), str(m), str(fine), str(int(n * m * .5)), T + 'e'], check=True); e = np.fromfile(T + 'e', np.float32).reshape(m, n); h = h + (e - h) * new
x, z, y, w = D['way'][-1]; q = np.hypot(X - x, Z - z); k = 1 - smooth(70, 190, q); h = h * (1 - k) + y * k                     # level ground before the doors
x, z = D['door']; u, k = Z - z - 20, 1 - smooth(75, 190, np.abs(X - x) + 14 * fbm(90, 9, 2)); k *= 1 - smooth(330, 620, u); h = np.where(u < 0, h * (1 - k * smooth(-170, -120, u)) + y * k * smooth(-170, -120, u), h * (1 - k) + np.maximum(h, y + np.minimum(u * 2.1, 105 + u * .25)) * k)   # and a sheer foot of rock behind them, which ends inside the wall
R = cv2.imread(f'{A}/assets/relief.png'); B = np.s_[J0:J0 + M, I0:I0 + N]; v = R[B][..., 1].astype(np.int32) + R[B][..., 2].astype(np.int32) * 256; deep = h0 - (v - 1) * UNIT    # deeper than this two bytes cannot say
final = h.reshape(M, F, N, F).mean((1, 3)).astype(np.float32); print('too deep by', float((deep - final).max()), 'in', int((final < deep).sum()), 'cells'); final = np.maximum(np.where(np.abs(final - h0) < .6, h0, final), deep).astype(np.float32); q = np.round((final - h0) / UNIT).astype(np.int32); v = v + q; print('deepest cut', float((h0 - final).max()), 'stored from', int(v.min() - 32768) * UNIT, 'cells', int((q != 0).sum())); assert v.min() >= 0 and v.max() < 65536
blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s); away = (cv2.distanceTransform((final > 0).astype(np.uint8), cv2.DIST_L2, 5) - cv2.distanceTransform((final <= 0).astype(np.uint8), cv2.DIST_L2, 5)) * cell; away = blur(np.where(away > 0, away - cell / 2, away + cell / 2), 1.2)
gx = cv2.Sobel(final, cv2.CV_32F, 1, 0, ksize=3) / (8 * cell); gz = cv2.Sobel(final, cv2.CV_32F, 0, 1, ksize=3) / (8 * cell); l = np.sqrt(gx * gx + gz * gz + 1); s = smooth(20, 60, np.abs(away)); edge = np.clip(final / np.sqrt(gx * gx + gz * gz).clip(.02), -60, 60) * (1 - s) + away * s
c = cv2.dilate((q != 0).astype(np.uint8), np.ones((3, 3))) > 0; c[[0, -1]] = False; c[:, [0, -1]] = False; near = cv2.dilate(((q != 0) & (final < 60)).astype(np.uint8), np.ones((15, 15))) > 0
R[B] = np.dstack([np.where(near, np.clip(np.round(edge / 2) + 128, 1, 255), R[B][..., 0]), v & 255, v >> 8]).astype(np.uint8); cv2.imwrite(f'{A}/assets/relief.png', R, [cv2.IMWRITE_PNG_COMPRESSION, 9])
final.tofile('/tmp/fjord_final'); subprocess.run([os.environ['ERODE'], 'ao', '/tmp/fjord_final', str(N), str(M), str(cell), '/tmp/fjord_ao'], check=True) if os.environ.get('ERODE') else None; sky = np.fromfile('/tmp/fjord_ao', np.uint8).reshape(M, N)   # a deep cut sees little of the sky
G = cv2.imread(f'{A}/assets/relief_n.webp'); g = np.dstack([sky, np.clip(-gz / l * 127.5 + 127.5, 0, 255), np.clip(-gx / l * 127.5 + 127.5, 0, 255)]).astype(np.uint8); view = G[B]; view[c] = g[c]; G[B] = view; cv2.imwrite(f'{A}/assets/relief_n.webp', G, [cv2.IMWRITE_WEBP_QUALITY, 95])
whole = "import './tests/relief.mjs'; import { terrainHeight, RELIEF as R } from './terrain.js'; import fs from 'fs'; const H = new Float32Array(R.nx * R.nz); for (let j = 0; j < R.nz; j++) for (let i = 0; i < R.nx; i++) H[j * R.nx + i] = terrainHeight(R.x0 + (i + .5) * R.cell, R.z0 + (j + .5) * R.cell); fs.writeFileSync('/tmp/coast.f32', H); console.log(R.nx, R.nz);"
w, d = map(int, subprocess.run(['node', '--input-type=module', '-e', whole], cwd=A, check=True, capture_output=True, text=True).stdout.split()); np.savez('/tmp/coast.npz', final=np.fromfile('/tmp/coast.f32', np.float32).reshape(d, w))      # what shore.py lays its rocks by
if len(sys.argv) > 2:
    s = np.clip((.6 - gx * -.8 + gz * .6) / l, .05, 1.3); u = np.zeros((M, N, 3), np.float32); u[...] = (120, 80, 40); g = final > 0; u[g] = (215, 210, 205); u[g & (np.hypot(gx, gz) > .8)] = (120, 125, 130); u = u * np.where(g, s, 1)[..., None]
    for x, z, *_ in C: cv2.circle(u, (int((x - X0) / cell), int((z - Z0) / cell)), 0, (0, 0, 255), -1)
    for lev in (160, 500, 1000): cv2.drawContours(u, cv2.findContours((final > lev).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0], -1, (0, 200, 255), 1)
    cv2.imwrite(sys.argv[2], cv2.resize(u, None, fx=1.8, fy=1.8).clip(0, 255).astype(np.uint8))
