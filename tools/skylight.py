#!/usr/bin/env python3
"""The sky's light among the buildings of the town and the airbase, as a box of cells (skylight.js has its measures).

  node tools/skylight.mjs <heights.f32>                                 the ground
  python3 tools/skylight.py <buildings.json> <heights.f32> assets/skylight.webp

buildings.json: every welded building as triangles in world metres: what `copy(...)` of tools/skylight_dump.js gives in the console of the game under ?test=1 (42 MB).
From the middle of every cell rays go out to all sides. One that gets away brings the sky's light, one that meets ground or a wall what that place sends back. How light that place is comes from the
round before: the first knows the sky alone, two more carry the light on through doors and round corners. What is kept is the share of an open field's light, for a surface facing any way: a + b.n .
Needs numpy, cv2 and embreex. About ten minutes on four cores."""
import sys, re, os, json, base64, numpy as np, cv2, multiprocessing as mp
from embreex import rtcore_scene as rts
from embreex.mesh_construction import TriangleMesh
js = open(os.path.join(os.path.dirname(__file__), '..', 'skylight.js')).read(); num = lambda k: float(re.search(r'\b%s = ([\d.]+)' % k, js)[1])
CELL, N, LOW, RISE, G0, SPAN = num('CELL'), int(num('LAYERS')), num('LOW'), num('RISE'), num('GROUND'), num('SPAN'); BOXES = eval(re.search(r'BOXES = (\[\[.*?\]\])', js)[1]); M, RAYS, WALL, SOIL = 60, int(os.environ.get('RAYS', 256)), 0.42, 0.45
V, I, n = [], [], 0
for *_, p, i in json.load(open(sys.argv[1])): p, i = (np.frombuffer(base64.b64decode(b), k).reshape(-1, 3) for b, k in ((p, np.float32), (i, np.uint32))); V.append(p); I.append(i.astype(np.int64) + n); n += len(p)
V, I = np.concatenate(V), np.concatenate(I); high = np.fromfile(sys.argv[2], np.float32)
k = np.arange(RAYS) + 0.5; y = 1 - 2 * k / RAYS; a = k * np.pi * (3 - 5 ** 0.5); D = np.stack([np.cos(a) * (1 - y * y) ** 0.5, y, np.sin(a) * (1 - y * y) ** 0.5], 1).astype(np.float32)   # evenly to all sides
S = np.concatenate([D[::5], np.eye(3), -np.eye(3)]); C = np.maximum(S @ D.T, 0); OPEN = np.where(D[:, 1] > 0, 1.0, SOIL); E0 = C @ OPEN; FIT = np.linalg.pinv(np.concatenate([np.ones((len(S), 1)), S], 1))
def scene(box, H):
    x, z, w, d = box[:4]; s = rts.EmbreeScene(); lo, hi = np.array([x - M * CELL, z - M * CELL]), np.array([x + (w + M) * CELL, z + (d + M) * CELL])
    c = V[I].mean(1)[:, [0, 2]]; J = I[((c > lo) & (c < hi)).all(1)]; TriangleMesh(s, V[J])
    gz, gx = np.mgrid[0:H.shape[0], 0:H.shape[1]]; P = np.stack([lo[0] + (gx + 0.5) * CELL, H, lo[1] + (gz + 0.5) * CELL], -1).astype(np.float32); q = np.stack([P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, :-1], P[1:, 1:], P[:-1, 1:]], 2).reshape(-1, 3, 3); TriangleMesh(s, q); return s, len(J)
def lit(F, box, H, P, way):   # how light a surface at P is that faces `way`, out of the cells of the round before
    x, z, w, d = box[:4]; Q = P + way * [1.5, 0.3, 1.5]; i, j = ((Q[:, 0] - x) // CELL).astype(int), ((Q[:, 2] - z) // CELL).astype(int); far = (i < 0) | (j < 0) | (i >= w) | (j >= d); i, j = i.clip(0, w - 1), j.clip(0, d - 1)
    k = np.sqrt(np.maximum(Q[:, 1] - H[M:-M, M:-M][j, i] - LOW, 0) / RISE).round().astype(int); f = F[k.clip(0, N - 1), j, i]; return np.where(far | (k >= N), 1, np.clip(f[:, 0] + (f[:, 1:] * way).sum(1), 0, 1)) * ((1 + SOIL) / 2 + (1 - SOIL) / 2 * way[:, 1])   # what an open field's light is for a surface that leans like this
def layer(n):
    F = NOW[3]; s, H, box = NOW[:3]; x, z, w, d = box[:4]; h = H[M:-M, M:-M]; gz, gx = np.mgrid[0:d, 0:w]; O = np.stack([x + (gx + 0.5) * CELL, h + LOW + RISE * n * n, z + (gz + 0.5) * CELL], -1).reshape(-1, 3).astype(np.float32); L = np.zeros((len(O), RAYS), np.float32)
    for i in range(RAYS):
        r = s.run(O, np.broadcast_to(D[i], O.shape).copy(), query='INTERSECT', output=True); miss = r['primID'] < 0; L[:, i] = np.where(miss, OPEN[i], 0)
        if F is not None: k = np.nonzero(~miss)[0]; g = r['Ng'][k]; g = g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]; g *= np.where(g @ D[i] > 0, -1, 1)[:, None]; L[k, i] = lit(F, box, H, O[k] + D[i] * r['tfar'][k, None], g) * np.where(r['geomID'][k] == 1, SOIL, WALL)
    sky = L[:, D[:, 1] > 0].mean(1); return (np.clip(L @ C.T / E0, 0, 1) @ FIT.T).reshape(d, w, 4).astype(np.float32), sky.reshape(d, w)
def filled(F, ok):
    F, ok = F.copy(), ok.copy(); up = ~ok[:-1] & ok[1:]; F[:-1][up] = F[1:][up]; ok[:-1] |= ok[1:].copy()   # the topmost cell inside a house is asked for its roof: it takes the light over it
    for _ in range(6):   # a cell inside a wall takes its light from those beside it, or the wall itself would be dark
        k_ = ok.astype(np.float32); acc, wt = np.zeros_like(F), np.zeros_like(k_)
        for ax, sh in ((2, 1), (2, -1), (1, 1), (1, -1)): kk = np.roll(k_, sh, ax); acc += np.roll(F, sh, ax) * kk[..., None]; wt += kk
        new = ~ok & (wt > 0); F[new] = acc[new] / wt[new][:, None]; ok |= new
    F[~ok] = [0.1, 0, 0, 0]; return F
out = []; at = 0
for box in BOXES:
    w, d = box[2:4]; n = (w + 2 * M) * (d + 2 * M); H = high[at:at + n].reshape(d + 2 * M, w + 2 * M); at += n; s, nb = scene(box, H); F = ok = None; print(box, nb, 'triangles', flush=True)
    for turn in range(3):
        NOW = s, H, box, F
        with mp.get_context('fork').Pool(int(os.environ.get('CORES', 4))) as p: R = p.map(layer, range(N), 1)
        if ok is None: ok = np.stack([r[1] for r in R]) > box[4]; print('buried', round(1 - ok.mean(), 3))
        F = filled(np.stack([r[0] for r in R]), ok); print(turn, F[..., 0].mean(), flush=True)
    g = np.zeros((1, d, w, 4), np.float32); g[..., 0] = (H[M:-M, M:-M] - G0) / SPAN; assert g.min() >= 0 and g.max() <= 1, g.max()
    out.append((np.concatenate([F * [0.75, 0.5, 0.5, 0.5] + [0, 0.5, 0.5, 0.5], g]).clip(0, 1) * 255 + 0.5).astype(np.uint8))
A = np.concatenate(out, 2); L, d, w, _ = A.shape   # as a picture: the layers one under another, a (and the ground's height) on the left, b beside it
cv2.imwrite(sys.argv[3], np.concatenate([np.repeat(A[..., :1], 3, -1), A[..., :0:-1]], 2).reshape(L * d, 2 * w, 3), [cv2.IMWRITE_WEBP_QUALITY, 88]); print(A.shape, os.path.getsize(sys.argv[3]))
