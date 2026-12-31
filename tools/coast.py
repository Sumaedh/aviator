# The long coasts: gives the four big islands sea cliffs on their points and beaches in their bays, coves, stacks and a sea bed that shelves, where one flat beach ran round all of them. Writes the change into
# assets/relief.png and relief_n.webp (see terrain.py), and into the first one's blue how far the shore is (2 m a step, above 128 is land). shore.py then lays out the rocks.
# Run from the repository with the relief of release 37 in place (git show 20b4dee:assets/relief.png), node, numpy and cv2 at hand:  python3 tools/coast.py [preview.png]
import subprocess, json, sys, os, numpy as np, cv2
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); UNIT = .05
# The formula's height at every cell, and what must stay where it is: whatever levels put on the ground, and the gates that are flown through.
dump = """import { terrainHeight, RELIEF as R, ALONE, FLATS } from './terrain.js'; import { Battle } from './battle.js'; import { EVENTS, STORY, SANDBOX, startMission } from './missions.js'; import { writeSync } from 'fs';
const H = new Float32Array(R.nx * R.nz), T = []; for (let j = 0; j < R.nz; j++) for (let i = 0; i < R.nx; i++) H[j * R.nx + i] = terrainHeight(R.x0 + (i + .5) * R.cell, R.z0 + (j + .5) * R.cell);
for (const ac of ['peregrine', 'swift']) for (const l of [...EVENTS.flatMap(e => e.levels), ...STORY, ...Object.values(SANDBOX)]) { if (!l.setup) continue; const B = new Battle(); B.era = ac === 'swift' ? 'prop' : 'jet'; const m = startMission(l, B, ac, { start: l.start || 'air', enemies: 2, wingmen: 1, skill: 'veteran' });
  for (const g of B.ground) T.push(g.kind === 'ship' || g.parent?.kind === 'ship' ? [g.pos.x, g.pos.z, 900, 0] : [g.pos.x, g.pos.z, 260, 0]); for (const g of m?.gates || []) { const q = g.pos || g; if (q.y < 400) T.push([q.x, q.z, 350, q.y]); } }
const head = Buffer.from(JSON.stringify({ x0: R.x0, z0: R.z0, cell: R.cell, nx: R.nx, nz: R.nz, A: ALONE, F: FLATS, T })), n = Buffer.alloc(4); n.writeUInt32LE(head.length); const all = Buffer.concat([n, head, Buffer.from(H.buffer)]); for (let o = 0; o < all.length;) o += writeSync(1, all, o);"""
raw = subprocess.run(['node', '--input-type=module', '-e', dump], cwd=A, check=True, capture_output=True).stdout; k = int.from_bytes(raw[:4], 'little'); D = json.loads(raw[4:4 + k]); cell, nx, nz = D['cell'], D['nx'], D['nz']
formula = np.frombuffer(raw[4 + k:], np.float32).reshape(nz, nx); R = cv2.imread(f'{A}/assets/relief.png'); step = R[..., 2].astype(np.int32) * 256 + R[..., 1] - 32768; X = D['x0'] + (np.arange(nx, dtype=np.float32) + .5) * cell; Z = D['z0'] + (np.arange(nz, dtype=np.float32) + .5) * cell
a = D['A']; alone = (X[None] >= a['x']) & (X[None] < a['x'] + a['w']) & (Z[:, None] >= a['z']) & (Z[:, None] < a['z'] + a['d'])   # the bridge's islands are drawn by isles.py and only get their rocks here
h0 = np.where(alone, a['bed'], formula) + step * np.float32(UNIT); X, Z = np.meshgrid(X, Z)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); soft = lambda m, s: cv2.GaussianBlur(np.asarray(m, np.float32), (0, 0), s)
def noise(size, seed): r = np.random.default_rng(seed); g = r.standard_normal((int(nz * cell / size) + 4, int(nx * cell / size) + 4)).astype(np.float32); return cv2.resize(g, (nx, nz), interpolation=cv2.INTER_CUBIC) * .6      # smooth lumps about `size` metres across, mostly -1 to 1
def fbm(size, seed, n=3): return sum(noise(size / 2 ** k, seed * 10 + k) * .5 ** k for k in range(n)) / sum(.5 ** k for k in range(n))
def away(h): m = (h > 0).astype(np.uint8); d = (cv2.distanceTransform(m, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)) * cell; return soft(np.where(d > 0, d - cell / 2, d + cell / 2).astype(np.float32), 1.2)   # metres inland; negative at sea

d0 = away(h0); free = np.ones_like(h0)                                                                                # free: 1 where the coast may be redrawn
for x, z, r, y in D['T']:
    if abs(d0[int((z - D['z0']) / cell), int((x - D['x0']) / cell)]) < (r + 700): free = np.minimum(free, smooth(r, r + 350, np.hypot(X - x, Z - z)))   # what stands well inland is seated on whatever the land is
low = np.full_like(h0, 99.)                                                                                           # no cliff in the way of a landing
for cx, cz, rx, rz, _, m in D['F']: q = np.hypot((np.abs(X - cx) - rx).clip(0), (np.abs(Z - cz) - rz).clip(0)); free = np.minimum(free, smooth(200, 700, q)); low = np.minimum(low, 7 + 90 * smooth(500, 2300, np.abs(X - cx)) + 90 * smooth(4200, 6500, np.abs(Z - cz)))
rim = np.minimum.reduce([X - a['x'], a['x'] + a['w'] - X, Z - a['z'], a['z'] + a['d'] - Z]); free *= smooth(0, 700, -rim)
# The shore, bent into bays, coves and points, and then how far it is from everywhere
d = d0 + free * (fbm(3000, 12, 2) * 330 + fbm(950, 3, 2) * 150 + fbm(280, 4, 2) * 50) * (1 - smooth(900, 1900, np.abs(d0))); d = d.astype(np.float32); gx = cv2.Sobel(d, cv2.CV_32F, 1, 0, ksize=3) / (8 * cell); gz = cv2.Sobel(d, cv2.CV_32F, 0, 1, ksize=3) / (8 * cell)
near = d / np.sqrt(gx * gx + gz * gz).clip(.35); far = away(d); t = smooth(60, 160, np.abs(far)); d = near * (1 - t) + far * t
point = .5 - soft((d > 0).astype(np.float32), 500 / cell)                                                             # above nothing on a headland, below in a bay
at_shore = lambda f, s=5: soft(f * (np.abs(d) < 60), s) / (soft((np.abs(d) < 60).astype(np.float32), s) + 1e-4)       # what a field is at the nearest shore
wall = smooth(-.1, .24, at_shore(point) * 2.4 + fbm(2600, 1, 2) * .4 + fbm(700, 2, 2) * .22 + np.where(Z < -12000, .1, 0)) * free   # 1 cliff, 0 beach
top = np.minimum((15 + 40 * smooth(-.9, 1.1, fbm(1300, 5, 2)) + 38 * smooth(-11000, -14000, Z) * smooth(-.2, .9, fbm(2100, 6, 2))) * (.75 + .3 * fbm(230, 7, 2)), low).clip(4)   # how high the cliffs stand
wide = 45 + 75 * smooth(-1, 1, fbm(800, 8, 2)); s = np.clip(-d, 0, None); u = np.clip(d, 0, None); over = lambda a, b, k: np.maximum(a, b) + (k - np.abs(a - b)).clip(0) ** 2 / (4 * k)   # over: the higher of two, without a crease
beach = 5.2 * (1 - np.exp(-u / wide)) + .0085 * u.clip(0, 700); t = smooth(90, 600, u); land = beach * (1 - t) + over(h0, 10. + 1.5 * fbm(700, 13, 2), 8) * t
bluff = top * smooth(-1, 27, u + 4 * fbm(90, 9, 2)) * (1 - smooth(120, 1500, u)); land = land * (1 - wall) + over(land, bluff, 10) * wall
sea = -np.where(s < 130, .5 + .055 * s, 7.65 + .3 * (s - 130)); steep = -np.where(s < 60, .8 + .2 * s, 12.8 + .35 * (s - 60)); bed = sea * (1 - wall) + steep * wall; t = smooth(180, 700, s); bed = bed * (1 - t) + np.minimum(h0, bed * .3) * t
new = np.where(d > 0, land, bed)
# Bare rocks off the points
r = np.random.default_rng(38); ys, xs = np.nonzero((wall > .6) & (d < -75) & (d > -230)); pick = r.permutation(len(ys)); rocks = []
for i in pick:
    x, z = float(X[ys[i], xs[i]]), float(Z[ys[i], xs[i]])
    if all((x - p[0]) ** 2 + (z - p[1]) ** 2 > (620 if r.random() < .8 else 190) ** 2 for p in rocks): rocks.append((x, z, float(r.uniform(30, 62)), float(r.uniform(.3, .62))))
    if len(rocks) > 260: break
lumpy = fbm(46, 11, 2)
for x, z, q, k in rocks:
    i, j = int((x - D['x0']) / cell), int((z - D['z0']) / cell); w = np.s_[max(0, j - 5):j + 6, max(0, i - 5):i + 6]; e = np.hypot((X[w] - x) * 1.15, Z[w] - z) + lumpy[w] * q * .4; new[w] = np.maximum(new[w], (q * k + 5) * (1 - (e / q).clip(0) ** 2.6) - 1)
k = free * np.where(d > 0, 1, 1 - smooth(1900, 2400, -d0)); final = (h0 * (1 - k) + new * k).astype(np.float32); final[alone] = h0[alone]
q = np.round((final - h0) / UNIT).astype(np.int32); print('misplaced', sum(1 for x, z, *_ in D['T'] if abs(final[int((z - D['z0']) / cell), int((x - D['x0']) / cell)] - h0[int((z - D['z0']) / cell), int((x - D['x0']) / cell)]) > .1), 'cells changed', int((q != 0).sum()), 'highest rise', float((final - h0).max()), 'islets', len(rocks))
gx = cv2.Sobel(final, cv2.CV_32F, 1, 0, ksize=3) / (8 * cell); gz = cv2.Sobel(final, cv2.CV_32F, 0, 1, ksize=3) / (8 * cell); l = np.sqrt(gx * gx + gz * gz + 1); sky = np.clip(1 - .9 * np.clip(soft(final, 3) - final, 0, 40) / 40, 0, 1) * 255
G = cv2.imread(f'{A}/assets/relief_n.webp'); m = cv2.dilate((q != 0).astype(np.uint8), np.ones((3, 3))) > 0; G[m] = np.dstack([sky, np.clip(-gz / l * 127.5 + 127.5, 0, 255), np.clip(-gx / l * 127.5 + 127.5, 0, 255)]).astype(np.uint8)[m]; cv2.imwrite(f'{A}/assets/relief_n.webp', G, [cv2.IMWRITE_WEBP_QUALITY, 95])
# How far the shore is: from the height itself close to it, where 24 m cells are too coarse to measure
near = final / np.sqrt(gx * gx + gz * gz).clip(.02); far = away(final); t = smooth(20, 60, np.abs(far)); edge = np.clip(near, -60, 60) * (1 - t) + far * t
v = step + q + 32768; R = np.dstack([np.clip(np.round(edge / 2) + 128, 1, 255), v & 255, v >> 8]).astype(np.uint8); cv2.imwrite(f'{A}/assets/relief.png', R, [cv2.IMWRITE_PNG_COMPRESSION, 9])
np.savez('/tmp/coast.npz', final=final, wall=np.where(alone, 0, wall), h0=h0)
