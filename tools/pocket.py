# Everything a phone fetches in a smaller copy: the picture sets of pack.js and the ground's photographs at half the size in each direction. Writes assets/pocket/; run it again whenever one of those sets has changed (tests/look.mjs compares the counts).
#   python3 tools/pocket.py            about two minutes
import os, glob
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
A = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets')
def half(f):
    im = Image.open(f); to = os.path.join(A, 'pocket', os.path.relpath(f, A)); os.makedirs(os.path.dirname(to), exist_ok=True)
    k = im.resize((im.width // 2, im.height // 2), Image.BOX) if max(im.size) > 512 else im      # a box, not a sharper filter: many of these hold numbers, and those must not overshoot
    k.save(to, 'WEBP', quality=86, alpha_quality=100, method=6, exact=True); return os.path.getsize(f), os.path.getsize(to)
if __name__ == '__main__':
    with ProcessPoolExecutor(3) as ex:
        for s in ('shore/*', 'stock/*', 'trees/*', 'crowd/*', 'smoke/*', 'ground', 'cliff', 'stones'):
            r = list(ex.map(half, sorted(glob.glob(f'{A}/{s}.webp')))); print(s, len(r), f'{sum(a for a, _ in r) / 1e6:.2f} MB, in the pocket {sum(b for _, b in r) / 1e6:.2f} MB')
