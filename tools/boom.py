# Explosions, fire, smoke and spray, simulated: hot gas on a grid, in metres and seconds (fuel burns, burning gas swells and rises, soot cools and rolls up).
#   python3 boom.py <burst|blast|billow|flame|splash> <folder> [cells across, 144]   writes <folder>/<name>_<frame>.npz: soot and fire, a frame of the flipbook each
# boomlight.py lights them in Blender, boompack.py packs them for the game. Needs numpy, scipy and numba.
# (Blender's own fluid solver would do; it does not run from the bpy wheels: its grids lose their base class.)
import sys, os, time
import numpy as np, scipy.fft as F
from scipy.ndimage import gaussian_filter
from numba import njit, prange

BOOKS = {   # size: width, height of the box in metres; secs: how long the book runs; early: >1 puts more of the frames at the start; ground: the box stands on it
    'burst':  dict(size=(64, 64), secs=4.2, frames=60, early=1.7, dt=1 / 60),
    'blast':  dict(size=(62, 62), secs=6.0, frames=60, early=1.7, dt=1 / 60),
    'billow': dict(size=(34, 34), secs=6.5, frames=40, early=1.2, dt=1 / 50, lead=0.5),
    'flame':  dict(size=(9, 12), secs=4.0, frames=60, early=1.0, dt=1 / 60, lead=2.4),
    'splash': dict(size=(26, 39), secs=3.8, frames=44, early=1.3, dt=1 / 60),
}

@njit(parallel=True, fastmath=True, cache=True)
def trace(out, a, u, v, w, s, lo=None, hi=None):   # a looked up where the gas was s seconds of cells ago; lo and hi take the smallest and largest of the eight points read
    nz, ny, nx = a.shape
    for k in prange(nz):
        for j in range(ny):
            for i in range(nx):
                x = i - s * u[k, j, i]; y = j - s * v[k, j, i]; z = min(max(k - s * w[k, j, i], 0.0), nz - 1.001)
                i0 = int(np.floor(x)); j0 = int(np.floor(y)); k0 = int(z); fx = x - i0; fy = y - j0; fz = z - k0; i1 = (i0 + 1) % nx; j1 = (j0 + 1) % ny; i0 %= nx; j0 %= ny
                a0 = a[k0, j0, i0]; a1 = a[k0, j0, i1]; a2 = a[k0, j1, i0]; a3 = a[k0, j1, i1]; b0 = a[k0 + 1, j0, i0]; b1 = a[k0 + 1, j0, i1]; b2 = a[k0 + 1, j1, i0]; b3 = a[k0 + 1, j1, i1]
                out[k, j, i] = ((a0 * (1 - fx) + a1 * fx) * (1 - fy) + (a2 * (1 - fx) + a3 * fx) * fy) * (1 - fz) + ((b0 * (1 - fx) + b1 * fx) * (1 - fy) + (b2 * (1 - fx) + b3 * fx) * fy) * fz
                if lo is not None: lo[k, j, i] = min(a0, a1, a2, a3, b0, b1, b2, b3); hi[k, j, i] = max(a0, a1, a2, a3, b0, b1, b2, b3)

@njit(parallel=True, fastmath=True, cache=True)
def mend(out, fwd, back, a, lo, hi):   # MacCormack: what the round trip lost is given back, but nothing larger or smaller than was there
    nz, ny, nx = a.shape
    for k in prange(nz):
        for j in range(ny):
            for i in range(nx): out[k, j, i] = min(max(fwd[k, j, i] + 0.5 * (a[k, j, i] - back[k, j, i]), lo[k, j, i]), hi[k, j, i])

@njit(parallel=True, fastmath=True, cache=True)
def whirl(u, v, w, eps, wx, wy, wz, m):   # vorticity confinement: small eddies that the grid wears away are pushed on
    nz, ny, nx = u.shape
    for k in prange(nz):
        kp = min(k + 1, nz - 1); km = max(k - 1, 0)
        for j in range(ny):
            jp = (j + 1) % ny; jm = j - 1
            for i in range(nx):
                ip = (i + 1) % nx; im = i - 1
                a = 0.5 * ((w[k, jp, i] - w[k, jm, i]) - (v[kp, j, i] - v[km, j, i])); b = 0.5 * ((u[kp, j, i] - u[km, j, i]) - (w[k, j, ip] - w[k, j, im])); c = 0.5 * ((v[k, j, ip] - v[k, j, im]) - (u[k, jp, i] - u[k, jm, i]))
                wx[k, j, i] = a; wy[k, j, i] = b; wz[k, j, i] = c; m[k, j, i] = np.sqrt(a * a + b * b + c * c)
    for k in prange(1, nz - 1):
        for j in range(ny):
            jp = (j + 1) % ny; jm = j - 1
            for i in range(nx):
                ip = (i + 1) % nx; im = i - 1; a = m[k, j, ip] - m[k, j, im]; b = m[k, jp, i] - m[k, jm, i]; c = m[k + 1, j, i] - m[k - 1, j, i]; q = eps[k, j, i] / (np.sqrt(a * a + b * b + c * c) + 1e-3)
                u[k, j, i] += q * (b * wz[k, j, i] - c * wy[k, j, i]); v[k, j, i] += q * (c * wx[k, j, i] - a * wz[k, j, i]); w[k, j, i] += q * (a * wy[k, j, i] - b * wx[k, j, i])

class Gas:
    def __init__(s, n, size):
        s.low = 0.0; s.h = size[0] / n; s.nx = s.ny = n; s.nz = F.next_fast_len(int(round(size[1] / s.h)), real=True); s.shape = (s.nz, n, n); z = lambda: np.zeros(s.shape, np.float32)
        s.u, s.v, s.w, s.fuel, s.heat, s.soot = (z() for _ in range(6)); s.t = [z() for _ in range(8)]
        kx = 2 * np.pi * F.rfftfreq(n) ; ky = 2 * np.pi * F.fftfreq(n); kz = np.pi * np.arange(s.nz) / s.nz; s.kx = kx[None, None, :].astype('f4'); s.ky = ky[None, :, None].astype('f4'); s.kz = kz[:, None, None].astype('f4')
        s.k2 = (s.kx ** 2 + s.ky ** 2 + s.kz ** 2).astype('f4'); s.k2[0, 0, 0] = 1; s.keep = np.exp(-12 * (np.sqrt(s.k2) / np.pi) ** 8).astype('f4')
        Z, Y, X = np.meshgrid((np.arange(s.nz) + 0.5) * s.h, (np.arange(n) + 0.5 - n / 2) * s.h, (np.arange(n) + 0.5 - n / 2) * s.h, indexing='ij'); s.X, s.Y, s.Z = X.astype('f4'), Y.astype('f4'), Z.astype('f4')
    def grown(s, mid):   # the same gas in a box twice as large: a fireball starts small, and a box made for its end has too few cells for its beginning
        n = s.nx; g = Gas(n, (s.h * n * 2, s.h * s.nz * 2)); g.low = mid - (mid - s.low) * 2 if mid else 0.0; q = n // 4; m, e = n // 2, s.nz // 2; z = int(round((s.low - g.low) / g.h))
        for a in ('u', 'v', 'w', 'fuel', 'heat', 'soot'): getattr(g, a)[z:z + e, q:q + m, q:q + m] = getattr(s, a)[:e * 2, :m * 2, :m * 2].reshape(e, 2, m, 2, m, 2).mean((1, 3, 5))
        return g
    def press(s, swell):   # the flow made to swell exactly where gas burns and nowhere else; floor and lid are walls, the sides open into one another
        A = lambda a, f: f(F.rfft2(a, axes=(1, 2), workers=4), type=2, axis=0, workers=4)
        cos = lambda a: A(a, lambda c, **k: F.dct(c.real, **k) + 1j * F.dct(c.imag, **k)); sin = lambda a: A(a, lambda c, **k: F.dst(c.real, **k) + 1j * F.dst(c.imag, **k))
        u, v, w0 = cos(s.u), cos(s.v), sin(s.w); w = np.zeros_like(w0); w[1:] = w0[:-1]
        p = (1j * s.kx * u + 1j * s.ky * v + s.kz * w - cos(swell)) * (-1 / s.k2); p[0, 0, 0] = 0
        u -= 1j * s.kx * p; v -= 1j * s.ky * p; w += s.kz * p
        icos = lambda c: F.irfft2(F.idct(c.real, type=2, axis=0, workers=4) + 1j * F.idct(c.imag, type=2, axis=0, workers=4), s=(s.ny, s.nx), axes=(1, 2), workers=4).astype('f4'); w0[:-1] = w[1:]; w0[-1] = 0
        s.u, s.v = icos(u * s.keep), icos(v * s.keep); w0[:-1] *= s.keep[1:]; s.w = F.irfft2(F.idst(w0.real, type=2, axis=0, workers=4) + 1j * F.idst(w0.imag, type=2, axis=0, workers=4), s=(s.ny, s.nx), axes=(1, 2), workers=4).astype('f4')
    def move(s, dt, names):
        U, V, W = s.u.copy(), s.v.copy(), s.w.copy(); c = dt / s.h; fwd, back, lo, hi = s.t[:4]
        for n in names:
            a = getattr(s, n); trace(fwd, a, U, V, W, c, lo, hi); trace(back, fwd, U, V, W, -c, None, None); out = np.empty_like(a); mend(out, fwd, back, a, lo, hi); setattr(s, n, out)
    def step(s, dt, P, t=1.0):
        burn = np.minimum(s.fuel, P['rate'] * dt * (0.25 + s.heat)); burn *= s.heat > 0.08
        if 'core' in P: burn *= np.clip(1.1 - s.fuel / P['core'], 0, 1)   # fuel alone does not burn: only the skin does, where air has got into it
        s.fuel -= burn; s.heat += burn * P['hot']; s.soot += burn * P['soot']
        if 'skin' in P: s.heat *= np.exp(-dt * P['skin'] * min(1, max(0, t / 0.25 - 0.3)) * np.exp(-P['hide'] * gaussian_filter(s.soot, P['deep'] / s.h, mode=('nearest', 'wrap', 'wrap'), truncate=2.5)))   # what can see the sky loses its heat to it: lumps go dark outside while the folds between them still glow
        s.heat -= dt * (P['cool'] * np.minimum(s.heat, 4) ** 3 + P['chill'] * s.heat); np.maximum(s.heat, 0, out=s.heat); s.soot *= 1 - dt * P['fade']
        s.w += dt * (P['lift'] * s.heat - P['fall'] * s.soot); drag = 1 - dt * P['drag']; s.u *= drag; s.v *= drag; s.w *= drag
        whirl(s.u, s.v, s.w, (P['curl'] * dt * np.minimum(1, s.heat * 0.7 + s.soot * 1.5 + 0.02)).astype('f4'), *s.t[4:8])
        s.press((burn * P['swell'] / dt * s.h).astype('f4'))
        s.move(dt, ['fuel', 'heat', 'soot', 'u', 'v', 'w'])

def noise(g, rng, octaves):   # smooth numbers about 0, lumps of so many metres
    out = np.zeros(g.shape, 'f4'); K = np.sqrt(g.k2) / g.h
    for size, k in octaves: a = F.irfft2(F.idct((lambda c: c.real)(F.dct(F.rfft2(rng.normal(size=g.shape).astype('f4'), axes=(1, 2)).real, axis=0) * np.exp(-(K * size / 5) ** 2)), axis=0), s=(g.ny, g.nx), axes=(1, 2)); out += (a / a.std() * k).astype('f4')
    return out

def splash(out, n):   # water is not gas: it is thrown, tears into drops and falls. Seven hundred thousand of them, in clots that draw out into fingers, each held back by the air the more the smaller it is
    B = BOOKS['splash']; h = B['size'][0] / n; nz = int(round(B['size'][1] / h)); rng = np.random.default_rng(4); N, C = 900000, 210; os.makedirs(out, exist_ok=True)
    way = rng.uniform(0, 2 * np.pi, C); lean = np.abs(rng.normal(0, 0.2, C)); ring = np.arange(C) < C * 0.3; lean[ring] = rng.normal(0.95, 0.16, ring.sum()); pace = rng.uniform(8, 30, C) * (1 - 0.8 * np.minimum(lean, 0.7)); pace[ring] = rng.uniform(6, 12, ring.sum()); born = rng.uniform(0, 0.16, C); c = rng.integers(0, C, N)
    v = np.stack([np.cos(way) * np.sin(lean), np.sin(way) * np.sin(lean), np.cos(lean)], 1)[c] * pace[c, None]; v *= rng.uniform(0.35, 1.05, N)[:, None] ** 0.8; v += rng.normal(0, 1, (N, 3)) * rng.uniform(0.1, 0.75, C)[c, None]; x = np.stack([np.cos(way), np.sin(way), 0 * way], 1)[c] * (1.6 * rng.uniform(0, 1, C) ** 0.5 + ring * 1.4)[c, None] + rng.normal(0, 1, (N, 3)) * rng.uniform(0.08, 0.4, C)[c, None]; hold = rng.lognormal(-0.9, 0.7, N); live = np.ones(N, bool); T = [B['secs'] * ((i + 0.35) / B['frames']) ** B['early'] for i in range(B['frames'])]; t, i = 0.0, 0; fine = np.exp(-((hold - 0.2) ** 2))
    while i < len(T):
        dt = min(1 / 60, max(T[i] - t, 1e-3)); go = live & (t >= born[c]); drag = np.exp(-hold[go] * dt)[:, None]; v[go] *= drag; v[go, 2] -= 9.8 * dt / (1 + 0.5 * hold[go]); x[go] += v[go] * dt; live &= ~(go & (x[:, 2] < 0) & (v[:, 2] < 0)); t += dt
        if t >= T[i] - 1e-4:
            p = x[go & live]; q = p / h + [n / 2, n / 2, 0]; ok = np.all((q >= 0) & (q < [n - 1, n - 1, nz - 1]), 1); q = q[ok]; b = np.floor(q).astype(int); f = q - b; d = np.zeros(nz * n * n, 'f4')
            for k in range(8): o = np.array([k & 1, k >> 1 & 1, k >> 2]); w = np.prod(np.where(o, f, 1 - f), 1); d += np.bincount((b[:, 2] + o[2]) * n * n + (b[:, 1] + o[1]) * n + b[:, 0] + o[0], w, len(d)).astype('f4')
            d = gaussian_filter(d.reshape(nz, n, n), 0.45 + 0.2 * t) * (128 / n) ** -3 * 0.16; np.savez_compressed(f'{out}/splash_{i:02d}.npz', soot=np.minimum(d, 3).astype('f2'), heat=np.zeros(d.shape, 'f2'), h=h); i += 1
    print('splash', i, 'frames')

def run(name, out, n):
    if name == 'splash': return splash(out, n)
    B = BOOKS[name]; near = name in ('burst', 'blast'); H = B['size'][1]; mid = H * 0.42 if name == 'burst' else 0; g = Gas(n, [a / 2 for a in B['size']] if near else B['size']); g.low = mid - g.h * g.nz / 2 if mid else 0.0; g.Z += g.low; rng = np.random.default_rng({'burst': 5, 'blast': 8, 'billow': 3, 'flame': 2}[name]); R = lambda x, y, z: np.sqrt((g.X - x) ** 2 + (g.Y - y) ** 2 + (g.Z - z) ** 2); os.makedirs(out, exist_ok=True)
    P = dict(rate=3.0, hot=2.2, soot=0.9, cool=0.35, chill=0.25, fade=0.0, lift=9.0, fall=0.6, drag=0.1, curl=5.0, swell=1.75); feed = None
    if name in ('burst', 'blast'):   # a ball of fuel, torn into lumps, with jets of it thrown outward: they become the fingers
        z0 = mid or 2.2; ball = 3.3 - R(0, 0, z0) + 0.9 * noise(g, rng, [(3, 1), (1.4, 0.5)]); g.fuel = np.clip(ball, 0, 1); g.heat = 1.2 * g.fuel; way = rng.normal(size=(26, 3)); way /= np.linalg.norm(way, axis=1)[:, None]
        if name == 'blast': way[:, 2] = np.abs(way[:, 2]) * 1.1 + 0.05
        for d in way: q, r = rng.uniform(1.5, 5.2), rng.uniform(0.5, 1.3); b = np.clip((r - R(*(d * q + [0, 0, z0]))) * 2, 0, 1); g.fuel = np.maximum(g.fuel, b); g.heat = np.maximum(g.heat, b); sp = rng.uniform(14, 38); g.u += b * d[0] * sp; g.v += b * d[1] * sp; g.w += b * d[2] * sp
        r = R(0, 0, z0) + 0.5; sp = 26 * np.clip(ball + 1, 0, 1); g.u += sp * g.X / r; g.v += sp * g.Y / r; g.w += sp * (g.Z - z0) / r; g.fuel *= 3.3; P.update(rate=3.6, drag=0.35, curl=6.0, swell=1.0, cool=0.14, chill=0.1, skin=32.0, hide=4.8, deep=0.9)
        g.fuel *= np.clip(1 + 0.45 * noise(g, rng, [(1.5, 1), (0.7, 0.8)]), 0.1, 2.2)   # rich and poor in lumps: where little burns it is dark from the start
        stir = None
        def feed(t, dt):   # small eddies, always new ones: the grid is too coarse to make them itself
            nonlocal stir
            if stir is None: stir = [[noise(g, rng, [(2.2, 1), (1.1, 0.8), (0.6, 0.6)]) for _ in range(2)] for _ in range(3)]
            k = np.minimum(1, g.soot + g.heat) * dt * (210 * np.exp(-t * 4) + 60 * np.exp(-t * 0.9))
            for i, (n, (a, b)) in enumerate(zip('uvw', stir)): getattr(g, n)[:] += k * (a * np.sin(7.1 * t + i) + b * np.cos(5.3 * t + 2 * i))
        k = np.clip(ball + 1.5, 0, 1) * 9; g.u, g.v, g.w = (a + k * noise(g, rng, [(3, 0.7), (1.5, 0.7), (0.8, 0.5)]) for a in (g.u, g.v, g.w))   # torn from the start: without it the swelling gas blows smooth bubbles
        if name == 'blast': P.update(lift=12.0, curl=8.0)
    if name == 'billow':   # smoke as it leaves a fire: a slow ball of the same stuff that rolls over itself, swells and thins out
        ball = 3.0 - R(0, 0, H * 0.3) + 1.2 * noise(g, rng, [(3, 1), (1.4, 0.6)]); g.fuel = 1.5 * np.clip(ball, 0, 1); g.heat = 0.9 * np.clip(ball, 0, 1); a, b, c = (noise(g, rng, [(4, 1), (2, 0.6)]) for _ in range(3)); k = np.clip(ball + 1, 0, 1); g.u, g.v, g.w = a * k * 4, b * k * 4, (3 + c * 4) * k; P.update(rate=2.6, lift=5.5, cool=0.5, chill=0.35, curl=4.5, fade=0.1, drag=0.3)
    if name == 'flame':
        bed = np.clip(1.0 - g.Z, 0, 1) * np.clip((1.9 - np.sqrt(g.X ** 2 + g.Y ** 2) + 0.8 * noise(g, rng, [(1.2, 1)])) * 1.5, 0, 1); P.update(rate=3.2, hot=3.6, core=0.9, soot=0.16, cool=0.42, chill=0.5, lift=9.0, curl=6.0, swell=1.0, fade=0.35, drag=0.2)
        gust = [noise(g, rng, [(2.6, 1), (1.1, 0.5)]) * np.clip((7 - g.Z) / 4, 0, 1) for _ in range(4)]
        open_ = np.clip((H - g.Z) / 3.4, 0, 1) * np.clip((4.4 - np.maximum(np.abs(g.X), np.abs(g.Y))) / 0.8, 0, 1)   # what comes near the lid or a side is gone: a fire outdoors has neither
        def feed(t, dt):
            for a in (g.soot, g.heat, g.fuel): a *= 1 - (1 - open_) * min(1, dt * 14)
            puff_ = 0.55 + 0.45 * np.sin(4.6 * t + g.X * 0.9 + 0.6 * np.sin(1.9 * t)) * np.sin(3.1 * t + g.Y * 1.3); g.fuel += bed * np.clip(puff_, 0, 1) * dt * 16 * (1 - g.fuel); g.heat = np.maximum(g.heat, bed * 0.4)
            g.u += dt * 13 * (gust[0] * np.sin(5.3 * t) + gust[1] * np.cos(3.7 * t)); g.v += dt * 13 * (gust[2] * np.sin(4.1 * t) + gust[3] * np.cos(5.9 * t))
    lead = B.get('lead', 0); T = lead + np.array([B['secs'] * ((i + 0.35) / B['frames']) ** B['early'] for i in range(B['frames'])]); t = 0.0; i = 0; dt0 = B['dt']; m = n // 7; began = time.time()
    while i < len(T):
        fast = max(np.abs(g.u).max(), np.abs(g.v).max(), np.abs(g.w).max(), 1e-3); dt = min(dt0, 3.5 * g.h / fast, max(T[i] - t, 1e-3))
        if feed: feed(t, dt)
        g.step(dt, P, t); t += dt
        if near and max(a.max() for a in (g.soot[-m:], g.soot[:, :m], g.soot[:, -m:], g.soot[:, :, :m], g.soot[:, :, -m:]) + ((g.soot[:m],) if mid else ())) > 0.02: g = g.grown(mid); near = False; stir = None; print(f'box grown at {t:.2f} s')
        if t >= T[i] - 1e-4:
            np.savez_compressed(f'{out}/{name}_{i:02d}.npz', soot=g.soot.astype('f2'), heat=g.heat.astype('f2'), h=g.h, low=g.low); i += 1
            if i % 10 == 1 or i == len(T): print(name, i, f't={t - lead:.2f}', f'fastest {fast:.0f} m/s', f'soot {g.soot.max():.2f} heat {g.heat.max():.2f}', f'{time.time() - began:.0f} s', flush=True)
if __name__ == '__main__': run(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 144)
