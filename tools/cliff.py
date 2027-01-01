# The face of a mountain wall, 230 m square, for every steep slope of the land (world.js). No scan is that large, so it is put together from cliffs Poly Haven scanned by drone (CC0, see CREDITS.md):
# the tall joints of one make its buttresses and gullies, the blocks of others stand on them, and beds of rock worked out here run across with ledges on top.
#   python3 -I tools/cliff.py <folder with <name>_diff.jpg and _disp.jpg, 1k> <out.webp> [preview.jpg]
# Four grey pictures side by side, all with their first row at the foot of the wall: how light the rock is (a quarter is the middle, as in ground.webp), its slope along the wall and up it (128 is none, 2 m/m at either end), how far it stands out.
import sys, numpy as np, cv2
D, OUT = sys.argv[1:3]; N, M = 2048, 230.; rng = np.random.default_rng(7)
def pic(n, k, tiles, turn=0):   # laid `tiles` times across; 0..1
    a = cv2.imread(f'{D}/{n}_{k}.jpg', 0).astype(np.float32) / 255; a = a ** 2.2 if k == 'diff' else a; a = np.rot90(a, turn); s = N // tiles
    return cv2.resize(np.tile(cv2.resize(a, (s, s), interpolation=cv2.INTER_AREA if s < a.shape[0] else cv2.INTER_CUBIC), (tiles, tiles)), (N, N), interpolation=cv2.INTER_LINEAR)
def blur(a, sx, sy=None):       # round the edges, so that it still repeats
    sy = sy or sx; f = lambda s: np.exp(-2 * (np.pi * np.fft.fftfreq(N) * s) ** 2); return np.fft.ifft2(np.fft.fft2(a) * f(sy)[:, None] * f(sx)[None, :]).real.astype(np.float32)
def soft(sx, sy=None): a = blur(rng.standard_normal((N, N)).astype(np.float32), sx, sy); return a / a.std()
even = lambda a, s=160: a - blur(a, s); unit = lambda a: (a - a.mean()) / a.std()
up = (1 - np.arange(N, dtype=np.float32) / N)[:, None] * M; across = np.arange(N)
# beds: each stands out by its own amount, which changes along the wall, and its top is a ledge
warp = soft(150, 220) * 3.2 + soft(40, 60) * .9; edges = np.cumsum(rng.uniform(9, 27, 11)); edges *= M / edges[-1]; n = len(edges); lift = np.stack([blur(rng.standard_normal((N, N)).astype(np.float32), 90, 4000)[0] for _ in range(n)]); lift /= lift.std()
y = (up + warp) % M; i = np.searchsorted(edges, y, side='right') % n; low = np.r_[0, edges[:-1]][i]; t = (y - low) / (edges[i] - low); bed = np.take_along_axis(lift, i, 0) * 1.5 - 2.2 * t   # leans back as it rises, then the next one starts further out... and so hangs over the ledge below
ribs = unit(blur(pic('marble_cliff_01', 'disp', 1), 5)) * 4.2 + unit(even(pic('marble_cliff_04', 'disp', 2), 300)) * 1.3
block = unit(even(pic('marble_cliff_06', 'disp', 3))) * 1.15 + unit(even(pic('marble_cliff_03', 'disp', 4))) * .75; fine = unit(even(pic('marble_cliff_02', 'disp', 7), 60)) * .32
sound = np.clip(.5 + .75 * soft(70, 110), 0, 1)   # where the rock is whole it stands in smooth slabs, elsewhere it is shattered
H = ribs + blur(bed, 4) * (1 - .6 * sound) + block * (1 - .75 * sound) + blur(block, 9) * .7 * sound + fine * (1 - .8 * sound); H = H - H.mean(); px = M / N
gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * px); gy = (np.roll(H, 1, 0) - np.roll(H, -1, 0)) / (2 * px)   # along, up
deep = np.clip(1 + sum(w * np.minimum(H - blur(H, s), 0) for s, w in ((6, .5), (24, .22), (90, .085))), .12, 1)   # cracks and corners see little sky
grey = lambda n, k, turn=0: (lambda a: a / blur(a, 200))(pic(n, 'diff', k, turn))
tone = (grey('marble_cliff_01', 1) * .8 + grey('marble_cliff_06', 3) * .7 + grey('marble_cliff_05', 5) * .9 + grey('marble_cliff_02', 7) * .6) / 3
runs = blur(np.maximum(soft(5, 5) * .6 + soft(14, 8) - .9, 0), 1.5, 260); runs = np.clip(unit(runs) * .5 + .15, 0, 1) * np.clip(.6 + .4 * soft(60, 200), 0, 1)   # water has run down from the ledges and left it black
band = np.take_along_axis(np.stack([np.full(N, v, np.float32) for v in rng.uniform(.86, 1.14, n)]), i, 0)
tone = tone * blur(band, 4) * (1 - .42 * runs) * deep * (1 + .05 * soft(120)); tone *= .25 / tone.mean()
half = lambda a: cv2.resize(a, (1024, 1024), interpolation=cv2.INTER_AREA)[::-1]
srgb = lambda l: np.where(l <= .0031308, l * 12.92, 1.055 * np.clip(l, 0, None) ** (1 / 2.4) - .055); byte = lambda a: np.clip(a * 255 + .5, 0, 255).astype(np.uint8)
print('slope along', gx.std().round(2), 'up', gy.std().round(2), 'over 2:', float((np.abs(np.r_[gx, gy]) > 2).mean().round(3)), 'stands out', H.min().round(1), H.max().round(1), 'm', 'light', tone.std().round(3))
sheet = np.hstack([byte(srgb(half(tone))), byte(half(np.clip(gx, -2, 2)) / 4 + .5), byte(half(np.clip(gy, -2, 2)) / 4 + .5), byte(half(H) / 30 + .5)]); cv2.imwrite(OUT, sheet, [cv2.IMWRITE_WEBP_QUALITY, 78])
if len(sys.argv) > 3:
    a = cv2.imread(OUT, 0).astype(np.float32) / 255; c, x, v, h = [np.tile(a[::-1, k * 1024:(k + 1) * 1024], (2, 3)) for k in range(4)]; x = (x - .5) * 4; v = (v - .5) * 4; nx, ny, nz = -x, .45 - v, 1.; l = np.sqrt(nx * nx + ny * ny + 1); sun = np.clip((nx * -.55 + ny * .6 + .58) / l, 0, None) * 3 + .8 + .5 * ny / l
    b = np.dstack([c ** 2.2 * s for s in (.9, 1, 1.08)]) * sun[..., None] * .4; cv2.imwrite(sys.argv[3], cv2.resize(byte(np.clip(b, 0, 1) ** (1 / 2.2)), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))
