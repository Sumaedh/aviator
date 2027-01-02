# Rivers and lakes where the rain would really run off this land. Floods every hollow, counts how much land drains through each cell, and where that is enough cuts a river: a level bed that only ever falls, banks that open onto what lies beside it. What cannot run off fills lakes.
# Changes assets/relief.png and relief_n.webp in place, writes assets/fresh.png (how far each cell is from fresh water: 128 is the edge, half a metre a step, less is in the water) and takes the coast's rocks out of the mouths (assets/shore.bin).
# Run it once, after every other tool that shapes the land (falls.py too), from the relief before release 88: git show e3ef20e:assets/relief.png > <folder>/relief.png, the same for relief_n.webp and shore.bin.
#   FLOW=<compiled flow.c> ERODE=<compiled erode.c> python3 tools/rivers.py <folder> [preview folder]        about 30 s
import subprocess, json, sys, os, numpy as np, cv2
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC, UNIT, T = sys.argv[1], .05, os.environ.get('TMP_', '/tmp/rivers')
for f in ('relief.png', 'relief_n.webp', 'shore.bin'): open(f'{A}/assets/{f}', 'wb').write(open(f'{SRC}/{f}', 'rb').read())
cv2.imwrite(f'{A}/assets/fresh.png', np.full(cv2.imread(f'{A}/assets/relief.png').shape[:2], 255, np.uint8))                # no water yet: targets look for a place without it
dump = f"""import './tests/relief.mjs'; import {{ terrainHeight, RELIEF as R, ALONE, FLATS, TOWN }} from './terrain.js'; import {{ ISLE }} from './halcyon.js'; import {{ DOOR, WAY, NOTCH }} from './fjord.js'; import {{ at, FALL }} from './falls.js'; import fs from 'fs';
import {{ Battle }} from './battle.js'; import {{ EVENTS, STORY, SANDBOX, startMission }} from './missions.js'; const H = new Float32Array(R.nx * R.nz), G = new Set();
for (const ac of ['peregrine', 'swift']) for (const l of [...EVENTS.flatMap(e => e.levels), ...STORY, ...Object.values(SANDBOX)]) {{ if (!l.setup) continue; const B = new Battle(); B.era = ac === 'swift' ? 'prop' : 'jet'; startMission(l, B, ac, {{ start: l.start || 'air', enemies: 2, wingmen: 1, skill: 'veteran' }}); for (const g of B.ground) G.add(Math.round(g.pos.x) + ',' + Math.round(g.pos.z)); }}
for (let j = 0; j < R.nz; j++) for (let i = 0; i < R.nx; i++) H[j * R.nx + i] = terrainHeight(R.x0 + (i + .5) * R.cell, R.z0 + (j + .5) * R.cell); fs.writeFileSync('{T}_h', H);
console.log(JSON.stringify({{ x0: R.x0, z0: R.z0, nx: R.nx, nz: R.nz, cell: R.cell, boxes: [ALONE, ISLE], flats: FLATS, town: TOWN, door: DOOR, way: [...WAY, ...NOTCH], top: at(1080, 0), stream: [0, 200, 400, 600, 800, 1040].map(s => at(s, 0)), ground: [...G].map(s => s.split(',').map(Number)) }}));"""
D = json.loads(subprocess.run(['node', '--input-type=module', '-e', dump], cwd=A, check=True, capture_output=True, text=True).stdout.strip().split('\n')[-1]); C, N, M, X0, Z0 = D['cell'], D['nx'], D['nz'], D['x0'], D['z0']
H = np.fromfile(f'{T}_h', np.float32).reshape(M, N); R = cv2.imread(f'{A}/assets/relief.png'); col = lambda x: int(round((x - X0) / C - .5)); row = lambda z: int(round((z - Z0) / C - .5)); smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# What no water may touch: airfields, the town, the islands of the bridge and Halcyon, the fjord, the tunnel, ground targets.
keep = np.zeros((M, N), np.uint8)
for b in D['boxes']: keep[max(row(b['z']) - 4, 0):row(b['z'] + b['d']) + 4, max(col(b['x']) - 4, 0):col(b['x'] + b['w']) + 4] = 1
for x, z, w, d, *_ in D['flats']: keep[row(z - d) - 3:row(z + d) + 4, col(x - w) - 3:col(x + w) + 4] = 1
t = D['town']; keep[row(t['z'] - 360):row(t['z'] + t['nz'] * t['pz'] + 400), col(t['x'] - 700):col(t['x'] + t['nx'] * t['px'] + 340)] = 1
x, z = D['door']; cv2.circle(keep, (col(x), row(z)), 24, 1, -1)
for a, b in zip(D['way'], D['way'][1:]):
    for k in np.linspace(0, 1, 60): cv2.circle(keep, (col(a[0] + (b[0] - a[0]) * k), row(a[1] + (b[1] - a[1]) * k)), int((a[3] + (b[3] - a[3]) * k) / C) + 7, 1, -1)
for x, z in D['ground']: cv2.circle(keep, (col(x), row(z)), 8, 1, -1)
stream = np.zeros((M, N), np.uint8)
for x, z in D['stream']: cv2.circle(stream, (col(x), row(z)), 9, 1, -1); cv2.circle(keep, (col(x), row(z)), 12, 1, -1)
sea = H <= .3
def flow(h, sink):
    h.astype(np.float32).tofile(f'{T}_in'); sink.astype(np.uint8).tofile(f'{T}_sink'); subprocess.run([os.environ['FLOW'], f'{T}_in', f'{T}_sink', str(N), str(M), T], check=True)
    return np.fromfile(f'{T}.area', np.float32) * C * C / 1e6, np.fromfile(f'{T}.to', np.int32), np.fromfile(f'{T}.fill', np.float32).reshape(M, N)
shut = (cv2.dilate(keep, np.ones((13, 13), np.uint8)) > 0).astype(np.uint8) * ((stream == 0) & ~sea); rng = np.random.default_rng(8); noise = lambda s, a: (lambda n: n / n.std() * a)(cv2.resize(cv2.GaussianBlur(rng.standard_normal((M // (s // 4) + 1, N // (s // 4) + 1)).astype(np.float32), (0, 0), 1.6), (N, M), interpolation=cv2.INTER_CUBIC))
high = np.where(sea, H, np.maximum(H + (noise(64, 5) + noise(24, 2)) * smooth(0, 30, H) + 90 * shut + 45 * np.exp(-cv2.distanceTransform(1 - shut, cv2.DIST_L2, 5) / 14), .31)); sink = sea | (stream > 0)          # only for finding the way: round what must stay dry in a bend, and never in a dead straight line down an even slope
# Hollows too deep to fill to the brim hold a lake at their bottom that nothing leaves.
lake, LEAST, CUT = np.full((M, N), np.nan, np.float32), 2.2, 13.                                     # LEAST: square kilometres that make a river; CUT: how deep a river cuts through what bars its way
_, _, F = flow(H, sink); n, mark, box, _ = cv2.connectedComponentsWithStats(((F - H > 38) & (keep == 0)).astype(np.uint8), connectivity=8)
for i in range(1, n):
    x, y, w, h, size = box[i]
    if size < 30: continue
    B = np.s_[y:y + h, x:x + w]; m = mark[B] == i; low = H[B][m].min(); deep = (F - H)[B][m].max(); level = low + np.clip(.2 * deep, 9, 34); wet = m & (H[B] < level); k, part = cv2.connectedComponents(wet.astype(np.uint8), connectivity=4); at = np.where(m, H[B], 1e9).argmin(); wet = part == part.flat[at]
    lake[B] = np.where(wet, level, lake[B]); sink[B] |= wet
area, to, _ = flow(high, sink); brim = flow(H, sea)[2]; print('lakes at the bottom of deep hollows:', int(np.isfinite(lake).sum() * C * C / 1e4) / 100, 'km2')
# The rivers, longest first: from where enough water has come together down to the sea, a lake or a larger river.
big = (area > LEAST) & ~sink.ravel(); up = np.zeros(N * M, np.int32); src = np.flatnonzero(big); np.add.at(up, to[src][to[src] >= 0], 1); heads = src[up[src] == 0]; long = []
def down(i):
    p = [i]
    while to[i] >= 0: i = to[i]; p.append(i)
    return p
paths = sorted((down(i) for i in heads), key=len, reverse=True); near_ = np.full((M, N), -1, np.int32); rivers = []
for p in paths:
    q = []; join = None
    for c in p:
        q.append(c)
        if near_[c // N, c % N] >= 0: join = near_[c // N, c % N]; break                              # within 200 m of a river there is no second one: it has joined
    if len(q) < (30 if join is None else 18): continue
    rivers.append((q, join)); d = 8
    for c in q:
        v = np.s_[max(c // N - d, 0):c // N + d + 1, max(c % N - d, 0):c % N + d + 1]; near_[v] = np.where(near_[v] < 0, c, near_[v])
print(len(rivers), 'rivers,', round(sum(len(q) for q, _ in rivers) * C * 1.2 / 1000), 'km')
def wide(a): return np.clip(5.2 * a ** .42, 13.5, 34)                                                   # half the width, in metres; less than 13 would be lost between two cells
def soft(v, s):
    if len(v) < 4: return v
    k = np.exp(-.5 * (np.arange(-3 * s, 3 * s + 1) / s) ** 2); k /= k.sum(); n = 3 * s; e = np.r_[2 * v[0] - v[1:n + 1][::-1] if len(v) > n else np.full(n, v[0]), v, 2 * v[-1] - v[-n - 1:-1][::-1] if len(v) > n else np.full(n, v[-1])]; return np.convolve(e, k, 'valid')
look = lambda a, x, y: cv2.remap(a, x.astype(np.float32).reshape(-1, 1), y.astype(np.float32).reshape(-1, 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).ravel()
low = cv2.erode(H, np.ones((3, 3), np.uint8)); free = keep == 0; dist = np.full((M, N), -99., np.float32); bed = np.full((M, N), 1e9, np.float32); near = np.full((M, N), 1e9, np.float32); line = {}; flood = []
for r, (q, join) in enumerate(rivers):
    q = np.array(q); x, y, a = (q % N).astype(float), (q // N).astype(float), area[q]
    a[-1] = a[-2] if join is not None or len(a) > 1 else a[-1]; z = H.ravel()[q]; fall = soft(np.abs(np.gradient(soft(z, 4))) / C, 4)
    sx, sy = soft(x, 3), soft(y, 3); tx, ty = np.gradient(sx), np.gradient(sy); l = np.hypot(tx, ty) + 1e-6; s = np.cumsum(l) * C; w = wide(a)
    wave = np.sin(np.cumsum(l * C / (w * 4.2)) + 1.3 * soft(rng.standard_normal(len(s)), 9) * 3) * np.minimum(w * 3.1, 78) * smooth(.045, .008, fall) * np.minimum(1, np.minimum(np.arange(len(s)), np.arange(len(s))[::-1]) / 12)          # on level ground a river winds
    sx, sy = sx - ty / l * wave / C, sy + tx / l * wave / C
    if join is not None and join in line: ex, ey = line[join]; k = np.clip(1 - np.arange(len(s))[::-1] / 9, 0, 1) ** 2 * 1.; sx, sy = sx + (ex - sx[-1]) * k, sy + (ey - sy[-1]) * k
    f = 4; n = len(sx); u = np.linspace(0, n - 1, (n - 1) * f + 1); X, Y, W_ = (np.interp(u, np.arange(n), v) for v in (sx, sy, w)); h = np.minimum(look(low, X, Y), np.interp(u, np.arange(n), z))
    own = look(free.astype(np.float32), X, Y) > .5; land = look(H, X, Y)
    end = -2.5 if join is None and sea.ravel()[q[-1]] else bed.ravel()[join] if join is not None and bed.ravel()[join] < 1e8 else lake.ravel()[q[-1]] if np.isfinite(lake.ravel()[q[-1]]) else h[-1]
    h = h - 2.2; h[-1] = end if end < 1e8 else h[-1]; back = h[::-1]; cut = np.minimum.accumulate(h)[::-1]; fill = np.maximum.accumulate(np.r_[back[0], back[1:]]); b = np.maximum(cut, fill - CUT)[::-1]; b = np.maximum(b, end) if end < 1e8 else b          # from the mouth up it never falls
    b = soft(b, 6); b = np.maximum.accumulate(b[::-1])[::-1]
    for i, c in enumerate(q): line.setdefault(c, (sx[i], sy[i]))
    still = b > h + 2.2 + 1.2; i = 0
    while i < len(b):
        if not still[i]: i += 1; continue
        j = i
        while j < len(b) and still[j]: j += 1
        if j - i > 10: flood.append((float(np.median(b[i:j])), X[i:j].copy(), Y[i:j].copy()))
        i = j
    for i in range(len(u)):                                                                          # lay it down: each piece of six metres marks the cells round it
        if not own[i] or b[i] > land[i] + 5 and not np.isfinite(lake[int(round(Y[i])), int(round(X[i]))]): continue              # never on stilts
        cx, cy, g = int(round(X[i])), int(round(Y[i])), 6; x0, x1, y0, y1 = max(cx - g, 0), min(cx + g + 1, N), max(cy - g, 0), min(cy + g + 1, M); v = np.s_[y0:y1, x0:x1]; yy, xx = np.mgrid[y0:y1, x0:x1]; d = np.hypot(xx - X[i], yy - Y[i]) * C; e = d - W_[i]; c = e < near[v]
        near[v] = np.where(c, e, near[v]); bed[v] = np.where(c, b[i], bed[v]); dist[v] = np.maximum(dist[v], -e)
for level, xs, ys in flood:                                                                          # hollows on the way fill to what was left of their brim
    wet = ((H < level) & (brim > level - .5) & free & ~sea).astype(np.uint8); k, part = cv2.connectedComponents(wet, connectivity=4); ids = set(part[np.clip(ys.round().astype(int), 0, M - 1), np.clip(xs.round().astype(int), 0, N - 1)].tolist()) - {0}
    for i in ids:
        m = part == i
        if m.sum() > 20: lake[m] = np.fmax(lake[m], level)
water = np.isfinite(lake) & free; n, part, box, _ = cv2.connectedComponentsWithStats(water.astype(np.uint8), connectivity=4); water &= box[part, 4] >= 24; lake[~water] = np.nan; print('lakes in all', round(float(water.sum() * C * C / 1e6), 1), 'km2,', int((box[1:, 4] >= 24).sum()))
# The land: beds cut level across, sides that open upward; lakes level with a rim.
e = np.maximum(near - 14, 0); side = bed + e * .22 * np.maximum(1, (H - bed) / 25) + (e / 30) ** 2 * 6; h = np.where(near < 200, np.minimum(H, side), H); h = np.where((near < 14) & (bed < 1e8), np.maximum(h, np.where(bed - H < 14, bed, h)), h); h = np.where(water, lake, h)
shore = np.where(water, cv2.distanceTransform(water.astype(np.uint8), cv2.DIST_L2, 5) * C - 12, 12 - cv2.distanceTransform((~water).astype(np.uint8), cv2.DIST_L2, 5) * C).astype(np.float32); dist = np.maximum(dist, cv2.GaussianBlur(shore, (0, 0), 1.3) - 5);          # a lake's edge runs smoothly and a little inside its flat cells
dist[sea] = np.where(dist[sea] > -20, dist[sea], -99)
ring = (cv2.dilate(water.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0) & ~water; rim = cv2.dilate(np.where(water, lake, -1e9).astype(np.float32), np.ones((3, 3), np.uint8)); h = np.where(ring & (near > 20), np.maximum(h, rim + .8), h)
h = np.where(free, h, H); h = np.where(~sea, np.maximum(h, -2.5), H); v = R[..., 1].astype(np.int32) + R[..., 2].astype(np.int32) * 256; q = np.where(np.abs(h - H) < .1, 0, np.round((h - H) / UNIT)).astype(np.int32); q = np.clip(v + q, 1, 65534) - v; v += q; final = (H + q * UNIT).astype(np.float32); print('deepest cut', float((q * UNIT).min()), 'highest fill', float((q * UNIT).max()), 'cells', int((q != 0).sum()))
blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s); away = (cv2.distanceTransform((final > 0).astype(np.uint8), cv2.DIST_L2, 5) - cv2.distanceTransform((final <= 0).astype(np.uint8), cv2.DIST_L2, 5)) * C; away = blur(np.where(away > 0, away - C / 2, away + C / 2), 1.2)
gx, gz = (cv2.Sobel(final, cv2.CV_32F, i, 1 - i, ksize=3) / (8 * C) for i in (1, 0)); l = np.sqrt(gx * gx + gz * gz + 1); k = smooth(20, 60, np.abs(away)); edge = np.clip(final / np.sqrt(gx * gx + gz * gz).clip(.02), -60, 60) * (1 - k) + away * k
mouth = cv2.dilate(((final <= 0) & (H > 0)).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
R = np.dstack([np.where(mouth, np.clip(np.round(edge / 2) + 128, 1, 255), R[..., 0]), v & 255, v >> 8]).astype(np.uint8); cv2.imwrite(f'{A}/assets/relief.png', R, [cv2.IMWRITE_PNG_COMPRESSION, 9])
final.tofile(f'{T}_f'); subprocess.run([os.environ['ERODE'], 'ao', f'{T}_f', str(N), str(M), str(C), f'{T}_ao'], check=True); sky = np.fromfile(f'{T}_ao', np.uint8).reshape(M, N); c = cv2.dilate((q != 0).astype(np.uint8), np.ones((3, 3))) > 0
G = cv2.imread(f'{A}/assets/relief_n.webp'); G[c] = np.dstack([sky, np.clip(-gz / l * 127.5 + 127.5, 0, 255), np.clip(-gx / l * 127.5 + 127.5, 0, 255)]).astype(np.uint8)[c]; cv2.imwrite(f'{A}/assets/relief_n.webp', G, [cv2.IMWRITE_WEBP_QUALITY, 95])
n, part, box, _ = cv2.connectedComponentsWithStats((dist > 0).astype(np.uint8), connectivity=8); ends = set(np.unique(part[cv2.dilate((final <= 0).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0])) | set(np.unique(part[water])) | set(np.unique(part[stream > 0])); lost = ~np.isin(part, list(ends)) & (part > 0); dist[lost] = -12; print('puddles left out:', n - 1 - len(ends - {0}), 'of', int(lost.sum()), 'cells')   # what is left of a brook too narrow for these cells
fresh = np.clip(np.round(128 - dist * 2), 0, 255).astype(np.uint8); cv2.imwrite(f'{A}/assets/fresh.png', fresh, [cv2.IMWRITE_PNG_COMPRESSION, 9])
b = np.fromfile(f'{A}/assets/shore.bin', np.dtype([('x', '<f4'), ('z', '<f4'), ('rest', 'V8')])); j, i = ((b['z'] - Z0) / C).astype(int).clip(0, M - 1), ((b['x'] - X0) / C).astype(int).clip(0, N - 1); gone = cv2.dilate((np.abs(q * UNIT) > .4).astype(np.uint8), np.ones((3, 3), np.uint8))[j, i] > 0; b[~gone].tofile(f'{A}/assets/shore.bin'); print('rocks taken out', int(gone.sum()), 'of', len(b)); print({f: os.path.getsize(f'{A}/assets/{f}') for f in ('relief.png', 'relief_n.webp', 'fresh.png', 'shore.bin')})
if len(sys.argv) > 2:
    P = sys.argv[2]; s = np.clip((.55 - gx * -.9 + gz * .7) / l, .05, 1); im = np.dstack([70 * s, 120 * s, 105 * s]) * 1.3; im[final <= 0] = (90, 50, 25); im[(dist > 0) & (final > 0)] = (250, 190, 70); im[(keep > 0) & (final > 0)] = im[(keep > 0) & (final > 0)] * .6 + np.array([40, 40, 120]) * .4; cv2.imwrite(f'{P}/rivers.png', im.astype(np.uint8)); np.savez_compressed(f'{P}/rivers.npz', final=final, H=H, dist=dist, near=near)
