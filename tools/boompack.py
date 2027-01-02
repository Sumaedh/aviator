# Packs the lit books of boomlight.py for the game: eight grey pictures a frame (WebP keeps grey sharp and colour not), six frames to a sheet.
#   python3 boompack.py <folder with the .npy and .json> <assets/smoke>      writes 0.webp, 1.webp ... and books.json
# Stored: light as sqrt(x * LIFT), cover as it is, fire as sqrt(fire / the frame's brightest), which is kept in the list (peak).
import sys, os, json, glob
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); N, ROWS, LIFT, Q = 256, 6, 2.2, 68
BOOKS = [('burst', 60, 4.2, 1.7), ('blast', 60, 6.0, 1.7), ('billow', 40, 6.5, 1.2), ('flame', 48, 3.2, 1.0), ('splash', 44, 3.8, 1.3)]   # name, frames, seconds, early (as in boom.py)
books, tiles = {}, []; old = json.load(open(f'{out}/books.json')) if os.path.exists(f'{out}/books.json') else None
for name, n, secs, early in BOOKS:
    files = sorted(glob.glob(f'{src}/{name}_*.npy')); P = [np.load(f).astype('f4') for f in files]; info = json.load(open(f'{src}/{name}.json')); wide = info['wide']
    if not P: books[name] = old['books'][name]; assert books[name]['at'] * 8 >= len(tiles) and books[name]['at'] % ROWS == 0, 'a book that is not made anew keeps its sheets: only the first ones can be replaced alone'; continue
    if name == 'flame': k = len(P) - n; P = [P[i + k] if i < n - k else P[i + k] * (1 - w) + P[i + k - n] * w for i in range(n) for w in [(i - n + k + 1) / (k + 1)]]; wide = wide[:n]   # the last frames run over into the ones before the first: it goes round without a jump
    peak = []; books[name] = dict(at=len(tiles) // 8, n=len(P), secs=secs, early=early, tall=round(info['tall'], 4), wide=wide[:len(P)], peak=peak)
    for a in P:
        e = max(float(np.percentile(a[..., 7], 99.8)), 1e-3); peak.append(round(e, 3)); a = np.concatenate([np.sqrt(np.clip(a[..., :6] * LIFT, 0, 1)), np.clip(a[..., 6:7], 0, 1), np.sqrt(np.clip(a[..., 7:] / e, 0, 1))], 2)
        H, W = a.shape[:2]; x = np.minimum(np.arange(W), np.arange(W)[::-1]) / 5; y = np.arange(H) / 5; a = a * np.clip(np.minimum(x[None], y[:, None]), 0, 1)[..., None]   # nothing reaches a tile's rim, or its cut edge would show
        tiles += [Image.fromarray((np.clip(a[..., c], 0, 1) * 255 + 0.5).astype('u1')).resize((N, N), Image.LANCZOS) for c in (0, 1, 2, 6, 3, 4, 5, 7)]   # right, above, behind, cover; left, below, front, fire
total = 0
for s in range(0, len(tiles), 8 * ROWS):
    im = Image.new('L', (N * 8, N * ROWS))
    for i, t in enumerate(tiles[s:s + 8 * ROWS]): im.paste(t, (i % 8 * N, i // 8 * N))
    p = f'{out}/{s // (8 * ROWS)}.webp'; im.convert('RGB').save(p, quality=Q, method=6); total += os.path.getsize(p)
json.dump(dict(rows=ROWS, frames=max(b['at'] + b['n'] for b in books.values()), books=books), open(f'{out}/books.json', 'w'), separators=(',', ':')); print({k: (b['at'], b['n']) for k, b in books.items()}, 'sheets', -(-len(tiles) // (8 * ROWS)), total // 1024, 'kB')
