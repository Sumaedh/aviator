"""The wool of Pike's blanket (blanket.py): a tartan rug of nobody's clan, woven thread by thread in 2/2 twill. python3 rug.py <out.webp>   (32 cm of it, repeats)"""
import sys; import numpy as np; from PIL import Image, ImageFilter
R, G, N, C = (128, 34, 30), (30, 52, 41), (26, 33, 56), (206, 192, 160); rnd = np.random.default_rng(4)
half = [C] * 2 + [R] * 24 + [G] * 3 + [R] * 4 + [G] * 15 + [N] * 12 + [G] * 4; sett = np.array(half + half[::-1], float); T = np.tile(sett, (2, 1)); n = len(T); K = 1024 // n
i, j = np.meshgrid(np.arange(n * K), np.arange(n * K)); a, b = i // K, j // K; warp = (a + b) % 4 < 2; ya = 1 + .09 * rnd.standard_normal(n); yb = 1 + .09 * rnd.standard_normal(n)
P = np.where(warp[..., None], T[a] * ya[a][..., None], T[b] * yb[b][..., None]); across = np.where(warp, i % K, j % K) / (K - 1) * 2 - 1; along = ((np.where(warp, j, i) + np.where(warp, i // K, j // K) * K) % (4 * K)) / (4 * K)
P *= (1.12 - .42 * across ** 2)[..., None] * (1 - .16 * np.cos(along * 2 * np.pi) ** 2)[..., None]; f = rnd.standard_normal(P.shape[:2]); f = np.real(np.fft.ifft2(np.fft.fft2(f) * np.exp(-((np.fft.fftfreq(n * K)[:, None] * 5) ** 2 + (np.fft.fftfreq(n * K)[None] * 5) ** 2)))); f /= f.std()
P = P * (1 + .07 * f[..., None]) + 7 + 3 * f[..., None]; im = Image.fromarray(np.clip(P, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.5)).resize((768, 768), Image.LANCZOS); im.save(sys.argv[1], quality=78); print(im.size)
