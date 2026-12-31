# The pilot's pictures: twelve parts of the raw figure on one sheet, evened out so that the suit and the helmet can take any colour. python3 -I crewtex.py <folder of the raw pictures> <out folder> <folder of the seat's pictures>
import sys, numpy as np
from PIL import Image, ImageFilter
S, O, SEAT = sys.argv[1:4]; U = 1024
TILE = dict(gloves=(0, 0, 1), jacket=(1, 0, 1), pants=(2, 0, 1), vest=(0, 1, 1), wrap=(1, 1, .5), cstraps=(1.5, 1, .5), helmet=(1, 1.5, .5), frame=(1.5, 1.5, .5), mask=(2, 1, .5), hstraps=(2.5, 1, .5), pipe=(2, 1.5, .5), visor=(2.5, 1.5, .5))
IMG = dict(gloves=(0, 1, 2), cstraps=(3, 4, 5), wrap=(6, 7, 8), vest=(9, 10, 11), pants=(12, 13, 14), jacket=(15, 16, 17), helmet=(18, 19, 20), pipe=(21, 22, 23), frame=(24, 25, 26), hstraps=(27, 28, 29), mask=(32, 33, 34))
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)
#        evened out: 1 grey detail only (takes a tint), a colour that detail in this colour, 0 its own colours; brightness it should have; roughness from, to; metal kept
LOOK = dict(jacket=(1, .5, .78, .95, 0), pants=(1, .5, .78, .95, 0), wrap=((.13, .135, .085), 1, .6, .85, 0), helmet=(1, .62, .22, .5, 0), frame=(1, .5, .25, .5, 0), gloves=(0, .055, .62, .9, 0), vest=((.075, .08, .055), 1, .65, .88, 1), cstraps=((.1, .1, .075), 1, .6, .85, 1), mask=(0, .07, .42, .75, 0), hstraps=(0, .08, .5, .8, 1), pipe=((.06, .06, .06), 1, .45, .7, 0))
base, nor, orm = np.full((2 * U, 3 * U, 3), .1, np.float32), np.full((2 * U, 3 * U, 3), (.5, .5, 1), np.float32), np.full((2 * U, 3 * U, 3), (1, .7, 0), np.float32)
def bl(a, r):                                                                                # a soft blur, by three running means
    r = max(1, int(r)); a = a.astype(np.float64)
    for _ in range(3):
        for ax in (0, 1): p = np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)], 'edge'); c = np.cumsum(p, ax); n = c.shape[ax]; a = (np.take(c, range(2 * r + 1, n), ax) - np.take(c, range(0, n - 2 * r - 1), ax)) / (2 * r + 1)
    return a.astype(np.float32)
for n, ids in IMG.items():
    x, y, s = TILE[n]; k = int(U * s); rd = lambda i: np.asarray(Image.open(f'{S}/Image_{i}.png').convert('RGB').resize((k, k), Image.LANCZOS), np.float32) / 255
    b, m, w = lin(rd(ids[0])), rd(ids[1]), rd(ids[2]); tint, want, r0, r1, met = LOOK[n]; g = b @ np.array((.3, .59, .11), np.float32); metal = (m[..., 2] > .6) & (m[..., 2] > m[..., 1] * 0 + .6)
    if tint:
        pass
        lg = np.log(g + .004); d = np.exp(np.clip(lg - bl(lg, k / 48), -.55, .5) * .4); out = np.repeat((want * d)[..., None], 3, 2)
        curve = np.clip((w[..., 0] - bl(w[..., 0], 6)) * .5 + (w[..., 1] - bl(w[..., 1], 6)) * .5, -.12, .12); out *= (1 + curve * 1.4)[..., None]; out = out * np.array(tint, np.float32) if isinstance(tint, tuple) else out       # folds catch a little light even where the lamp is flat
    else: a = float(np.median(g)); out = np.clip(b * want / max(a, .004), 0, .4) if a < want else b
    r = np.clip(m[..., 1], 0, 1); q = np.quantile(r, (.05, .95)); r = r0 + (r1 - r0) * np.clip((r - q[0]) / max(.02, q[1] - q[0]), 0, 1); me = np.where(metal & (met > 0), .9, 0); r = np.where(me > 0, .38, r)
    X, Y = int(x * U), int(y * U); base[Y:Y + k, X:X + k] = out; nor[Y:Y + k, X:X + k] = w; orm[Y:Y + k, X:X + k] = np.stack([np.ones_like(r), r, me], 2)
k = U // 2; X, Y = int(2.5 * U), int(1.5 * U); rd = lambda i: np.asarray(Image.open(f'{SEAT}/Image_{i}.png').convert('RGB').resize((k, k), Image.LANCZOS), np.float32) / 255   # the last square: the seat, for the light copies, and in its corner the black glass of the visor
seat = np.clip(lin(rd(0)) * 2.4 + .008, 0, .5); base[Y:, X:] = seat; m = rd(1); orm[Y:, X:] = np.stack([np.ones((k, k)), np.clip(m[..., 1], .45, .95), np.zeros((k, k))], 2); nor[Y:, X:] = (.5, .5, 1); base[-32:, -32:] = .012; orm[-32:, -32:] = (1, .08, 0)
sv = lambda a, n, size, q: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize(size, Image.LANCZOS).save(f'{O}/{n}.webp', quality=q, method=6)
sv(srgb(base), 'crew_c', (2304, 1536), 82); sv(nor, 'crew_n', (2304, 1536), 80); sv(orm, 'crew_r', (1152, 768), 80)
Image.fromarray((np.clip(srgb(base), 0, 1) * 255).astype(np.uint8)).resize((1200, 800)).save(f'{O}/crew_c.jpg')
big = np.asarray(Image.open(f'{SEAT}/Image_0.png').convert('RGB'), np.float32) / 255; sv(srgb(np.clip(lin(big) * 2.4 + .008, 0, .5)), 'seat_c', (1024, 1024), 80); m = np.asarray(Image.open(f'{SEAT}/Image_1.png').convert('RGB'), np.float32) / 255; sv(np.stack([np.ones_like(m[..., 0]), np.clip(m[..., 1], .45, .95), m[..., 2] * .5], 2), 'seat_r', (512, 512), 80)
