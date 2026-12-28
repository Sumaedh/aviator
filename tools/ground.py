# The ground texture sheet: 8 photographs of ground seen from above, 1024 px each, 2 columns x 4 rows.
# Each tile is evened out, made to repeat without a seam, and scaled so its average is a quarter of white in linear light:
# the terrain shader multiplies its own colours by 4 x the tile, so the photographs add their grain without shifting the game's palette.
import numpy as np
from PIL import Image, ImageFilter
T = 1024
lin = lambda s: np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4); srgb = lambda l: np.where(l <= 0.0031308, l * 12.92, 1.055 * np.clip(l, 0, None) ** (1 / 2.4) - 0.055)
def img(p): return np.asarray(Image.open(p).convert('RGB'), dtype=np.float32)
def flat(a):  # even out lighting across the frame (a generated photo is darker in its corners)
    im = Image.fromarray(a.astype(np.uint8)); l = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(im.width / 6)), dtype=np.float32) + 1; return np.clip(a * (l.mean() / l)[..., None], 0, 255)
def tileable(a, bw=0.2, xs=True):  # fade each edge into the picture shifted by half its size, whose edges are the original's middle
    h, w, _ = a.shape; s = np.roll(a, (h // 2, w // 2 if xs else 0), (0, 1))
    yy = np.minimum(np.arange(h), np.arange(h)[::-1]) / (h * bw); xx = np.minimum(np.arange(w), np.arange(w)[::-1]) / (w * bw) if xs else np.full(w, 9.0)
    m = np.clip(np.minimum(yy[:, None], xx[None, :]), 0, 1); m = m * m * (3 - 2 * m); return a * m[..., None] + s * (1 - m[..., None])
def fit(a): return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((T, T), Image.LANCZOS), dtype=np.float32)
def generated(name): a = flat(img(f'raw/{name}_src.png')); c = a.shape[0] // 10; return fit(tileable(a[c:-c, c:-c]))
def rows(name):  # crop rows: keep a whole number of rows so the picture repeats sideways
    a = flat(img(f'raw/{name}_src.png')); prof = a[:, :, 1].mean(0) - a[:, :, 0].mean(0); prof -= prof.mean(); ac = np.correlate(prof, prof, 'full')[len(prof) - 1:]; p = 20 + int(np.argmax(ac[20:200])); n = a.shape[1] // p
    q = max(np.linspace(p - 1, p + 1, 81), key=lambda q: np.corrcoef(prof[:400], np.interp(np.arange(400) + q * (n - 1), np.arange(len(prof)), prof))[0, 1]); w = int(round(q * (n - 1))); print('  crop rows every', round(float(q), 2), 'px,', n - 1, 'rows kept'); return fit(tileable(a[:, :w], xs=False))
D = 'project/demo/assets/textures/'
tiles = [('grass', fit(img('t3d/' + D + 'ground037_alb_ht.png'))), ('meadow', generated('meadow')), ('rock', fit(img('t3d/' + D + 'rock023_alb_ht.png'))), ('sand', generated('sand')),
         ('snow', generated('snow')), ('asphalt', generated('asphalt')), ('canopy', generated('canopy')), ('crops', rows('crops'))]
sheet = np.zeros((4 * T, 2 * T, 3), np.uint8); chk = Image.new('RGB', (8 * 300, 300))
for i, (name, t) in enumerate(tiles):
    l = lin(t / 255.0); mean = l.reshape(-1, 3).mean(0); l = np.clip(l * (0.25 / mean), 0, 1); out = np.clip(srgb(l) * 255 + 0.5, 0, 255).astype(np.uint8)
    print(i, name, 'average colour before', [round(float(v), 3) for v in mean], 'clipped', round(float((l >= 1).mean() * 100), 2), '%')
    sheet[(i // 2) * T:(i // 2 + 1) * T, (i % 2) * T:(i % 2 + 1) * T] = out; chk.paste(Image.fromarray(np.tile(np.clip(t, 0, 255).astype(np.uint8), (2, 2, 1))).resize((300, 300)), (i * 300, 0))
import os; os.makedirs('out', exist_ok=True); Image.fromarray(sheet).save('out/ground.webp', quality=74, method=6); chk.save('out/ground_check.jpg', quality=72); print('ground.webp', os.path.getsize('out/ground.webp'))
