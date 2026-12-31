# The skin of a Rocketbox head: python3 skin.py <head_color> <head_normal> <head_specular> <out prefix>, or python3 skin.py pores <out.png>. Called by people.mjs.
# Out: <prefix>color.png (teeth and the whites of the eyes evened out), <prefix>normal.png, <prefix>orm.png: red says where bare skin is (people.js gives it pores and lets light through it), green how rough each spot is.
import sys, numpy as np
from PIL import Image, ImageFilter
rng = np.random.default_rng(4)
def blur(a, r): f = np.fft.fft2(a); n = a.shape[0]; k = np.fft.fftfreq(n); return np.real(np.fft.ifft2(f * np.exp(-2 * (np.pi * r) ** 2 * (k[:, None] ** 2 + k[None] ** 2))))
if sys.argv[1] == 'pores':   # a tile that repeats: small pits at uneven distances joined by fine creases, as a normal map
    n = 512; h = np.zeros((n, n)); g = 40; y, x = np.mgrid[:n, :n]; d1 = np.full((n, n), 9e9); d2 = d1.copy()
    for i in range(g):
        for j in range(g):
            cx, cy = (i + rng.uniform(.1, .9)) * n / g, (j + rng.uniform(.1, .9)) * n / g; dx = np.abs(x - cx); dy = np.abs(y - cy); d = np.minimum(dx, n - dx) ** 2 + np.minimum(dy, n - dy) ** 2; d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d); h -= rng.uniform(.4, 1) * np.exp(-d / rng.uniform(3, 7))
    h += .55 * np.clip((np.sqrt(d2) - np.sqrt(d1)) / 5, 0, 1); h += .5 * blur(rng.standard_normal((n, n)), 5) * 14; h = blur(h, .8); gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0); k = .9
    v = np.stack([-gx * k, gy * k, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True); Image.fromarray((v * 127.5 + 127.5).astype('uint8')).save(sys.argv[2]); sys.exit()
c, m, s = (Image.open(f).convert('RGB') for f in sys.argv[1:4]); out = sys.argv[4]; N = c.size[0]; a = np.asarray(c).astype(np.float32) / 255; y, x = np.mgrid[:N, :N] / N
lum = a.mean(-1); at = lambda u, v, r0, r1: lum[(np.hypot(x - u, y - v) < r1) & (np.hypot(x - u, y - v) >= r0)].mean(); EX, EY = max([(.263, .932), (.189, .716)], key=lambda p: at(*p, .024, .034) - at(*p, 0, .006))   # the eye is in one of two places in these pictures
eye = np.hypot(x - EX, y - EY); iris = eye < .0185; ball = (eye < .085) & (y > EY - .1) & (x > EX - .093); mouth = (x < .215) & (y > .595 + np.clip(x - .125, 0, 1) * 1.2) & ~((eye < .085) & (x > EX - .06) & (EY < .8))
cx, cy = int(EX * N), int(EY * N); R = int(.0195 * N); a = a.copy(); up = a[cy - R:cy, cx - R:cx + R]; low = a[cy + 1:cy + R + 1, cx - R:cx + R][::-1]; r = np.hypot(*np.mgrid[-R:0, -R:R]) / R; w = np.clip((1 - r) * 12, 0, 1)[..., None]; up[:] = up * (1 - w) + low * w * (1 - .3 * np.clip(-np.mgrid[-R:0, -R:R][0] / R, 0, 1)[..., None])
disc = a[cy - R:cy + R + 1, cx - R:cx + R + 1]; gy, gx = np.mgrid[-R:R + 1, -R:R + 1] / R; w = (np.clip((.8 - np.abs(np.arctan2(np.abs(gy), np.abs(gx)))) * 5, 0, 1) * np.clip((1 - np.hypot(gx, gy)) * 12, 0, 1))[..., None]; disc[:] = disc * (1 - w) + np.rot90(disc).copy() * w
a *= (1 - .45 * np.exp(-((eye - .0185) / .0022) ** 2))[..., None]; lum = a.mean(-1)   # the upper half of an iris has a window painted in it, which does not move with the light: it takes the lower half's picture, the sides take the top and bottom's, and the rim is darkened
hue = np.stack([a[..., 0] / (lum + .02), a[..., 2] / (lum + .02), lum * .9], -1); spots = [(.36, .33), (.64, .33), (.5, .17), (.5, .6), (.42, .42), (.58, .42)]; near = np.full((N, N), 9.)
for u, v in spots:
    i, j = int(v * N), int(u * N); r = N // 60; near = np.minimum(near, np.linalg.norm((hue - np.median(hue[i - r:i + r, j - r:j + r].reshape(-1, 3), 0)) * [1, 1, 1.1], axis=-1))
skin = blur(np.clip(1.6 - near / .16, 0, 1), N / 220) * ~(ball | mouth); skin = np.clip(skin * 1.5 - .3, 0, 1) * (blur((lum > .02) * 1., 3) > .5)
sp = np.asarray(s.convert('L')).astype(np.float32) / 255; sp = blur(sp, 2); shine = np.clip(sp / max(.12, np.percentile(sp[skin > .8], 97)), 0, 1); rough = np.where(skin > 0, .58 - .2 * shine, .5) * skin + (.55 - .1 * np.clip((lum - blur(lum, 8)) * 4, -1, 1)) * (1 - skin); rough = np.where(ball, .12, np.where(mouth, .5, rough))
# where hair grows (blue): not skin, streaky, and in the parts of the picture that hold the scalp and the loose locks; the shells in people.js read it
busy = blur(np.abs(lum - blur(lum, N / 500)), N / 90) / (blur(lum, N / 90) + .03); face = np.hypot((x - .5) / .17, (y - .33) / .17) < 1
ears = np.hypot((abs(x - .5) - .25) / .05, (y - .34) / .06) < 1; hair = np.maximum(np.clip(1 - skin * 1.6, 0, 1) * np.clip((busy - .05) / .05, 0, 1), np.clip((busy - .035) / .025, 0, 1) * (lum > .3))
hair = hair * ((y < .5) & ~face & ~ears | (x > .58) & (y > .72)) * (lum > .015) * ~(ball | mouth); hair = blur(hair * (blur(hair, N / 60) > .45), N / 400)
b = a.copy(); white = ball & ~iris; b[white] *= np.array([.8, .77, .74]); b[mouth] = np.clip(b[mouth] ** .62 * 1.05, 0, .82)   # the picture was painted dark for want of light in there; the inside of the lips is part of it
Image.fromarray((np.clip(b, 0, 1) * 255).astype('uint8')).save(out + 'color.png'); m.save(out + 'normal.png'); Image.fromarray((np.stack([skin, rough, hair], -1) * 255).astype('uint8')).resize((1024, 1024), Image.LANCZOS).save(out + 'orm.png')
