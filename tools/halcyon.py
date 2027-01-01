# The temple hill of Halcyon: python3 halcyon.py <folder with pictures> <out.glb> [preview folder]      bpy, numpy, cv2, node; about a minute
# Stairs, terraces, walls and temples, each in three weights that are made by hand (name, name__lo, name__far), corners shaded by Blender into the vertex colours. Five pictures that repeat (wall, paving, roof, marble, steps seen from afar), made here from Poly Haven's (CC0).
# The measurements come from halcyon.js. Then: ONLY='^hal_' node stock.mjs <folder with halcyon/halcyon.glb and halcyon/statue.glb> <out>, and merge.mjs lays it into assets/stock.glb.
# Axes here: x = u (east, uphill), y = v (south), z up, metres; in the file y is up and z is south, as in the game.
import bpy, sys, os, json, math, subprocess, numpy as np, cv2
TEX, OUT = sys.argv[1], sys.argv[2]; HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); rng = np.random.default_rng(5)
P = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import * as H from './halcyon.js'; console.log(JSON.stringify(H))"], cwd=HERE, check=True, capture_output=True, text=True).stdout)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
# --- pictures
pic = lambda n: cv2.resize(cv2.imread(f'{TEX}/{n}.jpg').astype(np.float32) / 255, (1024, 1024), interpolation=cv2.INTER_AREA)[..., ::-1]
def even(a, s=160): b = np.pad(a, ((512, 512), (512, 512), (0, 0)), 'wrap'); return a / cv2.GaussianBlur(b, (0, 0), s)[512:-512, 512:-512] * a.mean((0, 1))           # no light or dark side, or it shows when repeated
def white(a, to, keep=.35, hard=1.): m = a.mean((0, 1)); g = a.mean(2, keepdims=True) / m.mean(); return np.clip(np.asarray(to) * (1 + (g - 1) * hard) * (1 + (a / m / g - 1) * keep), 0, 1)
def noise(size, seed): r = np.random.default_rng(seed).random((size, size)).astype(np.float32); return cv2.resize(np.pad(r, 2, 'wrap'), None, fx=1024 / size, fy=1024 / size, interpolation=cv2.INTER_CUBIC)[int(2048 / size):int(2048 / size) + 1024, int(2048 / size):int(2048 / size) + 1024] * 2 - 1
fbm = lambda s, seed, k=5: sum(noise(s * 2 ** i, seed + i) * .5 ** i for i in range(k))
wall = white(even(pic('sandstone_blocks_08')), (.90, .88, .835), .5, 1.9); wall *= (1 + .05 * fbm(4, 1))[..., None]; wall = wall * (1 - np.clip(fbm(6, 9) * 1.3 - .55, 0, .5)[..., None] * np.array([.03, .05, .09]))
floor = white(even(pic('marble_01')), (.79, .775, .735), .45, 1.1); floor *= (1 + .045 * fbm(4, 21))[..., None]
roof = even(pic('clay_roof_tiles_02')); m = roof.mean(2, keepdims=True); roof = np.clip((m + (roof - m) * .62) * np.array([1.06, .95, .95]) * 1.08, 0, 1)
vein = np.abs(fbm(3, 31, 6)); marble = white(even(pic('white_stucco_02')), (.89, .875, .84), .2, .8); marble *= (1 - .035 * np.exp(-vein / .07) + .03 * fbm(5, 41))[..., None]
y = (np.arange(1024) / 1024 * 16) % 1; step = floor * np.where(y < .30, .60, np.where(y < .36, 1.10, 1.0))[:, None, None]                            # sixteen steps of .35 m along 5.6 m: the riser, the edge, the tread
def image(n, a): im = bpy.data.images.new(n, 1024, 1024); im.pixels.foreach_set(np.dstack([np.clip(a, 0, 1)[::-1], np.ones((1024, 1024))]).astype(np.float32).ravel()); im.file_format = 'PNG'; im.pack(); return im
WALL, FLOOR, ROOF, MARBLE, STEP, BRONZE, GOLD, DARK, FIRE, PAINT = range(10); NAMES = ['wall', 'floor', 'roof', 'marble', 'step', 'f_bronze', 'f_gold', 'f_dark', 'f_fire', 'f_paint']; REP = [4.2, 4.4, 4.6, 3.2, 5.6, 1, 1, 1, 1, 1]; PLAIN = {BRONZE: (.13, .085, .045), GOLD: (.62, .40, .12), DARK: (.035, .03, .027), FIRE: (1, .45, .12), PAINT: (.14, .25, .29)}
MATS = []
for n, a in zip(NAMES, [wall, floor, roof, marble, step] + [None] * 5):
    q = bpy.data.materials.new(n); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; MATS.append(q)
    if a is not None: t = q.node_tree.nodes.new('ShaderNodeTexImage'); t.image = image(n, a); q.node_tree.links.new(t.outputs[0], b.inputs['Base Color']); cv2.imwrite(f'{os.path.dirname(OUT)}/{n}.jpg', (np.clip(a, 0, 1)[..., ::-1] * 255).astype(np.uint8))
    else: b.inputs['Base Color'].default_value = (*PLAIN[NAMES.index(n)], 1)
# --- shapes
class Mesh:
    def __init__(s, grid): s.v, s.f, s.m, s.t, s.uv, s.grid = [], [], [], [], [], grid   # t: a tint for every point
    def quad(s, p, m, out, tint=1., grid=None, up=None):                                                # four corners going round; out: which way is outside; tint: one, or one for the first side and one for the side opposite
        p = [np.array(q, float) for q in p]; n = np.cross(p[1] - p[0], p[3] - p[0]); n = np.cross(p[2] - p[0], p[3] - p[1]) if np.linalg.norm(n) < 1e-9 else n
        if n @ np.array(out, float) < 0: p = [p[1], p[0], p[3], p[2]]; n = -n
        n /= np.linalg.norm(n); g = grid or s.grid; a = max(1, math.ceil(max(np.linalg.norm(p[1] - p[0]), np.linalg.norm(p[2] - p[3])) / g - .01)); b = max(1, math.ceil(max(np.linalg.norm(p[3] - p[0]), np.linalg.norm(p[2] - p[1])) / g - .01))
        e = np.array(up, float) if up is not None else (np.array([0, 0, 1.]) if abs(n[2]) < .95 else np.array([0, -1., 0])); e = e - n * (e @ n); e /= np.linalg.norm(e); r = np.cross(e, n); i0 = len(s.v)
        for j in range(b + 1):
            for i in range(a + 1): x, y = i / a, j / b; q = (p[0] * (1 - x) + p[1] * x) * (1 - y) + (p[3] * (1 - x) + p[2] * x) * y; s.v.append(q); s.t.append(tint[0] * (1 - y) + tint[1] * y if isinstance(tint, tuple) else tint); s.uv.append((q @ r / REP[m], q @ e / REP[m]))
        for j in range(b):
            for i in range(a): k = i0 + j * (a + 1) + i; s.f.append((k, k + 1, k + a + 2, k + a + 1)); s.m.append(m)
    def tri(s, p, m, out, tint=1., up=None): s.quad([p[0], p[1], p[2], p[2]], m, out, tint, 99, up)
    def box(s, x0, x1, y0, y1, z0, z1, m, tint=1., top=None, skip='', grid=None):                       # skip: sides nobody sees, of w e n s t b
        for k, q, o in (('w', [(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], (-1, 0, 0)), ('e', [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)), ('n', [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)), ('s', [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0)), ('t', [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)), ('b', [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1))):
            if k not in skip: s.quad(q, m if k != 't' or top is None else top, o, tint, grid)
    def turned(s, x, y, rings, n, m, tint=1., flute=0., cap=False, phase=0.):                           # a round thing: rings of (height, radius)
        for (z0, r0), (z1, r1) in zip(rings, rings[1:]):
            for i in range(n):
                a, b = (phase + i) * 2 * math.pi / n, (phase + i + 1) * 2 * math.pi / n; fa, fb = (1 - flute * (i % 2), 1 - flute * ((i + 1) % 2)) if flute else (1, 1); c, d = (a + b) / 2, abs(z1 - z0)
                at = lambda w, r, f: (x + math.cos(w) * r * f, y + math.sin(w) * r * f)
                s.quad([(*at(a, r0, fa), z0), (*at(b, r0, fb), z0), (*at(b, r1, fb), z1), (*at(a, r1, fa), z1)], m, (math.cos(c), math.sin(c), (r0 - r1) / max(d, 1e-3) * (1 if z1 >= z0 else -1)) if d > 1e-4 else (0, 0, 1 if r1 < r0 else -1), tint, 99)
        if cap: z, r = rings[-1]; [s.tri([(x, y, z), (x + math.cos((phase + i) * 2 * math.pi / n) * r, y + math.sin((phase + i) * 2 * math.pi / n) * r, z), (x + math.cos((phase + i + 1) * 2 * math.pi / n) * r, y + math.sin((phase + i + 1) * 2 * math.pi / n) * r, z)], m, (0, 0, 1), tint) for i in range(n)]
ALL = {}
def model(name):
    def deco(fn):
        for k, (end, grid) in enumerate((('', 2.4), ('__lo', 6.), ('__far', 40.))): M = Mesh(grid); fn(M, k); ALL[name + end] = M
        return fn
    return deco
def parapet(M, k, a, b, x, z, along, out, base=0., tall=.95, thick=.55, every=8.):                      # a low wall with a coping and piers, from a to b along 'x' or 'y', its outer face on the line x; out: which side is outside (-1, 1)
    if b - a < .3: return
    B = lambda p, q, d0, d1, z0, z1, m, **o: M.box(*((p, q, *sorted((x + out * d0, x + out * d1))) if along == 'x' else (*sorted((x + out * d0, x + out * d1)), p, q)), z0, z1, m, **o)
    B(a, b, -thick, 0, z + base, z + tall, WALL, skip='tb'); B(a, b, -thick - .1, .1, z + tall, z + tall + .2, MARBLE)
    if k > 1: return
    n = max(1, round((b - a) / every))
    for i in range(n + 1): c = min(max(a + (b - a) * i / n, a + .5), b - .5); B(c - .5, c + .5, -thick - .22, .22, z + base, z + tall + .32, MARBLE, skip='b'); k or B(c - .6, c + .6, -thick - .32, .32, z + tall + .32, z + tall + .5, MARBLE)
def retaining(M, k, a, b, x, deep, along, out, lean=.05, piers=8.):                                     # the wall under it: leaning back a little, a plinth course, a string course under the floor, piers
    o = (0, out, 0) if along == 'x' else (out, 0, 0); pt = lambda p, d, z: (p, x + out * d, z) if along == 'x' else (x + out * d, p, z)
    e_ = deep * lean; M.quad([pt(a - e_, e_, -deep), pt(b + e_, e_, -deep), pt(b, 0, -.5), pt(a, 0, -.5)], WALL, o)          # wider at the foot, so that two walls meet all the way down a corner
    B = lambda p, q, d0, d1, z0, z1, m, **w: M.box(*((p, q, *sorted((x + out * d0, x + out * d1))) if along == 'x' else (*sorted((x + out * d0, x + out * d1)), p, q)), z0, z1, m, **w)
    B(a, b, -.3, .28, -.5, 0, MARBLE)
    if k > 1: return
    n = max(1, round((b - a) / piers))
    for i in range(n + 1 if k == 0 else 0):
        c = min(max(a + (b - a) * i / n, a + .6), b - .6); l, r = i == 0, i == n                          # the last pier at either end goes round the corner with the one of the next wall
        s0, s1, f0, f1 = (a - .22 if l else c - .6), (b + .22 if r else c + .6), (a - e_ - .45 if l else c - .6), (b + e_ + .45 if r else c + .6)
        M.quad([pt(f0, e_ + .45, -deep), pt(f1, e_ + .45, -deep), pt(s1, .22, -.5), pt(s0, .22, -.5)], WALL, o, .97)
        for t, f, sg, end in ((s0, f0, -1, l), (s1, f1, 1, r)):
            if not end: M.quad([pt(f, e_ - .1, -deep), pt(f, e_ + .45, -deep), pt(t, .22, -.5), pt(t, -.1, -.5)], WALL, (sg, 0, 0) if along == 'x' else (0, sg, 0), .97)
def terrace(M, k, rect, sides, deep=9.):                                                                # rect: x from, to, y from, to round the model's own middle. sides: per side, whether it has a wall below ('d'), a parapet ('p') or a wall behind it ('b'), and its gaps
    x0, x1, y0, y1 = rect; M.quad([(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], FLOOR, (0, 0, 1))
    for side, (what, gaps) in sides.items():
        along, line, out, lo, hi = {'w': ('y', x0, -1, y0, y1), 'e': ('y', x1, 1, y0, y1), 'n': ('x', y0, -1, x0, x1), 's': ('x', y1, 1, x0, x1)}[side]; cuts = [lo] + [c for g in sorted(gaps) for c in g] + [hi]
        if 'd' in what: retaining(M, k, lo, hi, line, deep, along, out)
        for a, b in zip(cuts[::2], cuts[1::2]):
            if 'p' in what: parapet(M, k, a, b, line, 0, along, out)
            if 'b' in what: h = 2.6; B = (lambda d0, d1, z0, z1, m, a=a, b=b: M.box(*((a, b, *sorted((line + out * d0, line + out * d1))) if along == 'x' else (*sorted((line + out * d0, line + out * d1)), a, b)), z0, z1, m, skip='b')); B(-.8, 0, 0, h, WALL); B(-.95, .1, h, h + .25, MARBLE)
def flight(M, k, run, half, rise, landings=0, deep=11.):                                                # climbs along x from 0 to run; cheek walls in steps, piers at the ends and at the landings
    lay = 3.2; parts = landings + 1; r = (run - lay * landings) / parts; up = rise / parts; zat = lambda x: min(max(x - i_(x) * (r + lay), 0), r) / r * up + i_(x) * up; i_ = lambda x: min(int(x // (r + lay)), parts - 1)
    for q in range(parts):
        x, z = q * (r + lay), q * up; n = max(2, round(up / .21)); 
        if k > 1 or k == 1: M.quad([(x, -half, z), (x, half, z), (x + r, half, z + up), (x + r, -half, z + up)], STEP, (-.5, 0, 1), up=(1, 0, .55))
        else:
            for i in range(n): a, c = x + r * i / n, z + up * i / n; d = up / n; M.quad([(a, -half, c), (a, half, c), (a, half, c + d), (a, -half, c + d)], FLOOR, (-1, 0, 0), (.48, 1.), 5.2); M.quad([(a, -half, c + d), (a, half, c + d), (a + r / n, half, c + d), (a + r / n, -half, c + d)], FLOOR, (0, 0, 1), 1., 5.2)
        if q < landings: M.quad([(x + r, -half, z + up), (x + r + lay, -half, z + up), (x + r + lay, half, z + up), (x + r, half, z + up)], FLOOR, (0, 0, 1))
    for s in (-1, 1):                                                                                  # the cheek walls: level pieces going up like a stair of their own
        for q in range(parts):
            x, z = q * (r + lay), q * up; n = max(2, round(r / 4.4)) if k < 2 else 1
            for i in range(n):
                a, b = x + r * i / n, x + r * (i + 1) / n + (lay if i == n - 1 and q < landings else 0); t = z + up * (i + 1) / n + (.75 if k < 2 else .2 - up / n * .5); y0, y1 = sorted((s * half, s * (half + 1.3)))
                M.box(a, b, y0, y1, z + up * i / n - deep, t, WALL, skip='tb' + ('e' if t else '')); M.box(a - .12, b + .05, *sorted((s * (half - .1), s * (half + 1.42))), t, t + .24, MARBLE, skip='' if k == 0 else 'b')
    for q in range(parts + 1):
        x = q * (r + lay) - (lay / 2 if 0 < q < parts else 0) if q < parts else run; z = min(q, parts) * up if q < parts else rise; x = x if q else 0
        for s in (-1, 1):
            if k > 1: continue
            y = s * (half + .65); d = 1.05 if q in (0, parts) else .9; h = PIER if q in (0, parts) else 1.35; M.box(x - d, x + d, y - d, y + d, z - deep, z + h, WALL, skip='b'); M.box(x - d - .16, x + d + .16, y - d - .16, y + d + .16, z + h, z + h + .28, MARBLE); M.box(x - d - .1, x + d + .1, y - d - .1, y + d + .1, z - .2, z + .35, MARBLE, skip='b')
PIER = P['PIER']
def temple(M, k, wide, long, cols, rows, tall, dia, steps, rise):                                       # a Doric temple with a colonnade all round; its front looks along +y
    w, l = wide / 2, long / 2; z = steps * rise
    for i in range(steps): e = (steps - 1 - i) * rise * 1.15; M.box(-w - e, w + e, -l - e, l + e, -2.5 if i == 0 else i * rise, (i + 1) * rise, MARBLE, skip='b', top=FLOOR if i == steps - 1 else None)
    cx = [(-w + dia * .75) + (wide - dia * 1.5) * i / (cols - 1) for i in range(cols)]; cy = [(-l + dia * .75) + (long - dia * 1.5) * i / (rows - 1) for i in range(rows)]; R = dia / 2; cap = dia * .32
    for j, y in enumerate(cy):
        for i, x in enumerate(cx):
            if 0 < i < cols - 1 and 0 < j < rows - 1: continue
            h = tall - 2 * cap
            if k == 0: M.turned(x, y, [(z, R), (z + h * .35, R * .965), (z + h * .7, R * .875), (z + h, R * .78)], 40, MARBLE, flute=.075); M.turned(x, y, [(z + h, R * .8), (z + h + cap * .15, R * .84), (z + h + cap * .7, R * 1.18), (z + h + cap, R * 1.24)], 20, MARBLE)
            elif k == 1: M.turned(x, y, [(z, R), (z + h, R * .78), (z + h + cap, R * 1.22)], 8, MARBLE, phase=.5)
            else: M.turned(x, y, [(z, R * 1.05), (z + h + cap, R * .85)], 4, MARBLE, phase=.5)
            a = R * 1.3; M.box(x - a, x + a, y - a, y + a, z + h + cap, z + tall, MARBLE, skip='t')
    b = z + tall; A = R * .88; ex, ey = w - dia * .75 + A, l - dia * .75 + A; h = tall * .125
    def ring(x, y, z0, z1, m, tint=1., inner=True, **o):
        for s in (-1, 1): M.quad([(s * x, -y, z0), (s * x, y, z0), (s * x, y, z1), (s * x, -y, z1)], m, (s, 0, 0), tint); M.quad([(-x, s * y, z0), (x, s * y, z0), (x, s * y, z1), (-x, s * y, z1)], m, (0, s, 0), tint)
    def lid(x, y, x1, y1, zz, up, m=MARBLE): [M.quad(q, m, (0, 0, up)) for q in ([(-x, -y, zz), (x, -y, zz), (x1, -y1, zz), (-x1, -y1, zz)], [(-x, y, zz), (x, y, zz), (x1, y1, zz), (-x1, y1, zz)], [(-x, -y, zz), (-x, y, zz), (-x1, y1, zz), (-x1, -y1, zz)], [(x, -y, zz), (x, y, zz), (x1, y1, zz), (x1, -y1, zz)])]
    ring(ex, ey, b, b + h, MARBLE); lid(ex, ey, ex - 2 * A, ey - 2 * A, b, -1); t = b + h
    for s in (-1, 1): M.quad([(s * (ex - 2 * A), -ey, b), (s * (ex - 2 * A), ey, b), (s * (ex - 2 * A), ey, t + h), (s * (ex - 2 * A), -ey, t + h)], MARBLE, (-s, 0, 0)); M.quad([(-ex, s * (ey - 2 * A), b), (ex, s * (ey - 2 * A), b), (ex, s * (ey - 2 * A), t + h), (-ex, s * (ey - 2 * A), t + h)], MARBLE, (0, -s, 0))
    if k < 2: ring(ex + h * .09, ey + h * .09, t, t + h * .11, MARBLE); lid(ex + h * .09, ey + h * .09, ex, ey, t, -1); lid(ex + h * .09, ey + h * .09, ex, ey, t + h * .11, 1); t += h * .11
    ring(ex, ey, t, t + h, MARBLE, np.array([.97, .93, .88]) if k else np.array([.93, .84, .76])); f = h
    if k == 0:                                                                                         # three upright bars over every column and between: the frieze
        for ax, n, L, Y in (('x', 2 * (cols - 1), cx, ey), ('y', 2 * (rows - 1), cy, ex)):
            for i in range(n + 1):
                c = L[0] + (L[-1] - L[0]) * i / n; c = c - A * .55 if i == 0 else c + A * .55 if i == n else c; g = h * .27
                for s in (-1, 1):
                    for o in (-1, 0, 1): p, q = c + o * g * .68 - g * .26, c + o * g * .68 + g * .26; M.box(*((p, q, *sorted((s * Y, s * (Y + h * .1)))) if ax == 'x' else (*sorted((s * Y, s * (Y + h * .1))), p, q)), t, t + h, MARBLE, skip='tb')
    t += f; c = h * .62; gx, gy = ex + c, ey + c; M.quad([(-gx, -gy, t), (gx, -gy, t), (gx, gy, t), (-gx, gy, t)], MARBLE, (0, 0, -1)); ring(gx, gy, t, t + h * .36, MARBLE); g0 = t + h * .36
    M.quad([(-ex + 2 * A, -ey + 2 * A, t - h * .2), (ex - 2 * A, -ey + 2 * A, t - h * .2), (ex - 2 * A, ey - 2 * A, t - h * .2), (-ex + 2 * A, ey - 2 * A, t - h * .2)], DARK, (0, 0, -1), grid=8) if k < 2 else None   # timber ceiling
    pitch = .265; top = g0 + gx * pitch; lid(gx, gy, ex, ey, g0, 1)
    for s in (-1, 1):                                                                                  # pediments: set back behind a frame that slopes with the roof
        M.tri([(-ex, s * (ey - .15), g0), (ex, s * (ey - .15), g0), (0, s * (ey - .15), g0 + ex * pitch)], MARBLE, (0, s, 0), np.array([.96, .90, .84]))
        for q in (-1, 1): lo, hi = (q * gx, g0), (0, top); d = h * .34; M.quad([(lo[0], s * gy, lo[1]), (hi[0], s * gy, hi[1]), (hi[0], s * gy, hi[1] + d), (lo[0], s * gy, lo[1] + d)], MARBLE, (0, s, 0)); M.quad([(lo[0], s * gy, lo[1]), (hi[0], s * gy, hi[1]), (hi[0], s * (ey - .15), hi[1]), (lo[0], s * (ey - .15), lo[1])], MARBLE, (0, 0, -1))
        if k == 0: r = ex * pitch * .3; M.turned(0, 0, [(0, r), (0, r)], 3, GOLD) if False else None; n = 20; cz = g0 + ex * pitch * .40; [M.tri([(0, s * (ey + .1), cz), (r * math.cos(i * math.pi * 2 / n), s * (ey - .02), cz + r * math.sin(i * math.pi * 2 / n)), (r * math.cos((i + 1) * math.pi * 2 / n), s * (ey - .02), cz + r * math.sin((i + 1) * math.pi * 2 / n))], GOLD, (0, s, 0)) for i in range(n)]
    d = h * .34; o = .12
    for s in (-1, 1): M.quad([(s * gx, -gy, g0), (s * gx, gy, g0), (s * gx, gy, g0 + d), (s * gx, -gy, g0 + d)], MARBLE, (s, 0, 0)); M.quad([(s * (gx + o), -gy - o, g0 + d - o * pitch), (s * (gx + o), gy + o, g0 + d - o * pitch), (0, gy + o, top + d), (0, -gy - o, top + d)], ROOF, (s * .3, 0, 1)); M.quad([(s * (gx + o), -gy - o, g0 + d - o * pitch - .16), (s * (gx + o), gy + o, g0 + d - o * pitch - .16), (s * (gx + o), gy + o, g0 + d - o * pitch), (s * (gx + o), -gy - o, g0 + d - o * pitch)], ROOF, (s, 0, 0), .8)
    if k < 2: r = .24 if wide < 20 else .38; M.box(-r, r, -gy - o - .05, gy + o + .05, top + d - .1, top + d + r * .8, ROOF, 1.12, skip='b')
    if k == 0:
        for s in (-1, 1):                                                                              # rows of cover tiles that stand up, and a leaf of stone at each corner and on the ridge
            n = round(2 * gy / .62)
            for i in range(n + 1): y = -gy + 2 * gy * i / n; e = .075; M.quad([(s * (gx + o), y - e, g0 + d + .1), (s * (gx + o), y + e, g0 + d + .1), (0, y + e, top + d + .11), (0, y - e, top + d + .11)], ROOF, (0, 0, 1), 1.15, 99); M.quad([(s * (gx + o), y - e, g0 + d - .05), (s * (gx + o), y - e, g0 + d + .1), (0, y - e, top + d + .11), (0, y - e, top + d - .02)], ROOF, (0, -1, 0), .9, 99); M.quad([(s * (gx + o), y + e, g0 + d - .05), (s * (gx + o), y + e, g0 + d + .1), (0, y + e, top + d + .11), (0, y + e, top + d - .02)], ROOF, (0, 1, 0), .9, 99); M.box(*sorted((s * (gx + o - .06), s * (gx + o + .04))), y - .1, y + .1, g0 + d - .1, g0 + d + .17, ROOF, 1.1, skip='b')
            for x, q in ((0, top + d), (-gx + .3, g0 + d), (gx - .3, g0 + d)): u = h * (1.15 if x == 0 else .8); [M.quad([(x, s * gy + o_ * .16, q), (x + math.sin(a) * u * .62, s * gy + o_ * .09, q + math.cos(a) * u * .62 + .05), (x + math.sin(a + .17) * u, s * gy + o_ * .03, q + math.cos(a + .17) * u), (x + math.sin(a + .34) * u * .62, s * gy + o_ * .09, q + math.cos(a + .34) * u * .62 + .05)], GOLD if x == 0 else MARBLE, (0, o_, 0), 1, 99) for a in (-1.2, -.86, -.51, -.17, .17, .51, .86) for o_ in (-1, 1)]
    bx, by = (wide * .5 - dia * 2.55 if cols > 6 else wide * .5 - dia * 2.9), l - dia * 3.6; th = .8      # the room inside, its doors
    for s in (-1, 1): M.quad([(s * bx, -by, z), (s * bx, by, z), (s * bx, by, t), (s * bx, -by, t)], WALL, (s, 0, 0)); M.quad([(-bx, s * by, z), (bx, s * by, z), (bx, s * by, t), (-bx, s * by, t)], WALL, (0, s, 0))
    if k < 2:
        dw, dh = bx * .36, tall * .68
        for s in (-1, 1):
            M.quad([(-dw, s * (by + .03), z), (dw, s * (by + .03), z), (dw * .93, s * (by + .03), z + dh), (-dw * .93, s * (by + .03), z + dh)], BRONZE, (0, s, 0), .8)
            for q in (-1, 1): M.box(*sorted((q * dw, q * (dw + .35))), *sorted((s * by, s * (by + .22))), z, z + dh, MARBLE, skip='b')
            M.box(-dw - .6, dw + .6, *sorted((s * by, s * (by + .4))), z + dh, z + dh + .5, MARBLE)
            if k == 0: [M.box(*sorted((q * dw * .08, q * dw * .86)), *sorted((s * (by + .03), s * (by + .1))), z + dh * a, z + dh * c, BRONZE, 1.3, skip='b') for q in (-1, 1) for a, c in ((.05, .28), (.33, .62), (.67, .95))]
# --- the hill, piece by piece
pad = P['PADS']; mid = lambda p: ((p[0] + p[1]) / 2, (p[2] + p[3]) / 2)
def level(name, sides, deep):
    p = pad[name]; cu, cv = mid(p); gap = lambda f, c: (f[2] - f[3] - 1.7 - c, f[2] + f[3] + 1.7 - c)
    sides = {s: (w, [gap(P['FLIGHTS'][i], cv) for i in g]) for s, (w, g) in sides.items()}; model('hal_' + name)(lambda M, k: terrace(M, k, (p[0] - cu, p[1] - cu, p[2] - cv, p[3] - cv), sides, deep))
level('quay', dict(w=('d', []), n=('dp', []), s=('dp', []), e=('dp', [0])), 9)
level('first', dict(w=('dp', [0]), n=('dp', []), s=('dp', []), e=('dp', [1])), 12)
level('market', dict(w=('dp', [1]), n=('dp', []), s=('dp', []), e=('b', [2])), 14)
level('upper', dict(w=('dp', [2]), n=('dp', []), s=('dp', []), e=('b', [3])), 15)
level('summit', dict(w=('dp', [3]), n=('dp', []), s=('dp', []), e=('b', [])), 17)
for i, (a, b, c, w, lo, hi) in enumerate(P['FLIGHTS']): model(f'hal_flight{i}')(lambda M, k: flight(M, k, b - a, w, hi - lo, [1, 2, 1, 1][i], [11, 13, 13, 15][i]))
model('hal_temple')(lambda M, k: temple(M, k, 14, 24, 6, 9, 6.0, .98, 3, .36))
model('hal_great')(lambda M, k: temple(M, k, 31, 56, 8, 14, 10.4, 1.9, 4, .48))
@model('hal_round')
def _(M, k):
    r, n = P['ROUND'][2], (56, 28, 12)[k]; M.turned(0, 0, [(-26, r + 1.3), (-.6, r), (-.6, r + .35), (0, r + .35)], n, WALL); M.turned(0, 0, [(0, r + .35), (0, r - .6)], n, FLOOR); M.turned(0, 0, [(0, r), (1, r), (1, r + .1), (1.22, r + .1)], n, MARBLE); M.turned(0, 0, [(1.22, r + .1), (1.22, r - .7), (0, r - .7)], n, MARBLE) if k < 2 else None
    for i in range(n): a, b = i * 2 * math.pi / n, (i + 1) * 2 * math.pi / n; M.tri([(0, 0, 0), ((r - .6) * math.cos(a), (r - .6) * math.sin(a), 0), ((r - .6) * math.cos(b), (r - .6) * math.sin(b), 0)], FLOOR, (0, 0, 1))
    if k == 0:
        for i in range(14):                                                                            # half round piers
            a = i * 2 * math.pi / 14; M.turned((r + .15) * math.cos(a), (r + .15) * math.sin(a), [(-26, 1.5), (-1.4, .62), (-1.2, .8), (-.6, .8)], 10, MARBLE)
@model('hal_brazier')
def _(M, k):                                                                                          # a bronze bowl of fire on three legs
    n = (18, 9, 4)[k]; M.turned(0, 0, [(.86, .05), (.95, .3), (1.15, .55), (1.38, .66), (1.42, .7), (1.42, .6), (1.3, .5)], n, BRONZE); M.turned(0, 0, [(1.3, .5), (1.42, .3), (1.5, .05)], n, FIRE)
    if k < 2: [M.box(.5 * math.cos(a) - .05, .5 * math.cos(a) + .05, .5 * math.sin(a) - .05, .5 * math.sin(a) + .05, 0, 1.2, BRONZE, skip='tb') for a in (.5, 2.6, 4.7)]; M.turned(0, 0, [(.02, .2), (.12, .2), (.5, .06), (.9, .07)], n, BRONZE)
@model('hal_pot')
def _(M, k):                                                                                          # a clay jar as tall as a man's chest
    M.turned(0, 0, [(0, .2), (.06, .24), (.4, .5), (.75, .55), (1.0, .4), (1.16, .22), (1.22, .3), (1.27, .31), (1.27, .22), (1.1, .15)], (20, 9, 5)[k], ROOF, np.array([.60, .65, .68]))
@model('hal_bench')
def _(M, k): M.box(-1.1, 1.1, -.28, .28, .4, .54, MARBLE); [M.box(x - .14, x + .14, -.22, .22, 0, .4, MARBLE, skip='tb') for x in (-.75, .75)] if k < 2 else None
@model('hal_stand')
def _(M, k):                                                                                          # what a statue stands on
    M.box(-.75, .75, -.75, .75, 0, .3, MARBLE, skip='b'); M.box(-.55, .55, -.55, .55, .3, 1.5, MARBLE, skip='tb'); M.box(-.68, .68, -.68, .68, 1.5, 1.72, MARBLE)
def house(name, w, d, h, wing, tint, pitch=.36):                                                       # a whitewashed house under a tiled roof; the ground may fall away under it
    @model(name)
    def _(M, k):
        t = np.array(tint)
        def block(x0, x1, y0, y1, z, door):
            M.box(x0, x1, y0, y1, -5, .5, WALL, .86, skip='tb'); M.box(x0, x1, y0, y1, .5, z, MARBLE, t, skip='tb'); long = x1 - x0 >= y1 - y0; e = .45
            X0, X1, Y0, Y1 = x0 - e, x1 + e, y0 - e, y1 + e; r = (min(x1 - x0, y1 - y0) / 2 + e); p = z + r * pitch; q = z - .08; a, b = ((X0 + r, (Y0 + Y1) / 2, p), (X1 - r, (Y0 + Y1) / 2, p)) if long else (((X0 + X1) / 2, Y0 + r, p), ((X0 + X1) / 2, Y1 - r, p))
            c = [(X0, Y0, q), (X1, Y0, q), (X1, Y1, q), (X0, Y1, q)]; M.quad([(*v[:2], q - .16) for v in c], DARK, (0, 0, -1), 1.)
            for s, o in ((([c[0], c[1], b, a] if long else [c[0], c[1], a, a]), (0, -.4, 1)), (([c[1], c[2], b, b] if long else [c[1], c[2], b, a]), (.4, 0, 1)), (([c[3], c[2], b, a] if long else [c[3], c[2], b, b]), (0, .4, 1)), (([c[0], c[3], a, a] if long else [c[0], c[3], b, a]), (-.4, 0, 1))): M.quad(s, ROOF, o, grid=99 if s[2] == s[3] else None); M.quad([s[0], s[1], (*s[1][:2], q - .16), (*s[0][:2], q - .16)], ROOF, (*o[:2], 0), .8, 99)
            if k > 1: return
            for side in 'wens':
                L = (x1 - x0) if side in 'ns' else (y1 - y0); n = max(1, int(L / 3.1))
                for i in range(n):
                    for f in range(max(1, int((z - .6) / 2.9))):
                        u = (i + .5) / n * L; g = side == door and i == n // 2 and f == 0; ww, z0, z1 = (.6, .0, 2.15) if g else (.42, 1.15 + f * 2.9, 2.35 + f * 2.9)
                        put = lambda lo, hi, z0, z1, dd, m, t: M.quad(*({'n': ([(x0 + lo, y0 - dd, z0), (x0 + hi, y0 - dd, z0), (x0 + hi, y0 - dd, z1), (x0 + lo, y0 - dd, z1)], m, (0, -1, 0)), 's': ([(x0 + lo, y1 + dd, z0), (x0 + hi, y1 + dd, z0), (x0 + hi, y1 + dd, z1), (x0 + lo, y1 + dd, z1)], m, (0, 1, 0)), 'w': ([(x0 - dd, y0 + lo, z0), (x0 - dd, y0 + hi, z0), (x0 - dd, y0 + hi, z1), (x0 - dd, y0 + lo, z1)], m, (-1, 0, 0)), 'e': ([(x1 + dd, y0 + lo, z0), (x1 + dd, y0 + hi, z0), (x1 + dd, y0 + hi, z1), (x1 + dd, y0 + lo, z1)], m, (1, 0, 0))}[side]), tint=t, grid=99)
                        put(u - ww - .14, u + ww + .14, z0 - .14, z1 + .14, .03, MARBLE, .92); put(u - ww, u + ww, z0, z1, .06, BRONZE if g else DARK, 1)
                        if not g and (i * 7 + f * 3 + ord(side)) % 5: [put(u + e * (ww + .24) - .2, u + e * (ww + .24) + .2, z0 - .04, z1 + .04, .09, PAINT, 1) for e in (-1, 1)]
        block(-w / 2, w / 2, -d / 2, d / 2, h, 'w')
        if wing: block(*wing)
house('hal_house0', 8, 12, 6.2, (-8.5, -4, -2, 5.5, 3.3, 'w'), (1, .99, .96)); house('hal_house1', 7, 9, 3.5, (3.5, 8, -3, 3, 3.1, 's'), (.97, .9, .78)); house('hal_house2', 9, 15, 6.4, (-9.5, -4.5, -7.5, -1, 6.0, 'w'), (1, .97, .9))
# --- shade and write
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 7; obs = []
for name, M in ALL.items():
    me = bpy.data.meshes.new(name); me.from_pydata([(x, -y, z) for x, y, z in M.v], [], [f[::-1] for f in M.f]); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); [me.materials.append(m) for m in MATS]; me.polygons.foreach_set('material_index', M.m); u = me.uv_layers.new(name='UVMap'); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); u.data.foreach_set('uv', np.array(M.uv, np.float32)[li].ravel()); obs.append(ob)
    c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = c; [o.select_set(False) for o in sc.objects]; ob.select_set(True); bpy.context.view_layer.objects.active = ob; [setattr(o, 'hide_render', o is not ob) for o in sc.objects if o.type == 'MESH']
    sc.cycles.samples = 48; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); a = np.empty(len(li) * 4, np.float32); c.data.foreach_get('color', a); ao = a.reshape(-1, 4)[:, 0]; s = np.zeros(len(M.v)); n = np.zeros(len(M.v)); np.add.at(s, li, ao); np.add.at(n, li, 1); ao = (s / n.clip(1))[li]
    tint = np.array([np.ones(3) * t for t in M.t])[li]; v = np.array(M.v)[li]; w = 1 + .05 * np.sin(v[:, 0] * .7 + 3 * np.sin(v[:, 1] * .31)) * np.sin(v[:, 1] * .53 + v[:, 2] * .9); k = .36 + .64 * np.clip(ao * 1.08, 0, 1) ** 1.1; col = np.clip(tint * w[:, None] * (k[:, None] ** np.array([.92, 1.0, 1.10])), 0, 1); c.data.foreach_set('color', np.hstack([col, np.ones((len(li), 1))]).astype(np.float32).ravel())
    print(name.ljust(20), sum(1 for _ in M.f) * 2, 'triangles')
for o in sc.objects: o.hide_render = False; o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_yup=True, export_image_format='AUTO', export_vertex_color='ACTIVE')
if len(sys.argv) > 3:
    import mathutils; sc.cycles.samples = 24; sc.render.resolution_x, sc.render.resolution_y = 1500, 900; sc.view_settings.view_transform = 'AgX'; c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; c.clip_end = 3000; sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.35, .5, .8, 1); L = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); L.data.energy = 4; L.rotation_euler = (math.radians(50), 0, math.radians(20)); sc.collection.objects.link(L)
    for m in MATS:
        n = m.node_tree; b = n.nodes['Principled BSDF']; a = n.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; x = n.nodes.new('ShaderNodeMixRGB'); x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; n.links.new(a.outputs[0], x.inputs[2]); l = b.inputs['Base Color'].links
        if l: n.links.new(l[0].from_socket, x.inputs[1])
        else: x.inputs[1].default_value = b.inputs['Base Color'].default_value
        n.links.new(x.outputs[0], b.inputs['Base Color'])
    O = {o.name: o for o in obs}; at = {'hal_' + k: (*mid(p), p[4]) for k, p in pad.items()}; at.update({f'hal_flight{i}': (f[0], f[2], f[4]) for i, f in enumerate(P['FLIGHTS'])}); at['hal_round'] = (*P['ROUND'][:2], pad['summit'][4])
    def show(f, eye, to, lens, names): [setattr(o, 'hide_render', n not in names) for n, o in O.items()]; co.location = (eye[0], -eye[1], eye[2]); c.lens = lens; co.rotation_euler = (mathutils.Vector((to[0], -to[1], to[2])) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{sys.argv[3]}/{f}.png'; bpy.ops.render.render(write_still=True)
    for n, e, t, l in (('hal_temple', (-22, 26, 7), (0, 0, 5), 32), ('hal_great', (-40, 62, 12), (0, 0, 9), 32), ('hal_house0', (-20, 14, 9), (0, 0, 2), 32)): show(n, e, t, l, [n])
    for n, (x, y, z) in at.items(): O[n].location = (x, -y, z)
    ts = []
    for m, u, v, z, a in P['TEMPLES']: o = O[m if m.startswith('hal_') else 'hal_' + m].copy(); sc.collection.objects.link(o); o.location = (u, -v, z); o.rotation_euler = (0, 0, a); O[f't{len(ts)}'] = o; ts.append(f't{len(ts)}')
    show('hill', (-150, 190, 60), (150, 5, 52), 40, list(at) + ts); show('stairs', (20, 60, 52), (110, 0, 44), 30, list(at) + ts)
