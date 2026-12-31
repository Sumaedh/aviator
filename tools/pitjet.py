# The jets' cockpit, built from measurements: python3 pitjet.py <crew_raw.glb> <repo>/assets/fonts <out folder> shot <name> <ex,ey,ez,tx,ty,tz,fov> [samples] | bake <colour|gloss|normal|sky|glow> <pixels> <samples> | export      (bpy package)
# An original layout for both jets: three screens, a keypad, warning lights, consoles whose lettering and switches come from one list, so a label always stands by its switch.
# Metres from the pilot's eye: x right, y up, z back (Blender's own axes are turned at the end). Every surface is unrolled as it is made and laid on one sheet, more finely where it is read (d); then Blender works out rounded edges, worn paint and how much sky each point sees.
import bpy, sys, os, math, random, numpy as np
from PIL import Image, ImageDraw, ImageFont
from mathutils import Vector
CREW, FONT, OUT, MODE = sys.argv[1:5]; os.makedirs(OUT, exist_ok=True); random.seed(4)
V = lambda *a: np.array(a, float)
unit = lambda a: a / np.linalg.norm(a)
class F:                                                                                # a place to work on: u right, v up, n toward whoever looks at it
    def __init__(s, o, u, v): s.o = V(*o); s.u = unit(V(*u)); s.v = unit(V(*v)); s.n = np.cross(s.u, s.v)
    def __call__(s, u, v, n=0): return s.o + u * s.u + v * s.v + n * s.n
    def on(s, u, v, n=0): return F(s(u, v, n), s.u, s.v)
    def turn(s, deg): c, k = math.cos(math.radians(deg)), math.sin(math.radians(deg)); return F(s.o, c * s.u + k * s.v, c * s.v - k * s.u)
    def lean(s, deg): c, k = math.cos(math.radians(deg)), math.sin(math.radians(deg)); return F(s.o, s.u, c * s.v + k * s.n)        # tips the top toward the reader
# ---- what is collected: faces with their own corners, their place on the unrolled island, their material and, for printed faces, their place on the print
FACE = []; ISLE = []; PIVOT = {}
def isle(d): ISLE.append(d); return len(ISLE) - 1
def face(part, pts, uv, m, i, smooth=False, pic=None): FACE.append((part, pts, uv, m, i, smooth, pic))
def ccw(p): a = sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))); return p if a > 0 else p[::-1]
def inset(p, c):
    n, q = len(p), []
    for i in range(n):
        a, b, e = V(*p[i - 1]), V(*p[i]), V(*p[(i + 1) % n]); x, y = unit(b - a), unit(e - b); n1, n2 = V(-x[1], x[0]), V(-y[1], y[0]); m = n1 + n2; q.append(tuple(b + m * c / max(.3, (m @ n1))))
    return q
def rr(w, h, r=0, k=3):                                                                 # a rectangle with round corners
    if not r: return [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (r - w / 2, h / 2 - r, 90), (r - w / 2, r - h / 2, 180), (w / 2 - r, r - h / 2, 270)):
        for i in range(k + 1): a = math.radians(a0 + 90 * i / k); out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out
def side(part, fr, a, b, na, nb, m, d, smooth=False, flip=False):                       # the strip between two outlines
    i, s, n = isle(d), 0, len(a)
    for k in range(n):
        p, q, P, Q = a[k], a[(k + 1) % n], b[k], b[(k + 1) % n]; l = math.dist(p, q); h = math.dist((*p, na), (*P, nb)); f = [fr(*p, na), fr(*q, na), fr(*Q, nb), fr(*P, nb)]; t = [(s, 0), (s + l, 0), (s + l, h), (s, h)]
        face(part, f[::-1] if flip else f, t[::-1] if flip else t, m, i, smooth); s += l
def prism(part, fr, poly, n0, n1, m, d=1, ch=0, pic=None, top=None, smooth=False, sd=None):   # an outline raised from n0 to n1; ch: a chamfer round the top; pic: what is printed on it
    p = ccw(poly); q = inset(p, ch) if ch else p; side(part, fr, p, p, n0, n1 - ch, m, (sd or d) * .7, smooth)
    if ch: side(part, fr, p, q, n1 - ch, n1, m, d * .8, smooth)
    face(part, [fr(*c, n1) for c in q], q, top or m, isle(d), False, pic)
def bezel(part, fr, W, H, w, h, n0, n1, m, d=1, r=.006, ch=.0015, deep=.007):              # a frame with a window in it
    o = ccw(rr(W, H, r)); side(part, fr, o, o, n0, n1 - ch, m, d * .6); O = inset(o, ch); side(part, fr, o, O, n1 - ch, n1, m, d * .7); i, k = isle(d), len(O) // 4; I = ccw(rr(w, h))   # corners of I run (-,-) (+,-) (+,+) (-,+)
    I = [I[2], I[3], I[0], I[1]]
    for c in range(4): fan = O[c * k:(c + 1) * k]; nx = O[((c + 1) * k) % len(O)]; ring = fan + [nx, I[(c + 1) % 4], I[c]]; face(part, [fr(*x, n1) for x in ring], ring, m, i)
    side(part, fr, ccw(rr(w, h)), ccw(rr(w, h)), n1 - deep, n1, m, d * .6, False, True)
def lathe(part, fr, prof, seg, m, d=1, cap=True, pic=None, top=None, sharp=False, turn=0):  # turned on a lathe: (radius, height) from the foot up
    c = [(math.cos(2 * math.pi * (k + turn) / seg), math.sin(2 * math.pi * (k + turn) / seg)) for k in range(seg)]; i = isle(d * .75); t = 0
    for (r0, n0), (r1, n1) in zip(prof, prof[1:]):
        h = math.hypot(r1 - r0, n1 - n0); R = max(r0, r1)
        for k in range(seg): a, b = c[k], c[(k + 1) % seg]; s = 2 * math.pi * R / seg; face(part, [fr(a[0] * r0, a[1] * r0, n0), fr(b[0] * r0, b[1] * r0, n0), fr(b[0] * r1, b[1] * r1, n1), fr(a[0] * r1, a[1] * r1, n1)], [(k * s, t), (k * s + s, t), (k * s + s, t + h), (k * s, t + h)], m, i, not sharp)
        t += h
    r, n = prof[-1]
    if cap and r > 0: q = [(x * r, y * r) for x, y in c]; face(part, [fr(*x, n) for x in q], q, top or m, isle(d), False, pic)
def strip(part, rings, m, d=1, smooth=True, closed=True, caps=(False, False)):           # a skin over a row of outlines
    i = isle(d); n = len(rings[0]); per = max(sum(np.linalg.norm(r[(k + 1) % n] - r[k]) for k in range(n if closed else n - 1)) for r in rings); t = 0
    for a, b in zip(rings, rings[1:]):
        h = max(np.linalg.norm(b[k] - a[k]) for k in range(n)); S = [0]
        for k in range(n): S.append(S[-1] + max(np.linalg.norm(r[(k + 1) % n] - r[k]) for r in (a, b)))
        z = per / max(1e-9, S[-1] if closed else S[-2])
        for k in range(n if closed else n - 1): e = (k + 1) % n; face(part, [a[k], a[e], b[e], b[k]], [(S[k] * z, t), (S[k + 1] * z, t), (S[k + 1] * z, t + h), (S[k] * z, t + h)], m, i, smooth)
        t += h
    for on, r in ((caps[0], rings[0][::-1]), (caps[1], rings[-1])):
        if on: r = np.array(r); c = r.mean(0); x = unit(r[0] - c); nn = unit(np.cross(r[0] - c, r[n // 4] - c)); y = np.cross(nn, x); face(part, list(r), [((p - c) @ x, (p - c) @ y) for p in r], m, isle(d))
def tube(part, pts, r, m, d=1, seg=10, caps=(False, False)):
    pts = [V(*p) for p in pts]; u = None; rings = []
    for k, p in enumerate(pts):
        t = unit(pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]); a = u if u is not None else (V(1, 0, 0) if abs(t[0]) < .9 else V(0, 1, 0)); u = unit(a - t * (a @ t)); w = np.cross(t, u); R = r[k] if isinstance(r, (list, tuple)) else r
        rings.append([p + R * (math.cos(2 * math.pi * j / seg) * u + math.sin(2 * math.pi * j / seg) * w) for j in range(seg)])
    strip(part, rings, m, d, True, True, caps)
def sheet(part, rows, m, d=1, smooth=True):   # one-sided: walls and floors look at the pilot (the eye is the origin), whichever way their rows were given
    rows = [list(r) for r in rows]; facing = sum(np.cross(np.subtract(rows[i][j + 1], rows[i][j]), np.subtract(rows[i + 1][j], rows[i][j])) @ np.negative(rows[i][j]) for i in range(len(rows) - 1) for j in range(len(rows[0]) - 1))
    if facing < 0: rows = [r[::-1] for r in rows]
    strip(part, rows, m, d, smooth, False)
# ---- the print: every lettered plate is drawn on one picture, four points to the millimetre
PX = 4000; PW, PH = 4096, 8192; PRINT = Image.new('RGB', (PW, PH), (30, 31, 32)); PEN = ImageDraw.Draw(PRINT); cur = [0, 0, 0]; FN = {}
BIG = 1.28; INK, FACEC = (212, 214, 208), (27, 28, 30)
def font(mm, bold=True): k = (round(mm * 4 * 1.35 * BIG), bold); return FN.get(k) or FN.setdefault(k, ImageFont.truetype(f"{FONT}/b612-{'700' if bold else '400'}.woff2", k[0]))
class Pic:
    def __init__(s, w, h, bg=FACEC):
        W, H = math.ceil(w * PX) + 8, math.ceil(h * PX) + 8
        if cur[0] + W > PW: cur[0] = 0; cur[1] += cur[2]; cur[2] = 0
        s.x, s.y, s.w, s.h = cur[0] + 4, cur[1] + 4, w, h; cur[0] += W; cur[2] = max(cur[2], H); assert cur[1] + H < PH, 'the print is full'; PEN.rectangle([s.x - 4, s.y - 4, s.x + W - 5, s.y + H - 5], fill=bg)
    def at(s, u, v): return s.x + (u + s.w / 2) * PX, s.y + (s.h / 2 - v) * PX
    def text(s, u, v, t, mm=2.6, c=INK, a='mm', bold=True): PEN.multiline_text(s.at(u, v), t, fill=c, font=font(mm, bold), anchor=a, align='center', spacing=2)
    def line(s, pts, c=INK, mm=.45): PEN.line([s.at(*p) for p in pts], fill=c, width=max(1, round(mm * 4)), joint='curve')
    def box(s, u0, v0, u1, v1, c=None, line=INK, mm=.45): a, b = s.at(u0, v1), s.at(u1, v0); PEN.rectangle([*a, *b], fill=c, outline=line, width=round(mm * 4))
    def disc(s, u, v, r, c=None, line=INK, mm=.45): a, b = s.at(u - r, v + r), s.at(u + r, v - r); PEN.ellipse([*a, *b], fill=c, outline=line, width=max(1, round(mm * 4)))
SCREW = Pic(.010, .010, (150, 150, 146)); SCREW.line([(-.0035, 0), (.0035, 0)], (20, 20, 20), .9)
def screw(part, fr, u, v, r=.0036): lathe(part, fr.on(u, v).turn(random.uniform(0, 180)), [(r, 0), (r, .0009), (r * .8, .0014)], 10, 'steel', 1, True, SCREW, 'plate')
# ---- switches
def toggle(part, fr, u, v, up=True, d=1): f = fr.on(u, v); lathe(part, f, [(.0062, 0), (.0062, .0028)], 6, 'steel', d, sharp=True); lathe(part, f, [(.0042, .0028), (.0042, .006)], 10, 'steel', d); q = f.on(0, 0, .005).lean(-24 if up else 24); lathe(part, F(q.o, q.u, q.v), [(.0021, 0), (.0024, .011), (.0036, .0165), (.0034, .0195), (.0018, .0208)], 8, 'steel', d)
def guard(part, fr, u, v, d=1): f = fr.on(u, v); prism(part, f, rr(.017, .034, .003, 2), 0, .003, 'dark', d); q = f.on(0, .001, .003).lean(-7); prism(part, q, rr(.0145, .029, .003, 2), 0, .0135, 'red', d, .0015)
def knob(part, fr, u, v, r=.0095, at=0, d=1, h=.013): f = fr.on(u, v).turn(-at); lathe(part, f, [(r * 1.25, 0), (r * 1.25, .002), (r * 1.02, .0035), (r * .96, h - .001), (r * .84, h)], 16, 'knob', d); prism(part, f.on(0, r * .28, h - .0004), rr(r * .34, r * 1.36, .001, 1), 0, .0032, 'knob', d); prism(part, f.on(0, r * .62, h + .0026), rr(r * .12, r * .56), 0, .0004, 'white', d)
def push(part, fr, u, v, w, h, t='', c=(44, 45, 46), ink=INK, mm=2.3, d=1, n=.0045): p = Pic(w, h, c); t and p.text(0, 0, t, mm, ink); prism(part, fr.on(u, v), rr(w, h, .0012, 1), 0, n, 'knob', d, .0006, p, 'print')
def plate(part, fr, w, h, items, title=None, d=1, t=.004, screws=True, lines=True, r=.002):   # a lettered plate held by four quarter-turn screws
    p = Pic(w, h); prism(part, fr, rr(w, h, r, 1), 0, t, 'dark', d, .0006, p, 'print', sd=.5); f = fr.on(0, 0, t); hw, hh = w / 2, h / 2
    if screws:
        for a in (-1, 1):
            for b in (-1, 1): screw(part, f, a * (hw - .0065), b * (hh - .0065))
    if title: tw = PEN.textlength(title, font=font(2.7)) / PX; y = hh - .0062; p.text(0, y, title, 2.7); g = hw - .0135; lines and p.line([(-tw / 2 - .002, y), (-g, y), (-g, -y), (g, -y), (g, y), (tw / 2 + .002, y)], (150, 152, 148), .35)
    for k, u, v, *a in items:
        o = a[-1] if a and isinstance(a[-1], dict) else {}; s = a[0] if a and isinstance(a[0], str) else ''
        if k == 'tog': toggle(part, f, u, v, o.get('up', random.random() < .7), d); p.text(u, v + .0145 + .0016 * s.count('\n'), s, 2.2); 'low' in o and p.text(u, v - .0145, o['low'], 2)
        elif k == 'guard': guard(part, f, u, v, d); p.text(u, v + .0215, s, 2.3)
        elif k == 'knob':
            r = o.get('r', .0095); at = o.get('at', random.uniform(-120, 120)); knob(part, f, u, v, r, at, d); p.text(u, v + r * 1.25 + .0065, s, 2.2)
            for g in range(-135, 136, 27): c, k2 = math.sin(math.radians(g)), math.cos(math.radians(g)); p.line([(u + c * r * 1.36, v + k2 * r * 1.36), (u + c * r * 1.6, v + k2 * r * 1.6)], INK, .4)
        elif k == 'push': push(part, f, u, v, o.get('w', .018), o.get('h', .013), s, o.get('c', (44, 45, 46)), o.get('ink', INK), o.get('mm', 2.2), d)
        elif k == 'text': p.text(u, v, s, o.get('mm', 2.2), o.get('c', INK), o.get('a', 'mm'))
        elif k == 'rule': p.line(o['p'], INK, .35)
        elif k == 'dial': dial(part, f, u, v, o['r'], s, o)
        elif k == 'lcd': p.box(u - o['w'] / 2, v - o['h'] / 2, u + o['w'] / 2, v + o['h'] / 2, (6, 8, 7)); p.text(u, v, s, o['h'] * 1000 * .44, (108, 176, 116)); bezel(part, f.on(u, v), o['w'] + .006, o['h'] + .006, o['w'], o['h'], 0, .003, 'dark', d * .7, .001, .0006, .003)
    return f
def dial(part, f, u, v, r, name, o):                                                    # a round instrument with its hand painted on
    p = Pic(2 * r, 2 * r, (10, 10, 11)); a0, a1, n = -140, 140, o.get('n', 10); P = lambda g, k: (math.sin(math.radians(g)) * r * k, math.cos(math.radians(g)) * r * k)
    for i in range(n * 2 + 1): g = a0 + (a1 - a0) * i / n / 2; p.line([P(g, .92), P(g, .8 if i % 2 else .74)], INK, .5 if i % 2 else .7)
    for i in range(2, n, 2): p.text(*P(a0 + (a1 - a0) * i / n, .56), str(i * o.get('k', 1)), r * 1000 * .15)
    p.text(0, -.42 * r, name, r * 1000 * .16); g = a0 + (a1 - a0) * o.get('v', .6); p.line([P(g + 180, .2), P(g, .8)], (236, 232, 214), r * 1000 * .06); p.disc(0, 0, r * .12, (40, 40, 40), None)
    face(part, [f(u + x * r, v + y * r, .0012) for x, y in RIM], [(x * r, y * r) for x, y in RIM], 'print', isle(1), False, p); lathe(part, f.on(u, v), [(r * 1.16, 0), (r * 1.16, .005), (r * 1.06, .0065), (r * .97, .005), (r * .96, .0012)], 24, 'dark', .8, False)
RIM = [(math.cos(2 * math.pi * k / 28), math.sin(2 * math.pi * k / 28)) for k in range(28)]
# ---- the live screens: one picture of 1024 by 768 for all; [x, y, w, h] on it, copied in pit.js
LIVE = dict(left=(0, 0, 320, 320), right=(320, 0, 320, 320), mid=(640, 0, 320, 384), rwr=(0, 320, 192, 192), att=(192, 320, 192, 192), eng=(384, 320, 208, 256), keys=(640, 384, 384, 88), warn=(640, 480, 128, 64), fire=(768, 480, 128, 64), gear=(896, 480, 64, 64))
def live(f, w, h, name, n=0, disc=None, u=0, v=0):
    x, y, W, H = LIVE[name]; q = [(a * w / 2, b * h / 2) for a, b in RIM] if disc else ccw(rr(w, h)); t = [(((a / w + .5) * W + x) / 1024, 1 - ((.5 - b / h) * H + y) / 768) for a, b in q]; FACE.append(('screens', [f(u + a, v + b, n) for a, b in q], t, 'screen', -1, False, None))
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pitjet_plan.py')).read())
PEN = None; PRINT.save(f'{OUT}/print.png')
# ---- lay the islands on the sheet
box = [[1e9, 1e9, -1e9, -1e9] for _ in ISLE]
for _, _, uv, _, i, _, _ in FACE:
    if i >= 0:
        b = box[i]
        for x, y in uv: b[0] = min(b[0], x); b[1] = min(b[1], y); b[2] = max(b[2], x); b[3] = max(b[3], y)
def lay(k, S, pad=2.5):                                                                     # rows, tallest first, a free strip under each row filled as it comes
    R = []
    for i, d in enumerate(ISLE): w, h = (box[i][2] - box[i][0]) * k * d + 2 * pad, (box[i][3] - box[i][1]) * k * d + 2 * pad; t = h > w; R.append((min(w, h), max(w, h), i, t))
    R.sort(reverse=True); sky = [[0, 0, S]]; at = {}                                        # skyline: [x, y, width]
    for h, w, i, t in R:
        best = None
        for a in range(len(sky)):
            x = sky[a][0]
            if x + w > S: break
            y, left, b = 0, w, a
            while left > 0: y = max(y, sky[b][1]); left -= sky[b][2]; b += 1
            if y + h <= S and (best is None or y < best[0]): best = (y, x)
        if best is None: return None
        y, x = best; at[i] = (x + pad, y + pad, t); new = []
        for sx, sy, sw in sky:
            if sx + sw <= x or sx >= x + w: new.append([sx, sy, sw]); continue
            if sx < x: new.append([sx, sy, x - sx])
            if sx + sw > x + w: new.append([x + w, sy, sx + sw - x - w])
        new.append([x, y + h, w]); new.sort(); sky = []
        for s in new:
            if sky and abs(sky[-1][1] - s[1]) < 1e-6: sky[-1][2] += s[2]
            else: sky.append(s)
    return at
S = 2048; lo, hi = 300, 4000
for _ in range(9):
    m = (lo + hi) / 2
    if lay(m, S): lo = m
    else: hi = m
K = lo; AT = lay(K, S); print(f'{len(FACE)} faces, {len(ISLE)} islands, {K / 1000:.2f} points a millimetre at 2048')
def spot(i, x, y): X, Y, t = AT[i]; k = K * ISLE[i]; a, b = (x - box[i][0]) * k, (y - box[i][1]) * k; return ((X + (b if t else a)) / S, (Y + (a if t else b)) / S) if not t else ((X + b) / S, (Y + (box[i][2] - box[i][0]) * k - a) / S)
# ---- into Blender
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; MATS = {}
sheet_im = bpy.data.images.load(f'{OUT}/print.png')
#            colour (linear)        gloss metal wear  bump: grain, height
STUFF = dict(grey=((.098, .107, .111), .58, 0, .55, 900, .10), dark=((.020, .021, .023), .55, 0, .6, 900, .12), print=(None, .52, 0, .35, 900, .05), plate=(None, .38, 1, 0, 900, 0), knob=((.017, .017, .018), .42, 0, .35, 700, .05), steel=((.50, .50, .48), .34, 1, 0, 900, .03), red=((.36, .014, .010), .42, 0, .5, 900, .03), yellow=((.62, .40, .02), .45, 0, .4, 900, .03),
             white=((.7, .7, .66), .5, 0, 0, 900, 0), cloth=((.0125, .0127, .0135), .93, 0, 0, 2600, .5), floor=((.075, .078, .082), .5, .2, 1, 1200, .15), rubber=((.016, .016, .017), .72, 0, 0, 600, .12), olive=((.045, .05, .03), .85, 0, 0, 2200, .4), key=((.060, .062, .064), .5, 0, .2, 900, .03), green=((.02, .16, .05), .45, 0, .4, 900, .03))
def stuff(name):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); MATS[name] = m; m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N, L = nt.nodes.new, nt.links.new; out = N('ShaderNodeOutputMaterial'); b = N('ShaderNodeBsdfPrincipled'); L(b.outputs[0], out.inputs[0])
    if name in ('screen', 'glass'): b.inputs['Base Color'].default_value = (.01, .03, .02, 1); b.inputs['Roughness'].default_value = .1; b.inputs['Alpha'].default_value = .15 if name == 'glass' else 1; return m
    c, rough, metal, wear, grain, high = STUFF[name]; geo = N('ShaderNodeNewGeometry'); pos = N('ShaderNodeTexCoord')
    def noise(s, det=4): n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = s; n.inputs['Detail'].default_value = det; L(pos.outputs['Object'], n.inputs['Vector']); return n.outputs['Fac']
    def math_(op, a, b_=None, c_=None, clamp=False):
        n = N('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, x in enumerate((a, b_, c_)):
            if x is None: continue
            if isinstance(x, (int, float)): n.inputs[i].default_value = x
            else: L(x, n.inputs[i])
        return n.outputs[0]
    def ramp(x, a, b_): n = N('ShaderNodeMapRange'); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b_; n.interpolation_type = 'SMOOTHSTEP'; L(x, n.inputs['Value']); return n.outputs['Result']
    def mix(f, a, b_):
        n = N('ShaderNodeMix'); n.data_type = 'RGBA'; (L(f, n.inputs['Factor']) if not isinstance(f, (int, float)) else setattr(n.inputs['Factor'], 'default_value', f))
        for i, x in ((6, a), (7, b_)): (setattr(n.inputs[i], 'default_value', (*x, 1)) if isinstance(x, tuple) else L(x, n.inputs[i]))
        return n.outputs[2]
    if c is None: t = N('ShaderNodeTexImage'); t.image = sheet_im; uv = N('ShaderNodeUVMap'); uv.uv_map = 'print'; L(uv.outputs[0], t.inputs['Vector']); col = t.outputs['Color']
    else: col = N('ShaderNodeRGB').outputs[0]; col.default_value = (*c, 1)
    grey_ = N('ShaderNodeRGBToBW'); L(col, grey_.inputs[0]); lit = ramp(grey_.outputs[0], .12, .4) if c is None else math_('MULTIPLY', grey_.outputs[0], 0)   # what is printed in white shines after dark
    bev = N('ShaderNodeBevel'); bev.samples = 8; bev.inputs['Radius'].default_value = .0011
    dot = N('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; L(bev.outputs[0], dot.inputs[0]); L(geo.outputs['Normal'], dot.inputs[1]); edge = ramp(math_('SUBTRACT', 1, dot.outputs['Value']), .02, .16)
    ao = N('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = .012; nook = ramp(math_('SUBTRACT', 1, ao.outputs['AO']), .25, .8)
    tone = math_('MULTIPLY_ADD', noise(14), .5, .75); var = N('ShaderNodeVectorMath'); var.operation = 'SCALE'; L(col, var.inputs[0]); L(tone, var.inputs['Scale']); col = var.outputs[0]
    dust = math_('MULTIPLY', ramp(noise(5), .42, .75), .09); col = mix(math_('ADD', math_('MULTIPLY', nook, .22), dust), col, (.105, .098, .085))   # dust lies in corners and in patches
    scuff = 0
    if wear: scuff = math_('MULTIPLY', math_('MULTIPLY', edge, ramp(noise(55), .47, .60)), wear, clamp=True); fine = math_('MULTIPLY', ramp(noise(190, 2), .70, .76), .5 * wear); scuff = math_('MAXIMUM', scuff, math_('MULTIPLY', fine, ramp(noise(9), .5, .62))); col = mix(scuff, col, (.34, .34, .33) if name != 'print' else (.2, .2, .2))
    R = math_('MULTIPLY_ADD', noise(30), .3, rough - .15); R = math_('ADD', R, math_('MULTIPLY', nook, .15)) ; R = math_('SUBTRACT', R, math_('MULTIPLY', scuff, .15) if wear else 0); M_ = math_('MAXIMUM', metal, math_('MULTIPLY', scuff, .8)) if wear else math_('ADD', metal, 0)
    bump = N('ShaderNodeBump'); bump.inputs['Strength'].default_value = high; bump.inputs['Distance'].default_value = .0006; L(noise(grain, 2), bump.inputs['Height']); L(bev.outputs[0], bump.inputs['Normal'])
    if name == 'floor':                                                                      # raised bars, crossways in turn, so that boots hold
        w = N('ShaderNodeTexChecker'); w.inputs['Scale'].default_value = 40; L(pos.outputs['Object'], w.inputs['Vector']); bump.inputs['Strength'].default_value = .5
    L(col, b.inputs['Base Color']); L(R, b.inputs['Roughness']); L(M_, b.inputs['Metallic']); L(bump.outputs[0], b.inputs['Normal'])
    cb = N('ShaderNodeCombineColor'); L(R, cb.inputs[1]); L(M_, cb.inputs[2]); far = N('ShaderNodeAmbientOcclusion'); far.samples = 1; far.inputs['Distance'].default_value = 1.1
    em = N('ShaderNodeEmission'); em.name = 'em'; m['x'] = 1; WAY[name] = dict(colour=col, gloss=cb.outputs[0], sky=far.outputs['AO'], glow=lit, em=em, bsdf=b, out=out); return m
WAY = {}
def mesh(name, faces, pivot=(0, 0, 0)):
    vs, fs, ix = [], [], {}
    for part, pts, *_ in faces:
        f = []
        for p in pts:
            q = (round(p[0] - pivot[0], 5), round(p[1] - pivot[1], 5), round(p[2] - pivot[2], 5)); f.append(ix[q] if q in ix else ix.setdefault(q, len(vs))); len(vs) == ix[q] and vs.append((q[0], -q[2], q[1]))
        fs.append(f)
    keep = [i for i, f in enumerate(fs) if len(set(f)) > 2]; clean = []
    for i in keep: f = fs[i]; clean.append([(k, c) for c, k in enumerate(f) if k != f[c - 1]])
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], [[k for k, _ in f] for f in clean]); names = sorted({faces[i][3] for i in keep}); [me.materials.append(stuff(n)) for n in names]; a, b = me.uv_layers.new(name='sheet'), me.uv_layers.new(name='print'); assert len(me.polygons) == len(keep), (name, len(me.polygons), len(keep))
    for poly, i, f in zip(me.polygons, keep, clean):
        _, _, uv, m, isl, smooth, pic = faces[i]; poly.material_index = names.index(m); poly.use_smooth = True
        for l, (_, c) in zip(poly.loop_indices, f):
            x, y = uv[c]; a.data[l].uv = (x, y) if isl < 0 else spot(isl, x, y)
            if pic: X, Y = pic.at(x, y); b.data[l].uv = (X / PW, 1 - Y / PH)
    me.set_sharp_from_angle(angle=math.radians(38)); me.validate(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
parts = {}
for f in FACE: parts.setdefault(f[0], []).append(f)
print({k: sum(len(f[1]) - 2 for f in v) for k, v in parts.items()})
if MODE == 'export':
    for k, f in parts.items(): o = mesh(k, f, PIVOT.get(k, (0, 0, 0))); p = PIVOT.get(k, (0, 0, 0)); o.location = (p[0], -p[2], p[1]); o.data.uv_layers.remove(o.data.uv_layers['print'])
    for m in MATS.values(): m.node_tree.nodes.clear(); m.node_tree.nodes.new('ShaderNodeOutputMaterial')
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/pit_raw.glb', export_materials='EXPORT', export_image_format='NONE', export_tangents=False, export_apply=False); sys.exit()
seat = None; bpy.ops.import_scene.gltf(filepath=CREW)                                      # the seat stands in the room while its light is worked out; the pilot does not
for o in list(bpy.data.objects):
    if o.name == 'seat': seat = o
for o in list(bpy.data.objects):
    if o is not seat and not (MODE == 'shot' and sys.argv[5].startswith('p') and o.name == 'pilot_lo'): bpy.data.objects.remove(o)
    else: o.location += Vector((0, -.01, -.774))
solid = [f for f in FACE if f[3] not in ('screen', 'glass')]; room = mesh('room', solid); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.55, .68, .9, 1); bg.inputs[1].default_value = 1.0
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
if MODE == 'shot':
    name, view = sys.argv[5:7]; e = list(map(float, view.split(','))); sc.cycles.samples = int(sys.argv[7]) if len(sys.argv) > 7 else 24; sc.cycles.use_denoising = True; mesh('screens', parts['screens'])
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (e[0], -e[2], e[1]); cam.rotation_euler = (Vector((e[3], -e[5], e[4])) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(e[6]); cam.data.clip_start = .01
    s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); s.data.energy = 4; s.data.color = (1, .93, .84); s.data.angle = .01; s.rotation_euler = (math.radians(40), math.radians(28), 0); sc.collection.objects.link(s); sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = .8
    sc.render.resolution_x, sc.render.resolution_y = 1200, 760; sc.render.filepath = f'{OUT}/{name}.jpg'; sc.render.image_settings.file_format = 'JPEG'; bpy.ops.render.render(write_still=True)
if MODE == 'bake':
    what, px, n = sys.argv[5], int(sys.argv[6]), int(sys.argv[7]); im = bpy.data.images.new('b', px, px, float_buffer=False); im.colorspace_settings.name = 'sRGB' if what == 'colour' else 'Non-Color'; sc.cycles.samples = n; sc.cycles.use_adaptive_sampling = False; sc.cycles.use_denoising = False
    for k, m in MATS.items():
        if k not in WAY: continue
        nt, w_ = m.node_tree, WAY[k]; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.nodes.active = t; uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'sheet'; nt.links.new(uv.outputs[0], t.inputs[0])
        if what != 'normal': nt.links.new(w_[what], w_['em'].inputs[0]); nt.links.new(w_['em'].outputs[0], w_['out'].inputs[0])
    room.data.uv_layers.active = room.data.uv_layers['sheet']; only(room); sc.render.bake.margin = 6; bpy.ops.object.bake(type='NORMAL' if what == 'normal' else 'EMIT', margin=6); im.filepath_raw = f'{OUT}/{what}.png'; im.file_format = 'PNG'; im.save()
