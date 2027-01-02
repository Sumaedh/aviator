# Two heads whose picture of where hair grows (blue of head_orm; red is skin) was wrong, mended: python3 hairmask.py <pilot3|rook> <in.glb> <out.glb>, from the file before release 89
# pilot3: a hole at the crown, drawn as a patch of bare skin. rook: full of holes, and at the temples neither hair nor skin; his is read anew from how dark the painted hair is
import json, struct, sys, io
import numpy as np
from PIL import Image, ImageFilter
who, src, out = sys.argv[1:4]
d = open(src, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]; V = j['bufferViews']
def view(name): im = next(i for i in j['images'] if i['name'].endswith(name)); v = V[im['bufferView']]; o = v.get('byteOffset', 0); return im['bufferView'], Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB')
at, orm = view('head_orm'); a = np.asarray(orm).copy(); N = a.shape[0]; y, x = np.mgrid[0:N, 0:N] / N
step = lambda lo, hi, t: (lambda s: s * s * (3 - 2 * s))(np.clip((t - lo) / (hi - lo), 0, 1))
if who == 'pilot3':
  hole = ((x > .35) & (x < .42) | (x > .58) & (x < .65)) & (y > .003) & (y < .07) & (a[..., 2] < 230); a[hole] = (0, 192, 255); print('hole points', hole.sum())
else:
  c = view('head_color')[1]; L = lambda r: np.asarray(c.convert('L').filter(ImageFilter.GaussianBlur(r)).resize((N, N), 1)) / 255
  skin = np.median(L(8)[(abs(x - .5) < .05) & (abs(y - .19) < .02)]); dark = 1 - step(.4, .85, L(c.size[0] / 340) / skin)
  side = abs(x - .501); scalp = 1 - step(.2, .215, y - .17 * step(.11, .15, side)); scalp *= step(.95, 1.1, np.hypot((side - .247) / .045, (y - .35) / .085)) * (side < .25)
  old = a / 255; hair = np.where(y < .11, np.maximum(dark, 1 - step(.3, .6, old[..., 0])), dark); new = old[..., 2] * (1 - scalp) + hair * scalp
  a[..., 2] = new * 255; a[..., 0] = (old[..., 0] * (1 - scalp) + (1 - hair) * scalp) * 255; a[..., 1] = np.where((scalp > .5) & (new > .5), 192, a[..., 1]); print('skin is', round(float(skin), 3), 'bright, points of scalp', (scalp > 0).sum())
f = io.BytesIO(); Image.fromarray(a).save(f, 'WEBP', quality=92, method=6); new = f.getvalue(); parts = []; off = 0
for i, w in enumerate(V):
  e = w.get('extensions', {}).get('EXT_meshopt_compression') or w; o = e.get('byteOffset', 0); q = new if i == at else b[o:o + e['byteLength']]; e['byteOffset'] = off; e['byteLength'] = len(q); q += b'\0' * (-len(q) % 4); parts.append(q); off += len(q)
B = b''.join(parts); j['buffers'][0]['byteLength'] = len(B); J = json.dumps(j, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(B)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(B), b'BIN\0') + B); print('was', len(d), 'is', 28 + len(J) + len(B))
