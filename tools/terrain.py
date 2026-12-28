# Relief bake: formula terrain -> erosion -> assets/relief.png (height change, two bytes per 24 m cell) and assets/relief_n.webp (R,G = normal x,z; B = sky visibility)
# run from the asset workshop: python3 ../Aviator/tools/terrain.py   (needs ./erode built from tools/erode.c, node, and three for terrain.js's imports)
import subprocess, numpy as np, cv2, os
A = '/home/claude/Aviator'; B = '/tmp/bake'; os.makedirs(B, exist_ok=True)
nx, nz, cell = map(float, subprocess.run(['node', f'{A}/tools/terrain_dump.mjs'], check=True, capture_output=True, text=True).stdout.split()); nx, nz = int(nx), int(nz); LIM, UNIT = 260.0, 0.05
subprocess.run(['./erode', 'erode', f'{B}/h.f32', f'{B}/lock.u8', str(nx), str(nz), str(cell), str(int(nx * nz * 1.6)), f'{B}/e.f32'], check=True)
h = np.fromfile(f'{B}/h.f32', np.float32).reshape(nz, nx); e = np.fromfile(f'{B}/e.f32', np.float32).reshape(nz, nx); lock = np.fromfile(f'{B}/lock.u8', np.uint8).reshape(nz, nx)
free = cv2.GaussianBlur(cv2.erode(1 - lock, np.ones((9, 9), np.uint8)).astype(np.float32), (0, 0), 4) * (1 - lock)                       # the change fades in over about 200 m from anything locked
d = (e - h) * free; d = LIM * np.tanh(d / LIM); d = np.maximum(d, 3 - h) * (h >= 3)                                          # land stays land
q = np.round(d / UNIT).astype(np.int32) + 32768; cv2.imwrite(f'{A}/assets/relief.png', np.dstack([np.zeros_like(q), q & 255, q >> 8]).astype(np.uint8))   # red = high byte, green = low byte, in steps of 5 cm
final = h + (q - 32768).astype(np.float32) * UNIT; final.tofile(f'{B}/final.f32')
subprocess.run(['./erode', 'ao', f'{B}/final.f32', str(nx), str(nz), str(cell), f'{B}/ao.u8'], check=True); ao = np.fromfile(f'{B}/ao.u8', np.uint8).reshape(nz, nx)
gx = cv2.Sobel(final, cv2.CV_32F, 1, 0, ksize=3) / (8 * cell); gz = cv2.Sobel(final, cv2.CV_32F, 0, 1, ksize=3) / (8 * cell); l = np.sqrt(gx * gx + gz * gz + 1)
img = np.dstack([ao, np.clip(-gz / l * 127.5 + 127.5, 0, 255), np.clip(-gx / l * 127.5 + 127.5, 0, 255)]).astype(np.uint8)   # OpenCV order: B = sky visibility, G = normal z, R = normal x
cv2.imwrite(f'{A}/assets/relief_n.webp', img, [cv2.IMWRITE_WEBP_QUALITY, 90])
land = h > 3; print('land cells', int(land.sum()), 'change m: mean abs', float(np.abs(d[land]).mean()), 'min', float(d.min()), 'max', float(d.max()), 'sizes', os.path.getsize(f'{A}/assets/relief.png'), os.path.getsize(f'{A}/assets/relief_n.webp'))
assert np.abs(d[lock > 0]).max() == 0 and np.abs(d[land]).mean() > 1, 'bake did nothing, or touched a locked cell'
hs = cv2.resize(final, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA); sx = cv2.Sobel(hs, cv2.CV_32F, 1, 0) / (8 * 2 * cell); sz = cv2.Sobel(hs, cv2.CV_32F, 0, 1) / (8 * 2 * cell)
shade = np.clip((0.55 - sx * 1.2 - sz * 0.8) / np.sqrt(1 + sx * sx + sz * sz) * 1.5, 0, 1) * cv2.resize(ao, None, fx=0.5, fy=0.5).astype(np.float32) / 255; shade[hs < 1] = 0.25
cv2.imwrite(f'{B}/relief_view.jpg', (shade * 255).astype(np.uint8))
fx = cv2.Sobel(final, cv2.CV_32F, 1, 0) / (8 * cell); fz = cv2.Sobel(final, cv2.CV_32F, 0, 1) / (8 * cell); full = np.clip((0.55 - fx * 1.2 - fz * 0.8) / np.sqrt(1 + fx * fx + fz * fz) * 1.5, 0, 1) * ao / 255; cv2.imwrite(f'{B}/relief_full.jpg', (full[2700:3300, 700:1500] * 255).astype(np.uint8))                                                          # shaded relief of the whole world, to look at
