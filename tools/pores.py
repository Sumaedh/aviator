# Skin from close by, a tile that repeats: python3 pores.py assets/people/pores.webp. Small cells of several sizes with a pit in each: the normal in red and green, in blue how deep a spot lies (1 is the top of the skin).
import sys, numpy as np
from PIL import Image
rng = np.random.default_rng(4); n = 512
def blur(a, r): f = np.fft.fft2(a); k = np.fft.fftfreq(n); return np.real(np.fft.ifft2(f * np.exp(-2 * (np.pi * r) ** 2 * (k[:, None] ** 2 + k[None] ** 2))))
y, x = np.mgrid[:n, :n]
wx, wy = (blur(rng.standard_normal((n, n)), 9) * 9 * 9 for _ in range(2)); X, Y = x + wx, y + wy
h = np.zeros((n, n))
def cells(g, pit, crease, w):
    global h; d1 = np.full((n, n), 9e9); d2 = d1.copy()
    for i in range(g):
        for j in range(g):
            cx, cy = (i + rng.uniform(.1, .9)) * n / g, (j + rng.uniform(.1, .9)) * n / g; dx = (X - cx + n / 2) % n - n / 2; dy = (Y - cy + n / 2) % n - n / 2; d = dx ** 2 + dy ** 2; d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d); s = (n / g) * rng.uniform(.10, .2); h -= pit * rng.uniform(.3, 1) * np.exp(-d / (s * s))
    h -= crease * np.exp(-((np.sqrt(d2) - np.sqrt(d1)) / (n / g * w)) ** 2)
cells(26, .9, .55, .13); cells(52, .25, .3, .16)
deep = blur(h, .9); h += .22 * blur(rng.standard_normal((n, n)), 7) * 20 + .25 * blur(rng.standard_normal((n, n)), 2) * 5; h = blur(h, .9)
gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0); k = .9
v = np.stack([-gx * k, gy * k, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
b = np.clip((deep - np.percentile(deep, .5)) / (np.percentile(deep, 90) - np.percentile(deep, .5)), 0, 1); b = np.clip(b * .85 + blur(rng.standard_normal((n, n)), 22) * 78 * .06 + .09, 0, 1)
o = np.stack([v[..., 0] * .5 + .5, v[..., 1] * .5 + .5, b], -1); im = Image.fromarray((o * 255).astype('uint8')); im.save(sys.argv[1], quality=92, method=6) ; print(o.reshape(-1, 3).mean(0), o.reshape(-1, 3).std(0))
