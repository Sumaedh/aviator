# Adds a fifth row to the ground sheet: apron concrete and old asphalt. Photographs by Poly Haven (CC0): asphalt_04, gravel_concrete_03, asphalt_02.
#   python3 -I ground_add.py <folder with the 1k diffuse pictures> <assets/ground.webp>
import sys, numpy as np
from PIL import Image, ImageFilter
D, OUT = sys.argv[1:]; T = 1024
lin = lambda s: np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4); srgb = lambda l: np.where(l <= 0.0031308, l * 12.92, 1.055 * np.clip(l, 0, None) ** (1 / 2.4) - 0.055)
def pic(n):   # in linear light, evened out across the frame, wrapping round so that it still repeats
    a = lin(np.asarray(Image.open(f'{D}/{n}.jpg').convert('RGB').resize((T, T), Image.LANCZOS), dtype=np.float32) / 255); m = Image.fromarray(np.clip(np.tile(a.mean(2), (3, 3)) / a.mean() * 100, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(200)); l = np.asarray(m, dtype=np.float32)[T:2 * T, T:2 * T] + 1; return a * (l.mean() / l)[..., None]
con, wash, old = pic('asphalt_04'), pic('gravel_concrete_03'), pic('asphalt_02'); w = wash.mean(2); con = con * (0.55 + 0.45 * w / w.mean())[..., None]
sheet = Image.open(OUT).convert('RGB').crop((0, 0, 2 * T, 4 * T)); big = Image.new('RGB', (2 * T, 5 * T)); big.paste(sheet)
for i, a in enumerate([con, old]): a = np.clip(a * (0.25 / a.reshape(-1, 3).mean(0)), 0, 1); print(['concrete', 'old asphalt'][i], 'spread', round(float(a.mean(2).std() / 0.25), 3)); big.paste(Image.fromarray(np.clip(srgb(a) * 255 + 0.5, 0, 255).astype(np.uint8)), (i * T, 4 * T))
big.save(OUT, quality=80, method=6)
