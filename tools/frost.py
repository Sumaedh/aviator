# Frost on a pane, grown: Kobayashi's phase field (water that freezes, warms what lies next to it, and so sends out needles with needles on them), from seeds along the frame inward.
#   python3 frost.py <out.webp>      red: when each point froze (0 first, 1 never), green: how thick the ice stands there. Needs numpy, scipy and numba; five minutes.
import sys, numpy as np
from numba import njit, prange
from scipy.ndimage import distance_transform_edt
from PIL import Image
W, H, STEPS = 2304, 1296, 9000

@njit(parallel=True, fastmath=True)
def grow(p, T, way, came, steps, seed):
    h, w = p.shape; ex = np.zeros_like(p); ey = np.zeros_like(p); e2 = np.zeros_like(p); dx = 0.03; dt = 1.8e-4; tau = 3e-4; eps = 0.01; np.random.seed(seed)
    for n in range(steps):
        for y in prange(1, h - 1):
            for x in range(1, w - 1):
                gx = (p[y, x + 1] - p[y, x - 1]) / (2 * dx); gy = (p[y + 1, x] - p[y - 1, x]) / (2 * dx)
                if gx == 0 and gy == 0: e2[y, x] = eps * eps; ex[y, x] = ey[y, x] = 0; continue
                a = 6 * (np.arctan2(gy, gx) - way[y, x]); e = eps * (1 + 0.04 * np.cos(a)); d = -eps * 0.04 * 6 * np.sin(a); e2[y, x] = e * e; ex[y, x] = -e * d * gy; ey[y, x] = e * d * gx
        for y in prange(2, h - 2):
            for x in range(2, w - 2):
                q = p[y, x]; E = e2[y, x]
                lap = (p[y, x + 1] + p[y, x - 1] + p[y + 1, x] + p[y - 1, x] - 4 * q) / (dx * dx); m = 0.9 / np.pi * np.arctan(10 * (1 - T[y, x]))
                f = (ex[y, x + 1] - ex[y, x - 1] + ey[y + 1, x] - ey[y - 1, x]) / (2 * dx) + E * lap + ((e2[y, x + 1] - e2[y, x - 1]) * (p[y, x + 1] - p[y, x - 1]) + (e2[y + 1, x] - e2[y - 1, x]) * (p[y + 1, x] - p[y - 1, x])) / (4 * dx * dx) + q * (1 - q) * (q - 0.5 + m + 0.012 * (np.random.random() - 0.5) * 10)
                came[1, y, x] = f / tau * dt
        for y in prange(2, h - 2):
            for x in range(2, w - 2):
                d = came[1, y, x]; q = p[y, x]; p[y, x] = q + d
                came[2, y, x] = T[y, x] + dt * (T[y, x + 1] + T[y, x - 1] + T[y + 1, x] + T[y - 1, x] - 4 * T[y, x]) / (dx * dx) + HEAT * d
                if q < 0.5 and p[y, x] >= 0.5 and came[0, y, x] > steps: came[0, y, x] = n
        for y in prange(2, h - 2):
            for x in range(2, w - 2): T[y, x] = came[2, y, x]
HEAT = 1.75
if __name__ == '__main__':
    rng = np.random.default_rng(9); p = np.zeros((H, W)); T = np.zeros((H, W)); came = np.zeros((3, H, W)); came[0] = STEPS + 1e6; yy, xx = np.mgrid[:H, :W]; way = np.zeros((H, W)); near = np.full((H, W), 1e9)
    for t in rng.uniform(0, 2 * (W + H), 150):   # where it starts is left to chance, and so is which way each crystal lies
        x, y = (t, 6) if t < W else (W - 7, t - W) if t < W + H else (2 * W + H - t, H - 7) if t < 2 * W + H else (6, 2 * (W + H) - t); d = np.hypot(xx - x, yy - y); m = d < near; near[m] = d[m]; way[m] = rng.uniform(0, np.pi / 3); m = d < rng.uniform(2, 5); p[m] = 1; came[0][m] = 0
    grow(p, T, way, came, STEPS, 5); t = came[0]; ice = t < STEPS; print('frozen', ice.mean(), 'middle', ice[H // 3:-H // 3, W // 3:-W // 3].mean())
    thick = np.clip(distance_transform_edt(ice) / 7, 0, 1) ** 0.7; red = np.where(ice, t / STEPS * 0.94, 1); a = (np.dstack([red, thick, 0 * red])[6:-6, 6:-6] * 255 + 0.5).astype('u1')
    Image.fromarray(a).resize((1536, 864), Image.LANCZOS).save(sys.argv[1], quality=84, method=6)
