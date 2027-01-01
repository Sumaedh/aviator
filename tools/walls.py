# Buttresses and gullies on the steep slopes of the whole world, where the formula and the erosion left smooth sheets. Every steep place is moved in or out of its wall by up to 125 m (the higher it is, the further), by a pattern that runs down the slope. (The rain of erode.c is no use here: it lets everything steeper than 42 degrees slide.)
# Changes assets/relief.png and relief_n.webp in place: run it once, after every other tool that shapes the land, from the relief before release 68 (git show c3e5653:assets/relief.png > <folder>/relief.png, the same for relief_n.webp).
#   ERODE=<compiled erode.c> python3 tools/walls.py <folder> [preview.jpg]        about 20 s. Nothing within 90 m of the sea, near a rock of the coast, on the bridge's islands, on Halcyon or by the tunnel is touched.
import subprocess, json, sys, os, struct, numpy as np, cv2
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC, UNIT = sys.argv[1], .05
for f in ('relief.png', 'relief_n.webp'): open(f'{A}/assets/{f}', 'wb').write(open(f'{SRC}/{f}', 'rb').read())
dump = """import './tests/relief.mjs'; import { terrainHeight, RELIEF as R, ALONE, FLATS } from './terrain.js'; import { ISLE } from './halcyon.js'; import { DOOR, WAY } from './fjord.js'; import fs from 'fs'; const H = new Float32Array(R.nx * R.nz);
for (let j = 0; j < R.nz; j++) for (let i = 0; i < R.nx; i++) H[j * R.nx + i] = terrainHeight(R.x0 + (i + .5) * R.cell, R.z0 + (j + .5) * R.cell); fs.writeFileSync('/tmp/walls.f32', H); console.log(JSON.stringify({ x0: R.x0, z0: R.z0, nx: R.nx, nz: R.nz, cell: R.cell, boxes: [ALONE, ISLE], flats: FLATS, door: DOOR, way: WAY }));"""
D = json.loads(subprocess.run(['node', '--input-type=module', '-e', dump], cwd=A, check=True, capture_output=True, text=True).stdout); cell, N, M, X0, Z0 = D['cell'], D['nx'], D['nz'], D['x0'], D['z0']
h0 = np.fromfile('/tmp/walls.f32', np.float32).reshape(M, N); smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)
R = cv2.imread(f'{A}/assets/relief.png'); inland = (R[..., 0].astype(np.float32) - 128) * 2; free = ((inland > 90) & (h0 > 4)).astype(np.uint8); col = lambda x: int(round((x - X0) / cell)); row = lambda z: int(round((z - Z0) / cell))
for b in D['boxes']: free[max(row(b['z']) - 4, 0):row(b['z'] + b['d']) + 4, max(col(b['x']) - 4, 0):col(b['x'] + b['w']) + 4] = 0
for x, z, w, d, *_ in D['flats']: free[row(z - d + 340):row(z + d - 340), col(x - w):col(x + w)] = 0
x, z = D['door']; cv2.circle(free, (col(x), row(z)), 22, 0, -1)
b = np.fromfile(f'{A}/assets/shore.bin', np.dtype([('x', '<f4'), ('z', '<f4'), ('rest', 'V8')])); near = np.zeros((M, N), np.uint8); near[((b['z'] - Z0) / cell).astype(int).clip(0, M - 1), ((b['x'] - X0) / cell).astype(int).clip(0, N - 1)] = 1
free[cv2.dilate(near, np.ones((5, 5), np.uint8)) > 0] = 0; give = smooth(0, 6, cv2.distanceTransform(free, cv2.DIST_L2, 5))         # fades in over 150 m from whatever must stay
rng = np.random.default_rng(3); cx, cz = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(M, dtype=np.float32))
def grad(h): return cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / (8 * cell), cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / (8 * cell)
K = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n)); ux, uz = grad(blur(h0, 2.5)); sharp = np.hypot(ux, uz); ux, uz = grad(blur(h0, 5)); l = np.hypot(ux, uz); ux, uz = ux / (l + .02), uz / (l + .02)      # uphill, felt as far as 200 m before the foot of a wall
steep = blur(smooth(.5, 1.1, cv2.dilate(sharp, K(9))), 3) * give; tall = blur(cv2.dilate(h0, K(25)) - cv2.erode(h0, K(25)), 8); reach = np.clip(tall * .17, 8, 125) * steep     # how far a wall may move: the higher it is, the further
fjord = np.zeros((M, N), np.uint8); way = D['way']
for a, b in zip(way, way[1:]):
    for t in np.linspace(0, 1, 40): cv2.circle(fjord, (col(a[0] + (b[0] - a[0]) * t), row(a[1] + (b[1] - a[1]) * t)), int((a[3] + (b[3] - a[3]) * t) / cell) + 9, 1, -1)
def drawn(a, reach):                                                                                               # a pattern drawn out along the way water runs
    out, w = a.copy(), 1.
    for s in (-1, 1):
        x, z = cx.copy(), cz.copy()
        for i in range(reach):
            gx, gz = cv2.remap(ux, x, z, cv2.INTER_LINEAR), cv2.remap(uz, x, z, cv2.INTER_LINEAR); x += s * gx * .8; z += s * gz * .8; k = .5 + .5 * np.cos(np.pi * (i + 1) / (reach + 1)); out += k * cv2.remap(a, x, z, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); w += k
    return out / w
def noise(size): a = blur(rng.standard_normal((M, N)), size / cell / 2.6); return a / a.std()
ribs = drawn(noise(420), 16); ribs /= ribs[steep > .5].std(); small = drawn(noise(150), 10); small /= small[steep > .5].std(); big = noise(1100)
out = np.tanh(.62 * (.75 - np.abs(ribs)) + .17 * (np.abs(small) - .8) + .3 * big) * reach; out = np.where(fjord > 0, np.minimum(out, 8), out)           # sharp spurs with narrow clefts in them; the way up the fjord stays as wide as it is
h = cv2.remap(h0, (cx + ux * out / cell).astype(np.float32), (cz + uz * out / cell).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
flat = blur(cv2.dilate((np.hypot(*grad(blur(h, 1))) < .3).astype(np.uint8), K(11)), 1.5); fan = flat * np.minimum(steep * 2, 1) * (.45 + .55 * smooth(.2, -.4, out / (reach + 1))); h += np.maximum(blur(h, 3.5) - h, 0) * fan * (fjord == 0)            # what falls out of a cleft lies below it
v = R[..., 1].astype(np.int32) + R[..., 2].astype(np.int32) * 256; h = np.where(free > 0, np.maximum(h, 4), h0); q = np.where(np.abs(h - h0) < .3, 0, np.round((h - h0) / UNIT)).astype(np.int32); q = np.clip(v + q, 1, 65534) - v; v = v + q; final = (h0 + q * UNIT).astype(np.float32)
print('moved', round(float((q != 0).mean() * 100), 1), '% of the world, up to', float((q * UNIT).max()), 'and', float((q * UNIT).min()), 'm; where steep, on average', round(float(np.abs(q * UNIT)[steep > .5].mean()), 1))
R[..., 1], R[..., 2] = v & 255, v >> 8; cv2.imwrite(f'{A}/assets/relief.png', R, [cv2.IMWRITE_PNG_COMPRESSION, 9])
final.tofile('/tmp/walls_final'); subprocess.run([os.environ['ERODE'], 'ao', '/tmp/walls_final', str(N), str(M), str(cell), '/tmp/walls_ao'], check=True); sky = np.fromfile('/tmp/walls_ao', np.uint8).reshape(M, N)
gx, gz = grad(final); l = np.sqrt(gx * gx + gz * gz + 1); c = cv2.dilate((q != 0).astype(np.uint8), np.ones((3, 3))) > 0; G = cv2.imread(f'{A}/assets/relief_n.webp'); G[c] = np.dstack([sky, np.clip(-gz / l * 127.5 + 127.5, 0, 255), np.clip(-gx / l * 127.5 + 127.5, 0, 255)]).astype(np.uint8)[c]; cv2.imwrite(f'{A}/assets/relief_n.webp', G, [cv2.IMWRITE_WEBP_QUALITY, 95])
if len(sys.argv) > 2:
    def shade(h): a, b = grad(h); return np.clip((.55 - a * -.9 + b * .7) / np.sqrt(1 + a * a + b * b), .03, 1) * 255 * (h > 1)
    w = np.s_[row(-48500):row(-34000), col(-9000):col(8500)]; cv2.imwrite(sys.argv[2], np.vstack([shade(h0)[w], shade(final)[w]]).astype(np.uint8))
