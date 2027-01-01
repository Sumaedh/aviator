# The crags of Halcyon: big blocks with level tops standing close together, as they stand round the stairs in the picture the place is modelled on. No scan has that shape, so they are worked out here:
# each block is what several planes leave of space, its edges worn round, its faces broken by the relief of photographed cliffs (Poly Haven, CC0); then meshed, unwrapped and baked like a scan, for shorelod.mjs and shore.mjs.
# python tools/crag.py <folder of the photographs> <folder of the scans>        writes <folder>/crag_a and crag_b (shapes.json in two weights, textures/<name>_diff_2k.jpg, _nor_gl_2k.jpg, _arm_2k.jpg)
import sys, os, json, math, numpy as np, cv2, xatlas, trimesh
from numba import njit, prange
from skimage.measure import marching_cubes
TEX, OUT = sys.argv[1:3]; STEP, SIZE = .1, 2048
KIND = {  # blocks: x, y (the middle of each), how wide, how high its top is; seed
    'crag_a': ([(-5.6, 2.2, 6.0, 8.4), (4.8, 3.4, 5.6, 10.2), (-.4, -5.6, 4.8, 6.4), (8.4, -4.4, 4.0, 4.6), (-8.8, -5.4, 3.4, 4.0)], 11),
    'crag_b': ([(-.6, .8, 6.2, 8.8), (5.8, -3.8, 3.0, 5.2), (-4.4, -5.4, 2.7, 3.6)], 29) }
pic = lambda n, k: (cv2.imread(f'{TEX}/{n}_{k}.jpg')[..., ::-1] if k == 'diff' else cv2.imread(f'{TEX}/{n}_{k}.jpg', 0)).astype(np.float32) / 255
big, small = pic('marble_cliff_03', 'disp'), pic('marble_cliff_05', 'disp'); big -= big.mean(); small -= cv2.GaussianBlur(small, (0, 0), 90)
tone, grit = pic('marble_cliff_05', 'diff') ** 2.2, pic('rock_01', 'diff') ** 2.2

@njit(fastmath=True)
def tap(t, u, v):
    h, w = t.shape; u = (u % 1.) * w; v = (v % 1.) * h; i, j = int(u), int(v); f, g = u - i, v - j; i %= w; j %= h; k, l = (i + 1) % w, (j + 1) % h
    return (t[j, i] * (1 - f) + t[j, k] * f) * (1 - g) + (t[l, i] * (1 - f) + t[l, k] * f) * g
@njit(fastmath=True)
def over(t, x, y, z, a, b, c, m, o):                                                                   # one picture laid on from three sides, m metres a tile
    a, b, c = abs(a) ** 4, abs(b) ** 4, abs(c) ** 4; s = a + b + c + 1e-9
    return (a * tap(t, y / m + o, -z / m + o * 1.7) + b * tap(t, x / m + o * 2.3, -z / m + o) + c * tap(t, x / m + o, y / m + o * 3.1)) / s
@njit(fastmath=True)
def wave(x, y, z): return math.sin(x * .83 + 1.3 * math.sin(y * .61 + z * .37)) * math.sin(y * .77 + 1.1 * math.sin(z * .53 + x * .41) + 2.) + .5 * math.sin(x * 1.9 + y * 1.3 + 1.7 * math.sin(z * 1.1)) * math.sin(z * 1.4 - y * 1.7)
@njit(fastmath=True)
def smax(a, b, k): h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25
@njit(fastmath=True)
def dist(x, y, z, B, PL, NP):                                                                       # how far outside the stone a place is
    w = wave(x, y, z); px, py, pz = x + .32 * w, y + .32 * wave(y + 9., x, z), z + .12 * w; d = 1e3
    for i in range(len(B)):
        e = -1e3
        for j in range(len(B)):
            if i != j:
                nx, ny = B[j, 0] - B[i, 0], B[j, 1] - B[i, 1]; l = math.hypot(nx, ny); e = smax(e, ((px - B[i, 0]) * nx + (py - B[i, 1]) * ny) / l - l * B[i, 2] / (B[i, 2] + B[j, 2]) + .10 + .035 * max(pz, 0.), .55)
        for k in range(NP[i]): e = smax(e, PL[i, k, 0] * (px - B[i, 0]) + PL[i, k, 1] * (py - B[i, 1]) + PL[i, k, 2] * pz - PL[i, k, 3], .75)
        h = max(.12 - abs(d - e), 0.) / .12; d = min(d, e) - h * h * .03
    return d
@njit(parallel=True, fastmath=True)
def fill(X, Y, Z, B, PL, NP):
    F = np.empty((len(X), len(Y), len(Z)), np.float32)
    for i in prange(len(X)):
        for j in range(len(Y)):
            for k in range(len(Z)): F[i, j, k] = dist(X[i], Y[j], Z[k], B, PL, NP)
    return F
@njit(parallel=True, fastmath=True)
def relief(F, X, Y, Z, t, deep, m):                                                                    # the photographed cliff pressed into the faces
    G = F.copy()
    for i in prange(1, len(X) - 1):
        for j in range(1, len(Y) - 1):
            for k in range(1, len(Z) - 1):
                if abs(F[i, j, k]) < 1.2: a, b, c = F[i + 1, j, k] - F[i - 1, j, k], F[i, j + 1, k] - F[i, j - 1, k], F[i, j, k + 1] - F[i, j, k - 1]; l = math.sqrt(a * a + b * b + c * c) + 1e-9; G[i, j, k] -= deep * (1. - .7 * abs(c / l)) * over(t, X[i], Y[j], Z[k], a / l, b / l, c / l * .8, m, .13)
    return G
@njit(fastmath=True)
def grid(F, o, p):
    q = (p - o) / STEP; i, j, k = int(q[0]), int(q[1]), int(q[2]); i, j, k = min(max(i, 0), F.shape[0] - 2), min(max(j, 0), F.shape[1] - 2), min(max(k, 0), F.shape[2] - 2); f, g, h = q[0] - i, q[1] - j, q[2] - k
    a = (F[i, j, k] * (1 - f) + F[i + 1, j, k] * f) * (1 - g) + (F[i, j + 1, k] * (1 - f) + F[i + 1, j + 1, k] * f) * g; b = (F[i, j, k + 1] * (1 - f) + F[i + 1, j, k + 1] * f) * (1 - g) + (F[i, j + 1, k + 1] * (1 - f) + F[i + 1, j + 1, k + 1] * f) * g
    return a * (1 - h) + b * h
@njit(fastmath=True)
def slope(F, o, p, e):
    n = np.empty(3)
    for a in range(3): q = p.copy(); q[a] += e; r = p.copy(); r[a] -= e; n[a] = grid(F, o, q) - grid(F, o, r)
    return n / (math.sqrt((n * n).sum()) + 1e-9)
@njit(parallel=True, fastmath=True)
def drape(F, o, V, N):
    for i in prange(len(V)):
        n = N[i] / math.sqrt((N[i] * N[i]).sum()); p = V[i].copy()
        for _ in range(6): p = p - n * max(min(grid(F, o, p), .25), -.25)
        if ((p - V[i]) ** 2).sum() < .6: V[i] = p
        N[i] = slope(F, o, V[i], .22)
    return V, N
@njit(parallel=True, fastmath=True)
def bake(F, o, V, N, U, T, small, tone, grit, size):
    nor, col, ao = np.zeros((size, size, 3), np.float32), np.zeros((size, size, 3), np.float32), np.zeros((size, size), np.float32)
    for t in prange(len(T)):
        A, B, C = U[T[t, 0]] * size, U[T[t, 1]] * size, U[T[t, 2]] * size; D = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])
        if abs(D) < 1e-9: continue
        P0, P1, P2 = V[T[t, 0]], V[T[t, 1]], V[T[t, 2]]; e1, e2 = P1 - P0, P2 - P0; r = 1 / D
        for y in range(max(int(min(A[1], B[1], C[1])) - 1, 0), min(int(max(A[1], B[1], C[1])) + 2, size)):
            for x in range(max(int(min(A[0], B[0], C[0])) - 1, 0), min(int(max(A[0], B[0], C[0])) + 2, size)):
                qx, qy = x + .5 - A[0], y + .5 - A[1]; b = (qx * (C[1] - A[1]) - (C[0] - A[0]) * qy) * r; c = ((B[0] - A[0]) * qy - qx * (B[1] - A[1])) * r
                if b < -.02 or c < -.02 or b + c > 1.02: continue
                p = P0 + b * e1 + c * e2; n = N[T[t, 0]] * (1 - b - c) + N[T[t, 1]] * b + N[T[t, 2]] * c; n = n / (math.sqrt((n * n).sum()) + 1e-9)
                for _ in range(3): p = p - n * grid(F, o, p)
                g = slope(F, o, p, .07); w = slope(F, o, p, .35)
                # finer relief than the grid holds, from the photograph: its slope along the surface
                h0 = over(small, p[0], p[1], p[2], w[0], w[1], w[2], 4.2, .31) + .35 * over(small, p[0], p[1], p[2], w[0], w[1], w[2], 1.3, .77); s = np.empty(3)
                for a in range(3): q = p.copy(); q[a] += .008; s[a] = (over(small, q[0], q[1], q[2], w[0], w[1], w[2], 4.2, .31) + .35 * over(small, q[0], q[1], q[2], w[0], w[1], w[2], 1.3, .77) - h0) / .008
                g = g - .11 * (s - g * (s * g).sum()); g = g / math.sqrt((g * g).sum())
                tu = ((C[1] - A[1]) * e1 - (B[1] - A[1]) * e2) * r; tv = ((B[0] - A[0]) * e2 - (C[0] - A[0]) * e1) * r; tu = tu - n * (tu * n).sum(); tv = tv - n * (tv * n).sum(); tu = tu / (math.sqrt((tu * tu).sum()) + 1e-12); tv = tv / (math.sqrt((tv * tv).sum()) + 1e-12)
                nor[y, x, 0] = (g * tu).sum(); nor[y, x, 1] = -(g * tv).sum(); nor[y, x, 2] = max((g * n).sum(), .05)
                k = 0.
                for st in (.12, .3, .7, 1.5, 3.): k += max(st - grid(F, o, p + w * st), 0.) / st
                k = math.exp(-.62 * k) * (1. + .5 * min(max(h0 * 6., -1.), 0.)); ao[y, x] = k
                worn = min(max(grid(F, o, p + w * .25) - .22, -.1) * 9., .6)                            # an edge lies further from the stone a step out than a face does: lighter there
                run = tap(small, math.atan2(w[1], w[0]) * .5 + (p[0] * w[1] - p[1] * w[0]) / 2.6, p[2] / 46. + .2) * 3.; stain = min(max(run + .35, 0.), 1.) * (1. - abs(w[2]))    # what the rain has washed down the faces
                for q in range(3): col[y, x, q] = (.35 * .22 + .65 * over(tone[:, :, q], p[0], p[1], p[2], w[0], w[1], w[2], 4.2, .31)) * (.55 + .45 * over(grit[:, :, q], p[0], p[1], p[2], w[0], w[1], w[2], 1.1, .5) / .2) * (1. + .5 * max(worn, 0.)) * (.72 + .28 * k) * (1. - .30 * stain)
    return nor, col, ao
def spread(a, full):                                                                                   # colour runs on past the edge of each piece
    for _ in range(24): w = cv2.blur(full.astype(np.float32), (3, 3)); b = cv2.blur(a * (full[..., None] if a.ndim > 2 else full), (3, 3)) / np.maximum(w[..., None] if a.ndim > 2 else w, 1e-6); new = (w > 0) & ~full; a = np.where(new[..., None] if a.ndim > 2 else new, b, a); full = full | new
    return a
for name, (blocks, seed) in KIND.items():
    rng = np.random.default_rng(seed); B = np.array(blocks, float); PL = np.zeros((len(B), 24, 4)); NP = np.zeros(len(B), int)
    for i, (x, y, r, top) in enumerate(blocks):
        L = []; t0 = rng.uniform(0, 7); n = 6
        for k in range(n): a = t0 + (k + rng.uniform(-.28, .28)) * math.tau / n; up = rng.uniform(.02, .24); v = np.array([math.cos(a), math.sin(a), up]); L.append((*v, r * rng.uniform(.84, 1.06) + up * top * .55))
        a, tilt = rng.uniform(0, 7), rng.uniform(.03, .13); L.append((math.cos(a) * tilt, math.sin(a) * tilt, 1, top))
        for k in range(5): a = rng.uniform(0, 7); up = rng.uniform(.5, 1.3); q = r * rng.uniform(.74, .95); L.append((math.cos(a), math.sin(a), up, q + up * top * rng.uniform(.84, .95)))
        for k, l in enumerate(L): l = np.array(l); PL[i, k] = l / np.linalg.norm(l[:3])
        NP[i] = len(L)
    R = max(max(abs(b[0]) + b[2] * 1.25, abs(b[1]) + b[2] * 1.25) for b in blocks) + 1; H = max(b[3] for b in blocks) + 1.2; X = Y = np.arange(-R, R, STEP); Z = np.arange(-3.4, H, STEP); o = np.array([X[0], Y[0], Z[0]])
    F = relief(fill(X, Y, Z, B, PL, NP), X, Y, Z, big, .95, 9.); v, f, _, _ = marching_cubes(F, 0., spacing=(STEP,) * 3); v += o; m = trimesh.Trimesh(v, f, process=True); m = max(m.split(only_watertight=False), key=lambda q: len(q.faces))
    if m.volume < 0: m.invert()
    full = len(m.faces); m = m.simplify_quadric_decimation(face_count=1750); m.update_faces(~(m.triangles[:, :, 2].max(1) < -2.7)); m.remove_unreferenced_vertices()                     # the underside is never seen
    # The light shape is unwrapped, and the full one is the light one with every triangle cut in nine and drawn onto the stone: so both read the same picture at the same places.
    c = xatlas.ChartOptions(); c.max_cost = 12.; c.normal_deviation_weight = .9; c.max_iterations = 6; p = xatlas.PackOptions(); p.resolution = SIZE; p.padding = 8; p.bilinear = True; A = xatlas.Atlas(); N = np.asarray(m.vertex_normals); A.add_mesh(np.asarray(m.vertices), m.faces.astype(np.uint32), N); A.generate(c, p); q, T, U = A[0]
    V, N, U, T = np.asarray(m.vertices)[q].astype(float), N[q].astype(float), np.asarray(U, float), T.astype(np.int64)
    if ((np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]) * N[T[:, 0]]).sum(1) < 0).mean() > .5: T = T[:, ::-1]
    light = (V, N, U, T); at = {}; L = [[], [], []]; Q = []
    for t in T:
        def corner(i, j, k):                                                                           # a point shared with the next triangle is made once
            key = tuple(sorted((int(t[a]), w) for a, w in enumerate((i, j, k)) if w))
            if key not in at: at[key] = len(L[0]); w = np.array((i, j, k)) / 3; [L[a].append(w @ light[a][t]) for a in range(3)]
            return at[key]
        for i in range(3):
            for j in range(3 - i): Q.append((corner(3 - i - j, i, j), corner(2 - i - j, i + 1, j), corner(2 - i - j, i, j + 1))); i + j < 2 and Q.append((corner(2 - i - j, i + 1, j), corner(1 - i - j, i + 1, j + 1), corner(2 - i - j, i, j + 1)))
    V, N, U, T = (*map(np.array, L), np.array(Q, np.int64)); V, N = drape(F, o, V, N)
    nor, col, ao = bake(F, o, V, N, U, T, small, tone, grit, SIZE); have = ao > 0; nor, col, ao = spread(nor, have), spread(col, have), spread(ao, have); nor /= np.maximum(np.linalg.norm(nor, axis=2, keepdims=True), 1e-6); nor[ao <= 0] = (0, 0, 1)
    d = f'{OUT}/{name}'; os.makedirs(d + '/textures', exist_ok=True); w = lambda k, a: cv2.imwrite(f'{d}/textures/{name}_{k}_2k.jpg', (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 95])
    w('diff', np.clip(col, 0, 1) ** (1 / 2.2)); w('nor_gl', nor * .5 + .5); w('arm', np.stack([ao, ao * 0 + .9, ao * 0], 2))
    up = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1).round(4).ravel().tolist(); json.dump({k: {'p': up(s[0]), 'n': up(s[1]), 'u': s[2].round(5).ravel().tolist(), 'q': s[3].ravel().tolist()} for k, s in (('hi', (V, N, U, T)), ('lo', light))}, open(f'{d}/shapes.json', 'w'))
    print(name, 'triangles', full, len(T), len(light[3]), 'pieces', A.chart_count, 'size', np.ptp(V, axis=0).round(2), 'top', V[:, 2].max().round(2), 'filled', round(float(have.mean()), 2))
