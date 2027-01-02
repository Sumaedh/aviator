# The lines a feeling draws on a face: python3 folds.py assets/people/folds.webp. Once for every head (they share one layout; the picture covers .33 to .67 across and .12 to .46 down): red the forehead when the brows go up, green between the brows when they come down, blue round eyes and mouth in a smile. 0.5 is smooth skin, less is a crease.
import sys, numpy as np
from PIL import Image
S = 512; U0, V0, W = .33, .12, .34; rng = np.random.default_rng(11); Y, X = np.mgrid[:S, :S]; h = np.zeros((S, S, 3)); px = lambda p: ((np.asarray(p, float) / 900 - [U0, V0]) / W * S)
def crease(ch, P, w, g, tip=.15):
    P = px(P); u = np.linspace(0, 1, len(P)); c = np.polyfit(u, P, min(3, len(P) - 1)); w = w / 900 / W * S; d = np.full((S, S), 9e9); a = np.zeros((S, S)); wob = np.cumsum(rng.normal(0, .35, 120)); wob -= np.linspace(wob[0], wob[-1], 120)
    for k, t in enumerate(np.linspace(0, 1, 120)):
        x, y = [np.polyval(c[:, i], t) for i in (0, 1)]; y += wob[k] * .25 * (ch == 0); q = (X - x) ** 2 + (Y - y) ** 2; on = q < d; d = np.where(on, q, d); a = np.where(on, g * np.clip(min(t, 1 - t) / tip, 0, 1) ** .6, a)
    h[..., ch] = np.minimum(h[..., ch], -a * np.exp(-d / (2 * w * w))) + .0; h2[..., ch] = np.maximum(h2[..., ch], a * .45 * np.exp(-d / (2 * (w * 3.2) ** 2)))
h2 = np.zeros_like(h); both = lambda ch, P, *a, **k: (crease(ch, P, *a, **k), crease(ch, [(900 - x, y) for x, y in P], *a, **k))
for v, g, l in ((139, .5, 62), (155, .85, 78), (171, 1., 84), (187, .75, 72)):
    both(0, [(450 - l, v + 5), (450 - l * .6, v - 2), (450 - l * .25, v), (448, v + 3)], 1.5, g, tip=.25)
crease(0, [(425, 163), (450, 166), (474, 163)], 1.2, .5); both(1, [(440, 214), (442, 226), (440, 240), (436, 249)], 1.5, 1.); both(1, [(431, 219), (434, 228), (433, 238)], 1.2, .5); crease(1, [(437, 255), (450, 252), (463, 255)], 1.2, .6)
for P, w, g in (([(359, 252), (348, 247), (337, 244)], .9, .5), ([(359, 256), (346, 255), (334, 256)], .9, .62), ([(360, 260), (348, 263), (337, 268)], .9, .6), ([(363, 264), (353, 271), (344, 279)], .9, .42), ([(366, 268), (380, 276), (398, 277), (414, 270)], 1.6, .4)): both(2, P, w, g, tip=.45)
both(2, [(421, 309), (410, 325), (401, 343), (396, 362)], 3.0, 1., tip=.4); both(2, [(399, 366), (393, 378), (392, 390)], 2.2, .35, tip=.5)
o = np.clip(.5 + (h + h2) * .5, 0, 1); e = np.minimum(np.minimum(X, S - 1 - X), np.minimum(Y, S - 1 - Y))[..., None]; o = np.where(e < 2, .5, o); Image.fromarray((o * 255).round().astype('uint8')).save(sys.argv[1], quality=90, method=6)
