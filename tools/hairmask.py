# Two heads whose picture of where hair grows (blue of head_orm; red is skin) was wrong, mended: python3 hairmask.py <pilot3|rook> <in.glb> <out.glb>, from the file before release 89
# gaps (release 92): any head, after the others: python3 hairmask.py gaps <in.glb> <out.glb>. Points that were neither hair nor skin were drawn as cloth, a grey band along the hairline
# ines, irena, sabre, bess (release 92): hair that hangs down or is put up lies in pieces of its own in the lower half of the picture, and the mask had left out most of them: drawn as cloth, with a hole where the eye's gloss lay over one.
# They want a fourth argument, the head's shape as JSON { p, t, i } (positions, places in the picture, triangles), written out from a running page: the geometry of the figure's `hi_2`. Lengthened teeth-white that had run over hair is taken back in head_color too
# pilot3: a hole at the crown, drawn as a patch of bare skin. rook: full of holes, and at the temples neither hair nor skin; his is read anew from how dark the painted hair is
import json, struct, sys, io
import numpy as np
from PIL import Image, ImageFilter
who, src, out = sys.argv[1:4]; fresh = {}
d = open(src, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]; V = j['bufferViews']
def view(name): im = next(i for i in j['images'] if i['name'].endswith(name)); v = V[im['bufferView']]; o = v.get('byteOffset', 0); return im['bufferView'], Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB')
at, orm = view('head_orm'); a = np.asarray(orm).copy(); N = a.shape[0]; y, x = np.mgrid[0:N, 0:N] / N
step = lambda lo, hi, t: (lambda s: s * s * (3 - 2 * s))(np.clip((t - lo) / (hi - lo), 0, 1))
if len(sys.argv) > 4:
  from PIL import ImageDraw
  g = json.load(open(sys.argv[4])); p = np.array(g['p']).reshape(-1, 3); t = np.array(g['t']).reshape(-1, 2); I = np.array(g['i']).reshape(-1, 3); k = {}; w = [k.setdefault((*np.round(u, 5), *np.round(v, 5)), i) for i, (u, v) in enumerate(zip(p.tolist(), t.tolist()))]; up = list(range(len(p)))
  def top(i):
    while up[i] != i: up[i] = up[up[i]]; i = up[i]
    return i
  for tri in I: q = [top(w[i]) for i in tri]; up[q[0]] = q[1]; up[top(q[1])] = top(q[2])
  piece = np.array([top(w[i]) for i in range(len(p))]); ct, color = view('head_color'); M = color.size[0]; big = Image.new('L', (M, M)); d2 = ImageDraw.Draw(big)
  for q in set(piece[I[:, 0]].tolist()):
    m = piece == q
    if t[m][:, 1].mean() > .58 and p[m][:, 2].mean() < .02 and np.ptp(p[m][:, 1]) > .03:   # low in the picture, behind the face, not a tongue: hair
      for tri in I[piece[I[:, 0]] == q]: d2.polygon([tuple(t[i] * M) for i in tri], fill=255, outline=255)
  wide = np.asarray(big.filter(ImageFilter.MaxFilter(13)).resize((N, N), 3)) > 100; print('hair points the mask had missed', int(((a[..., 2] < 128) & wide).sum())); a[wide] = (0, 192, 255)
  c = np.asarray(color).astype(np.float32) / 255; Y, X = np.mgrid[0:M, 0:M] / M; eye = np.hypot(X - .263, Y - .932); hair = np.asarray(big.filter(ImageFilter.MaxFilter(9))) > 0
  teeth = hair & (X < .215) & (Y > .595 + np.clip(X - .125, 0, 1) * 1.2) & ~((eye < .085) & (X > .203)); white = hair & (eye < .085) & ~teeth; c[teeth] = (c[teeth] / 1.05) ** (1 / .62); c[white] /= np.array([.8, .77, .74]); print('painted over', int(teeth.sum()), int(white.sum()))
  if who == 'bess':   # grey that was painted flat and bluish at the nape, pale threads, a hairpin like a seam, and holes in the mask wherever her hair is not the brown it was made for
    blur = lambda m, r: np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
    pin = (X > .645) & (X < .7) & (Y > .02) & (Y < .135); L = c.mean(2); thread = blur((pin & (L > blur(L, M / 90) + .1)) * 1., 2)[..., None]; thread = np.clip(thread * 4, 0, 1); c = c * (1 - thread) + np.roll(c, -int(.035 * M), 1) * thread
    face = (abs(X - .5) < .17) & (Y < .46); grey = (1 - step(.05, .13, c[..., 0] - c[..., 2])) * ((Y < .51) & ~face | hair); L = c.mean(2); near = blur(L * grey, M / 110) / np.maximum(blur(grey, M / 110), .02); usual = np.median(near[(grey > .9) & (L > .1)]); tone = np.median(c[(grey > .9) & (L > .1) & (near < usual)] / L[(grey > .9) & (L > .1) & (near < usual)][:, None], 0)
    l = L * np.clip(usual / np.maximum(near, .01), .4, 1); l = np.where(l > .42, .42 + (l - .42) * .35, l); c = c * (1 - grey[..., None]) + l[..., None] * tone * grey[..., None]
    low = (Y > .385) & (Y < .53) & ((X < .17) | (X > .78)); tongue = grey * low * ((X > .78) & (X < .87)); skin = grey < .1; flesh = np.stack([blur(c[..., i] * skin, M / 34) for i in range(3)], 2) / np.maximum(blur(skin * 1., M / 34), .02)[..., None]
    streak = blur(np.repeat(np.random.default_rng(1).random((1, M)), M, 0), 1.2) - .5; soft = np.where(low, step(.5, .95, blur(grey * (tongue < .5), M / 120) + streak * .9), grey); bare = np.clip(np.maximum(grey, blur(grey, 6) * 2) - soft, 0, 1) * low; c = c * (1 - bare[..., None]) + flesh * bare[..., None]; grey = np.where(low, soft, grey); print('her grey is usually', round(float(usual), 3), tone.round(3))
    bm = np.asarray(Image.fromarray((bare * 255).astype(np.uint8)).resize((N, N), 3), np.float32)[..., None] / 255; a = (a * (1 - bm) + np.array([255, 128, 0]) * bm).astype(np.uint8)
    m = np.asarray(Image.fromarray((grey * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(3)).resize((N, N), 3), np.float32)[..., None] / 255; a = (a * (1 - m) + np.array([0, 192, 255]) * m).round().astype(np.uint8)
  if teeth.any() or white.any() or who == 'bess': f = io.BytesIO(); Image.fromarray((np.clip(c, 0, 1) * 255).round().astype(np.uint8)).save(f, 'WEBP', quality=84, method=6); fresh[ct] = f.getvalue()
elif who == 'gaps':   # any head, after the others: points that were neither hair nor skin were drawn as cloth, a grey band between forehead and hair and round the ears; each takes after whichever of its neighbours it looks like
  c = np.asarray(view('head_color')[1].resize((N, N), 1), np.float32) / 255; o = a / 255.; blur = lambda m, r: np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
  def near(m): return np.stack([blur(c[..., i] * m, N / 28) + c[..., i][m > 0].mean() * .002 for i in range(3)], 2) / (blur(m, N / 28) + .002)[..., None]
  S = (o[..., 0] > .6) * (y < .5) * 1.; H = (o[..., 2] > .6) * (y < .5) * 1.; ds, dh = (np.linalg.norm(c - near(m), axis=2) for m in (S, H)); h = blur(step(.35, .65, ds / (ds + dh + 1e-4)), 1); side = abs(x - .5); ear = (np.hypot((side - .257) / .05, (y - .345) / .075) < 1) & (blur(S, N / 40) > .2); h = np.where(ear | (side < .17) & (y > .42) | (y > .5), 0, h)   # the shade behind an ear and under a chin is no hair
  tone = near(S); hue = np.linalg.norm(c / (c.sum(2, keepdims=True) + .02) - tone / tone.sum(2, keepdims=True), axis=2)   # below the chin only what has the colour of skin: no chain, no collar
  face = (side < .115) & (y > .235) & (y < .44); lack = np.clip(1 - o[..., 0] - o[..., 2], 0, 1) * np.where(y < .5, 1, step(.1, .05, hue) * (y < .66) * ((y < .59) | (x > .24))) * (blur((c.sum(2) > .12) * 1., 1) > .6) * ~face
  a[..., 0] = np.clip(o[..., 0] + lack * (1 - h), 0, 1) * 255; a[..., 2] = np.clip(o[..., 2] + lack * h, 0, 1) * 255; print(who, src, 'points', int((lack > .3).sum()), 'of them hair', int(((lack > .3) & (h > .5)).sum()))
elif who == 'pilot3':
  hole = ((x > .35) & (x < .42) | (x > .58) & (x < .65)) & (y > .003) & (y < .07) & (a[..., 2] < 230); a[hole] = (0, 192, 255); print('hole points', hole.sum())
else:
  c = view('head_color')[1]; L = lambda r: np.asarray(c.convert('L').filter(ImageFilter.GaussianBlur(r)).resize((N, N), 1)) / 255
  skin = np.median(L(8)[(abs(x - .5) < .05) & (abs(y - .19) < .02)]); dark = 1 - step(.4, .85, L(c.size[0] / 340) / skin)
  side = abs(x - .501); scalp = 1 - step(.2, .215, y - .17 * step(.11, .15, side)); scalp *= step(.95, 1.1, np.hypot((side - .247) / .045, (y - .35) / .085)) * (side < .25)
  old = a / 255; hair = np.where(y < .11, np.maximum(dark, 1 - step(.3, .6, old[..., 0])), dark); new = old[..., 2] * (1 - scalp) + hair * scalp
  a[..., 2] = new * 255; a[..., 0] = (old[..., 0] * (1 - scalp) + (1 - hair) * scalp) * 255; a[..., 1] = np.where((scalp > .5) & (new > .5), 192, a[..., 1]); print('skin is', round(float(skin), 3), 'bright, points of scalp', (scalp > 0).sum())
f = io.BytesIO(); Image.fromarray(a).save(f, 'WEBP', quality=92, method=6); fresh[at] = f.getvalue(); parts = []; off = 0
for i, w in enumerate(V):
  e = w.get('extensions', {}).get('EXT_meshopt_compression') or w; o = e.get('byteOffset', 0); q = fresh[i] if i in fresh else b[o:o + e['byteLength']]; e['byteOffset'] = off; e['byteLength'] = len(q); q += b'\0' * (-len(q) % 4); parts.append(q); off += len(q)
B = b''.join(parts); j['buffers'][0]['byteLength'] = len(B); J = json.dumps(j, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(B)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(B), b'BIN\0') + B); print('was', len(d), 'is', 28 + len(J) + len(B))
