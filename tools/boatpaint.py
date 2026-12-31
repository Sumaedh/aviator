# The pictures the boats wear: python3 boatpaint.py <folder with tex/green_metal_rust.jpg, blue_metal_plate.jpg, weathered_planks.jpg (Poly Haven, 1k)>
# paint.png 6 m of painted steel that repeats (light grey: a boat's colour multiplies it), planks.png 2 m of deck, kit.png everything that comes once (KIT in boats.py says where).
import sys, numpy as np, cv2
D = sys.argv[1]; N = 1024; rng = np.random.default_rng(5)
rd = lambda n: cv2.imread(f'{D}/tex/{n}.jpg').astype(np.float32) / 255
def noise(cell, seed, w=N, h=N):   # repeats
    r = np.random.default_rng(seed); a = r.random((h // cell, w // cell)).astype(np.float32); a = np.pad(a, 2, mode='wrap'); b = cv2.resize(a, None, fx=cell, fy=cell, interpolation=cv2.INTER_CUBIC); return b[2 * cell:2 * cell + h, 2 * cell:2 * cell + w]
save = lambda n, a: cv2.imwrite(f'{D}/{n}.png', np.clip(a * 255, 0, 255).astype(np.uint8))
# --- paint: flat colour gone chalky, plates with their welds, scratches from the photograph, rust that starts at a point and runs down
steel = rd('blue_metal_plate').mean(2); fine = steel - cv2.GaussianBlur(steel, (0, 0), 9); fine = np.maximum(fine, -.05)
g = rd('green_metal_rust'); rust = np.clip((g[..., 2] - g[..., 1] * 1.02) * 7, 0, 1); rough = g.mean(2) - cv2.GaussianBlur(g.mean(2), (0, 0), 7)
v = .86 + .06 * (noise(256, 1) - .5) + .07 * (noise(64, 2) - .5) + .05 * (noise(16, 3) - .5) + .5 * fine + .35 * rough
run = np.zeros((N, N), np.float32)
for i in range(90):   # streaks
    x, y, l, w = rng.integers(N), rng.integers(N), int(rng.integers(40, 260)), rng.uniform(1.2, 5); a = rng.uniform(.12, .5) ** 1.3
    for k in range(l): run[(y + k) % N, np.arange(int(x - 3 * w), int(x + 3 * w)) % N] += a * (1 - k / l) ** 1.5 * np.exp(-((np.arange(int(x - 3 * w), int(x + 3 * w)) - x) / w) ** 2)
run = cv2.GaussianBlur(np.tile(run, (3, 3)), (0, 0), 1.2)[N:2 * N, N:2 * N] * (.6 + .8 * noise(32, 7))
spots = np.zeros((N, N), np.float32)
for i in range(5): spots = np.maximum(spots, np.roll(np.rot90(rust, i), (int(rng.integers(N)), int(rng.integers(N))), (0, 1)) * (.9 if i < 3 else .6))
for x in (0, 341, 682): v[:, x:x + 3] -= .1; v[:, (x + 3) % N:(x + 5) % N] += .05
for y in (0, 341, 682): v[y:y + 3] -= .08; v[y + 3:y + 5] += .04
k = np.clip(run + spots, 0, 1)[..., None]; save('paint', v[..., None] * np.array([1, 1, 1.0]) * (1 - k) + k * np.array([.08, .19, .40]) * (.7 + .6 * noise(8, 9))[..., None])
p = rd('weathered_planks'); m = p.mean((0, 1)); save('planks', np.clip(((p - m) * 1.0 + m * .55 + p.mean() * .75) * 1.36, 0, 1))   # paler: salt and sun
# --- kit: B, G, R, A
K = np.zeros((N, N, 4), np.float32); K[..., 3] = 1; K[..., :3] = .5
def put(x, y, w, h, img, a=1): K[y:y + h, x:x + w, :3] = img if np.ndim(img) == 3 else np.dstack([img] * 3) if np.ndim(img) == 2 else np.array(img); K[y:y + h, x:x + w, 3] = a
def corr(w, h, n, seed):   # the side of a container: pressed ribs in a frame
    x = (np.arange(w) + .5) / w * n % 1; rib = np.clip(np.interp(x, [0, .12, .38, .5, .62, .88, 1], [.52, .52, .92, .98, .9, .56, .52]), 0, 1); a = np.tile(rib, (h, 1)) * (.9 + .16 * noise(16, seed)[:h, :w]); b = max(2, h // 26); a[:b] = .85; a[-b:] = .7; a[:, :b] = .85; a[:, -b:] = .78; a[b:b + 2] *= .6; a[-b - 2:-b] *= .6
    im = np.dstack([a] * 3); r = np.clip((noise(8, seed + 1)[:h, :w] - .84) * 6, 0, 1) * .5; r[-b * 3:] *= 1.6; r = np.clip(r, 0, .8)[..., None]; return im * (1 - r) + r * np.array([.09, .2, .38])
put(0, 0, 512, 110, corr(512, 110, 38, 11)); put(0, 110, 512, 110, corr(512, 110, 38, 21)); put(0, 220, 512, 110, corr(512, 110, 44, 31) * .92)
end = corr(110, 110, 9, 41); put(622, 0, 110, 110, end)
door = np.full((110, 110), .86, np.float32) * (.92 + .14 * noise(16, 51)[:110, :110]); door[:4] = .75; door[-5:] = .6; door[:, :4] = .75; door[:, -4:] = .7; door[:, 54:57] = .25
for x in (16, 38, 71, 93): door[4:-5, x:x + 2] = 1; door[4:-5, x + 2] = .4; door[62:66, x - 3:x + 6] = .3
for y in (28, 55, 82): door[y] *= .75
put(512, 0, 110, 110, door)
for i in range(8):   # panes, each with a number of its own in alpha: they light up one by one
    a = np.linspace(.32, .12, 128)[:, None] * np.ones((1, 64)); a[:, :3] = a[:, -3:] = .1; put(i * 64, 330, 64, 128, a[..., None] * np.array([1.1, 1, .9]), (130 + i * 6) / 255)
def text(x, y, w, h, s, size, thick): t = np.zeros((h, w), np.uint8); (tw, th), _ = cv2.getTextSize(s, cv2.FONT_HERSHEY_DUPLEX, size, thick); cv2.putText(t, s, ((w - tw) // 2, (h + th) // 2), cv2.FONT_HERSHEY_DUPLEX, size, 255, thick, cv2.LINE_AA); put(x, y, w, h, .9, 1); K[y:y + h, x:x + w, 3] = np.where(t > 110, 1, .45)
text(512, 112, 256, 100, 'SK 47', 2.4, 9); text(768, 112, 256, 100, 'SK 112', 2.1, 9)
# rope and net: many thin strands laid over one another, light above dark
def tangle(w, h, n, cols, seed, width=2, curl=.5):
    r = np.random.default_rng(seed); im = np.full((h, w, 3), .03, np.float32)
    for i in range(n):
        q = r.random(2) * (w, h); a = r.random() * 6.28; pts = [q]
        for _ in range(26): a += r.normal(0, curl); q = q + 9 * np.array([np.cos(a), np.sin(a)]); pts.append(q)
        c = np.array(cols[r.integers(len(cols))]) * (.35 + .65 * i / n) * r.uniform(.8, 1.15)
        for ox in (0, -w, w):
            for oy in (0, -h, h): cv2.polylines(im, [np.int32((np.array(pts) + (ox, oy)) * 16)], False, tuple(float(x) for x in c), width, cv2.LINE_AA, 4)
    return im
put(512, 512, 512, 512, tangle(512, 512, 1500, [(.42, .46, .1), (.36, .5, .16), (.5, .4, .08), (.2, .42, .5)], 3))   # a trawl: green and blue, some orange
rope = np.zeros((256, 256), np.float32); yy, xx = np.mgrid[:256, :256]; rope = .5 + .3 * np.sin(yy / 256 * 2 * np.pi * 12) ; rope *= .75 + .25 * np.sin((xx * .5 + yy) / 256 * 2 * np.pi * 32); put(512, 212, 256, 256, np.clip(rope, .1, 1)[..., None] * np.array([.42, .58, .68]))
# sailcloth: panels with their seams, tapes at the edges
s = .93 + .035 * (noise(64, 61)[:512, :512] - .5) + .03 * (noise(8, 62)[:512, :512] - .5)
for y in range(0, 512, 56): s[y:y + 2] -= .1; s[y + 5:y + 6] -= .06
s[:8] -= .07; s[-8:] -= .07; s[:, :8] -= .07; s[:, -8:] -= .07; put(0, 512, 512, 512, s[..., None] * np.array([.93, .98, 1]))
# lifebuoy orange and white, warning stripes, and a plain white corner
put(768, 212, 128, 128, np.where(((np.arange(128) // 32) % 2)[None, :, None] > 0, np.array([.9, .92, .93]), np.array([.05, .22, .85])) * np.ones((128, 1, 1))); put(896, 212, 128, 128, 1.)
cv2.imwrite(f'{D}/kit.png', np.clip(K * 255, 0, 255).astype(np.uint8)); print('ok')
