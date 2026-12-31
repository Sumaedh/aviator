# Real heights (Lofoten, terrain tiles) made finer: python land.py <out> x0 x1 y0 y1 cell  (metres round the middle of reine.npz)
import sys, numpy as np, cv2
D = np.load('dem/reine.npz'); H, C = D['h'], float(D['cell']); n = H.shape[0]
out, x0, x1, y0, y1, cell = sys.argv[1], *map(float, sys.argv[2:7]); rng = np.random.default_rng(4)
X, Y = np.meshgrid(np.arange(x0, x1, cell), np.arange(y0, y1, cell)); mx, my = (X / C + n / 2).astype('f4'), (n / 2 - Y / C).astype('f4'); Hs = cv2.GaussianBlur(H, (0, 0), .8); Z = cv2.remap(Hs, mx, my, cv2.INTER_CUBIC)
def noise(size, seed):   # smooth value noise, one octave, by enlarging dots
    r = np.random.default_rng(seed); w, h = int((x1 - x0) / size) + 4, int((y1 - y0) / size) + 4; g = r.standard_normal((h, w)).astype('f4'); return cv2.remap(g, ((X - x0) / size + 1).astype('f4'), ((Y - y0) / size + 1).astype('f4'), cv2.INTER_CUBIC)
gy, gx = np.gradient(cv2.GaussianBlur(Z, (0, 0), 18 / cell), cell); sl = np.hypot(gx, gy); steep = np.clip((sl - .35) / .9, 0, 1.3)
d = np.zeros_like(Z); size, amp = 110., 15.   # ridged: sharp crests, as frost leaves them; more of it where it is steep
k = 0; w = 1
while size > cell * 2.2: r = 1 - 2 * np.abs(noise(size, 10 + k)) / 1.6; r = np.clip(r, -1, 1); d += amp * w * r; w = np.clip(.55 + .45 * r, 0, 1); size /= 1.93; amp /= 1.75; k += 1
strat = 5 * np.abs(((Z + 26 * noise(700, 71) + 9 * noise(160, 72)) / 34) % 1 - .5) ; Z2 = Z + d * steep + (strat - 1.2) * 3.2 * np.clip(steep - .25, 0, 1)
Z2 += np.where(sl < .5, noise(60, 90) * 1.2 + noise(21, 91) * .5, 0) * np.clip(Z / 20, 0, 1)
sea = cv2.remap(cv2.GaussianBlur((H < .5).astype('f4'), (0, 0), 1), mx, my, cv2.INTER_LINEAR); Z2 = np.where(sea > .5, -25 * (sea - .5) * 2 - 1.5, Z2 * np.clip(1.15 - sea * 2, .05, 1) + .8); np.savez(out, x=X[0].astype('f4'), y=Y[:, 0].astype('f4'), z=Z2.astype('f4')); print(Z2.shape, Z2.max())
