# The pilot's clean-up, called by pilot.mjs. Reads /tmp/bake/pilot.bin (the rigged model in its rest pose: 1 unit tall, face toward +z), pilot_base.jpg, pilot_mr.img and pilot_n.img,
# and the maps bake.c makes from the mesh (position, normal and ray-traced occlusion for every texel). Writes pilot_base.png (shoulder patch painted out), pilot_orm.png
# (R occlusion, G roughness, B metal), pilot_n.png, and pilot_mask.png: R helmet paint, G visor, B flight suit. The game recolours those three areas (pilot.js).
import sys, os, subprocess, json, numpy as np, cv2
F = '/tmp/bake/pilot'; S = 2048; BAKE = os.environ.get('BAKE', './bake')
subprocess.run([BAKE, F + '.bin', F, '128', '0.35'], check=True); subprocess.run([BAKE, F + '.bin', F, '0', '0.35', str(S), F + '.ao'], check=True)
M = np.fromfile(F + '.map', np.float32).reshape(S, S, 7); K = np.fromfile(F + '.mask', np.uint8).reshape(S, S) > 0; P, N, O = M[:, :, :3], M[:, :, 3:6], np.clip(M[:, :, 6], 0, 1)
img = cv2.imread(F + '_base.jpg').astype(np.float32) / 255; rgb = img[:, :, ::-1]; lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32); sat = rgb.max(2) - rgb.min(2)
ss = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
x, y, z = P[:, :, 0], P[:, :, 1], P[:, :, 2]
head = K & (y > 0.865); hc = np.array([np.median(x[head & (y > 0.93)]), 0.925, np.median(z[head & (y > 0.93)])]); d = P - hc; r = np.linalg.norm(d, axis=2) + 1e-6; dn = d / r[:, :, None]
shell = head & (lum > 0.6) & (sat < 0.14); rad = float(np.percentile(r[shell], 60))
helmet = ss(0.5, 0.68, lum) * (1 - ss(0.12, 0.2, sat)) * ss(0.862, 0.872, y) * K
blue = rgb[:, :, 2] - rgb[:, :, 0]
visor = K * ss(0.862, 0.87, y) * ss(0.0, 0.25, dn[:, :, 2]) * ss(-0.5, -0.3, dn[:, :, 1]) * (1 - ss(0.25, 0.45, dn[:, :, 1])) * np.maximum(1 - ss(0.3, 0.45, lum), ss(0.04, 0.1, blue)) * (1 - helmet)
warm = (rgb[:, :, 0] + rgb[:, :, 1]) / 2 - rgb[:, :, 2]                                    # the suit is a cool grey; the anti-g trousers, vest and straps are olive, which is warm
suit = K * (1 - ss(0.855, 0.865, y)) * ss(0.27, 0.42, lum) * (1 - ss(0.03, 0.075, warm)) * (1 - ss(0.25, 0.4, sat))
k9 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)); suit = np.maximum(suit, cv2.erode(cv2.dilate(suit, k9), k9) * K * (1 - ss(0.855, 0.865, y)) * (1 - ss(0.05, 0.1, warm)) * ss(0.1, 0.2, lum))   # the dark insides of folds belong to the cloth round them; straps are too wide to be filled this way
# the shoulder patch: strongly red texels, and everything within 3.5 cm of them on the body, flattened into a blank cloth patch
red = K & (y < 0.86) & (sat > 0.3) & (rgb[:, :, 0] > rgb[:, :, 1] + 0.15) & (rgb[:, :, 0] > rgb[:, :, 2] + 0.15); out = rgb.copy(); n_red = int(red.sum())
if n_red > 40:
    from scipy.spatial import cKDTree
    pts = P[red][:: max(1, n_red // 4000)]; body = K & (y < 0.86) & (y > pts[:, 1].min() - 0.03) & (y < pts[:, 1].max() + 0.03); idx = np.argwhere(body); dist, _ = cKDTree(pts).query(P[body]); near = np.zeros((S, S), np.float32); near[idx[:, 0], idx[:, 1]] = 1 - ss(0.012, 0.022, dist)
    tone = np.median(rgb[(suit > 0.8) & (y > 0.6)], axis=0) * 0.82; out = out * (1 - near[:, :, None]) + tone * (0.9 + 0.2 * (O[:, :, None] - 0.85)) * near[:, :, None]; suit = suit * (1 - near)
# colours bleed past the edge of every chart, so a smaller copy of the picture does not pick up the grey between them
def bleed(a, k, n=12):
    a = a.copy(); k = k.copy()
    for _ in range(n):
        s = cv2.blur(a * k[:, :, None].astype(np.float32), (3, 3)).reshape(a.shape); w = cv2.blur(k.astype(np.float32), (3, 3)); grow = (~k) & (w > 0); a[grow] = s[grow] / w[grow][:, None]; k = k | grow
    return a
out = bleed(out.astype(np.float32), K); cv2.imwrite(F + '_base.png', np.clip(out[:, :, ::-1] * 255, 0, 255).astype(np.uint8))
mr = cv2.imread(F + '_mr.img').astype(np.float32) / 255      # glTF: G roughness, B metal (OpenCV reads B, G, R)
orm = np.dstack([mr[:, :, 0], mr[:, :, 1], bleed(O[:, :, None].astype(np.float32), K)[:, :, 0]]); cv2.imwrite(F + '_orm.png', cv2.resize((np.clip(orm, 0, 1) * 255).astype(np.uint8), (1024, 1024), interpolation=cv2.INTER_AREA))
cv2.imwrite(F + '_n.png', cv2.resize(cv2.imread(F + '_n.img'), (1024, 1024), interpolation=cv2.INTER_AREA))
mask = bleed(np.dstack([suit, visor, helmet]).astype(np.float32), K, 6); cv2.imwrite(F + '_mask.png', cv2.resize((np.clip(cv2.GaussianBlur(mask, (0, 0), 1.2), 0, 1) * 255).astype(np.uint8), (1024, 1024), interpolation=cv2.INTER_AREA))
info = { 'head': [round(float(v), 4) for v in hc], 'radius': round(rad, 4), 'helmetLum': round(float(np.median(lum[helmet > 0.8])), 3), 'suitLum': round(float(np.median(lum[suit > 0.8])), 3), 'min': [round(float(v), 4) for v in P[K].min(0)], 'max': [round(float(v), 4) for v in P[K].max(0)],
         'share': { 'helmet': round(float((helmet > 0.5).sum() / K.sum()), 3), 'visor': round(float((visor > 0.5).sum() / K.sum()), 4), 'suit': round(float((suit > 0.5).sum() / K.sum()), 3) }, 'redTexels': n_red }
json.dump(info, open(F + '.json', 'w')); print(json.dumps(info))
