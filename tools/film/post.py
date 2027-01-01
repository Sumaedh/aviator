# EXR frames into finished pictures: haze with the light in it, the film curve, bloom, vignette, grain.  python post.py <tag> <out folder> [frame ...]
import sys, os, glob, json, numpy as np, cv2, OpenEXR
HERE = os.environ.get('FILM', os.path.expanduser('~/film')); cv2.setNumThreads(2)
def read(p):
    c = {k: v for q in OpenEXR.File(p).parts for k, v in q.channels.items()}
    col = next((v.pixels for k, v in c.items() if k.endswith('Combined')), None); pos = next((v.pixels for k, v in c.items() if k.endswith('Position')), None)
    if col is None: col = np.dstack([next(v.pixels for k, v in c.items() if k.endswith('Combined.' + q)) for q in 'RGB'])
    return col[..., :3].astype('f4'), None if pos is None else pos[..., :3].astype('f4')
def haze(c, pos, eye, d, o):   # thicker low down; brighter and warmer toward the sun
    v = pos - eye; r = np.linalg.norm(v, axis=2); far = r < 1e-3; hit = np.abs(pos).sum(2) > 0; dirn = d; k, H = o['k'], o['H']
    z0 = eye[2]; dz = np.where(hit, pos[..., 2] - z0, dirn[..., 2] * 9e4); L = np.where(hit, r, 9e4); a = np.where(np.abs(dz) < 1, 1, (1 - np.exp(-np.clip(dz / H, -50, 50))) / np.where(np.abs(dz) < 1, 1, dz / H)); t = np.exp(-np.clip(k * np.exp(-z0 / H) * L * a, 0, 30))
    s = np.clip((dirn * o['sun']).sum(2), 0, 1); air = np.array(o['air'], 'f4') + np.array(o['glow'], 'f4') * (s[..., None] ** 6 * .35 + s[..., None] ** 60 * .9); keep = np.where(hit, 1, o.get('skykeep', .6)); t = 1 - (1 - t) * keep; return c * t[..., None] + air * (1 - t[..., None])
M1 = np.array([[.842479, .0784336, .0792237], [.0423283, .878469, .0791661], [.0423757, .0784336, .879142]], 'f4'); M2 = np.array([[1.19688, -.0980209, -.0990297], [-.0528969, 1.1519, -.0989612], [-.0529716, -.0980435, 1.15107]], 'f4')
def film(c, o):   # AgX, with a little more bite
    c = np.maximum(c * o.get('ev', 1), 1e-7) @ M1.T; x = np.clip((np.log2(np.maximum(c, 1e-10)) + 12.47393) / 16.5, 0, 1); x2 = x * x; x4 = x2 * x2; y = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232
    l = np.maximum(y @ np.array([.2126, .7152, .0722], 'f4'), 0)[..., None]; y = np.clip(y * np.array(o.get('slope', (1, 1, 1)), 'f4'), 0, None) ** o.get('pow', 1.15); y = l ** o.get('pow', 1.15) + o.get('sat', 1.15) * (y - l ** o.get('pow', 1.15)); return np.clip(y @ M2.T, 0, 1)
def finish(c, o, f, seed=0):
    h, w = c.shape[:2]; q = np.minimum(c * o.get('ev', 1), 60); b = np.zeros_like(q); small = cv2.resize(np.maximum(q - 1.0, 0), (w // 2, h // 2), interpolation=cv2.INTER_AREA)
    for sg, a in ((3, .10), (10, .07), (34, .05)): b += cv2.resize(cv2.GaussianBlur(small, (0, 0), sg * w / 1280), (w, h)) * a
    c = film((q + b * o.get('bloom', 1)) / o.get('ev', 1), o); yy, xx = np.mgrid[0:h, 0:w]; r = ((xx / w - .5) ** 2 + ((yy / h - .5) * h / w) ** 2 * 1.3); c = c * (1 - .9 * np.clip(r - .06, 0, 1))[..., None]
    g = np.random.default_rng(1000 * seed + f).standard_normal((h, w)).astype('f4'); g = cv2.GaussianBlur(g, (0, 0), max(.35, .7 * w / 1600)) * 1.3; l = c.mean(2); c = c + (g * o.get('grain', .005) * (.4 + 1.6 * np.sqrt(l) * (1 - l)))[..., None]; return (np.clip(c, 0, 1) * 255 + .5).astype('u1')[..., ::-1]
def rays(cam, w, h): # cam: {eye, right, up, fwd, lens}
    x = ((np.arange(w) + .5) / w - .5) * 36 / cam['lens']; y = -((np.arange(h) + .5) / h - .5) * 36 / cam['lens'] * h / w; X, Y = np.meshgrid(x, y); d = X[..., None] * np.array(cam['right']) + Y[..., None] * np.array(cam['up']) + np.array(cam['fwd']); return (d / np.linalg.norm(d, axis=2)[..., None]).astype('f4')
