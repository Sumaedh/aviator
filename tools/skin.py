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
SPOTS = [(.36, .33), (.64, .33), (.5, .17), (.5, .6), (.42, .42), (.58, .42)]   # places on a head's picture that are bare skin on everybody
if sys.argv[1] == 'hands':   # python3 skin.py hands <body_color> <the body's own head_color> <the new head_color> <out.png>: hands and forearms take the new head's colour
    lin = lambda f: (np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 255) ** 2.2; a = lin(sys.argv[2]); n = a.shape[0]
    tone = lambda f: np.median([np.median(h[int(v * len(h)) - 30:int(v * len(h)) + 30, int(u * len(h)) - 30:int(u * len(h)) + 30].reshape(-1, 3), 0) for h in [lin(f)] for u, v in SPOTS], 0)
    k = tone(sys.argv[4]) / tone(sys.argv[3]); print('hands times', k.round(2)); w = np.clip((a[..., 0] - a[..., 2] - .1) / .08, 0, 1) * (np.arange(n)[:, None] > .69 * n); a *= 1 + (k - 1) * w[..., None]
    Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype('uint8')).save(sys.argv[5]); sys.exit()
c, m, s = (Image.open(f).convert('RGB') for f in sys.argv[1:4]); out = sys.argv[4]; N = c.size[0]; a = np.asarray(c).astype(np.float32) / 255; y, x = np.mgrid[:N, :N] / N
lum = a.mean(-1); at = lambda u, v, r0, r1: lum[(np.hypot(x - u, y - v) < r1) & (np.hypot(x - u, y - v) >= r0)].mean(); EX, EY = max([(.263, .932), (.189, .716)], key=lambda p: at(*p, .024, .034) - at(*p, 0, .006))   # the eye is in one of two places in these pictures
eye = np.hypot(x - EX, y - EY); iris = eye < .0185; ball = (eye < .085) & (y > EY - .1) & (x > EX - .093); mouth = (x < .215) & (y > .595 + np.clip(x - .125, 0, 1) * 1.2) & ~((eye < .085) & (x > EX - .06) & (EY < .8))
if 'neck' in sys.argv[5:]:   # a collar's shadow is painted on the foot of the neck, and the pilot wears another collar: the last tenth of it takes the colour from just above
    on = blur((lum > .05) * 1., N / 220); wide = np.stack([blur(a[..., i] * (lum > .05), N / 220) for i in range(3)], -1) / np.maximum(on, .05)[..., None]; end = np.array([np.argmax(lum[int(.42 * N):int(.8 * N), i] < .04) + int(.42 * N) for i in range(N)]); far = (end[None] - np.arange(N)[:, None]) / N
    good = np.stack([wide[np.clip(end - int(.125 * N), 0, N - 1), np.arange(N), i] for i in range(3)], -1); good = np.stack([np.convolve(np.pad(good[:, i], 60, 'edge'), np.ones(121) / 121, 'valid') for i in range(3)], -1); w = np.clip((.11 - far) / .05, 0, 1) * (far > -.02) * (end[None] > .47 * N); w = (w * w * (3 - 2 * w))[..., None]; a = a * (1 - w) + w * np.maximum(good[None], wide * .93) * np.clip(a / np.maximum(wide, .03), .95, 1.05); lum = a.mean(-1)   # and a little past its end, or the black beside it shows at the rim
    m = Image.composite(Image.new('RGB', m.size, (128, 128, 255)), m, Image.fromarray((w[..., 0] * 255).astype('uint8')).resize(m.size))   # the collar's crease goes too
cx, cy = int(EX * N), int(EY * N); R = int(.0195 * N); a = a.copy(); up = a[cy - R:cy, cx - R:cx + R]; low = a[cy + 1:cy + R + 1, cx - R:cx + R][::-1]; r = np.hypot(*np.mgrid[-R:0, -R:R]) / R; w = np.clip((1 - r) * 12, 0, 1)[..., None]; up[:] = up * (1 - w) + low * w * (1 - .3 * np.clip(-np.mgrid[-R:0, -R:R][0] / R, 0, 1)[..., None])
disc = a[cy - R:cy + R + 1, cx - R:cx + R + 1]; gy, gx = np.mgrid[-R:R + 1, -R:R + 1] / R; w = (np.clip((.8 - np.abs(np.arctan2(np.abs(gy), np.abs(gx)))) * 5, 0, 1) * np.clip((1 - np.hypot(gx, gy)) * 12, 0, 1))[..., None]; disc[:] = disc * (1 - w) + np.rot90(disc).copy() * w
a *= (1 - .45 * np.exp(-((eye - .0185) / .0022) ** 2))[..., None]; lum = a.mean(-1)   # the upper half of an iris has a window painted in it, which does not move with the light: it takes the lower half's picture, the sides take the top and bottom's, and the rim is darkened
hue = np.stack([a[..., 0] / (lum + .02), a[..., 2] / (lum + .02), lum * .9], -1); near = np.full((N, N), 9.)
for u, v in SPOTS:
    i, j = int(v * N), int(u * N); r = N // 60; near = np.minimum(near, np.linalg.norm((hue - np.median(hue[i - r:i + r, j - r:j + r].reshape(-1, 3), 0)) * [1, 1, 1.1], axis=-1))
skin = blur(np.clip(1.6 - near / .16, 0, 1), N / 220) * ~(ball | mouth); skin = np.clip(skin * 1.5 - .3, 0, 1) * (blur((lum > .02) * 1., 3) > .5)
sp = np.asarray(s.convert('L')).astype(np.float32) / 255; sp = blur(sp, 2); shine = np.clip(sp / max(.12, np.percentile(sp[skin > .8], 97)), 0, 1); rough = np.where(skin > 0, .58 - .2 * shine, .5) * skin + (.55 - .1 * np.clip((lum - blur(lum, 8)) * 4, -1, 1)) * (1 - skin); rough = np.where(ball, .12, np.where(mouth, .5, rough))
# where hair grows (blue): not skin, streaky, and in the parts of the picture that hold the scalp and the loose locks; the shells in people.js read it
busy = blur(np.abs(lum - blur(lum, N / 500)), N / 90) / (blur(lum, N / 90) + .03); face = np.hypot((x - .5) / .17, (y - .33) / .17) < 1
ears = np.hypot((abs(x - .5) - .25) / .05, (y - .34) / .06) < 1; hair = np.maximum(np.clip(1 - skin * 1.6, 0, 1) * np.clip((busy - .05) / .05, 0, 1), np.clip((busy - .035) / .025, 0, 1) * (lum > .3))
hair = hair * ((y < .5) & ~face & ~ears | (x > .58) & (y > .72)) * (lum > .015) * ~(ball | mouth); hair = blur(hair * (blur(hair, N / 60) > .45), N / 400)
b = a.copy(); white = ball & ~iris; b[white] *= np.array([.8, .77, .74]); b[mouth] = np.clip(b[mouth] ** .62 * 1.05, 0, .82)   # the picture was painted dark for want of light in there; the inside of the lips is part of it
if 'age' in sys.argv[5:]:   # thirty years more: grey in the hair, and creases where a face folds, written for the left half (points on a picture 900 wide) and mirrored; each fades out at its ends
    k, wide = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32); q = N / 900
    def crease(P, w, g):
        P = np.array(P, float); u = np.linspace(0, 1, len(P)); c = np.polyfit(u, P, min(3, len(P) - 1))
        for t in np.linspace(0, 1, 90):
            px, py = np.array([np.polyval(c[:, i], t) for i in (0, 1)]) * q + rng.normal(0, .12, 2) * q; a0 = g * np.sin(np.pi * (.12 + .82 * t)) ** .7
            for B, sg, am in ((k, w * q, a0), (wide, w * 4.5 * q, a0 * .8)): r = int(sg * 3) + 1; i, j = int(py), int(px); Y, X = np.mgrid[i - r:i + r + 1, j - r:j + r + 1]; B[i - r:i + r + 1, j - r:j + r + 1] = np.maximum(B[i - r:i + r + 1, j - r:j + r + 1], am * np.exp(-((X - px) ** 2 + (Y - py) ** 2) / (2 * sg * sg)))
    for P, w, g in (([(370, 173), (398, 166), (430, 169), (456, 173)], .9, .3), ([(378, 187), (405, 181), (435, 184), (454, 187)], .9, .34), ([(361, 253), (347, 247), (333, 245)], .7, .4), ([(361, 258), (346, 259), (331, 263)], .8, .5), ([(363, 262), (351, 269), (339, 279)], .7, .4), ([(368, 270), (386, 279), (406, 277), (420, 267)], 1.5, .5), ([(420, 311), (409, 327), (401, 345), (398, 362)], 1.6, .62), ([(405, 376), (401, 387), (400, 399)], 1.2, .4), ([(441, 231), (443, 238), (443, 246)], .8, .3)):
        crease(P, w, g); crease([(902 - u, v - 1) for u, v in P], w, g * .9)
    for P, w, g in (([(330, 468), (400, 481), (500, 482), (572, 468)], 1.5, .35), ([(340, 519), (400, 530), (500, 531), (560, 519)], 1.4, .28)): crease(P, w, g)
    bare = np.clip(skin * 1.6, 0, 1); g = b.mean(-1, keepdims=True); far = np.clip((np.hypot((x - .5) / .2, (y - .3) / .17) - 1) * 6, 0, 1); H = blur(np.clip(hair * 1.4 + ((y < .52) * far + (x > .5) * (y > .7)) * np.maximum(np.clip((.34 - lum) * 6, 0, 1), a[..., 2] > a[..., 0]), 0, 1) * (lum > .01), N / 700)[..., None] * ~(ball | mouth)[..., None]
    b = b * (1 - H) + (.02 + .66 * (1 - np.exp(-g * 3.6))) * np.array([1, .965, .91]) * H; b *= 1 - (.22 * k + .16 * wide)[..., None] * bare[..., None] * np.array([.8, 1, 1.05])
    h = -(k * 2.4 + wide * 5) * bare * q / 2; n = np.asarray(m.resize((N, N))).astype(np.float32) / 127.5 - 1; n[..., 0] -= (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; n[..., 1] += (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5; n /= np.linalg.norm(n, axis=-1, keepdims=True); m = Image.fromarray((n * 127.5 + 127.5).astype('uint8'))
if 'dye' in sys.argv[5:]:   # what a hair colour may change, hair by hair, in the picture's alpha (128 none, 255 all): darker than the skin, on the scalp, the temples and the brows
    tone = np.median([lum[int(v * N) - 20:int(v * N) + 20, int(u * N) - 20:int(u * N) + 20].mean() for u, v in SPOTS]); core = lum[(hair > .9) & (y < .3)]; dark = np.percentile(core, 25); soft = lambda d, w: np.clip(.5 - d / w, 0, 1); ell = lambda u, v, p, q, w: soft(np.hypot((x - u) / p, (y - v) / q) - 1, w)
    scalp = np.maximum(soft(y - .47, .06) * (1 - ell(.5, .345, .175, .215, .12)), np.clip((x - .58) * 40, 0, 1) * np.clip((y - .7) * 40, 0, 1)) * (1 - ell(.24, .375, .042, .082, .5)) * (1 - ell(.76, .375, .042, .082, .5)); top = tone * (.86 - .17 * np.clip((y - .27) / .06, 0, 1)); brow = np.maximum(ell(.437, .252, .062, .021, .5), ell(.563, .252, .062, .021, .5))
    matte = np.maximum(scalp, brow * .9) * np.clip((top - lum) / np.maximum(.06, top - dark * 1.15), 0, 1) * (lum > .002) * ~(ball | mouth); b = np.concatenate([b, (128 + 127 * matte[..., None]) / 255], -1); print('hair', round(float(dark), 3), 'skin', round(float(tone), 3))
Image.fromarray((np.clip(b, 0, 1) * 255).astype('uint8')).save(out + 'color.png'); m.save(out + 'normal.png'); Image.fromarray((np.stack([skin, rough, hair], -1) * 255).astype('uint8')).resize((1024, 1024), Image.LANCZOS).save(out + 'orm.png')
