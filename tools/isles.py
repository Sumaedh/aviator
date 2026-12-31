# The two islands of the bridge: draws their coast, hills, cliffs and beaches, levels the ground under the roads of isles.js, and writes their height over a flat bed (ALONE in terrain.js) into
# assets/relief.png and assets/relief_n.webp (see terrain.py for the format). Run from the repository, node and numpy, cv2 at hand: python3 tools/isles.py [preview.png]
import subprocess, json, sys, os, tempfile, numpy as np, cv2
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); UNIT = 0.05; F = 4                                 # drawn four times finer than the relief's cells
dump = """import { terrainHeight, RELIEF as R, ALONE } from './terrain.js'; import { WAYS } from './isles.js'; const [i0, j0, n, m] = %s, H = [];
for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) H.push(+terrainHeight(R.x0 + (i0 + i + 0.5) * R.cell, R.z0 + (j0 + j + 0.5) * R.cell).toFixed(3)); console.log(JSON.stringify({ x0: R.x0, z0: R.z0, cell: R.cell, bed: ALONE.bed, H, ways: WAYS.map(w => ({ w: w.w, p: w })) }));"""
BOX = (538, 1892, 292, 146)                                                                                           # cells: x from -9088 to -2080, z from -9592 to -6088
D = json.loads(subprocess.run(['node', '--input-type=module', '-e', dump % list(BOX)], cwd=A, check=True, capture_output=True, text=True).stdout); cell = D['cell']; fine = cell / F
i0, j0, n, m = BOX; base = np.array(D['H'], np.float32).reshape(m, n); X0, Z0 = D['x0'] + i0 * cell, D['z0'] + j0 * cell; N, M = n * F, m * F
X, Z = np.meshgrid(X0 + (np.arange(N) + .5) * fine, Z0 + (np.arange(M) + .5) * fine); X = X.astype(np.float32); Z = Z.astype(np.float32); rng = np.random.default_rng(37)
def noise(size, seed):                                                                                                # smooth lumps about `size` metres across, -1 to 1
    r = np.random.default_rng(seed); k = max(2, int(N * fine / size) + 3); l = max(2, int(M * fine / size) + 3); g = r.standard_normal((l, k)).astype(np.float32); return cv2.resize(g, (N, M), interpolation=cv2.INTER_CUBIC) * 0.6

fbm = lambda size, seed, n=4: sum(noise(size / 2 ** k, seed * 10 + k) * 0.5 ** k for k in range(n)) / sum(0.5 ** k for k in range(n))
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# The coasts, clockwise from the headland the bridge lands on: x, z, and how much of a cliff it is there (0 beach or low rock, 1 a wall of rock).
WEST = [(-6385,-7800,1),(-6400,-7930,1),(-6500,-8060,.9),(-6470,-8230,.8),(-6590,-8400,.9),(-6760,-8450,.6),(-6890,-8620,.8),(-7060,-8650,1),(-7180,-8830,1),(-7420,-8910,1),(-7590,-8800,1),(-7780,-8870,1),(-7990,-8690,1),(-8010,-8470,.9),(-8190,-8300,.8),(-8170,-8080,.4),(-7990,-7990,.1),(-7900,-7880,0),(-8010,-7740,.1),(-8200,-7620,.5),(-8150,-7350,.6),(-7940,-7180,.5),(-7740,-7160,.2),(-7590,-6980,.4),(-7360,-6890,.6),(-7225,-7010,.5),(-7215,-7170,.2),(-7180,-7290,.0),(-7070,-7345,.0),(-6950,-7315,0),(-6885,-7285,0),(-6850,-7130,.3),(-6730,-7050,.6),(-6590,-7160,.6),(-6555,-7390,.7),(-6440,-7560,.9),(-6400,-7690,1)]
EAST = [(-4415,-7800,1),(-4390,-7960,1),(-4240,-8080,.9),(-4270,-8290,.8),(-4130,-8480,.9),(-3910,-8450,.7),(-3740,-8600,.9),(-3530,-8780,1),(-3300,-8720,1),(-3170,-8540,.7),(-3230,-8350,.3),(-3090,-8210,.4),(-2920,-8260,.3),(-2790,-8170,.05),(-2800,-8060,0),(-2790,-7950,0),(-2700,-7840,.4),(-2820,-7730,.4),(-2970,-7680,.2),(-3090,-7580,.0),(-3170,-7460,.0),(-3225,-7330,.1),(-3260,-7170,.5),(-3400,-7000,.7),(-3560,-6970,.6),(-3750,-7090,.5),(-3840,-7240,.1),(-3990,-7220,.2),(-4140,-7310,.7),(-4190,-7490,.8),(-4340,-7600,.9),(-4410,-7700,1)]
ROCKS = [(-8330,-8440,70),(-8260,-8620,42),(-8390,-8300,34),(-7300,-9040,46),(-7690,-9010,58),(-7170,-6760,38),(-3250,-8900,52),(-4020,-8680,34),(-2640,-7310,44),(-3400,-6870,36)]   # bare rocks off the coast; under 34 m across one is a single cell of the picture and stands in the sea as a pyramid
HILLS = [(-7640,-8420,400,158),(-7280,-8500,290,118),(-7760,-7760,360,62),(-6860,-8240,260,96),(-6600,-7850,240,80),(-7150,-7900,300,72),(-7440,-7230,300,58),(-6700,-7330,190,46),
  (-4200,-8060,250,90),(-4190,-7700,230,80),(-3520,-8460,320,112),(-3800,-7960,360,78),(-3080,-8080,250,36),(-3560,-7270,260,50),(-3980,-7440,240,58)]
def curve(P): P = np.array(P, float); n = len(P); t = np.linspace(0, 1, 12, endpoint=False)[:, None]; a, b, c, d = [np.repeat(np.roll(P, s, 0), 12, 0) for s in (1, 0, -1, -2)]; t = np.tile(t, (n, 1)); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)
mask = np.zeros((M, N), np.uint8); num = np.zeros((M, N), np.float32); den = np.full((M, N), 1e-9, np.float32)
for isle in (WEST, EAST):
    c = curve(isle); cv2.fillPoly(mask, [np.round((c[:, :2] - [X0, Z0]) / fine - .5).astype(np.int32)], 255)
    for x, z, k in isle: w = np.exp(-((X - x) ** 2 + (Z - z) ** 2) / (2 * 110. ** 2)); num += w * k; den += w
wall = np.clip(num / den, 0, 1)                                                                                       # cliff or beach, spread from the coast's points
wx, wz = (fbm(260, 1) * 46 + fbm(70, 2, 3) * 20) / fine, (fbm(260, 3) * 46 + fbm(70, 4, 3) * 20) / fine                # the drawn coast is bent and frayed, less where people live and where the bridge stands
calm = np.ones((M, N), np.float32)
for x, z, r in [(-7040,-7330,260),(-2830,-8040,200),(-6480,-7800,170),(-4320,-7800,170)]: calm = np.minimum(calm, smooth(r * .5, r * 1.3, np.hypot(X - x, Z - z)) * .85 + .15)
ix, iz = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(M, dtype=np.float32)); soft = cv2.remap(cv2.GaussianBlur(mask, (0, 0), 2), ix + (wx * calm).astype(np.float32), iz + (wz * calm).astype(np.float32), cv2.INTER_LINEAR, borderValue=0); land = (soft > 127).astype(np.uint8)
d = (cv2.distanceTransform(land, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - land, cv2.DIST_L2, 5)) * fine; d = cv2.GaussianBlur(d, (0, 0), 1.6)   # metres inland; negative at sea
hill = sum((h * np.exp(-((X - x) ** 2 + (Z - z) ** 2) / (2 * (r * .62) ** 2))) ** 4 for x, z, r, h in HILLS) ** .25
rough = fbm(420, 5, 5); ridge = 1 - np.abs(fbm(330, 6, 4)) * 2.2
inland = (14 + hill * 1.02 + 13 * rough + 10 * ridge * np.clip(hill / 90, .2, 1)); low = np.clip(d, 0, None)
beach = 6.5 * (1 - np.exp(-low / 75)) + low * .012; slope_ = beach + (inland - beach).clip(0) * smooth(45, 330, d); cliff = inland.clip(8) * smooth(-14, 40, d + 9 * fbm(60, 7, 3)) ** .8
h = np.where(d > 0, slope_ * (1 - wall) + np.maximum(cliff, beach) * wall, 0)
deep = -np.where(-d < 130, 1.0 + .06 * -d, 8.8 + .5 * (-d - 130)) + fbm(120, 8, 3) * 2.2 * smooth(20, 90, -d); steep = -np.where(-d < 60, 1.5 + .22 * -d, 14.7 + .62 * (-d - 60)); sea = np.maximum(deep * (1 - wall) + steep * wall, -300)
h = np.where(d > 0, h, np.minimum(sea, -.6 * np.clip(-d / 6, 0, 1)))
for x, z, r in ROCKS: q = np.hypot((X - x) * 1.2, Z - z) + fbm(46, 9, 3) * r * .5; h = np.maximum(h, (r * .42 + 6) * (1 - (q / r).clip(0) ** 3) * (1 + .25 * fbm(24, 10, 2)))   # each a hump that goes on down under water
# The pilot's home, on the slope of the east island: its ground stays as the formula has it, and the land in front of the big window falls to the sea as it always did (SITE in skerry.js).
SX, SZ, SH = -3420, -7700, np.radians(143); far = np.hypot(X - SX, Z - SZ); ahead = smooth(.5, .72, ((X - SX) * np.sin(SH) - (Z - SZ) * np.cos(SH)) / (far + 1)); old = cv2.resize(base, (N, M), interpolation=cv2.INTER_CUBIC)
def home(h): h = h * (1 - ahead) + np.minimum(h, np.maximum(51 - .15 * far, -40)) * ahead; k = 1 - smooth(95, 190, far); return h * (1 - k) + old * k
h = home(h)
# Rain: droplets cut gullies into the hills (the same program as the big islands).
if os.environ.get('ERODE'):
    T = tempfile.mkdtemp() + '/'; h.astype(np.float32).tofile(T + 'h.f32'); (h < 4).astype(np.uint8).tofile(T + 'lock.u8'); subprocess.run([os.environ['ERODE'], 'erode', T + 'h.f32', T + 'lock.u8', str(N), str(M), str(fine), str(int(N * M * .5)), T + 'e.f32'], check=True); e = np.fromfile(T + 'e.f32', np.float32).reshape(M, N); print('erosion, mean metres', float(np.abs(e - h)[h > 4].mean())); h = np.where(h >= 4, np.maximum(h + np.clip(e - h, -14, 10), 2.5), h)
h = home(h)
# Level ground: under the roads, on the quay and the beach, and where the bridge's abutments stand.
for x, z, rx, rz, y, soft_ in [(-7050,-7352,150,22,4.5,34),(-6975,-7402,110,16,11.2,20),(-2850,-8040,46,95,4.6,50),(-6585,-7800,42,26,77.8,60),(-4215,-7800,42,26,77.8,60)]: q = np.hypot((np.abs(X - x) - rx).clip(0), (np.abs(Z - z) - rz).clip(0)); k = 1 - smooth(0, soft_, q); h = h * (1 - k) + y * k
for x, z in [(-7960,-7455),(-7485,-7850),(-3560,-8190),(-3335,-8345),(-3572,-7236),(-3120,-7968)]:                          # the farms' yards, at the height their lane comes in
    P = np.concatenate([np.array(w['p']) for w in D['ways']]); y = P[np.hypot(P[:, 0] - x, P[:, 1] - z).argmin(), 2]; q = np.hypot(X - x, Z - z); k = 1 - smooth(46, 92, q); h = h * (1 - k) + (y - .12) * k
near = np.full((M, N), 1e9, np.float32); level = np.zeros((M, N), np.float32)
for way in D['ways']:
    P = np.array(way['p'])
    for k in range(0, len(P)): x, z, y, _ = P[k]; q = np.hypot(X - x, Z - z) - way['w']; b = q < near; near = np.where(b, q, near); level = np.where(b, y, level)
level = cv2.GaussianBlur(level, (0, 0), 1.3); k = 1 - smooth(13, 62, near); h = h * (1 - k) + (level - .12) * k
u = np.abs(X + 5400); cap = np.where(u < 1050, np.maximum(62 - (1050 - u) * .7, 3), np.minimum(62 + (u - 1050) * .21, 78)); k = (1 - smooth(26, 95, np.abs(Z + 7800))) * (u < 1200); h = h * (1 - k) + np.minimum(h, cap) * k   # the slope under the bridge's ends: below the truss, up to the road where the concrete ends
k = 1 - smooth(14, 36, far); h = h * (1 - k) + old * k   # the lane stops short of the house: what it stands on is left alone
coarse = h.reshape(m, F, n, F).mean((1, 3)); edge = np.minimum.reduce([np.arange(n)[None].repeat(m, 0), n - 1 - np.arange(n)[None].repeat(m, 0), np.arange(m)[:, None].repeat(n, 1), m - 1 - np.arange(m)[:, None].repeat(n, 1)]); k = smooth(0, 14, edge.astype(np.float32))   # back to the formula at the rim of the box
final = (base + np.where(k < 1, k, 1) * (coarse - base)).astype(np.float64)
for _ in range(20):                                                                                                   # a cell is wider than a road: what the averaging took from it is given back to the cells round it
    fx, fz = (P[:, 0] - X0) / cell - .5, (P[:, 1] - Z0) / cell - .5; i, j = np.floor(fx).astype(int), np.floor(fz).astype(int); u, v = fx - i, fz - j; C = [(j, i, (1 - u) * (1 - v)), (j, i + 1, u * (1 - v)), (j + 1, i, (1 - u) * v), (j + 1, i + 1, u * v)]
    off = P[:, 2] - .1 - sum(final[a, b] * w for a, b, w in C); up, by = np.zeros_like(final), np.zeros_like(final) + 1e-9
    for a, b, w in C: np.add.at(up, (a, b), off * w); np.add.at(by, (a, b), w)
    final += up / by
q = np.round((final - D['bed']) / UNIT).astype(np.int32) + 32768; print( 'highest', float(final.max()))
R = cv2.imread(f'{A}/assets/relief.png'); R[j0:j0 + m, i0:i0 + n] = np.dstack([np.zeros_like(q), q & 255, q >> 8]); cv2.imwrite(f'{A}/assets/relief.png', R)
G = cv2.imread(f'{A}/assets/relief_n.webp'); pad = np.pad(final.astype(np.float32), 1, mode='edge'); gx = cv2.Sobel(pad, cv2.CV_32F, 1, 0, ksize=3)[1:-1, 1:-1] / (8 * cell); gz = cv2.Sobel(pad, cv2.CV_32F, 0, 1, ksize=3)[1:-1, 1:-1] / (8 * cell); l = np.sqrt(gx * gx + gz * gz + 1)
final = final.astype(np.float32); sky = np.clip(1 - .9 * np.clip(cv2.GaussianBlur(final, (0, 0), 3) - final, 0, 40) / 40, 0, 1) * 255                                                                                             # hollows see less of the sky
G[j0 + 1:j0 + m - 1, i0 + 1:i0 + n - 1] = np.dstack([sky, np.clip(-gz / l * 127.5 + 127.5, 0, 255), np.clip(-gx / l * 127.5 + 127.5, 0, 255)]).astype(np.uint8)[1:-1, 1:-1]; cv2.imwrite(f'{A}/assets/relief_n.webp', G, [cv2.IMWRITE_WEBP_QUALITY, 95])
if len(sys.argv) > 1:
    u = cv2.resize(final.astype(np.float32), None, fx=5, fy=5, interpolation=cv2.INTER_LINEAR); sx = cv2.Sobel(u, cv2.CV_32F, 1, 0, ksize=3) / (8 * cell / 5); sz = cv2.Sobel(u, cv2.CV_32F, 0, 1, ksize=3) / (8 * cell / 5); s = np.clip((.6 + sx * .8 + sz * .6) / np.sqrt(1 + sx * sx + sz * sz), 0, 1.3)
    c = np.zeros(u.shape + (3,), np.float32); c[...] = (150, 90, 30); sh = (u <= 0) & (u > -9); c[sh] = (170, 150, 60); g = u > 0; c[g] = (70, 140, 100); c[(u > 0) & (u < 4)] = (140, 190, 210); st = np.hypot(sx, sz) > .75; c[g & st] = (110, 115, 120); c = c * np.where(g, s, 1)[..., None]
    for way in D['ways']: P = np.array(way['p'])[:, :2]; cv2.polylines(c, [np.round((P - [X0, Z0]) / cell * 5).astype(np.int32)], False, (40, 40, 40), 2)
    for y in (40, 80, 120): cv2.drawContours(c, cv2.findContours((u > y).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0], -1, (255, 255, 255), 1)
    cv2.imwrite(sys.argv[1], c.clip(0, 255).astype(np.uint8))
