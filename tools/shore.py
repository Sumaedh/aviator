# Lays the rocks along the shores: reads the heights coast.py left in /tmp/coast.npz, walks every shore, sets pieces of scanned cliff against the bluffs (up to three, one above another), rubble and boulders at their feet and
# stacks on the bare islets, and writes assets/shore.bin (16 bytes a rock, see shore.js).   python3 tools/shore.py [preview.png]
# ONLY=x0,x1,z0,z1 lays anew only what lies in that box and leaves every other rock where it is (after fjord.py: ONLY=-9700,8400,-48700,-34700).
import os, sys, struct, numpy as np, cv2
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = np.load('/tmp/coast.npz'); F = D['final'].astype(np.float32); X0, Z0, CELL = -22000, -55000, 24
KINDS = ['cliff_01', 'cliff_02', 'cliff_04', 'field', 'block', 'ledge', 'round', 'crag']   # as shore.mjs packs them; metres of each at scale 1: width, height, how far its foot and its back lie from its middle
W, H, FOOT, BACK = [92, 40, 86, 21, 2.4, 9, 2.5, 1.3], [9.5, 9.6, 9.6, 1.6, 1.45, 1.3, 1.85, 0.93], [4.4, 3.7, 10], [5.2, 3.8, 8]
r = np.random.default_rng(38); out = []
def ht(x, z): x, z = np.atleast_1d(np.float32(x)), np.atleast_1d(np.float32(z)); return np.concatenate([cv2.remap(F, ((a - X0) / CELL - .5).reshape(-1, 1), ((b - Z0) / CELL - .5).reshape(-1, 1), cv2.INTER_LINEAR, borderValue=-300).ravel() for a, b in ((x[n:n + 30000], z[n:n + 30000]) for n in range(0, len(x), 30000))])   # cv2 takes 32,767 at a time
def put(k, x, z, y, turn, s, tall, deep=1.): out.append((k, float(x), float(z), float(y), float(turn) % (2 * np.pi), float(s), float(tall), float(np.clip(deep, .5, 2.98))))   # tall in metres at scale 1, deep as a share of s
# What must stay clear: runways' ends, the harbour and its way in, the bridge's roads and quay (isles.py levels those), the lighthouse yard
CLEAR = [(0, -3200, 700, 5200), (4000, -33500, 700, 5200), (-7080, -7260, 330, 240), (-3420, -7700, 150, 150)]
def clear(x, z, m=0): return all(abs(x - a) > w + m or abs(z - b) > d + m for a, b, w, d in CLEAR)
FJORD = lambda x, z: -7600 < x < 900 and -44600 < z < -37400                       # under a wall of hundreds of metres one row at the water is enough: four of them stood on the snow like garden walls
big = cv2.resize(F, None, fx=4, fy=4, interpolation=cv2.INTER_LINEAR); C, _ = cv2.findContours((big > 0).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE); del big
ONLY = [float(v) for v in os.environ['ONLY'].split(',')] if 'ONLY' in os.environ else None
within = lambda x, z: ONLY is None or (ONLY[0] < x) & (x < ONLY[1]) & (ONLY[2] < z) & (z < ONLY[3])
for c in C:
    p = c[:, 0].astype(np.float64); n = len(p)
    if ONLY and not within(X0 + p[:, 0] * 6, Z0 + p[:, 1] * 6).any(): continue
    if n < 10: continue
    p = np.stack([X0 + (p[:, 0] + .5) * 6, Z0 + (p[:, 1] + .5) * 6], 1); k = np.exp(-.5 * (np.arange(-9, 10) / 3.) ** 2); k /= k.sum(); w = np.pad(p, ((9, 9), (0, 0)), 'wrap'); p = np.stack([np.convolve(w[:, i], k, 'valid') for i in (0, 1)], 1)
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[p, p[:1]], axis=0).T))]; L = seg[-1]; m = max(8, int(L / 6)); s = np.arange(m) * L / m; q = np.r_[p, p[:1]]; p = np.stack([np.interp(s, seg, q[:, i]) for i in (0, 1)], 1); step = L / m
    t = np.roll(p, -2, 0) - np.roll(p, 2, 0); t /= np.hypot(*t.T)[:, None] + 1e-9; nn = np.stack([-t[:, 1], t[:, 0]], 1); up = ht(*(p + nn * 14).T) - ht(*(p - nn * 14).T); nn *= np.where(up > 0, 1, -1)[:, None]                       # nn: inland
    rise = ht(*(p + nn * 26).T); islet = L < 520; steep = rise > (4 if islet else 6.5); at = lambda i: i % m
    # --- cliffs
    i = int(r.integers(0, 6)); end = i + m
    while i < end and not islet:
        a = at(i); top = max(ht(*(p[a] + nn[a] * d)).item() for d in (24, 36, 50))
        if top < 9 or not clear(*p[a], 40): i += 3; continue
        kind = [1, 1, 0, 2][int(r.integers(0, 4))]; size = float(np.clip(top / 20, .9, 1.7) * r.uniform(.9, 1.2)); done = False
        for kind, size in [(kind, size), (1, size), (1, size * .72), (1, .7)]:
            half = W[kind] * size / 2; j = int(half / step); ends = p[at(i)], p[at(i + 2 * j)]
            if 2 * j >= m * .6: continue
            mid = p[at(i + j)]; ax = ends[1] - ends[0]; wide = np.hypot(*ax); ax /= wide + 1e-9; line = p[[at(i + e) for e in range(2 * j + 1)]] - ends[0]; bend = np.abs(line @ np.array([-ax[1], ax[0]])).max()
            if bend > 5.5 * size or wide < half * 1.5: continue
            inn = np.array([-ax[1], ax[0]]); inn *= np.sign(inn @ nn[at(i + j)]) or 1; base = (ends[0] + ends[1]) / 2; turn = np.arctan2(-inn[0], -inn[1]); us = np.arange(-14, 76, 1.5); half = wide / 2 * .8
            land = np.array([ht(*(base + inn * us[:, None] + ax * e * half).T) for e in (-1, -.5, 0, .5, 1)]); s = size * wide / (2 * W[kind] * size / 2) * 1.06; front = int(np.argmax(land.max(0) > -1.5)); y = -2.6
            lean = .1 * np.sin(base[0] / 700 + base[1] / 1100); mid0 = base                                             # the beds dip along the coast: the same line as in shore.js (dip)
            for tier in range(1 if FJORD(*base) else 4):                                                                                    # each stands in front of the slope, and is as deep as it takes for its level top to run back into the land behind
                part = 1. if tier == 0 else r.uniform(.5, .95); base = mid0 + ax * (0 if tier == 0 else r.uniform(-.34, .34) * wide); size_ = s * part; best = None      # the upper ones are shorter and stand to one side: one above another of one length is a flight of steps
                if tier: land = np.array([ht(*(base + inn * us[:, None] + ax * e * half * part).T) for e in (-1, -.5, 0, .5, 1)]); front = int(np.argmax(np.r_[land.max(0) > y + 1.5, True]))
                if front >= len(us) - 4: break
                for tall in np.arange(r.uniform(.95, 1.7), .45, -.08):
                    lid = y + H[kind] * size_ * tall * .93; k = int(np.argmax(np.r_[land[:, front:].min(0) >= lid, True])) + front
                    if k >= len(us): continue
                    deep = (us[k] + 1.5 - us[front]) / ((FOOT[kind] + BACK[kind]) * size_)
                    if deep < 2.6: best = tall, max(deep, .75), lid; break
                if best is None: break
                tall, deep, lid = best; c0 = base + inn * (us[front] + FOOT[kind] * size_ * deep - 1); put(kind, c0[0], c0[1], y - abs(lean) * W[kind] * size_ * .28, turn + r.uniform(-.09, .09), size_, tall * size_, deep); done = True; y = lid - r.uniform(2, 4.5)
                for _ in range(int(r.integers(0, 4))):                                                                 # what has fallen lies at the foot of the next
                    q = base + ax * r.uniform(-.5, .5) * wide * part + inn * (us[k] + r.uniform(-5, 1)); g = ht(*q).item(); kk = int(r.choice([4, 6, 7, 7])); w_ = float(np.clip(r.lognormal(1.4, .5), 2, 9)); high_ = w_ / W[kk] * r.uniform(.8, 1.2)
                    if g > lid - 3: put(kk, q[0], q[1], g - .25 * H[kk] * high_, r.uniform(0, 6.3), w_ / W[kk], high_, r.uniform(.7, 1.2))
                if y > top - 6: break
            if done: i += max(3, int(1.7 * wide / 2 / step)); break
        if not done: i += 3
    # --- rubble, boulders and stacks
    i = int(r.integers(0, 4))
    while i < m:
        a = i; i += int(r.integers(2, 5)); x, z = p[a]
        if not clear(x, z, 10): continue
        if steep[a]:
            e = r.uniform(-7, 5); q = p[a] + nn[a] * e; put(3, q[0], q[1], max(ht(*q).item(), -1.6) - .1, r.uniform(0, 6.3), r.uniform(.6, 1.15), r.uniform(.7, 1.5))
            for _ in range(int(r.integers(1, 4))):
                e = r.normal(-4, 7); q = p[a] + nn[a] * e + t[a] * r.uniform(-9, 9); k = int(r.choice([4, 5, 6, 7, 7, 4])); size = float(np.clip(r.lognormal(1.35, .5), 1.6, 11)) / W[k] * (2 if k == 5 else 1); tall = size * r.uniform(.75, 1.25); g = ht(*q).item(); put(k, q[0], q[1], max(g, -H[k] * tall * r.uniform(.3, .75)) - .15 * H[k] * tall, r.uniform(0, 6.3), size, tall, r.uniform(.7, 1.2))
            if not islet and r.random() < .02:                                                                        # a stack the sea has cut off from the cliff
                e = r.uniform(-60, -24); q = p[a] + nn[a] * e; size = r.uniform(9, 17); k = int(r.choice([4, 7, 7])); g = ht(*q).item()
                if -16 < g < -1:
                    put(k, q[0], q[1], max(g, -7) - 1, r.uniform(0, 6.3), size / W[k], size * r.uniform(1.1, 1.7) / H[k], r.uniform(.8, 1.2))
                    for _ in range(4): an = r.uniform(0, 6.3); o = q + size * .6 * np.array([np.cos(an), np.sin(an)]); w_ = r.uniform(2.5, 6); k = int(r.choice([4, 6, 7])); put(k, o[0], o[1], -w_ * r.uniform(.35, .6), r.uniform(0, 6.3), w_ / W[k], w_ * .8 / H[k])
        elif r.random() < .045:                                                                                      # a beach has a few of its own
            for _ in range(int(r.integers(2, 7))): q = p[a] + nn[a] * r.normal(4, 9) + t[a] * r.normal(0, 14); k = int(r.choice([4, 6, 7])); size = float(np.clip(r.lognormal(.6, .55), .8, 6)) / W[k]; tall = size * r.uniform(.7, 1.1); put(k, q[0], q[1], max(ht(*q).item(), -.8) - .2 * H[k] * tall, r.uniform(0, 6.3), size, tall)
    if islet and steep.mean() > .25 and clear(*p.mean(0)):
        mid = p.mean(0); R = np.hypot(*(p - mid).T).mean()
        for a in range(0, m, max(1, int(R * .22 / step))): size = R * r.uniform(.28, .5); k = int(r.choice([4, 7, 7, 6])); q = p[a] + nn[a] * size * r.uniform(-.1, .35); tall = size * r.uniform(.6, 1) / H[k]; put(k, q[0], q[1], -.25 * H[k] * tall, r.uniform(0, 6.3), size / W[k], tall, r.uniform(.7, 1.3))   # a wall of them at the water
        for _ in range(int(4 + R / 6)): an, e = r.uniform(0, 6.3), R * np.sqrt(r.uniform(0, 1)); q = mid + e * np.array([np.cos(an), np.sin(an)]); size = R * r.uniform(.3, .75) * (1.15 - .6 * e / R); k = int(r.choice([4, 7, 7, 6])); tall = size * r.uniform(.6, 1.1) / H[k]; put(k, q[0], q[1], ht(*q).item() - .3 * H[k] * tall, r.uniform(0, 6.3), size / W[k], tall, r.uniform(.7, 1.3))
# What lies wholly inside the hill is left out, and what stands on nothing is let down.
O = np.array([(k, x, z, y, s, tall) for k, x, z, y, _, s, tall, _ in out]); k = O[:, 0].astype(int); r_ = np.array(W)[k] * O[:, 4] * .42; ring = np.array([ht(O[:, 1] + r_ * np.cos(a), O[:, 2] + r_ * np.sin(a)) for a in np.arange(8) * np.pi / 4] + [ht(O[:, 1], O[:, 2])]); high = np.array(H)[k] * O[:, 5]
drop = np.clip(O[:, 3] - .35 * high - np.maximum(ring.max(0), -1.6), 0, None) * (k > 2); print((drop > .3).sum(), 'let down'); out = [(a, x, z, y - d, *rest) for (a, x, z, y, *rest), d, seen in zip(out, drop, O[:, 3] + high > ring.min(0) + .2) if seen or a < 3]
rocks = [(x, z, struct.pack('<ffhHHBB', x, z, int(np.clip(round(y * 100), -32000, 32000)), int(turn / (2 * np.pi) * 65536) & 65535, int(min(s * 1000, 65535)), int(np.clip(tall / s * 50, 1, 255)), k + 8 * int(round((deep - .5) / .08)))) for k, x, z, y, turn, s, tall, deep in out if within(x, z)]
if ONLY: old = open(f'{A}/assets/shore.bin', 'rb').read(); rocks += [(*xz, old[i:i + 16]) for i in range(0, len(old), 16) for xz in [struct.unpack_from('<ff', old, i)] if not within(*xz)]
rocks.sort(key=lambda o: (int((o[0] - X0) // 512), int((o[1] - Z0) // 512)))
with open(f'{A}/assets/shore.bin', 'wb') as f: f.write(b''.join(o[2] for o in rocks))
n = np.bincount([o[0] for o in out], minlength=8); print(len(rocks), 'rocks, laid now', dict(zip(KINDS, n.tolist())), os.path.getsize(f'{A}/assets/shore.bin'), 'bytes')
