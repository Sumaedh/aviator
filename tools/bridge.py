"""The suspension bridge between the two islands (assets/bridge.glb, assets/bridge.webp): python3 bridge.py <folder>, then node bridge.mjs <folder>. Needs numpy, cv2 and Blender's bpy (only to look round from each corner).
Its measurements are ours: 2,120 m from shore to shore, towers 1,540 m apart and 214 m high, a riveted steel truss 8 m deep under four lanes. Metres, x along the bridge from its middle, y above the sea, z across it.
  deck_hi, deck_lo, deck_far  20 m of deck, y from the road; repeated 104 times by bridge.js
  gap_hi, gap_lo              the same between the legs of a tower
  tower_hi, tower_lo          one tower with its pier
  end                         one end: abutment, pylons, the houses the cables are anchored in, and the road over it
  lamp                        a street lamp
Colours: red how open the place is to the sky, green what it is made of (KIND). The cables and hangers are drawn by bridge.js: they are thinner than a pixel from most places and have to be widened there."""
import sys, json, numpy as np, cv2
OUT = sys.argv[1]; DECK, HALF, TOWER, TOP, SIDE = 78., 1060., 770., 214., 14.5
STEEL, LACE, PLATE, RAIL, ROAD, CONC, GLASS, WALK = range(8)   # the first four are layers of the picture

class Shape:
    def __init__(s): s.p, s.n, s.uv, s.k, s.i = [], [], [], [], []
    def quad(s, a, b, c, d, kind, uv=None, two=False):
        """Corners in order, anticlockwise seen from outside. uv: metres along and across, or given."""
        a, b, c, d = (np.array(v, float) for v in (a, b, c, d)); n = np.cross(b - a, d - a) + np.cross(d - c, b - c); n /= np.linalg.norm(n) + 1e-12; o = len(s.p)
        if uv is None: L, W = np.linalg.norm(b - a), np.linalg.norm(d - a); uv = [(0, 0), (0, L), (W, L), (W, 0)]
        s.p += [a, b, c, d]; s.n += [n] * 4; s.uv += uv; s.k += [kind] * 4; s.i += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
        if two: s.quad(a, d, c, b, kind, [uv[0], uv[3], uv[2], uv[1]])
    def bar(s, a, b, w, h, kinds=(STEEL,) * 4, up=(0, 1, 0), cuts=1, caps=False, unit=2.):
        """A straight member from a to b, w wide and h high. kinds: top, right, bottom, left (None leaves a side out). Its picture lies along it, from edge to edge."""
        a, b = np.array(a, float), np.array(b, float); f = b - a; L = np.linalg.norm(f); f /= L; r = np.cross(f, up); r /= np.linalg.norm(r); u = np.cross(r, f); c = [(-1, 1), (1, 1), (1, -1), (-1, -1)]; at = lambda t, q: a + f * L * t + r * q[0] * w / 2 + u * q[1] * h / 2
        for e in range(4):
            if kinds[e] is None: continue
            q0, q1 = c[e], c[(e + 1) % 4]; across = w if e % 2 == 0 else h; k = kinds[e]
            for t in range(cuts):
                t0, t1 = t / cuts, (t + 1) / cuts; v0, v1 = (t0 * L, t1 * L); uu = across
                if k in (STEEL, LACE): uu = 1.; scale = unit if k == STEEL else across * 2; v0, v1 = v0 / scale, v1 / scale
                s.quad(at(t0, q1), at(t1, q1), at(t1, q0), at(t0, q0), k, [(0, v0), (0, v1), (uu, v1), (uu, v0)])
        if caps: s.quad(at(0, c[3]), at(0, c[2]), at(0, c[1]), at(0, c[0]), PLATE); s.quad(at(1, c[0]), at(1, c[1]), at(1, c[2]), at(1, c[3]), PLATE)
    def block(s, x0, x1, y0, y1, z0, z1, kind, skip='', cut=1):
        """A box. skip: faces left out (x X y Y z Z: lower, upper)."""
        q = lambda a, b, c, d: s.quad(a, b, c, d, kind)
        for t in range(cut):
            a, b = x0 + (x1 - x0) * t / cut, x0 + (x1 - x0) * (t + 1) / cut
            if 'Y' not in skip: q((a, y1, z1), (b, y1, z1), (b, y1, z0), (a, y1, z0))
            if 'y' not in skip: q((a, y0, z0), (b, y0, z0), (b, y0, z1), (a, y0, z1))
            if 'Z' not in skip: q((a, y0, z1), (b, y0, z1), (b, y1, z1), (a, y1, z1))
            if 'z' not in skip: q((b, y0, z0), (a, y0, z0), (a, y1, z0), (b, y1, z0))
        if 'X' not in skip: q((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1))
        if 'x' not in skip: q((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0))
    def loft(s, rings, kind, caps=(False, True)):
        """Rings of points (anticlockwise from above), bottom to top, joined by flat faces."""
        rings = [np.array(r, float) for r in rings]; n = len(rings[0])
        for lo, hi in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                if np.linalg.norm(lo[i] - lo[j]) + np.linalg.norm(hi[i] - hi[j]) < 1e-6: continue
                a, b, c, d = lo[i], lo[j], hi[j], hi[i]; w = np.linalg.norm(b - a); s.quad(a, b, c, d, kind, [(0, a[1]), (w, b[1]), (w, c[1]), (0, d[1])])
        for cap, r in zip(caps, (rings[0][::-1], rings[-1])):
            if not cap: continue
            m = r.mean(0)
            for i in range(n): a, b = r[i], r[(i + 1) % n]; o = len(s.p); s.p += [m, a, b]; nn = np.cross(a - m, b - m); s.n += [nn / (np.linalg.norm(nn) + 1e-12)] * 3; s.uv += [(q[0], q[2]) for q in (m, a, b)]; s.k += [kind] * 3; s.i += [(o, o + 1, o + 2)]
    def add(s, o, move=(0, 0, 0), flip=False):
        n = len(s.p); m = np.array(move, float); f = np.array([1, 1, -1.]) if flip else np.ones(3); s.p += [np.array(p) * f + m for p in o.p]; s.n += [np.array(q) * f for q in o.n]; s.uv += o.uv; s.k += o.k; s.i += [(a + n, c + n, b + n) if flip else (a + n, b + n, c + n) for a, b, c in o.i]; return s
    def both(s): return Shape().add(s).add(s, flip=True)

XL = (STEEL, LACE, STEEL, LACE); LX = (LACE, STEEL, LACE, STEEL)
TC, BC = -.75, -8.65   # the middle of the upper and the lower chord, from the road
def deck(level, gap=False):
    """20 m of deck. level 0 near, 1 lo, 2 far. gap: between the legs of a tower, where the trusses stop."""
    s, h = Shape(), Shape(); near = level == 0; ends = [(-10, 10)] if not gap else [(-10, -4.9), (4.9, 10)]
    # one truss and one side of the deck: h, mirrored at the end
    for a, b in ends:
        for y in (TC, BC): h.bar((a, y, SIDE), (b, y, SIDE), .8, .95, (STEEL,) * 4, cuts=max(1, round((b - a) / 5)) if near else 1)
    nodes = [-10, 0] if not gap else [-10, 10]; P = (PLATE, None, PLATE, None) if level == 2 else LX
    for x in nodes:
        if near or level == 1: h.bar((x, BC + .47, SIDE), (x, TC - .47, SIDE), .52, .5, XL if near else (None, STEEL, None, STEEL), up=(1, 0, 0))
    if not gap:
        for a, b in (((-10, TC, SIDE), (0, BC, SIDE)), ((0, BC, SIDE), (10, TC, SIDE))):
            if level < 2: h.bar(a, b, .55, .6, LX if near else (LACE, STEEL, None, STEEL), up=(0, 1, 0))
            else: d = np.array([0, .42, 0]); h.quad(np.array(a) - d, np.array(b) - d, np.array(b) + d, np.array(a) + d, STEEL, [(0, 0), (0, 5), (1, 5), (1, 0)], two=True)
    if near:
        for x in nodes:
            for y, g in ((TC, -1), (BC, 1)):   # plates where the members meet
                for z, w in ((SIDE + .43, 1), (SIDE - .43, -1)):
                    big = 1.35 if (y == TC) == (x != 0) else .85; q = [(x - big, y - .5 * g), (x - big, y + .35 * g), (x - big * .55, y + 1.5 * g), (x + big * .55, y + 1.5 * g), (x + big, y + .35 * g), (x + big, y - .5 * g)]; q = [(min(10.4, max(-10.4, u)), v) for u, v in q]
                    if (g > 0) == (w > 0): q = q[::-1]
                    c = (x, y + .4 * g)
                    for i in range(6): a, b = q[i], q[(i + 1) % 6]; o = len(h.p); h.p += [np.array((*c, z)), np.array((*a, z)), np.array((*b, z))]; h.n += [np.array((0, 0, w))] * 3; h.uv += [(v[0], v[1]) for v in (c, a, b)]; h.k += [PLATE] * 3; h.i += [(o, o + 1, o + 2)]
    # the road: slab, edge girder, walk, parapets
    h.quad((-10, 0, 9.6), (10, 0, 9.6), (10, 0, 0), (-10, 0, 0), ROAD, [(-10, 9.6), (10, 9.6), (10, 0), (-10, 0)])
    out = 13.95 if not gap else 11.4
    if near:
        h.block(-10, 10, 0, .22, 9.6, 9.95, CONC, 'xXyz'); h.quad((-10, 0, 9.6), (-10, .22, 9.6), (10, .22, 9.6), (10, 0, 9.6), CONC)
        h.quad((-10, .16, out), (10, .16, out), (10, .16, 9.95), (-10, .16, 9.95), WALK, [(-10, out), (10, out), (10, 9.95), (-10, 9.95)]); h.quad((-10, -.3, out), (10, -.3, out), (10, .16, out), (-10, .16, out), PLATE)
        h.quad((-10, -.28, 0), (10, -.28, 0), (10, -.28, out), (-10, -.28, out), PLATE)
        for y, t in ((.55, .1), (.82, .1), (1.1, .14)): h.bar((-10, y, 9.78), (10, y, 9.78), t, t * 1.3, (PLATE,) * 4)
        for x in np.arange(-9, 10, 2.): h.bar((x, .2, 9.86), (x, 1.05, 9.86), .16, .1, (PLATE,) * 4, up=(1, 0, 0))
        for a in np.arange(-10, 10, 2.5): h.quad((a, .16, out - .1), (a + 2.5, .16, out - .1), (a + 2.5, 1.4, out - .1), (a, 1.4, out - .1), RAIL, [(0, 0), (1, 0), (1, 1), (0, 1)], two=True)
        h.bar((-10, 1.42, out - .1), (10, 1.42, out - .1), .16, .09, (PLATE,) * 4)
        for z in (2.9, 6.0, 8.9):   # stringers under the slab
            h.quad((-10, -1.0, z), (10, -1.0, z), (10, -.28, z), (-10, -.28, z), STEEL, [(0, 0), (0, 10), (1, 10), (1, 0)], two=True); h.block(-10, 10, -1.06, -1.0, z - .17, z + .17, PLATE, 'xXYzZ'); h.quad((-10, -1.0, z + .17), (10, -1.0, z + .17), (10, -1.0, z - .17), (-10, -1.0, z - .17), PLATE)
        if not gap: h.bar((-10, -1.9, 7.4), (10, -1.9, 7.4), .34, .34, (PLATE,) * 4, up=(0, .7, .7)); h.bar((-10, -1.75, 11.6), (10, -1.75, 11.6), .5, .12, (PLATE,) * 4)   # a water main and a tray of cables
    else:
        h.block(-10, 10, -.3, .16, 9.6, out, WALK, 'xXyz'); h.quad((-10, -.3, 0), (10, -.3, 0), (10, -.3, out), (-10, -.3, out), PLATE)
        if level == 1: h.quad((-10, 0, 9.7), (10, 0, 9.7), (10, 1.15, 9.7), (-10, 1.15, 9.7), RAIL, [(0, 0), (8, 0), (8, 1), (0, 1)], two=True); h.quad((-10, .16, out - .1), (10, .16, out - .1), (10, 1.45, out - .1), (-10, 1.45, out - .1), RAIL, [(0, 0), (8, 0), (8, 1), (0, 1)], two=True)
    # across: floor beams, and bracing between the lower chords
    for x in (nodes if not gap else [-10, 10]):
        z1 = SIDE - .4 if not gap or abs(x) == 10 else 11
        if level < 2:
            h.quad((x, -2.75, 0), (x, -2.75, z1), (x, -.3, z1), (x, -.3, 0), PLATE, two=True)
            h.block(x - .26, x + .26, -2.82, -2.74, 0, z1, PLATE, 'zZ')
        if near:
            for z in np.arange(1.6, 13, 1.75): h.block(x - .2, x + .2, -2.74, -1.06 if z < 9.2 else -.3, z - .02, z + .02, PLATE, 'yY')
            h.bar((x, BC, 0), (x, BC, SIDE - .4), .42, .42, LX, unit=2.); h.bar((x, BC + .3, SIDE - .5), (x, -2.8, 6.5), .34, .34, (LACE, STEEL, LACE, STEEL), up=(1, 0, 0)); h.bar((x, BC + .2, .4), (x, -2.8, 6.0), .34, .34, (LACE, STEEL, LACE, STEEL), up=(1, 0, 0))
        elif level == 1: h.bar((x, BC, 0), (x, BC, SIDE - .4), .4, .4, (STEEL, None, STEEL, None))
    if not gap and level < 2:
        for a, b in (((-10, BC, SIDE - .4), (0, BC, 0)), ((0, BC, 0), (10, BC, SIDE - .4))): h.bar(a, b, .42, .36, LX if near else (STEEL, None, STEEL, None))
    return h.both()

def cross(hx, hz, y, cx=0., cz=0., a=.62, b=.55):
    """A leg from above: a rectangle with two steps cut out of every corner."""
    q = [(hx, hz - 2 * b), (hx - a, hz - 2 * b), (hx - a, hz - b), (hx - 2 * a, hz - b), (hx - 2 * a, hz)]; r = q + [(-x, z) for x, z in q[::-1]]; r = r + [(-x, -z) for x, z in r]
    return [(cx + x, y, cz + z) for x, z in r][::-1]
STAGES = [(10, 60, 4.7, 3.7), (60, 106, 4.25, 3.3), (106, 152, 3.8, 2.95), (152, 205, 3.35, 2.6)]
def leg(s, near):
    for k, (y0, y1, hx, hz) in enumerate(STAGES):
        ys = np.linspace(y0, y1, 7 if near else 2); s.loft([cross(hx, hz, y, 0, SIDE) for y in ys], PLATE, (False, True))
        if near:   # a cornice where a stage ends, a foot where the next begins
            s.loft([cross(hx + .05, hz + .05, y1 - 1.6, 0, SIDE), cross(hx + .32, hz + .32, y1 - 1.1, 0, SIDE), cross(hx + .32, hz + .32, y1 - .2, 0, SIDE), cross(hx + .02, hz + .02, y1 + .05, 0, SIDE)], PLATE, (False, False))
            for side in (1, -1):   # ribs up the broad faces
                for z in (-.9, 0, .9): s.block(*sorted((side * hx, side * (hx + .2))), y0 + 1.2, y1 - 1.7, SIDE + z - .13, SIDE + z + .13, PLATE, 'y' + ('x' if side > 0 else 'X'))
                for x in (-1.2, 0, 1.2): s.block(x - .13, x + .13, y0 + 1.2, y1 - 1.7, *sorted((SIDE + side * hz, SIDE + side * (hz + .2))), PLATE, 'y' + ('z' if side > 0 else 'Z'))
    r = lambda a, b, y: [(a, y, SIDE + b), (a, y, SIDE - b), (-a, y, SIDE - b), (-a, y, SIDE + b)]   # the saddle the cable lies in
    s.loft([r(3.9, 3.0, 205), r(3.9, 3.0, 206.6), r(3.3, 2.5, 206.6), r(3.3, 2.5, 210.5), r(2.7, 1.5, 212.6), r(2.7, 1.5, 214.6), r(2.2, 1.1, 215.4)], PLATE)
    if near:
        for x0, z0, x1, z1 in ((-3.8, 2.9, 3.8, 2.9), (-3.8, -2.9, 3.8, -2.9), (-3.8, -2.9, -3.8, 2.9), (3.8, -2.9, 3.8, 2.9)): s.quad((x0, 206.6, SIDE + z0), (x1, 206.6, SIDE + z1), (x1, 207.8, SIDE + z1), (x0, 207.8, SIDE + z0), RAIL, [(0, 0), (3, 0), (3, 1), (0, 1)], two=True)
def portal(s, top, hz, hx, rise, near, depth=4.6):
    """A brace between the legs: an arched lattice, twice, one behind the other."""
    zi = SIDE - hz + .2; n = 8; zs = np.linspace(-zi, zi, n + 1); low = lambda z: top - depth - rise * abs(z / zi) ** 2.4
    for x in (hx - 1.5, -(hx - 1.5)):
        s.bar((x, top - .7, -zi), (x, top - .7, zi), 1.0, 1.4, (STEEL,) * 4, cuts=n if near else 2)
        for a, b in zip(zs, zs[1:]):
            s.bar((x, low(a), a), (x, low(b), b), 1.0, 1.2, (STEEL,) * 4)
            for p, q in (((x, low(a) + .5, a), (x, top - 1.3, b)), ((x, low(b) + .5, b), (x, top - 1.3, a))): s.bar(p, q, .5, .46, (LACE, STEEL, LACE, STEEL) if near else (None, STEEL, None, STEEL))
        for z in zs[1:-1]: s.bar((x, low(z) + .5, z), (x, top - 1.3, z), .6, .6, (STEEL,) * 4 if near else (None, STEEL, None, STEEL), up=(1, 0, 0))
    if near:
        for z in zs[1:-1]:
            for y in (top - .7, low(z)): s.bar((-(hx - 2), y, z), (hx - 2, y, z), .5, .5, (STEEL, LACE, STEEL, LACE))
        for a, b in zip(zs, zs[1:]): s.bar((-(hx - 1.9), top - .1, a), (hx - 1.9, top - .1, b), .35, .1, (STEEL, None, STEEL, None))
def tower(near):
    s = Shape(); h = Shape(); leg(h, near); s.add(h.both())
    portal(s, 204, STAGES[3][3], STAGES[3][2], 5.5, near, 5.2); portal(s, 151, STAGES[2][3], STAGES[2][2], 5, near); portal(s, 105, STAGES[1][3], STAGES[1][2], 4.6, near, 4.2)
    zi = SIDE - STAGES[0][3] + .3
    for y in (63.5, 38):
        for x in (2.4, -2.4): s.bar((x, y, -zi), (x, y, zi), 1.3, 3.2, (STEEL, PLATE, STEEL, PLATE), cuts=6 if near else 1)
    for y0, y1 in ((12.5, 36.4), (39.6, 61.9)):   # crosses under the deck
        for x in (2.4, -2.4):
            for k in (1, -1): s.bar((x, y0, -zi * k), (x, y1, zi * k), 1.15, 1.3, (LACE, STEEL, LACE, STEEL) if near else (None, STEEL, None, STEEL), cuts=4 if near else 1)
        if near:
            for t in np.linspace(.12, .88, 7):
                for k in (1, -1): s.bar((-2, y0 + (y1 - y0) * t, zi * k * (2 * t - 1)), (2, y0 + (y1 - y0) * t, zi * k * (2 * t - 1)), .4, .4, (STEEL,) * 4)
            g = 2.2; ym = (y0 + y1) / 2
            for x, w in ((3.1, 1), (1.7, -1), (-1.7, 1), (-3.1, -1)): q = [(x, ym - g, 0), (x, ym, -g), (x, ym + g, 0), (x, ym, g)]; s.quad(*(q if w > 0 else q[::-1]), PLATE)
    # the pier: rounded ends, three steps, a fender round it at the water
    def oval(rx, rz, y, n=40 if near else 20):
        a = np.linspace(0, 2 * np.pi, n, endpoint=False); c, d = np.cos(a), np.sin(a); return [(rx * np.sign(u) * abs(u) ** .62, y, rz * np.sign(v) * abs(v) ** .62) for u, v in zip(c, d)][::-1]
    s.loft([oval(12, 27, -26), oval(12, 27, 3.4), oval(11.4, 26.4, 4), oval(11.4, 26.4, 6), oval(9.4, 23.8, 6.2), oval(9.4, 23.8, 8.2)], CONC); h = Shape(); h.loft([[(a, y, SIDE + b), (a, y, SIDE - b), (-a, y, SIDE - b), (-a, y, SIDE + b)] for a, b, y in ((6.6, 5.6, 8), (6.6, 5.6, 9.4), (5.6, 4.6, 10.6))], CONC); s.add(h.both())
    if near:
        a = np.linspace(0, 2 * np.pi, 56, endpoint=False)
        for u, v in zip(np.cos(a), np.sin(a)): x, z = 12.55 * np.sign(u) * abs(u) ** .62, 27.55 * np.sign(v) * abs(v) ** .62; s.bar((x, -4, z), (x, 3.1, z), .5, .5, (CONC,) * 4, up=(1, 0, 0), caps=True)
        for y in (.9, 2.4): r = oval(12.9, 27.9, y, 48); [s.bar(p, q, .3, .45, (PLATE,) * 4) for p, q in zip(r, r[1:] + r[:1])]
    return s

def end():
    """The end at +x: truss up to HALF, then concrete on the land."""
    h = Shape(); a, b = HALF, 1142.
    h.quad((a, DECK, 9.6), (b, DECK, 9.6), (b, DECK, 0), (a, DECK, 0), ROAD, [(a, 9.6), (b, 9.6), (b, 0), (a, 0)])
    for x0, x1 in zip(np.linspace(a, b, 9), np.linspace(a, b, 9)[1:]):
        h.quad((x0, DECK + .16, 14.4), (x1, DECK + .16, 14.4), (x1, DECK + .16, 9.6), (x0, DECK + .16, 9.6), WALK, [(x0, 14.4), (x1, 14.4), (x1, 9.6), (x0, 9.6)]); h.quad((x0, DECK, 9.6), (x0, DECK + .16, 9.6), (x1, DECK + .16, 9.6), (x1, DECK, 9.6), CONC)
        h.block(x0, x1, DECK, DECK + 1.15, 14.4, 14.9, CONC, 'xXy'); h.quad((x0, 40, 14.9), (x1, 40, 14.9), (x1, DECK, 14.9), (x0, DECK, 14.9), CONC); h.block(x0 + 9.6, x0 + 10.65, 40, DECK + 1.4, 14.2, 15.5, CONC, 'y')
        h.block(x0, x1, DECK + .16, DECK + .95, 9.65, 10.0, CONC, 'xXy')
    h.quad((a, 40, 0), (a, 40, 14.9), (a, DECK - 9.6, 14.9), (a, DECK - 9.6, 0), CONC); h.quad((a, DECK - 9.6, 0), (a, DECK - 9.6, 14.9), (a + 3, DECK - 9.6, 14.9), (a + 3, DECK - 9.6, 0), CONC); h.quad((a + 3, DECK - 9.6, 0), (a + 3, DECK - 9.6, 14.9), (a + 3, DECK, 14.9), (a + 3, DECK, 0), CONC); h.quad((a, DECK - .3, 0), (a + 3, DECK - .3, 0), (a + 3, DECK - .3, 14.9), (a, DECK - .3, 14.9), CONC)
    # pylon: the cable goes through its head
    r = lambda x0, x1, z0, z1, y: [(x1, y, z1), (x1, y, z0), (x0, y, z0), (x0, y, z1)]
    c = a + 6
    h.loft([r(c - 6, c + 6, 14.5, 20.5, 36), r(c - 6, c + 6, 14.5, 20.5, DECK - 3), r(c - 5.4, c + 5.4, 14.5, 19.9, DECK - 2.4), r(c - 5.4, c + 5.4, 14.5, 19.9, DECK + 1)], CONC)
    for z0, z1 in ((11.9, 13.4), (15.6, 19.4)): h.loft([r(c - 5, c + 5, z0, z1, DECK), r(c - 4.6, c + 4.6, z0, z1, DECK + 15)], CONC, (False, False))
    h.loft([r(c - 5, c + 5, 11.5, 19.8, DECK + 15), r(c - 5, c + 5, 11.5, 19.8, DECK + 17), r(c - 4.2, c + 4.2, 12.3, 19, DECK + 17), r(c - 4.2, c + 4.2, 12.3, 19, DECK + 20), r(c - 3.2, c + 3.2, 13.2, 18.1, DECK + 20), r(c - 3.2, c + 3.2, 13.2, 18.1, DECK + 22.5)], CONC, (True, True))
    for x in (c - 5.05, c + 5.05):
        for z in (16.5, 17.5, 18.5): h.block(x - .12, x + .12, DECK + 2, DECK + 13.5, z - .2, z + .2, CONC, 'y')
    # the house the cable is anchored in
    x0, x1, z0, z1 = a + 26, a + 58, 11.6, 21.5
    h.loft([r(x0, x1, z0 + 3.3, z1, 36), r(x0, x1, z0 + 3.3, z1, DECK)], CONC, (False, False))
    front = [(x0, DECK), (x0, DECK + 2.6), (x0 + 5, DECK + 6.5), (x1 - 3, DECK + 6.5), (x1 - 3, DECK + 5.2), (x1, DECK + 5.2), (x1, DECK)]
    for z, w in ((z1, 1), (z0 + 2.0, -1)):
        m = (np.mean([p[0] for p in front]), DECK + 2.5)
        for i in range(len(front)): p, q = front[i], front[(i + 1) % len(front)]; o = len(h.p); t = [(*m, z), (*q, z), (*p, z)] if w > 0 else [(*m, z), (*p, z), (*q, z)]; h.p += [np.array(v) for v in t]; h.n += [np.array((0, 0, float(w)))] * 3; h.uv += [(v[0], v[1]) for v in t]; h.k += [CONC] * 3; h.i += [(o, o + 1, o + 2)]
    for p, q in zip(front, front[1:]): h.quad((*p, z0 + 2.0), (*p, z1), (*q, z1), (*q, z0 + 2.0), CONC)
    h.block(x0 + 12, x0 + 13.6, DECK + .1, DECK + 2.4, z1, z1 + .12, PLATE, 'z'); [h.block(x0 + 17 + k * 3.4, x0 + 18.6 + k * 3.4, DECK + 2.6, DECK + 4.2, z1, z1 + .1, PLATE, 'z') for k in range(3)]
    return h.both()

def lamp():
    s = Shape(); ring = lambda r, y, x=0., z=0., n=6: [(x + r * np.cos(t), y, z - r * np.sin(t)) for t in np.linspace(0, 2 * np.pi, n, endpoint=False)]
    s.loft([ring(.2, 0), ring(.2, .9), ring(.11, 1.1), ring(.075, 7.6)], PLATE)
    for a, b in (((0, 7.0, 0), (0, 7.75, -.55)), ((0, 7.75, -.55), (0, 7.95, -1.5)), ((0, 7.95, -1.5), (0, 7.95, -2.0))): s.bar(a, b, .09, .09, (PLATE,) * 4, up=(1, 0, 0))
    s.block(-.16, .16, 7.86, 8.04, -2.75, -1.85, PLATE, 'y'); s.quad((-.13, 7.86, -2.7), (.13, 7.86, -2.7), (.13, 7.86, -1.9), (-.13, 7.86, -1.9), GLASS)
    return s

parts = dict(deck_hi=deck(0), deck_lo=deck(1), deck_far=deck(2), gap_hi=deck(0, True), gap_lo=deck(1, True), tower_hi=tower(True), tower_lo=tower(False), end=end(), lamp=lamp())

# How open each corner is: 40 looks out from it, up to 14 m, among everything that stands round it.
import bpy   # brings mathutils along
from mathutils.bvhtree import BVHTree
from mathutils import Vector
rng = np.random.default_rng(1); dirs = rng.normal(size=(40, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]
def world(list_): s = Shape(); [s.add(*a) for a in list_]; return s
def open_(part, scene, y=0.):
    keep = [t for t in scene.i if scene.k[t[0]] not in (LACE, RAIL)]; tree = BVHTree.FromPolygons([tuple(p) for p in scene.p], keep); P, N = np.array(part.p), np.array(part.n); out = np.ones(len(P)); seen = {}
    for i, (p, n) in enumerate(zip(P, N)):
        key = (*np.round(p, 2), *np.round(n, 1))
        if key not in seen:
            o = Vector(p + n * .06); d = dirs * np.sign(dirs @ n)[:, None]; w = d @ n; hit = [tree.ray_cast(o, Vector(v), 14.)[3] for v in d]; seen[key] = sum(a * (1 if h is None else min(1, h / 14) ** .7 * .8) for a, h in zip(w, hit)) / w.sum()
        out[i] = seen[key]
    return out
D = parts['deck_hi']; ao = {}
for k in parts:
    s = parts[k]
    if k.startswith('deck'): ao[k] = open_(s, world([(D, (x, 0, 0)) for x in (-20, 0, 20)]))
    elif k.startswith('gap'): ao[k] = open_(s, world([(parts['gap_hi'],), (D, (-20, 0, 0)), (D, (20, 0, 0)), (parts['tower_lo'], (0, -DECK, 0))]))
    elif k.startswith('tower'): ao[k] = open_(s, world([(s,), (D, (-20, DECK, 0)), (D, (20, DECK, 0)), (parts['gap_lo'], (0, DECK, 0))]))
    elif k == 'end': ao[k] = open_(s, world([(s,), (D, (HALF - 10, DECK, 0))]))
    else: ao[k] = np.ones(len(s.p))
    ao[k][np.isin(s.k, (ROAD, WALK))] = 1   # only its corners are measured, and those lie against the kerb
json.dump({k: {q: np.array(v).astype(float).round(4).ravel().tolist() for q, v in (('p', s.p), ('n', s.n), ('uv', s.uv), ('k', s.k), ('i', s.i), ('ao', ao[k]))} for k, s in parts.items()}, open(OUT + '/bridge.json', 'w'))
for k, s in parts.items(): print(k, len(s.i), 'triangles', len(s.p), 'corners, open', ao[k].min().round(2), ao[k].mean().round(2))

# ---- the picture: four squares one above the other. Red: shade of the paint. Green, blue: the way the surface leans. Alpha: what is cut out.
S = 512; yy, xx = np.mgrid[0:S, 0:S] / S
def cloud(f, seed):
    r = np.random.default_rng(seed); out = np.zeros((S, S))
    for o in range(4): g = r.random((f * 2 ** o, f * 2 ** o)); out += cv2.resize(np.tile(g, (3, 3)), (3 * S, 3 * S), interpolation=cv2.INTER_CUBIC)[S:2 * S, S:2 * S] / 2 ** o
    return (out - out.min()) / (np.ptp(out))
def rivets(h, us, vs, ru, rv): 
    for u in us:
        for v in vs: d = ((((xx - u + .5) % 1 - .5) / ru) ** 2 + (((yy - v + .5) % 1 - .5) / rv) ** 2); h += np.sqrt(np.clip(1 - d, 0, 1)) * .012
def layer(h, a=None, wide=1., high=1., dirt=0):
    """h: height in metres; wide, high: metres the square stands for."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * wide / S); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * high / S)
    soft = cv2.GaussianBlur(np.tile(h, (3, 3)), (0, 0), 7)[S:2 * S, S:2 * S]; shade = np.clip(.86 + (h - soft) * 14, .45, 1.1) * (.86 + .2 * cloud(5, dirt)) * (.93 + .1 * cloud(40, dirt + 1))
    out = np.zeros((S, S, 4)); out[..., 0] = shade * .86; out[..., 1] = .5 + np.clip(gx, -1, 1) * .5; out[..., 2] = .5 + np.clip(gy, -1, 1) * .5; out[..., 3] = 1 if a is None else a; return np.clip(out * 255, 0, 255).round().astype(np.uint8)
h = np.zeros((S, S)); h += .012 * ((xx < .2) | (xx > .8)); rivets(h, (.1, .9), np.arange(16) / 16 + 1 / 32, .032, .011); h += .012 * (np.abs(yy - .5) < .1); rivets(h, (.32, .44, .56, .68), (.42, .46, .54, .58), .032, .011); L0 = layer(h, None, .8, 2., 3)
bar = lambda d, w: np.clip((w - np.abs(d)) * S / 2 + .5, 0, 1)
tri = lambda t: np.abs((t % 1) * 2 - 1); z1 = bar(xx - (.08 + .84 * tri(yy)), .055 * 1.4); z2 = bar(xx - (.08 + .84 * tri(yy + .5)), .055 * 1.4); a = np.maximum.reduce([z1, z2, (xx < .15) * 1., (xx > .85) * 1.]); h = .02 * ((xx < .15) | (xx > .85)) + .012 * z1 + .006 * z2; rivets(h, (.08, .92), np.arange(12) / 12, .035, .0175); L1 = layer(h, a, .6, 1.2, 9)
h = np.zeros((S, S)); h += .010 * (np.minimum(xx % .5, .5 - xx % .5) < .03) + .010 * (np.minimum(yy, 1 - yy) < .03); rivets(h, (.017, .483, .517, .983), np.arange(26) / 26, .0062, .0062); rivets(h, np.arange(26) / 26, (.017, .983), .0062, .0062); h += .02 * (cloud(3, 21) - .5); L2 = layer(h, None, 3.6, 3.6, 15)
pick = bar((xx * 16) % 1 - .5, .13) * (yy < .93); post = np.minimum(xx, 1 - xx) < .035; rail = (np.abs(yy - .93) < .05) | (np.abs(yy - .1) < .035) | (np.abs(yy - .72) < .02); a = np.maximum.reduce([pick, post * 1., rail * 1.]); L3 = layer(.02 * post + .01 * rail, a, 2.5, 1.25, 27)
sheet = np.concatenate([L0, L1, L2, L3]); cv2.imwrite(OUT + '/bridge.png', sheet[..., [2, 1, 0, 3]])
