# Cuts the cove, the sheer wall behind it and the bed of the stream above (falls.js) into the relief. Changes assets/relief.png and relief_n.webp in place: run it once, after every other tool that shapes the land (walls.py too),
# from the relief before release 78 (git show 219733c:assets/relief.png > <folder>/relief.png, the same for relief_n.webp), then ONLY=-2700,-1900,-42700,-41800 python3 tools/shore.py
#   ERODE=<compiled erode.c> python3 tools/falls.py <folder> [preview.png]        a few seconds
import subprocess, json, sys, os, numpy as np, cv2
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC, UNIT = sys.argv[1], .05
for f in ('relief.png', 'relief_n.webp'): open(f'{A}/assets/{f}', 'wb').write(open(f'{SRC}/{f}', 'rb').read())
dump = """import './tests/relief.mjs'; import { terrainHeight, RELIEF as R } from './terrain.js'; import { FALL } from './falls.js'; import fs from 'fs'; const H = new Float32Array(R.nx * R.nz);
for (let j = 0; j < R.nz; j++) for (let i = 0; i < R.nx; i++) H[j * R.nx + i] = terrainHeight(R.x0 + (i + .5) * R.cell, R.z0 + (j + .5) * R.cell); fs.writeFileSync('/tmp/falls.f32', H); console.log(JSON.stringify({ x0: R.x0, z0: R.z0, nx: R.nx, nz: R.nz, cell: R.cell, ...FALL }));"""
land = lambda: json.loads(subprocess.run(['node', '--input-type=module', '-e', dump], cwd=A, check=True, capture_output=True, text=True).stdout)
D = land(); cell = D['cell']; W = np.fromfile('/tmp/falls.f32', np.float32).reshape(D['nz'], D['nx'])
I0, J0, N, M, F = (-3200 - D['x0']) // cell, (-43500 - D['z0']) // cell, 90, 100, 6; B = np.s_[J0:J0 + M, I0:I0 + N]; h0 = W[B].copy(); smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
X, Z = np.meshgrid(D['x0'] + (I0 + (np.arange(N * F) + .5) / F) * cell, D['z0'] + (J0 + (np.arange(M * F) + .5) / F) * cell); old = cv2.resize(h0, (N * F, M * F), interpolation=cv2.INTER_LINEAR); rng = np.random.default_rng(5)
def noise(size): a = cv2.GaussianBlur(rng.standard_normal(X.shape).astype(np.float32), (0, 0), size * F / cell / 2.6); return a / a.std()
a, b = D['way']; x, z = X - D['x'], Z - D['z']; s, t = x * a + z * b, -x * b + z * a; s0, s1, r = D['cove']; rough = 11 * noise(150) + 5 * noise(55)
d = np.hypot(s - np.clip(s, s0, s1), t) - r - rough * smooth(20, 60, np.abs(t)); cove = np.where(d < 0, -16, -16 + d * (7 + 15 * smooth(85, 30, np.abs(t))))   # a slot with a sheer wall all round, sheerest where the water comes down
S, Y = np.array(D['bed'], float).T; y = np.interp(s, S, Y); w = np.interp(s, [368, 420, 700, 1060], [15, 24, 20, 26]); e = np.abs(t + 9 * np.sin(s / 61) * smooth(400, 470, s)) - w
bed = np.where(s > S[0] - 6, y + np.maximum(e, 0) * (1.9 + .35 * noise(90)), 1e9)                                                              # the stream's cut, with steep sides
h = np.where(s > 1060, old, np.minimum(old, np.minimum(cove, bed)))
final = h0 + (h - old).reshape(M, F, N, F).mean((1, 3)).astype(np.float32); R = cv2.imread(f'{A}/assets/relief.png'); v = R[B][..., 1].astype(np.int32) + R[B][..., 2].astype(np.int32) * 256
q = np.where(np.abs(final - h0) < .6, 0, np.round((final - h0) / UNIT)).astype(np.int32); q = np.maximum(q, 1 - v); v = v + q; final = h0 + q * UNIT; assert not q[[0, -1]].any() and not q[:, [0, -1]].any(); print('cells', int((q != 0).sum()), 'deepest', float((q * UNIT).min()))
blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s); away = (cv2.distanceTransform((final > 0).astype(np.uint8), cv2.DIST_L2, 5) - cv2.distanceTransform((final <= 0).astype(np.uint8), cv2.DIST_L2, 5)) * cell; away = blur(np.where(away > 0, away - cell / 2, away + cell / 2), 1.2)
gx, gz = (cv2.Sobel(final.astype(np.float32), cv2.CV_32F, i, 1 - i, ksize=3) / (8 * cell) for i in (1, 0)); l = np.sqrt(gx * gx + gz * gz + 1); k = smooth(20, 60, np.abs(away)); edge = np.clip(final / np.sqrt(gx * gx + gz * gz).clip(.02), -60, 60) * (1 - k) + away * k
c = cv2.dilate((q != 0).astype(np.uint8), np.ones((3, 3))) > 0; near = cv2.dilate(((q != 0) & (final < 60)).astype(np.uint8), np.ones((15, 15))) > 0
R[B] = np.dstack([np.where(near, np.clip(np.round(edge / 2) + 128, 1, 255), R[B][..., 0]), v & 255, v >> 8]).astype(np.uint8); cv2.imwrite(f'{A}/assets/relief.png', R, [cv2.IMWRITE_PNG_COMPRESSION, 9])
final.astype(np.float32).tofile('/tmp/falls_h'); subprocess.run([os.environ['ERODE'], 'ao', '/tmp/falls_h', str(N), str(M), str(cell), '/tmp/falls_ao'], check=True); sky = np.fromfile('/tmp/falls_ao', np.uint8).reshape(M, N)
G = cv2.imread(f'{A}/assets/relief_n.webp'); view = G[B]; view[c] = np.dstack([sky, np.clip(-gz / l * 127.5 + 127.5, 0, 255), np.clip(-gx / l * 127.5 + 127.5, 0, 255)]).astype(np.uint8)[c]; G[B] = view; cv2.imwrite(f'{A}/assets/relief_n.webp', G, [cv2.IMWRITE_WEBP_QUALITY, 95])
land(); np.savez('/tmp/coast.npz', final=np.fromfile('/tmp/falls.f32', np.float32).reshape(D['nz'], D['nx']))      # what shore.py lays its rocks by
if len(sys.argv) > 2:
    def shade(h): a, b = np.gradient(h.astype(np.float32), cell)[::-1]; return np.where(h > 0, np.clip((.55 + a * .9 - b * .7) / np.sqrt(1 + a * a + b * b), .05, 1) * 255, 40)
    cv2.imwrite(sys.argv[2], cv2.resize(np.hstack([shade(h0), shade(final)]).astype(np.uint8), None, fx=7, fy=7, interpolation=cv2.INTER_NEAREST))
