# Aircraft clean-up, called by models.mjs: paint.py <name> [look]
# paint.py <name> skins [scheme ...] repaints the same aircraft in the hangar's other schemes from the maps the clean-up left in /tmp/bake: assets/skins/<name>_<scheme>.webp
# reads /tmp/bake/<name>.bin (mesh in game axes: nose -z, up +y, metres) and <name>_orig.img (the generated colour texture)
# writes <name>.out (smoothed positions + normals), <name>_base.png, <name>_orm.png (R occlusion, G roughness, B metal) and <name>_view.jpg (top / side / bottom check picture)
import sys, os, subprocess, numpy as np, cv2, scipy.sparse as sp
name = sys.argv[1]; look = 'look' in sys.argv; skins = 'skins' in sys.argv; only = sys.argv[sys.argv.index('skins') + 1:] if skins else []; F = f'/tmp/bake/{name}'; SIZE = 2048; BAKE = os.environ.get('BAKE', './bake')
raw = open(F + '.bin', 'rb').read(); nv, nt = np.frombuffer(raw, np.int32, 2)
P = np.frombuffer(raw, np.float32, nv * 3, 8).reshape(-1, 3).astype(np.float64); UV = np.frombuffer(raw, np.float32, nv * 2, 8 + nv * 24); I = np.frombuffer(raw, np.uint32, nt * 3, 8 + nv * 32).reshape(-1, 3).astype(np.int64)

# weld by position, so smoothing and normals do not open the UV seams
_, first, W = np.unique(np.round(P * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True); W = W.ravel(); Q = P[first]; T = W[I]; nq = len(Q)
e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = e[e[:, 0] != e[:, 1]]; key = np.sort(e, 1); ku, cnt = np.unique(key, axis=0, return_counts=True)
edge = np.zeros(nq, bool); edge[ku[cnt == 1].ravel()] = True                                    # open edges (cut holes) stay where they are
A = sp.coo_matrix((np.ones(len(ku) * 2), (np.r_[ku[:, 0], ku[:, 1]], np.r_[ku[:, 1], ku[:, 0]])), (nq, nq)).tocsr(); deg = np.maximum(A.sum(1).A1, 1); L = sp.diags(1 / deg) @ A
def smooth(x, n, lam=0.5, mu=-0.53, pin=None):                                                  # Taubin: shrink, then swell, so volume stays
    for _ in range(n):
        for k in (lam, mu):
            y = x + k * (L @ x - x)
            if pin is not None: y[pin] = x[pin]
            x = y
    return x
Q = smooth(Q, 6, pin=edge)
fn = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]); Nq = np.zeros_like(Q)
for k in range(3): np.add.at(Nq, T[:, k], fn)
Nq /= np.linalg.norm(Nq, axis=1, keepdims=True) + 1e-20
Ps, Ns = Q[W].astype(np.float32), Nq[W].astype(np.float32)
def dump(path): open(path, 'wb').write(np.array([nv, nt], np.int32).tobytes() + Ps.tobytes() + Ns.tobytes() + UV.tobytes() + I.astype(np.uint32).tobytes())
dump(F + '_s.bin'); skins or subprocess.run([BAKE, F + '_s.bin', F, '160', '8'], check=True)
ao = np.fromfile(F + '.ao', np.float32); aq = np.zeros(nq); np.add.at(aq, W, ao); aq /= np.bincount(W, minlength=nq); aq = smooth(aq, 2, 0.5, 0.0); aq[W].astype(np.float32).tofile(F + '_s.ao')
skins or subprocess.run([BAKE, F + '_s.bin', F, '0', '8', str(SIZE), F + '_s.ao'], check=True)
M = np.fromfile(F + '.map', np.float32).reshape(SIZE, SIZE, 7); mask = np.fromfile(F + '.mask', np.uint8).reshape(SIZE, SIZE) > 0
pos, nrm, occ = M[..., :3], M[..., 3:6], M[..., 6]; x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; nx, ny, nz = nrm[..., 0], nrm[..., 1], nrm[..., 2]
orig = cv2.resize(cv2.imdecode(np.frombuffer(open(F + '_orig.img', 'rb').read(), np.uint8), cv2.IMREAD_COLOR), (SIZE, SIZE), interpolation=cv2.INTER_AREA)[..., ::-1].astype(np.float32) / 255
lo3, hi3 = Ps.min(0), Ps.max(0); print(name, 'box', lo3.round(2), hi3.round(2), 'texels', int(mask.sum()))

ss = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def vnoise(scale, seed, c=None):                                                                       # smooth 3D value noise at the texel's place on the aircraft
    r = np.random.RandomState(seed).rand(32, 32, 32).astype(np.float32); sc = scale if isinstance(scale, tuple) else (scale,) * 3; g = [(c * k) % 32 for c, k in zip(c or (x, y, z), sc)]; i = [np.floor(c).astype(int) for c in g]; f = [c - ii for c, ii in zip(g, i)]; f = [t * t * (3 - 2 * t) for t in f]; out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): out = out + r[(i[0] + dx) % 32, (i[1] + dy) % 32, (i[2] + dz) % 32] * (f[0] if dx else 1 - f[0]) * (f[1] if dy else 1 - f[1]) * (f[2] if dz else 1 - f[2])
    return out
def lines(v, step, w=0.0045): return np.abs((v / step + 0.5) % 1 - 0.5) * step < w                # panel joints every `step` metres along one axis
def text(s, cx, cy, h, u, v, flip):                                                             # a code painted flat: u, v are the two axes it lies in (metres), h its height
    (tw, th), _ = cv2.getTextSize(s, cv2.FONT_HERSHEY_DUPLEX, 4, 9); img = np.zeros((th + 40, tw + 40), np.uint8); cv2.putText(img, s, (20, th + 20), cv2.FONT_HERSHEY_DUPLEX, 4, 255, 9, cv2.LINE_AA)
    k = th / h; px = (np.where(flip, -1, 1) * (u - cx)) * k + img.shape[1] / 2; py = -(v - cy) * k + img.shape[0] / 2
    return cv2.remap(img, px.astype(np.float32), py.astype(np.float32), cv2.INTER_LINEAR, borderValue=0).astype(np.float32) / 255
def ring(u, v, cx, cy, r):                                                                      # our own marking: a ring with a bar through it
    d = np.hypot(u - cx, v - cy); return np.maximum(ss(0.02, 0.0, np.abs(d - r * 0.82) - r * 0.13), ss(0.02, 0.0, np.maximum(np.abs(u - cx) - r * 1.7, np.abs(v - cy) - r * 0.16)) * (d > r * 1.02))

up, dn, side = ss(0.25, 0.7, ny), ss(0.25, 0.7, -ny), ss(0.55, 0.85, np.abs(nx)); left = nx < 0
def paint(X=None):
    X = X or {}; S = dict(peregrine=dict(top='#7b8791', camo='#69747f', belly='#a8b0b6', mark='#c8cdd1', code='107'), condor=dict(top='#6d7a86', camo='#4e5a66', belly='#9fa9b1', mark='#d0d4d6', code='24'),
             swift=dict(top='#566546', camo='#6b6f5a', belly='#a9b3b6', mark='#e8e2c8', code='K7'), marlin=dict(top='#243a52', camo='#2f4a66', belly='#b9bfc0', mark='#e6e4d8', code='31'))[name]
    S = {**S, **{k: X[k] for k in ('top', 'camo', 'belly', 'mark') if k in X}}; pat = X.get('pat'); bc = lambda m: m[..., None]
    top, camo, belly, mark = (hexc(S[k]) for k in ('top', 'camo', 'belly', 'mark')); third = hexc(X['third']) if 'third' in X else camo * 0.8; jet = name in ('peregrine', 'condor'); Lz, Lx = hi3[2] - lo3[2], hi3[0]
    nose = (z - lo3[2]) / Lz; ymid = (lo3[1] + hi3[1]) * 0.5 - 0.35; cz0 = CAN[name][0]; bare = 0                                         # nose: 0 at the nose, 1 at the tail
    # scheme
    if pat is None:
        if name == 'condor': k = (ss(0.497, 0.503, vnoise((0.16, 0.05, 0.11), 8)) * 0.9 - ss(0.637, 0.643, vnoise((0.13, 0.05, 0.17), 21)) * 0.5)[..., None]   # hard-edged two-tone patches with a lighter third
        elif name == 'swift': k = ss(0.46, 0.54, vnoise(0.22, 3))[..., None]                                                           # two-tone disruptive pattern, soft-ish edge
        else: k = ss(0.35, 0.65, vnoise(0.12, 5))[..., None] * 0.5
        col = top * (1 - k) + camo * k
    elif pat == 'plain': col = top + 0 * bc(x)
    elif pat == 'soft': k = bc(ss(0.42, 0.58, vnoise(0.2, 5))); col = top * (1 - k) + camo * k                                           # sprayed blotches
    elif pat == 'hard': a = bc(ss(0.497, 0.503, vnoise((0.16, 0.05, 0.11), 8))); b = bc(ss(0.617, 0.623, vnoise((0.13, 0.05, 0.17), 21))); col = (top * (1 - a) + camo * a) * (1 - b) + third * b   # masked three-tone patches
    elif pat == 'splinter':                                                                                                               # straight-edged shards: two families of slanted bands, each cell one of three tones
        u1 = np.floor((x * 0.82 + z * 0.57 + 40) / 1.7); u2 = np.floor((z * 0.87 - x * 0.5 + 40) / 2.3); hs = np.sin(u1 * 12.9898 + u2 * 78.233) * 43758.5453; hs -= np.floor(hs)
        col = np.where(bc(hs < 0.42), top, np.where(bc(hs < 0.74), camo, third))
    elif pat == 'digital': c = tuple(np.floor(v / 0.2) * 0.2 for v in (x, y, z)); v = vnoise(0.4, 5, c) + 0.3 * (vnoise(1.7, 9, c) - 0.5); col = np.where(bc(v < 0.44), top, np.where(bc(v < 0.58), camo, third))   # 20 cm squares
    elif pat == 'tiger': s = np.sin((z + 0.3 * np.abs(x)) * 5.0 + 5.0 * (vnoise(0.3, 7) - 0.5)); k = bc(ss(0.0, 0.07, s - 0.45 - 0.7 * (vnoise(0.7, 11) - 0.5))); col = top * (1 - k) + camo * k   # broken stripes across the body and wings
    elif pat == 'sweep': c = (z - lo3[2] - 0.9 * np.abs(x)) / Lz; r = bc(ss(0.004, 0, np.abs(c - 0.36) - 0.05)); b = bc(ss(0.004, 0, np.abs(c - 0.435) - 0.018)); f = bc((y > hi3[1] - 0.55).astype(np.float32)); col = (top * (1 - r) + camo * r) * (1 - b) + third * b; col = col * (1 - f) + camo * f   # display team: an arrowhead of two bands, coloured fin tip
    elif pat == 'hivis': k = bc(np.maximum.reduce([ss(0.17, 0.165, nose), ss(0.8, 0.805, np.abs(x) / Lx), ss(0.004, 0, np.abs(nose - 0.78) - 0.03) * (np.abs(x) < 0.9), (y > hi3[1] - 0.5).astype(np.float32)])); col = top * (1 - k) + camo * k   # flight test: dayglo nose, wingtips, tail band and fin tip
    elif pat == 'racer':                                                                                                                  # racer: cheat line along the flank, chequered band round the rear fuselage, coloured tips
        ln = bc(ss(0.01, 0, np.abs(y - ymid) - 0.07) * side * (np.abs(x) < 0.9)); col = top * (1 - ln) + camo * ln; band = (np.abs(nose - 0.66) < 0.045) & (np.abs(x) < 0.9)
        par = (np.floor(z / 0.2) + np.where(side > 0.5, np.floor(y / 0.2), np.floor(x / 0.2))) % 2; col = np.where(bc(band), np.where(bc(par > 0), hexc('#101010'), camo), col); tip = bc(((np.abs(x) / Lx > 0.86) | (y > hi3[1] - 0.45)).astype(np.float32)); col = col * (1 - tip) + third * tip
    elif pat == 'metal':                                                                                                                  # bare aluminium: every panel its own tone, a matt anti-glare strip ahead of the canopy, a painted fin tip
        fl = np.maximum(up, dn) > 0.5; pv = np.sin(np.where(fl, np.floor(x / 0.92), np.floor(z / 0.83)) * 12.9898 + np.where(fl, np.floor(z / 1.27), np.floor(y / 0.46)) * 78.233) * 43758.5453; pv -= np.floor(pv)
        col = top * bc(0.88 + 0.18 * pv); ag = up * (np.abs(x) < 0.42) * (z < cz0) * (nose > 0.07); fin = (y > hi3[1] - 0.4).astype(np.float32); col = col * (1 - bc(ag)) + camo * bc(ag); col = col * (1 - bc(fin)) + mark * bc(fin); bare = 1 - np.clip(ag + fin, 0, 1)
    if jet: under = ss(0.05, -0.25, ny)                                                                                                 # soft spray line low on the flanks
    else:
        water = ss(0.02, -0.02, y - (lo3[1] + (hi3[1] - lo3[1]) * 0.36) + 0.05 * np.sin(z * 1.3)) * (np.abs(x) < 0.75) * (ny < 0.3); under = np.maximum(ss(-0.3, -0.5, ny), water)   # wavy line along the body, everything facing down
        if name == 'marlin' and pat is None: col = col * (1 - 0.7 * side[..., None]) + camo * 0.7 * side[..., None]                                    # mid blue flanks between the dark top and the pale belly
    col = col * (1 - under[..., None]) + belly * under[..., None]
    rough = np.full(x.shape, 0.5 if jet else 0.42, np.float32); metal = np.zeros(x.shape, np.float32)
    if pat == 'metal': metal = bare.astype(np.float32); rough = (0.24 + 0.12 * pv + 0.5 * (1 - bare)).astype(np.float32)
    if jet:
        rad = ss(0.062, 0.055, nose); col = col * (1 - rad[..., None]) + hexc('#565d63') * rad[..., None]; metal = metal * (1 - rad)                               # radome
        noz = (ss(0.9, 0.91, nose) * (y < -0.35) if name == 'peregrine' else ss(0.92, 0.93, nose) * (np.abs(x) < 1.5) * (y < 0.1)); col = col * (1 - noz[..., None]) + hexc('#3d3a38') * noz[..., None]; metal = np.maximum(metal, noz); rough = np.where(noz > 0.5, 0.42, rough)
    else:
        sp_ = ss(0.045, 0.035, nose); col = col * (1 - sp_[..., None]) + mark * sp_[..., None]; metal = metal * (1 - sp_)                                          # spinner
        band = ss(0.012, 0.0, np.abs(nose - 0.7) - 0.022) * (np.abs(x) < 0.8); col = col * (1 - band[..., None]) + mark * band[..., None]  # fuselage band
    # markings: ring-and-bar on both wings (above and below) and the flanks, a code on the fin or the flanks
    wx, wz = Lx * 0.62, lo3[2] + Lz * dict(peregrine=0.62, condor=0.72).get(name, 0.3); m = ring(np.abs(x), z, wx, wz, Lx * 0.085) * np.maximum(up, dn) * (np.abs(x) > Lx * 0.3)
    fz = lo3[2] + Lz * (0.36 if jet else 0.56); m = np.maximum(m, ring(z, y, fz, (lo3[1] + hi3[1]) * 0.5 - 0.35, 0.3) * side * (np.abs(x) < Lx * 0.2) * (not jet))
    tz, ty = lo3[2] + Lz * (0.9 if jet else 0.93), hi3[1] - (1.0 if jet else 0.45); m = np.maximum(m, text(S['code'], tz, ty, 0.42 if jet else 0.3, z, y, ~left) * side * (y > hi3[1] - 1.9) * (nose > 0.75))
    col = col * (1 - 0.85 * m[..., None]) + mark * 0.85 * m[..., None]; metal = metal * (1 - 0.9 * m)
    if X.get('shark'):                                                                                                                    # a shark's mouth on both sides of the nose, and an eye above it
        a, b = (0.07, 0.21) if jet else (0.05, 0.2); sel = mask & (nose > a) & (nose < b) & (np.abs(x) < 0.7); ylo, yhi = np.percentile(y[sel], [2, 98]); yr = yhi - ylo
        u = (nose - a) / (b - a); yc = ylo + yr * (0.36 + 0.1 * u); h = yr * 0.2 * np.maximum(np.sin(np.pi * np.clip(u, 0, 1) ** 0.75), 0) ** 0.6; d = np.abs(y - yc); dep = h - d; reg = (u > 0) & (u < 1) & (np.abs(x) < 0.85)
        t = np.abs((u * 7) % 1 - 0.5) * 2; tooth = dep < 0.6 * h * (1 - t); ins = reg & (dep > 0)
        col[ins] = np.where(tooth[ins][:, None], hexc('#e8e4d8'), np.where((d < 0.3 * h)[ins][:, None], hexc('#1a0a0a'), hexc('#8a1612'))); col[reg & (dep <= 0) & (dep > -0.03)] = hexc('#0c0c0c')
        dd = np.hypot(z - (lo3[2] + Lz * (a + (b - a) * 0.62)), y - (ylo + yr * 0.8)); eye = (dd < yr * 0.07) & (side > 0.3) & (np.abs(x) < 0.9); col[eye] = hexc('#e8e4d8'); col[eye & (dd < yr * 0.035)] = hexc('#0c0c0c')
    # panel joints and rivet-line dirt; wing joints run fore-aft and spanwise, body joints ring the fuselage
    flat = np.maximum(up, dn); j = np.where(flat > 0.5, lines(x, 0.92) | lines(z, 1.27), lines(z, 0.83) | (lines(y, 0.46) & (side > 0.5))); j = cv2.GaussianBlur(j.astype(np.float32), (0, 0), 0.6) * 1.3
    streak = vnoise((9.0, 9.0, 0.5), 9); grime = 1 - 0.07 * ss(0.55, 0.9, streak) - 0.07 * (vnoise(0.3, 2) - 0.5)                    # faint streaks run back along the airflow
    col = col * (1 - 0.15 * np.clip(j, 0, 1))[..., None] * grime[..., None]; rough += 0.06 * np.clip(j, 0, 1) + 0.1 * (vnoise(0.5, 4) - 0.5)
    # canopy: dark glass with a painted frame, found from the generated texture (it is the dark, upward patch on the spine) inside a box given per aircraft
    cz0, cz1, cy0, cw = CAN[name]; pw = 2.2 if jet else 6.0; inbox = (np.abs((z - (cz0 + cz1) / 2) / ((cz1 - cz0) / 2)) ** pw + np.abs(x / cw) ** pw < 1) & (y > cy0) & (ny > -0.2)   # teardrop on jets, a long glasshouse on the propeller fighters
    glass = cv2.GaussianBlur((inbox & mask).astype(np.float32), (0, 0), 0.8) > 0.5; rim = cv2.dilate(glass.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & ~glass
    bow = glass & (lines(z - cz0, (cz1 - cz0) * 0.42, 0.022)) & (z > cz0 + 0.2) & (z < cz1 - 0.2); glass &= ~bow
    col[glass] = hexc('#0b1016'); rough[glass] = 0.06; metal[glass] = 0.0; col[rim | bow] = top * 0.8; rough[rim | bow] = 0.5
    # occlusion goes into the paint as well as the light, so intakes, wheel bays and roots read dark from every side
    col *= (0.55 + 0.45 * ss(0.15, 0.9, occ))[..., None]
    return np.clip(col, 0, 1), np.clip(rough, 0.04, 1), metal
CAN = dict(peregrine=(-4.72, -2.3, -0.45, 0.5), condor=(-5.1, -2.25, -0.5, 0.58), swift=(-1.7, 0.5, 0.12, 0.4), marlin=(-2.35, -0.45, 0.36, 0.44))   # z from, z to, sill height, half width (after reading the check picture)

col, rough, metal = (orig, np.full(x.shape, 0.5, np.float32), np.zeros(x.shape, np.float32)) if look or skins else paint()

def view(img3):                                                                                 # the texels thrown onto top, side and bottom views with a metre grid
    S = 70; W_, H_ = int((hi3[0] - lo3[0]) * S) + 40, int((hi3[2] - lo3[2]) * S) + 40; Hs = int((hi3[1] - lo3[1]) * S) + 40; out = []
    for a, b, d, w, h, oa, ob in ((x, z, y, W_, H_, lo3[0], lo3[2]), (x, z, -y, W_, H_, lo3[0], lo3[2]), (z, -y, np.abs(x) * np.sign(nx), H_, Hs, lo3[2], -hi3[1])):
        sel = mask & ((ny > 0.05) if d is y else (ny < -0.05) if len(out) == 1 else (nx > 0.05)); u = ((a[sel] - oa) * S + 20).astype(int); v = ((b[sel] - ob) * S + 20).astype(int); o = np.argsort(d[sel])
        im = np.full((h, w, 3), 40, np.uint8); c8 = (np.clip(img3[sel], 0, 1) ** (1 / 1.0) * 255).astype(np.uint8)
        for du in (0, 1):
            for dv in (0, 1): im[np.clip(v[o] + dv, 0, h - 1), np.clip(u[o] + du, 0, w - 1)] = c8[o]
        for g in range(-12, 13):
            pu = int((g - oa) * S + 20); pv = int((g - ob) * S + 20)
            if 0 <= pu < w: cv2.line(im, (pu, 0), (pu, h), (255, 255, 0) if g == 0 else (90, 90, 90), 1); cv2.putText(im, str(g), (pu + 2, 12), 0, 0.4, (255, 255, 255), 1)
            if 0 <= pv < h: cv2.line(im, (0, pv), (w, pv), (255, 255, 0) if g == 0 else (90, 90, 90), 1); cv2.putText(im, str(g), (2, pv - 2), 0, 0.4, (255, 255, 255), 1)
        out.append(im)
    Hm = max(o.shape[0] for o in out); out = [cv2.copyMakeBorder(o, 0, Hm - o.shape[0], 0, 6, cv2.BORDER_CONSTANT) for o in out]; return np.hstack(out)
v = view(col * (0.55 + 0.45 * occ[..., None]) if look else col); skins or cv2.imwrite(F + '_view.jpg', cv2.resize(v, None, fx=min(1, 2400 / v.shape[1]), fy=min(1, 2400 / v.shape[1]), interpolation=cv2.INTER_AREA)[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 88])

def spread(img):                                                                                # push colours past the island edges so mip-maps do not pull grey in
    _, lab = cv2.distanceTransformWithLabels((~mask).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(mask); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[ys, xs]] = np.arange(len(ys)); src = idx[lab]; return img[ys[src], xs[src]]
SK = dict(  # the hangar's schemes: keys match SCHEMES in models.js
    arctic=dict(top='#d5dbdf', camo='#9aa6b0', belly='#e4e8ea', mark='#4a6f9c', pat='soft'), desert=dict(top='#b89a6a', camo='#8a6e48', belly='#d8ccb0', mark='#5a3a22', pat='soft'),
    jungle=dict(top='#3f4f30', camo='#5c5136', third='#2a3324', belly='#a8b0a0', mark='#d8d2b8', pat='hard'), ocean=dict(top='#3a5068', camo='#56708a', belly='#c2ccd2', mark='#e4e6e0', pat='soft'),
    night=dict(top='#1c1f23', camo='#14161a', belly='#1c1f23', mark='#7a1410', pat='plain'), ghost=dict(top='#474e56', camo='#3d444c', belly='#525a62', mark='#69727b', pat='soft'),
    splinter=dict(top='#8a949c', camo='#5d6871', third='#3b444c', belly='#a9b1b7', mark='#d0d4d6', pat='splinter'), aggressor=dict(top='#7fa3c4', camo='#3f6690', third='#27405e', belly='#b4c4d2', mark='#b3201c', pat='splinter'),
    digital=dict(top='#868f96', camo='#5a646c', third='#b4bbc0', belly='#aab2b8', mark='#2a3038', pat='digital'), tiger=dict(top='#d8891e', camo='#141210', belly='#e8d7b0', mark='#141210', pat='tiger'),
    shark=dict(shark=True), airshow=dict(top='#e9e7e0', camo='#b3201c', third='#1d3f86', belly='#1d3f86', mark='#1d3f86', pat='sweep'), testpilot=dict(top='#e6e4dc', camo='#e8601c', belly='#e6e4dc', mark='#141414', pat='hivis'),
    racer=dict(top='#b3201c', camo='#e9e6dc', third='#f2c230', belly='#e9e6dc', mark='#f2c230', pat='racer'), metal=dict(top='#b4b8bc', camo='#2f3526', belly='#b4b8bc', mark='#1d3f86', pat='metal', orm=True))
if skins:
    OUT = os.environ.get('SKINS', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'skins')); os.makedirs(OUT, exist_ok=True)
    for sk, X in SK.items():
        if only and sk not in only: continue
        col, rough, metal = paint(X); cv2.imwrite(f'{OUT}/{name}_{sk}.webp', (spread(col) * 255 + 0.5).astype(np.uint8)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 80])
        if X.get('orm'): cv2.imwrite(f'{OUT}/{name}_{sk}_orm.webp', cv2.resize((np.dstack([spread(ss(0.0, 0.85, occ) * 0.75 + 0.25), spread(rough), spread(metal)]) * 255 + 0.5).astype(np.uint8), (1024, 1024), interpolation=cv2.INTER_AREA)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 86])
        v = view(col); cv2.imwrite(f'{F}_skin_{sk}.jpg', cv2.resize(v, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 85]); print(name, sk, flush=True)
    sys.exit()
base8 = (spread(col) * 255 + 0.5).astype(np.uint8)                                                # colours are mixed and stored as sRGB values
orm8 = (np.dstack([spread(ss(0.0, 0.85, occ) * 0.75 + 0.25), spread(rough), spread(metal)]) * 255 + 0.5).astype(np.uint8)
cv2.imwrite(F + '_base.png', base8[..., ::-1]); cv2.imwrite(F + '_orm.png', cv2.resize(orm8, (1024, 1024), interpolation=cv2.INTER_AREA)[..., ::-1])
open(F + '.out', 'wb').write(Ps.tobytes() + Ns.tobytes())
assert mask.mean() > 0.3 and np.isfinite(Ps).all() and abs(np.linalg.norm(Ns, axis=1).mean() - 1) < 1e-3, 'bake looks wrong'
