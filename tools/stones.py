# Two more layers for the ground (pack.js lays them after ground.webp and cliff.webp): the stones of a river's bank, and the cracked, stony floor of a desert. Photographs by Poly Haven (CC0): ganges_river_pebbles, dry_ground_rocks.
#   python3 -I tools/stones.py <folder with <name>.jpg, 1k diffuse> <assets/stones.webp>      then tools/pocket.py
import sys, numpy as np
from PIL import Image, ImageFilter
D, OUT = sys.argv[1:]; T = 1024; lin = lambda s: np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4); srgb = lambda l: np.where(l <= .0031308, l * 12.92, 1.055 * np.clip(l, 0, None) ** (1 / 2.4) - .055); big = Image.new('RGB', (2 * T, T))
for i, n in enumerate(['ganges_river_pebbles', 'dry_ground_rocks']):   # in linear light, evened out across the frame, a quarter in the middle like every layer of ground.webp
    a = lin(np.asarray(Image.open(f'{D}/{n}.jpg').convert('RGB').resize((T, T), Image.LANCZOS), dtype=np.float32) / 255); m = Image.fromarray(np.clip(np.tile(a.mean(2), (3, 3)) / a.mean() * 100, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(120)); l = np.asarray(m, dtype=np.float32)[T:2 * T, T:2 * T] + 1
    a = a * (l.mean() / l)[..., None]; a = np.clip(a * (.25 / a.reshape(-1, 3).mean(0)), 0, 1); print(n, 'spread', round(float(a.mean(2).std() / .25), 3)); big.paste(Image.fromarray(np.clip(srgb(a) * 255 + .5, 0, 255).astype(np.uint8)), (i * T, 0))
big.save(OUT, quality=80, method=6)
