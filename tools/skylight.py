#!/usr/bin/env python3
"""The sky's light among the buildings of the town and the airbase, as a box of cells (skylight.js has its measures).

  node tools/skylight.mjs <heights.f32>                                 the ground
  python3 tools/skylight.py <buildings.npz> <heights.f32> assets/skylight.webp

buildings.npz: V, I: every welded building as triangles in world metres; `tools/skylight_dump.js` run in the console of the game under ?test=1 gives them.
From the middle of every cell rays go out to all sides. One that gets away brings the sky's light, one that meets the ground what the ground sends back, one that meets a wall nothing:
what walls send back is added at the end, as if each were as bright as the place itself. What is kept is the share of an open field's light, for a surface facing any way: a + b.n .
Needs numpy, cv2 and embreex. About three minutes on four cores."""
import sys, re, os, numpy as np, cv2, multiprocessing as mp
from embreex import rtcore_scene as rts
from embreex.mesh_construction import TriangleMesh
js = open(os.path.join(os.path.dirname(__file__), '..', 'skylight.js')).read(); num = lambda k: float(re.search(r'\b%s = ([\d.]+)' % k, js)[1])
CELL, N, LOW, RISE, G0, SPAN = num('CELL'), int(num('LAYERS')), num('LOW'), num('RISE'), num('GROUND'), num('SPAN'); BOXES = eval(re.search(r'BOXES = (\[\[.*?\]\])', js)[1]); M, RAYS, WALL, SOIL = 60, int(os.environ.get('RAYS', 256)), 0.42, 0.45
geo = np.load(sys.argv[1]); V, I = geo['V'].astype(np.float32), geo['I'].astype(np.int64); high = np.fromfile(sys.argv[2], np.float32)
k = np.arange(RAYS) + 0.5; y = 1 - 2 * k / RAYS; a = k * np.pi * (3 - 5 ** 0.5); D = np.stack([np.cos(a) * (1 - y * y) ** 0.5, y, np.sin(a) * (1 - y * y) ** 0.5], 1).astype(np.float32)   # evenly to all sides
S = np.concatenate([D[::5], np.eye(3), -np.eye(3)]); C = np.maximum(S @ D.T, 0); OPEN = np.where(D[:, 1] > 0, 1.0, SOIL); E0 = C @ OPEN; FIT = np.linalg.pinv(np.concatenate([np.ones((len(S), 1)), S], 1))
def scene(box, H):
    x, z, w, d = box[:4]; s = rts.EmbreeScene(); lo, hi = np.array([x - M * CELL, z - M * CELL]), np.array([x + (w + M) * CELL, z + (d + M) * CELL])
    c = V[I].mean(1)[:, [0, 2]]; J = I[((c > lo) & (c < hi)).all(1)]; TriangleMesh(s, V[J])
    gz, gx = np.mgrid[0:H.shape[0], 0:H.shape[1]]; P = np.stack([lo[0] + (gx + 0.5) * CELL, H, lo[1] + (gz + 0.5) * CELL], -1).astype(np.float32); q = np.stack([P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, :-1], P[1:, 1:], P[:-1, 1:]], 2).reshape(-1, 3, 3); TriangleMesh(s, q); return s, len(J)
def layer(n):
    s, H, (x, z, w, d, _) = NOW; h = H[M:-M, M:-M]; gz, gx = np.mgrid[0:d, 0:w]; O = np.stack([x + (gx + 0.5) * CELL, h + LOW + RISE * n * n, z + (gz + 0.5) * CELL], -1).reshape(-1, 3).astype(np.float32); L = np.zeros((len(O), RAYS), np.float32); ground = np.zeros((len(O), RAYS), bool)
    for i in range(RAYS):
        r = s.run(O, np.broadcast_to(D[i], O.shape).copy(), query='INTERSECT', output=True); miss = r['primID'] < 0; ground[:, i] = ~miss & (r['geomID'] == 1); L[:, i] = np.where(miss, OPEN[i], 0)
    up = (L * np.maximum(D[:, 1], 0)).sum(1) / np.maximum(D[:, 1], 0).sum(); L += ground * SOIL * up[:, None]   # the ground is as light as it is here
    sky = L[:, D[:, 1] > 0].mean(1); v = np.clip(L @ C.T / E0, 0, 1); f = v / (1 - WALL * (1 - v)); return (f @ FIT.T).reshape(d, w, 4).astype(np.float32), sky.reshape(d, w)
out = []; at = 0
for box in BOXES:
    w, d = box[2:4]; n = (w + 2 * M) * (d + 2 * M); H = high[at:at + n].reshape(d + 2 * M, w + 2 * M); at += n; s, nb = scene(box, H); NOW = s, H, box; print(box, nb, 'triangles', flush=True)
    with mp.get_context('fork').Pool(int(os.environ.get('CORES', 4))) as p: R = p.map(layer, range(N), 1)
    F, sky = np.stack([r[0] for r in R]), np.stack([r[1] for r in R]); ok = sky > box[4]; print('buried', round(1 - ok.mean(), 3))
    F[:-1][~ok[:-1] & ok[1:]] = F[1:][~ok[:-1] & ok[1:]]; ok[:-1] |= ok[1:].copy()   # the topmost cell inside a house is asked for its roof: it takes the light over it
    for _ in range(6):   # a cell inside a wall takes its light from those beside it, or the wall itself would be dark
        k_ = ok.astype(np.float32); acc, wt = np.zeros_like(F), np.zeros_like(k_)
        for ax, sh in ((2, 1), (2, -1), (1, 1), (1, -1)): kk = np.roll(k_, sh, ax); acc += np.roll(F, sh, ax) * kk[..., None]; wt += kk
        new = ~ok & (wt > 0); F[new] = acc[new] / wt[new][:, None]; ok |= new
    F[~ok] = [0.1, 0, 0, 0]; g = np.zeros((1, d, w, 4), np.float32); g[..., 0] = (H[M:-M, M:-M] - G0) / SPAN; assert g.min() >= 0 and g.max() <= 1, g.max()
    out.append((np.concatenate([F * [0.75, 0.5, 0.5, 0.5] + [0, 0.5, 0.5, 0.5], g]).clip(0, 1) * 255 + 0.5).astype(np.uint8))
A = np.concatenate(out, 2); L, d, w, _ = A.shape   # as a picture: the layers one under another, a (and the ground's height) on the left, b beside it
cv2.imwrite(sys.argv[3], np.concatenate([np.repeat(A[..., :1], 3, -1), A[..., :0:-1]], 2).reshape(L * d, 2 * w, 3), [cv2.IMWRITE_WEBP_QUALITY, 88]); print(A.shape, os.path.getsize(sys.argv[3]))
