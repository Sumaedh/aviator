# The fjord of the last flight: a real one (Lofoten), drawn together to half its width and led round a bend.  python fjland.py
import numpy as np, cv2
from scipy.spatial import cKDTree
D = np.load('dem/reine.npz'); H, C = cv2.GaussianBlur(D['h'], (0, 0), .8), float(D['cell']); n = H.shape[0]
SQ, BEND, S0, S1 = .5, -42., 650., 1900.
s = np.arange(-1500, 9000, 5.); u = np.clip((s - S0) / (S1 - S0), 0, 1); th = np.radians(BEND * u * u * (3 - 2 * u)); px = np.cumsum(np.sin(th)) * 5.; py = np.cumsum(np.cos(th)) * 5.; k = np.searchsorted(s, 0); px -= px[k]; py -= py[k]
ys = np.array([-1600, -800, 0, 800, 1600, 2000, 2400, 2800, 3200, 3600]); cs = np.array([1950, 1600, 1290, 1130, 948, 799, 640, 460, 340, 320]); c = np.interp(s, ys, cs); c = cv2.GaussianBlur(c[None].astype('f4'), (0, 0), 40)[0]
np.savez('dem/way.npz', s=s, x=px, y=py, th=th)
cell = 5.; x0, x1, y0, y1 = -5200, 1300, -500, 6600; X, Y = np.meshgrid(np.arange(x0, x1, cell), np.arange(y0, y1, cell)); _, i = cKDTree(np.c_[px, py]).query(np.c_[X.ravel(), Y.ravel()], workers=2); i = i.reshape(X.shape); d = (X - px[i]) * np.cos(th[i]) - (Y - py[i]) * np.sin(th[i]); along = s[i] + (X - px[i]) * np.sin(th[i]) + (Y - py[i]) * np.cos(th[i])
sm = lambda a, r: cv2.GaussianBlur(a.astype('f4'), (0, 0), r)
SS = np.where(along > 3250, 6500 - along, along); XX = np.interp(SS, s, c) + d / SQ; Z = cv2.remap(H, (XX / C + n / 2).astype('f4'), (n / 2 - SS / C).astype('f4'), cv2.INTER_CUBIC); Z = sm(Z, 1.2); sea = sm(Z < .5, 1.5)
def noise(size, seed): r = np.random.default_rng(seed); g = r.standard_normal((int((y1 - y0) / size) + 4, int((x1 - x0) / size) + 4)).astype('f4'); return cv2.remap(g, ((X - x0) / size + 1).astype('f4'), ((Y - y0) / size + 1).astype('f4'), cv2.INTER_CUBIC)
gy, gx = np.gradient(sm(Z, 18 / cell), cell); sl = np.hypot(gx, gy); steep = np.clip((sl - .35) / .9, 0, 1.3); q = np.zeros_like(Z); size, amp, w, k = 130., 20., 1, 0
while size > cell * 2.2: r = np.clip(1 - 2 * np.abs(noise(size, 10 + k)) / 1.6, -1, 1); q += amp * w * r; w = np.clip(.55 + .45 * r, 0, 1); size /= 1.93; amp /= 1.75; k += 1
strat = 5 * np.abs(((Z + 26 * noise(700, 71) + 9 * noise(160, 72)) / 34) % 1 - .5); Z2 = Z + q * steep + (strat - 1.2) * 3.2 * np.clip(steep - .25, 0, 1) + np.where(sl < .5, noise(60, 90) * 1.2 + noise(21, 91) * .5, 0) * np.clip(Z / 20, 0, 1)
Z2 = np.where(sea > .5, -25 * (sea - .5) * 2 - 1.5, Z2 * np.clip(1.15 - sea * 2, .05, 1) + .8); np.savez('dem/fj.npz', x=X[0].astype('f4'), y=Y[:, 0].astype('f4'), z=Z2.astype('f4')); print(Z2.shape, Z2.max())
im = cv2.applyColorMap(np.clip(Z2 / 800 * 255, 0, 255).astype('u1'), cv2.COLORMAP_TURBO); im[Z2 < 0] = 0
for a in range(0, 9000, 250): j = np.searchsorted(s, a); cv2.circle(im, (int((px[j] - x0) / cell), int((py[j] - y0) / cell)), 5, (255, 255, 255), -1)
cv2.imwrite('out/_s.jpg', cv2.resize(im[::-1], None, fx=.6, fy=.6, interpolation=cv2.INTER_AREA))
