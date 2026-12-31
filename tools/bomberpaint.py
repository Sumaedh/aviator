# Paints the two bombers: every texel knows where on the aircraft it lies (metres), so joints, chips, soot and markings are worked out there.   python3 bomberpaint.py <pelican|albatross> [bake]
# bake (once after bomber.py): which texel lies where and how much sky it sees (BAKE= the compiled bake.c). Then without it: /tmp/bake/<name>_{base,normal,orm}.png for bomber.mjs. Bombers only fly for the other side, so there is one paint, in its colours and with its mark.
from airframe import *; import sys
name = sys.argv[1]; F = f'/tmp/bake/{name}'; SIZE = 2048; D = dict(np.load(F + '_parts.npz')); jet = name == 'albatross'
if sys.argv[2:] == ['bake']:
    T = D['T']; who, wa, wb = raster(D['U'].astype(np.float64), T.astype(np.int64), SIZE); free = cv2.distanceTransform(np.pad((who < 0).astype(np.uint8), 1), cv2.DIST_L2, 5)[1:-1, 1:-1]; spot = np.unravel_index(free.argmax(), free.shape); assert free.max() > 10
    iy, ix = np.nonzero(who >= 0); t = T[who[iy, ix]]; b, c = wa[iy, ix][:, None], wb[iy, ix][:, None]; mix = lambda A: (A[t[:, 0]] * (1 - b - c) + A[t[:, 1]] * b + A[t[:, 2]] * c).astype(np.float32); P, N = mix(D['P']), mix(D['N']); N /= np.linalg.norm(N, axis=1, keepdims=True)
    few = (ix % 4 == 1) & (iy % 4 == 1); Ps, Ns = np.vstack([D['P'], D['kit_P'], P[few]]).astype(np.float32), np.vstack([D['N'], D['kit_N'], N[few]]).astype(np.float32); f = F + '_sky'; open(f + '.bin', 'wb').write(np.array([len(Ps), len(T)], np.int32).tobytes() + Ps.tobytes() + Ns.tobytes() + np.zeros((len(Ps), 2), np.float32).tobytes() + T.astype(np.uint32).tobytes())
    subprocess.run([os.environ.get('BAKE', './bake'), f + '.bin', f, '96', '9'], check=True); ao = np.fromfile(f + '.ao', np.float32); q = len(D['P']); D['kit_A'] = ao[q:q + len(D['kit_P'])]; q += len(D['kit_P'])
    S = SIZE // 4; part_ = np.zeros((S, S), np.float32); has = part_.copy(); part_[iy[few] // 4, ix[few] // 4] = ao[q:]; has[iy[few] // 4, ix[few] // 4] = 1; g = lambda a: cv2.GaussianBlur(a, (0, 0), 0.9); full = cv2.resize(g(part_) / np.maximum(g(has), 1e-3), (SIZE, SIZE), interpolation=cv2.INTER_LINEAR); D['spot'] = (np.array(spot[::-1]) + 0.5) / SIZE
    np.savez(F + '_parts.npz', **D); h, blob = {}, b''
    for k, v in D.items(): v = np.atleast_1d(v); v = v.astype(np.uint32 if v.dtype.kind in 'iu' else np.float32); h[k] = [v.dtype.kind, len(blob), v.size]; blob += v.tobytes()
    open(F + '_parts.json', 'w').write(json.dumps(h)); open(F + '_parts.raw', 'wb').write(blob); area = np.linalg.norm(np.cross(D['P'][T[:, 1]] - D['P'][T[:, 0]], D['P'][T[:, 2]] - D['P'][T[:, 0]]), axis=1).sum() / 2
    np.savez(F + '_texels.npz', ix=ix, iy=iy, P=P, N=N, G=D['G'][t[:, 0]].astype(np.int8), M=D['M'][t].min(1).astype(np.int8), A=full[iy, ix], t=np.sqrt(area / len(ix)), spot=spot); print(name, len(ix), 'texels of', round(1000 * np.sqrt(area / len(ix)), 1), 'mm'); sys.exit()

Q = np.load(F + '_texels.npz'); ix, iy, G, M, sky, t = Q['ix'], Q['iy'], Q['G'], Q['M'], Q['A'], float(Q['t']); (x, y, z), (nx, ny, nz) = Q['P'].T.copy(), Q['N'].T.copy(); ax = np.abs(x); n = len(x); left = x < 0; A = json.load(open(F + '_data.json'))
vn = lambda s, seed: noise(x, y, z, *((s, s, s) if np.isscalar(s) else s), seed); aa = lambda d: np.clip(0.5 - d / t, 0, 1); b_ = lambda m: m[:, None]
body, wing, nac, fin, tail = G == 0, G == 1, (G == 2) | (G == 3), G == 4, G == 5; lift = wing | tail
def span_of(m, u, v, lo, hi, k=60):   # the smallest and largest v of a part, along u
    e = np.linspace(lo, hi, k + 1); i = np.clip(np.digitize(u[m], e) - 1, 0, k - 1); a, b = np.full(k, 99.0), np.full(k, -99.0); np.minimum.at(a, i, v[m]); np.maximum.at(b, i, v[m]); c = (e[1:] + e[:-1]) / 2; g = a < 99; return np.interp(u, c[g], a[g]).astype(np.float32), np.interp(u, c[g], b[g]).astype(np.float32)
le, te = np.zeros(n, np.float32), np.ones(n, np.float32); BOT, TOP = span_of(body, z, y, z[body].min(), z[body].max(), 160)
for m, u in ((wing, ax), (tail, ax), (fin, y)): a, b = span_of(m, u, z, u[m].min(), u[m].max()); le[m], te[m] = a[m], b[m]
chord = te - le; c = np.clip((z - le) / chord, 0, 1); mid_ = (BOT + TOP) / 2; mid_[~body] = 0; ang = np.degrees(np.arctan2(ax, y - mid_)); rad = np.maximum(np.hypot(x, y - mid_), 0.05); up_, dn, side = ss(0.2, 0.6, ny), ss(0.2, 0.6, -ny), ss(0.5, 0.8, np.abs(nx)); top_ = ny > 0
ea, er, ez = np.zeros(n, np.float32), np.ones(n, np.float32), np.zeros(n, np.float32)   # round each engine: angle from straight up, distance, metres behind its front
for q in A['axes']: k = nac & (np.abs(x - q[0]) < 1.6); ea[k] = np.degrees(np.arctan2(np.abs(x[k] - q[0]), y[k] - q[1])); er[k] = np.maximum(np.hypot(x[k] - q[0], y[k] - q[1]), 0.05); ez[k] = z[k] - q[2]
# --- joints (J, dark), relief (H, metres), rows of rivets (R), the panel a texel belongs to (pid)
H, J, R, W = (np.zeros(n, np.float32) for _ in range(4)); pid = np.zeros(n, np.int64); cover = lambda d, w: np.clip(np.minimum(d + t / 2, w / 2) - np.maximum(d - t / 2, -w / 2), 0, None) / t
near = lambda v, at_: (lambda s: (lambda i: (v - s[i], np.searchsorted(s, v)))(np.searchsorted((s[1:] + s[:-1]) / 2, v)))(np.array(sorted(at_), np.float32))
def joint(m, d, s, w=0.006, dark=1.0, riv=0.035, pitch=0.075):
    k = np.nonzero(m & (np.abs(d) < 0.12))[0]; e = d[k]; g = cover(e, w); J[k] = np.maximum(J[k], np.minimum(1, g * 1.35) * dark); H[k] -= 0.0022 * g; W[k] = np.maximum(W[k], np.exp(-(e / 0.03) ** 2) * dark); riv and rivets(k, np.abs(e) - riv, s[k], pitch)
def rivets(k, e, s, pitch=0.075): q = cover(e, 0.012) * (0.55 + 0.45 * np.cos(2 * np.pi * s / pitch)); R[k] = np.maximum(R[k], q); H[k] += 0.0005 * q
def hatch(m, u, v, cu, cv_, hu, hv, r=0.05, w=0.008, dark=1.0): du, dv = np.abs(u - cu) - hu + r, np.abs(v - cv_) - hv + r; d = np.hypot(np.maximum(du, 0), np.maximum(dv, 0)) + np.minimum(np.maximum(du, dv), 0) - r; k = m & (d < 0.1); joint(k, d, u, w, dark, 0); pid[m & (d < 0)] += 7777 + int(cu * 100); i = np.nonzero(k & (d > -0.1))[0]; rivets(i, d[i] + 0.03, u[i] + v[i]); return d
arc = np.radians(ang) * rad; Z0, Z1 = z[body].min(), z[body].max(); B = A['bays']; rings = np.array(B); d, i = near(z, rings); joint(body, d, arc); pid[body] = i[body] * 40
for k in range(len(B) + 1):   # long joints between two rings, never in line with the next ones'
    m = body & (i == k); a = (np.array([26, 58, 92, 128, 156]) + (0, 13, 5)[k % 3]); e, j = near(ang, a); joint(m, np.radians(e) * rad, z); pid[m] += j[m]
q = np.nonzero(body)[0]; rivets(q, ((z[q] / 0.52) % 1 - 0.5) * 0.52, arc[q]); rivets(q, ((ang[q] / 11) % 1 - 0.5) * np.radians(11) * rad[q], z[q])
def surface(m, u, ribs, rows, base, step):   # ribs across, spars along, of a wing or a tail
    d, i = near(u, ribs); joint(m, d, z); pid[m] = base + i[m] * 20 + top_[m] * 10 + left[m] * 500
    for k in range(len(ribs) + 1): q = m & (i == k); e, j = near(c, rows[k % len(rows)]); joint(q, e * chord, u); pid[q] += j[q]
    q = np.nonzero(m)[0]; rivets(q, ((u[q] / step) % 1 - 0.5) * step, z[q])
surface(wing, ax, A['ribs'], A['rows'], 1000, 0.42); surface(tail, ax, A['tail_ribs'], ((0.12, 0.38), (0.12, 0.3)), 3000, 0.36); surface(fin, y, A['fin_ribs'], ((0.12, 0.36), (0.12, 0.28)), 4000, 0.36)
d, i = near(ez, A['cowl']); joint(nac, d, np.radians(ea) * er, 0.008); pid[nac] = 6000 + i[nac] * 10 + left[nac] * 200 + (G[nac] == 3) * 100; e, j = near(ea, (40, 88, 135)); joint(nac, np.radians(e) * er, ez, 0.008); pid[nac] += j[nac]
cloth = np.zeros(n, np.float32)
for m, u, a, b, c0, fabric in ((wing, ax, *A['aileron'], 1), (wing, ax, *A['flap'], 0), (tail, ax, *A['elevator'], 1), (fin, y, *A['rudder'], 1)):   # the edges of what moves; the Pelican's are covered in cloth
    k = m & (u > a) & (u < b) & (c > c0 - 0.02); joint(k, (c - c0) * chord, u, 0.02, 1.25); joint(m & (c > c0), np.minimum(np.abs(u - a), np.abs(u - b)), z, 0.014, 1.2, 0); s = k & (c > c0); pid[s] = 5000 + int(a * 10) + left[s] * 3; e = ((u[s] / 0.38) % 1 - 0.5) * 0.38
    if fabric and not jet: cloth[s] = 1; R[s] = 0; H[s] += 0.003 * np.exp(-(e / 0.014) ** 2) - 0.0008 * np.cos(e / 0.38 * 2 * np.pi)
for m, u, v, *q in ((body, z, x, *q) if q[0] == 'under' else (body, z, y, *q) if q[0] == 'flank' else (wing, ax, z, *q) for q in A['hatches']): hatch(m & {'under': dn > 0.5, 'flank': side > 0.5, 'top': up_ > 0.5, 'low': dn > 0.5}[q[0]], u, v, *q[1:])
H += ((vn(3.2, 41) - 0.5) * 0.007 + (vn(8, 42) - 0.5) * 0.0018) * (1 - cloth)   # thin metal is never quite flat
pv = np.sin(pid * 12.9898 + 4.1) * 43758.5453; pv = (pv - np.floor(pv)).astype(np.float32)
# --- wear
fine = 0.45 * vn(34, 51) + 0.35 * vn(15, 55) + 0.2 * vn(60, 52); spot = vn(1.6, 53); edge = lift * ss(0.012, 0.0, c) * 0.7 + fin * ss(0.03, 0.0, c) * 0.4 + nac * ss(0.12, 0.0, ez) * 0.6; wear = np.clip(edge + (not jet) * (W * 0.32 + 0.12 * R), 0, 1) * (0.55 + 0.9 * ss(0.3, 0.75, spot)) * (1 - cloth) * (0.45 if jet else 1); chip = ss(0.0, 0.06, fine - (1.03 - 0.47 * wear)); prime = ss(0.0, 0.06, fine - (0.985 - 0.47 * wear))
flow, flow2 = vn((9, 7, 0.3), 61), vn((17, 13, 0.5), 62); run = 0.6 * vn((0.9, 0.4, 8), 63) + 0.4 * vn((0.9, 0.5, 3.5), 64); soot = np.zeros(n, np.float32); oil = soot.copy()
for ex, ey, ez_ in A['exhaust']: L = np.maximum(z - ez_, 0); s = (z > ez_ - 0.1) * np.exp(-((x - ex) / (0.1 + 0.035 * L)) ** 2) * np.exp(-(np.maximum(np.abs(y - ey) - 0.25, 0) / 0.25) ** 2) * np.exp(-L / 3.2) * (0.5 + 0.8 * flow2) * (top_ | ~wing); soot = np.maximum(soot, s * ss(-0.1, 0.25, z - ez_))
if not jet: oil = nac * ss(110, 160, ea) * ss(0.2, 1.4, ez) * ss(0.45, 0.8, 0.5 * flow + 0.5 * flow2) * 0.8
last = lambda v, at_: v - np.array([-99, *sorted(at_)], np.float32)[np.searchsorted(sorted(at_), v)]; behind = np.where(body, last(z, rings), np.where(lift | fin, last(c, (0.12, 0.38, 0.6, 0.78)) * chord, last(ez, A['cowl']))); behind = np.exp(-behind / 0.4) * ss(0.4, 0.9, 0.7 * flow2 + 0.3 * spot)
# --- paint
TC, CC, BC, MK, NOSE = (hexc(v) for v in (('#6b6759', '#44443d', '#a5a094', '#e9e4d2', '#26241f') if jet else ('#5a4a38', '#3b3d31', '#8e8672', '#e9e4d2', '#7d1712')))
k = b_(ss(0.47, 0.53, vn((0.17, 0.14, 0.15), 5) + 0.12 * (vn(0.9, 6) - 0.5))); col = TC * (1 - k) + CC * k; low = np.where(wing | tail, ss(-0.25, -0.5, ny), np.where(nac, ss(98, 108, ea + 8 * np.sin(ez * 1.3)), np.where(body, ss(0.08, -0.08, (y - mid_) / np.maximum(TOP - BOT, 0.5) + 0.12 - 0.05 * np.sin(z * 0.9)) * ss(0.5, 0.2, ny), 0))) * (G != 6) + (G == 6); col = (col * (1 - b_(low)) + BC * b_(low)).astype(np.float32); bare = np.zeros(n, np.float32)
def lay(k, colour): global col; k = k.astype(np.float32); col = col * (1 - b_(k)) + colour * b_(k)
def text(s, cu, cv_, h, u, v, flip, bold=10):
    (tw, th), _ = cv2.getTextSize(s, cv2.FONT_HERSHEY_DUPLEX, 4, bold); im = np.zeros((th + 40, tw + 40), np.uint8); cv2.putText(im, s, (20, th + 20), cv2.FONT_HERSHEY_DUPLEX, 4, 255, bold, cv2.LINE_AA); k = th / h; im = cv2.GaussianBlur(im, (0, 0), max(0.1, k * t * 0.45)); px, py = (np.where(flip, -1, 1) * (u - cu)) * k + im.shape[1] / 2, -(v - cv_) * k + im.shape[0] / 2; q = np.nonzero((px > 0) & (py > 0) & (px < im.shape[1] - 1) & (py < im.shape[0] - 1))[0]; o = np.zeros(n, np.float32)
    if len(q): o[q] = im[py[q].astype(int), px[q].astype(int)] / 255.0
    return o
def diamond(u, v, cu, cv_, r): q = np.abs(u - cu) + np.abs(v - cv_); return np.maximum(aa(np.abs(q - r * 0.95) - r * 0.17), aa(q - r * 0.3)), aa(q - r * 1.22)   # the other side's mark, and a darker field behind it
for m, u, v, cu, cv_, r in ((wing, ax, z, *A['mark_wing']), (body * (side > 0.3), z, y, *A['mark_body'])): a, b = diamond(u, v, cu, cv_, r); lay(b * m * 0.8, TC * 0.45); lay(a * m * 0.92, MK)
for s, m, u, v, cu, cv_, h, w in A['words']: where = dict(body=body * (side > 0.3), fin=fin * side)[m]; lay(text(s, cu, cv_, h, dict(z=z)[u], dict(y=y)[v], nx > 0) * where * 0.92, dict(mark=MK, small=hexc('#c9c4b4'), red=hexc('#8f1c14'))[w])
if jet: lay(body * up_ * aa(z + 13.35) * aa(ax - 0.62), hexc('#23241f')); lay(body * aa(z - A['radome']), NOSE); lay(body * aa(np.abs(z - 12.6) - 0.22), hexc('#7d1712')); lay(nac * aa(ez - 0.16), hexc('#8b8d8e'))
else: lay(nac * aa(ez - 0.02), NOSE); lay(body * aa(np.abs(z - 8.35) - 0.17), NOSE); lay(fin * aa(1.9 - y), NOSE)
walk = wing * top_ * aa(np.maximum(np.abs(ax - A['walk'][0]) - A['walk'][1], np.abs(c - 0.42) - 0.3)); lay(walk * 0.75, hexc('#26282a')); tips = wing * aa(A['tip'][0] - 0.45 - ax) * aa(np.abs(c - 0.12) - 0.1); lay(tips * left, hexc('#8c1010')); lay(tips * ~left, hexc('#0d6b3a'))
col *= b_(1 + 0.13 * (pv - 0.5) + 0.09 * (vn(0.6, 81) - 0.5) + 0.06 * (vn(4, 82) - 0.5)); fade = up_ * (0.03 + 0.07 * ss(0.35, 0.75, vn(0.45, 83))); g = b_(col.mean(1)); col = col * (1 - b_(fade * 1.3)) + (g * 0.35 + hexc('#b9b6a8') * 0.65) * b_(fade * 1.3); rough = (0.52 + 0.14 * cloth + 0.14 * (vn(1.6, 85) - 0.5)).astype(np.float32)
dirt = np.clip(0.3 * W + 0.45 * behind + 0.26 * ss(0.5, 0.85, run) * side + 0.3 * ss(0.55, 0.9, flow) * dn, 0, 1); col *= b_(1 - 0.32 * dirt); col = col * (1 - b_(0.5 * J)) + hexc('#16150f') * b_(0.5 * J); col *= b_(1 - 0.16 * R); rough += 0.18 * J + 0.1 * dirt
col = col * (1 - b_(prime * 0.9)) + hexc('#7c8a4a') * b_(prime) * 0.81; col = col * (1 - b_(chip)) + hexc('#aeb1b3') * b_(chip); metal = chip.copy(); rough = rough * (1 - chip) + 0.38 * chip; s = np.clip(soot * (0.5 if jet else 1.0), 0, 0.9); col = col * (1 - b_(s)) + hexc('#171412') * b_(s); o = np.clip(oil, 0, 0.8); col = col * (1 - b_(o)) + hexc('#1d160e') * b_(o); metal *= (1 - s) * (1 - o); rough = rough * (1 - s) + 0.85 * s; rough = rough * (1 - o) + 0.25 * o
if jet: k = nac * aa(A['cowl'][-1] - ez); lay(k, hexc('#54504a')); metal = np.maximum(metal, k * 0.8); rough = np.where(k > 0.5, 0.4, rough)
k = M == 8; col[k] = hexc('#1f231a') * (0.6 + 0.6 * vn(6, 91))[k][:, None]; rough[k] = 0.85; metal[k] = 0; H[k] = 0; k = M == 9; col[k] = (0.03, 0.045, 0.05); rough[k] = 0.08; metal[k] = 0; H[k] = 0; col *= b_(np.where(M == 9, 1, 0.55 + 0.45 * ss(0.1, 0.75, sky)))
# --- pictures
mask = np.zeros((SIZE, SIZE), bool); mask[iy, ix] = True; _, lab = cv2.distanceTransformWithLabels((~mask).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[iy, ix]] = np.arange(n); src = idx[lab]; sy, sx = Q['spot']; full = lambda v: v[src]; byte = lambda v: (np.clip(v, 0, 1) * 255 + 0.5).astype(np.uint8)   # colours run on past the edges of each piece, so that small versions of the picture do not pull grey in
im = byte(full(col))[..., ::-1].copy(); cv2.circle(im, (int(sx), int(sy)), 9, (13, 11, 8), -1); cv2.imwrite(F + '_base.png', im); im = cv2.resize(byte(np.dstack([full(0.25 + 0.75 * ss(0, 0.85, sky)), full(rough), full(metal)])), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)[..., ::-1].copy(); cv2.circle(im, (int(sx) // 2, int(sy) // 2), 5, (0, 20, 255), -1); cv2.imwrite(F + '_orm.png', im)   # the round spot is dark glass, for the glazed places seen from afar
h = full(H).astype(np.float32); gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0, scale=1 / 8) / t, cv2.Sobel(h, cv2.CV_32F, 0, 1, scale=1 / 8) / t; N = np.dstack([-gx, gy, np.ones_like(gx)]); N /= np.linalg.norm(N, axis=2, keepdims=True); N[~(cv2.erode(mask.astype(np.uint8), np.ones((3, 3))) > 0)] = (0, 0, 1); cv2.imwrite(F + '_normal.png', byte(N * 0.5 + 0.5)[..., ::-1]); print(name, 'slope of the relief, 99 of 100 below', np.percentile(np.hypot(gx, gy)[mask], 99).round(3))
