# The Slipway, the pub on the harbour quay, on the same workbench as the cottage: ROOM=pub python3 home.py <folder of Poly Haven models and textures> <out folder> shot|prep|bake|export|props ... (home.py reads this file), then node home.mjs <out> ../assets/pub
# Metres, z up, the bar at +y; home.js turns that to -z. It is always night here, so the four grey pictures of light are others than at home: the lamps over the bar ('sky'), the lamps in the room ('lamp'), the fire ('fire') and candles for when the power is cut ('sun').
W, D, H, T = 4.2, 3.0, 2.5, .4; hy = -.55; x1 = -W + hd
C0, C1, CX0, CX1, CH = 1.12, 1.68, -.62, 3.32, 1.08                                       # the counter: front, back, left, right, height
HOOK = [round(-.02 + .255 * i, 3) for i in range(12)]; HY, HZ = 1.42, 2.02                 # twelve hooks under a beam over the counter: the same numbers are in acts.js
PX, PY, PW = -2.97, 2.62, 1.46                                                            # the piano: its middle, the front of its case, its width
TABLES = ((-1.75, -.75), (1.0, -1.35)); RD = -1.95, -1.05, 2.0                             # two round tables; the door in the right wall
CANDLES = [(-.36, 1.5, CH), (2.95, 1.52, CH), (1.98, 1.36, CH), (-1.78, -.72, .765), (1.08, -1.3, .765), (-2.45, 2.84, 1.265), (-3.62, 2.84, 1.265), (x1 + .08, hy - .55, 1.29), (3.1, 2.72, .97)]
PANES = [('x', .15, 1.1, 1.0, 1.86), ('y', -2.9, -1.75, 1.0, 1.86), ('y', 1.3, 2.45, 1.0, 1.86)]   # windows: right wall, two in the near wall
plaster = lambda: mat('wall', 'yellow_plaster', (.92, .8, .6)); panel = lambda: mat('panel', 'dark_paneled_wood', (1.25, .95, .72)); dark = lambda: mat('dark_wood', 'dark_wood', (.62, .56, .46), .42); boards = lambda: mat('floor', 'old_wooden_floor_02', (.85, .72, .6), .72); brass = lambda: mat('brass', tint=(.55, .36, .12), rough=.28, metal=1); black = lambda: mat('lacquer', tint=(.035, .018, .012), rough=.22); wax = lambda: mat('wax', tint=(.82, .76, .6), rough=.5)
def lathe(name, p, prof, m, seg=24, tilt=None):   # a turned thing: (radius, height) from the foot up
    bm = bmesh.new(); R = [[bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)] if r > 1e-5 else [bm.verts.new((0, 0, z))] for r, z in prof]
    for a, b in zip(R, R[1:]):
        for i in range(seg):
            j = (i + 1) % seg; q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]; q = list(dict.fromkeys(q))
            if len(q) > 2: bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); lay(bm, .3); o = obj(name, bm, m, True); o.matrix_world = Matrix.Translation(p) @ (tilt or Matrix()); return o
def tube(name, P, r, m, seg=10):   # a bent rod through the points P
    bm = bmesh.new(); P = [Vector(p) for p in P]; rings = []; u = None
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = (d.orthogonal() if u is None else u - d * u.dot(d)).normalized(); v = d.cross(u); rings.append([bm.verts.new(p + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * r) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); lay(bm, .3); return obj(name, bm, m, True)
def stain(m, c):   # a downloaded thing in another colour
    for x in bpy.data.materials:
        if x.name.split('.')[0] != m or not x.node_tree: continue
        nt = x.node_tree; b = [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'][0]; q = b.inputs['Base Color']
        if not q.links or q.links[0].from_node.type == 'MIX': continue
        k = nt.nodes.new('ShaderNodeMix'); k.data_type = 'RGBA'; k.blend_type = 'MULTIPLY'; k.inputs[0].default_value = 1; nt.links.new(q.links[0].from_socket, k.inputs[6]); k.inputs[7].default_value = (*c, 1); nt.links.new(k.outputs[2], q)
def candle(x, y, z, h=.13):
    lathe('dish', (x, y, z), [(0, 0), (.035, 0), (.042, .006), (.05, .014), (.046, .014), (.036, .008), (.016, .008), (.016, .022), (.0135, .022)], brass(), 18); lathe('wax', (x, y, z + .01), [(.0115, 0), (.0115, h * .6), (.0125, h * .8), (.0112, h), (.009, h - .004), (0, h - .006)], wax(), 12); cyl('wick', (x, y, z + .01 + h + .003), .001, .014, mat('black', tint=(.01, .01, .01)), 'z', 5)
def piano():
    x0, x9 = PX - PW / 2, PX + PW / 2; box('case', x0, x9, PY + .02, D - .02, .03, 1.2, black(), 1, skip='+y -z', bevel=.006); box('lid', x0 - .025, x9 + .025, PY - .015, D - .01, 1.2, 1.24, black(), 1, bevel=.008); box('fall', x0 + .06, x9 - .06, PY - .0, PY + .03, .74, .9, black(), 1, bevel=.006); box('bed', x0, x9, PY - .32, PY + .05, .585, .645, black(), 1, bevel=.008)
    for a in (x0, x9 - .055): box('cheek', a, a + .055, PY - .32, PY + .05, .64, .78, black(), 1, bevel=.014); lathe('leg', (a + .0275, PY - .27, 0), [(.0, 0), (.036, 0), (.036, .05), (.022, .07), (.02, .2), (.032, .34), (.036, .42), (.022, .47), (.03, .52), (.038, .585)], black(), 16)
    box('plinth', x0, x9, PY - .02, PY + .05, .0, .11, black(), 1, bevel=.006); box('lower', x0 + .09, x9 - .09, PY + .008, PY + .024, .16, .54, dark(), .8, True, bevel=.006); box('upper', x0 + .09, x9 - .09, PY + .004, PY + .022, .93, 1.15, dark(), .8, True, bevel=.006)
    k = (PW - .13) / 52; ivory = mat('ivory', tint=(.78, .72, .6), rough=.3); ebony = mat('ebony', tint=(.012, .012, .013), rough=.35)
    for i in range(52):
        u = x0 + .065 + i * k; box('key', u + .0006, u + k - .0006, PY - .155, PY, .648, .668, ivory, 1, skip='-z +y')
        if i % 7 in (0, 1, 3, 4, 5) and i < 51: box('key', u + k - .0055, u + k + .0055, PY - .1, PY, .668, .679, ebony, 1, skip='-z +y')
    box('slip', x0 + .055, x9 - .055, PY - .175, PY - .155, .64, .664, black(), 1, bevel=.003); box('desk', PX - .3, PX + .3, PY - .03, PY - .005, .905, .925, black(), 1, bevel=.003)
    for i, dx in enumerate((-.11, 0, .11)): box('pedal', PX + dx - .018, PX + dx + .018, PY - .11, PY + .02, .055, .066, brass(), 1, bevel=.003)
    for t, dx in ((.13, -.112), (-.05, .112)):   # two sheets of music
        o = box('music', -.11, .11, -.001, .001, 0, .3, mat('music', tint=(.8, .74, .6), rough=.9), 1); o.matrix_world = Matrix.Translation((PX + dx, PY - .02, .926)) @ Matrix.Rotation(t * .3, 4, 'Z') @ Matrix.Rotation(math.radians(-9), 4, 'X')
    item('wooden_stool_01', PX, PY - .78, 0, 12, 1.08, cap=1600)
BACK = []
def bar():
    box('front', CX0, CX1, C0 + .1, C0 + .16, .1, CH - .05, panel(), 1.15, False, '+y -z', bevel=.004); box('side', CX0, CX0 + .06, C0 + .1, C1 - .02, .1, CH - .05, panel(), 1.15, False, '+x -z'); box('side', CX1 - .06, CX1, C0 + .1, C1 - .02, .1, CH - .05, panel(), 1.15, False, '-x -z'); box('kick', CX0 + .03, CX1 - .03, C0 + .15, C1 - .05, 0, .11, mat('black', tint=(.01, .01, .01)), 1, False, '-z')
    box('inside', CX0 + .06, CX1 - .06, C1 - .06, C1 - .04, .1, CH - .05, dark(), 1, True, '-y -z'); box('counter', CX0 - .05, CX1 + .05, C0 - .03, C1 + .02, CH - .055, CH, dark(), 1.6, True, bevel=.014); box('nosing', CX0 - .02, CX1 + .02, C0 + .06, C0 + .1, CH - .12, CH - .055, dark(), 1, True, '+y', bevel=.01)
    for i in range(7): u = CX0 + .02 + (CX1 - CX0 - .04) * i / 6; box('stile', u - .045, u + .045, C0 + .075, C0 + .1, .1, CH - .12, dark(), 1, False, '+y', bevel=.006)
    cyl('rail', ((CX0 + CX1) / 2, C0 - .04, .2), .019, CX1 - CX0 + .02, brass(), 'x', 12)
    for i in range(5): u = CX0 + .15 + (CX1 - CX0 - .3) * i / 4; cyl('rail', (u, C0 + .03, .2), .011, .14, brass(), 'y', 8)
    # the beam with the hooks and the board with the names, carried by two turned posts
    box('hookbeam', CX0, CX1, HY - .05, HY + .06, HZ, HZ + .15, dark(), 1.3, True, bevel=.012); box('nameboard', HOOK[0] - .16, HOOK[-1] + .16, HY - .064, HY - .05, HZ + .025, HZ + .125, dark(), 1, True, '+y', bevel=.004)
    bm = bmesh.new(); a, b, y = HOOK[0] - .155, HOOK[-1] + .155, HY - .0652; v = [bm.verts.new(p) for p in ((a, y, HZ + .03), (b, y, HZ + .03), (b, y, HZ + .12), (a, y, HZ + .12))]; f = bm.faces.new(v); uv = bm.loops.layers.uv.verify()
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = t
    obj('names', bm, mat('names', tint=(.2, .1, .05), rough=.4))
    for u in (CX0 + .06, CX1 - .06):
        lathe('post', (u, HY, CH), [(0, 0), (.05, 0), (.05, .05), (.036, .07), (.028, .12), (.034, .3), (.042, .46), (.03, .6), (.026, .66), (.042, .7), (.042, .78), (.048, .8), (.048, HZ - CH)], dark(), 16); box('post', u - .05, u + .05, HY - .05, HY + .05, HZ + .14, H - .02, dark(), 1, False, '-z +z', bevel=.008)
    for u in HOOK: tube('hook', [(u, HY, HZ + .004), (u, HY, HZ - .016), (u, HY - .008, HZ - .03), (u, HY - .02, HZ - .036), (u, HY - .032, HZ - .03), (u, HY - .036, HZ - .016)], .0032, brass(), 7)
    # pumps, a till, a drip tray, a towel, what stands about on it
    box('tray', .86, 1.5, C1 - .3, C1 - .06, CH, CH + .012, brass(), 1, skip='-z', bevel=.003)
    for i, u in enumerate((.96, 1.18, 1.4)):
        lathe('pump', (u, C1 - .1, CH), [(0, 0), (.036, 0), (.036, .02), (.02, .04), (.02, .17), (.024, .18), (.024, .2), (0, .205)], brass(), 16); tube('spout', [(u, C1 - .11, CH + .15), (u, C1 - .16, CH + .155), (u, C1 - .185, CH + .14), (u, C1 - .19, CH + .115)], .008, brass(), 8)
        lathe('grip', (u, C1 - .1, CH + .2), [(0, 0), (.008, 0), (.008, .025), (.013, .045), (.017, .082), (.0145, .118), (.009, .133), (0, .138)], mat('grip', tint=(.03, .012, .01), rough=.2), 14, Matrix.Rotation(.06 * (i - 1), 4, 'X'))
    for i, (n, u, z, k, o) in enumerate((('brass_goblets', .42, 1.7, .62, None), ('tea_set_01', 1.42, 1.7, .9, None), ('wine_bottles_01', .62, 1.7, .8, 'alsace'), ('wine_bottles_01', .5, 1.7, .8, 'burgundy'), ('wine_bottles_01', .72, 1.7, .8, 'champagne'), ('metal_jug', .3, 1.2, .8, None), ('jug_01', .55, 1.2, .8, None), ('ceramic_vase_01', 1.6, 1.2, .6, None), ('wooden_bowl_01', 1.25, 1.2, .8, None))): BACK.append((n, u, z, k, o))
    item('CashRegister_01', 2.62, 2.62, .97, 0, .78, cap=4500); L = item('vintage_cabinet_01', .95, D - .28, 0, 0, 1.0, cap=2600, drop=['door_02'])
    for n, u, z, k, o in BACK:
        off = {'alsace': 0, 'burgundy': .41, 'champagne': .6}.get(o, 0) * k; put(n, u - off, D - .24, z, 0, k, **({'only': [o]} if o else {}), cap=420)
    box('shelf', 2.05, 3.9, 2.42, D, .93, .97, dark(), 1, True, '+y', bevel=.008); box('cupboard', 2.08, 3.88, 2.48, D, 0, .93, panel(), 1.15, False, '+y -z +z')
    for z in (1.5, 1.88): box('shelf', 2.12, 3.84, D - .2, D, z, z + .028, dark(), 1, True, '+y', bevel=.005); [box('bracket', u, u + .03, D - .17, D, z - .1, z, dark(), .8, skip='+y', bevel=.004) for u in (2.25, 3.68)]
    B = ('alsace', 'bordeaux', 'burgundy', 'champagne'); n = 0
    for z, us in ((1.528, [2.2 + .092 * i for i in range(18)]), (1.908, [2.24 + .1 * i for i in range(12)])):
        for u in us:
            if random.random() < .13: continue
            item('wine_bottles_01', u - (0, .21, .41, .6)[n % 4], D - .1 + random.uniform(-.02, .02), z, 0, 1, only=[B[n % 4]], cap=260); n += 1
    for i, u in enumerate((3.4, 3.52, 3.63)): item('metal_jug', u, 2.75 - .06 * (i % 2), .97, 40 * i, .7, cap=900)
    item('brass_goblets', 3.72, 2.62, .97, 20, .7, cap=700); item('ornate_mirror_01', -.62, D - .005, 1.72, 0, 1.45, cap=3500)
    lathe('bell', (CX1 - .06, HY - .16, HZ - .13), [(.058, 0), (.054, .004), (.047, .02), (.04, .05), (.034, .08), (.024, .094), (0, .098)], brass(), 24); tube('bellarm', [(CX1 - .06, HY - .04, HZ + .03), (CX1 - .06, HY - .12, HZ + .035), (CX1 - .06, HY - .16, HZ + .01), (CX1 - .06, HY - .16, HZ - .035)], .006, iron(), 8); tube('rope', [(CX1 - .06, HY - .16, HZ - .1), (CX1 - .06, HY - .16, HZ - .3)], .0045, mat('rope', tint=(.5, .4, .25), rough=.9), 6)
def build():
    random.seed(11); O = W + T; (d0, d1, dh) = RD
    box('floor', -W, W, -D, D, -.1, 0, boards(), 1.7, True, '-x +x -y +y -z'); box('ceiling', -W, W, -D, D, H, H + .1, mat('ceiling', 'yellow_plaster', (.8, .66, .47)), 1.9, False, '-x +x -y +y +z')
    def wall_(axis, at, out, a0, a1, holes):   # a wall with openings (a0, a1, z0, z1), its outside left open
        ps = []; x = a0
        for h0, h1, z0, z1 in sorted(holes): ps += [(x, h0, 0, H), (h0, h1, 0, z0), (h0, h1, z1, H)]; x = h1
        ps.append((x, a1, 0, H)); lo, hi = min(at, out), max(at, out); far = {'x': '+x' if out > at else '-x', 'y': '+y' if out > at else '-y'}[axis]
        for u0, u1, z0, z1 in ps:
            if z1 - z0 < .01 or u1 - u0 < .01: continue
            box('w', *((lo, hi, u0, u1) if axis == 'x' else (u0, u1, lo, hi)), z0, z1, plaster(), 1.9, False, far + (' -z' if z0 == 0 else '') + (' +z' if z1 == H else ''))
        # panelling to the height of a chair's back, with a rail
        s = -1 if out > at else 1; t = lambda d: tuple(sorted((at + s * d, at)))
        for u0, u1, z0, z1 in ps:
            top = min(z1, 1.0)
            if top - z0 < .02 or z0 > .9: continue
            if axis == 'x' and at < 0 and u0 < hy < u1: ps += [(u0, hy - hw, z0, z1), (hy + hw, u1, z0, z1)]; continue   # none inside the hearth
            f = lambda n, d, za, zb, m, **k: box(n, *((*t(d), u0, u1) if axis == 'x' else (u0, u1, *t(d))), za, zb, m, k.pop('size', 1.15), **k)
            f('panel', .022, z0, top - .05, panel(), skip=far); f('rail_', .05, top - .05, top - .005, dark(), size=1, turn=True, skip=far, bevel=.008); f('skirt', .034, z0, .14, dark(), size=1, turn=True, skip=far, bevel=.005)
    P = {(a, i): (u0, u1, z0, z1) for i, (a, u0, u1, z0, z1) in enumerate(PANES)}
    wall_('y', D, D + T, -W, W, []); wall_('x', -W, -O, -D, D, []); wall_('x', W, O, -D, D, [P[('x', 0)], (d0, d1, 0, dh)]); wall_('y', -D, -D - T, -W, W, [P[('y', 1)], P[('y', 2)]])
    for (a, i), (u0, u1, z0, z1) in P.items():   # small panes of old glass, so thick that only light comes through
        s = 1 if a == 'x' else -1; at = (W + .17) if a == 'x' else (-D - .23); window(a, u0, u1, z0, z1, at, 4, 3); g = (at + .02, at + .03); box('pane', *((*g, u0, u1) if a == 'x' else (u0, u1, *g)), z0, z1, mat('pane', tint=(.05, .06, .07), rough=.18), .29)
        sill = (W - .05, W + .17) if a == 'x' else (-D - .17, -D + .05); box('sill', *((*sill, u0 - .05, u1 + .05) if a == 'x' else (u0 - .05, u1 + .05, *sill)), z0 - .035, z0 + .004, dark(), 1, True, bevel=.008)
        for u in (u0 - .06, u1): e = (W - .02, W + .02) if a == 'x' else (-D - .02, -D + .02); box('trim', *((*e, u, u + .06) if a == 'x' else (u, u + .06, *e)), z0 - .02, z1 + .06, dark(), 1, bevel=.006)
        e = (W - .02, W + .02) if a == 'x' else (-D - .02, -D + .02); box('trim', *((*e, u0 - .06, u1 + .06) if a == 'x' else (u0 - .06, u1 + .06, *e)), z1, z1 + .07, dark(), 1, True, bevel=.006)
    for x in (-3.1, -1.75, -.4, .95, 2.3, 3.6): box('beam', x - .085, x + .085, -D, D, H - .16, H + .01, wood(), 1.4, True, '+z -y +y', bevel=.014)
    box('beam', -W, W, .28, .5, H - .27, H - .12, wood(), 1.4, True, '-x +x', bevel=.016)
    green = lambda: mat('door', 'wood_planks_grey', (.42, .62, .5), .55); box('door', W + .08, W + .13, d0 + .03, d1 - .03, .01, dh - .03, green(), 1.0, False, '+x', bevel=.004)
    for z in (.35, 1.02, 1.68): box('ledge', W + .05, W + .08, d0 + .07, d1 - .07, z - .06, z + .06, green(), 1, True, '+x', bevel=.005)
    for a, b in ((d0 - .07, d0 + .04), (d1 - .04, d1 + .07)): box('jamb', W - .025, W + .13, a, b, 0, dh + .06, dark(), 1, bevel=.006)
    box('jamb', W - .025, W + .13, d0 - .07, d1 + .07, dh - .04, dh + .08, dark(), 1, True, bevel=.006); cyl('knob', (W + .02, d0 + .14, 1.0), .026, .05, brass(), 'x'); [box('hinge', W + .04, W + .05, d1 - .5, d1 - .05, z - .018, z + .018, iron(), 1, bevel=.003) for z in (.35, 1.68)]
    lathe('mat', (3.55, -1.5, 0), [(0, .012), (.4, .012), (.42, 0)], mat('mat', tint=(.09, .06, .035), rough=.98), 20)
    hearth(); piano(); bar()
    # tables and seats. The seats stand where acts.js sits people down
    for i, (x, y) in enumerate(TABLES): item('round_wooden_table_01', x, y, 0, 30 * i, .76, cap=3000)
    for k, (x, y, t) in SEATS.items(): item('painted_wooden_chair_01', x, y, 0, t, .97, name='seat_' + k, cap=2300)
    item('painted_wooden_bench', -.4, -D + .33, 0, 180, 1.0); item('wine_barrel_01', 3.55, .72, 0, 20, 1.02, cap=3200)
    for x, t in ((.56, 10), (1.64, -25), (3.02, 40)): item('bar_chair_round_01', x, C0 - .42, 0, t, 1.0, name='stool', cap=2400)
    # on the walls
    item('dartboard', 3.1, -D + .02, 1.73, 180, 1, cap=2400); item('lifebuoy', W - .1, -.45, 1.75, -90, .85, cap=2600); item('wall_clock', -1.42, D - .01, 2.02, 0, 1.15, cap=1500); item('Lantern_01', x1 + .1, hy + .5, 1.29, 30, .95, cap=2200)
    item('fancy_picture_frame_01', x1 + .012, hy, 1.86, 90, 1.25); item('hanging_picture_frame_03', -3.62, D - .01, 1.82, 0, 1.0, cap=900, drop=['glass']); picture('photo_boy', '-y', -2.2, 1.72, D, .24, .32, (2, 0)); item('industrial_wall_lamp', PX, D - .005, 1.66, 0, .62, cap=1500)
    picture('photo_boat', '+x', -2.05, 1.62, -W, .34, .44, (3, 0)); picture('photo_light', '+x', 1.15, 1.62, -W, .36, .48, (0, 1)); picture('chart', '+x', 1.95, 1.62, -W, .84, .56, (1, 1), (3, 1)); picture('photo_family', '-x', -2.45, 1.62, W, .22, .3, (0, 0)); picture('chart', '+y', -.6, 1.62, -D, 1.0, .66, (1, 1), (3, 1))
    M = item('ship_pinnace', 0, 0, 0, 0, 1, cap=2600, drop=['interior'])
    for o in M: o.matrix_world = Matrix.Translation((-.1, -D + .2, 1.98)) @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Scale(.0185, 4)
    box('shipshelf', -.55, .4, -D, -D + .3, 1.905, 1.93, dark(), 1, True, '-y', bevel=.006)
    for u in (-.45, .27): box('bracket', u, u + .03, -D, -D + .2, 1.8, 1.905, dark(), .8, skip='-y', bevel=.004)
    for c in CANDLES: candle(*c)
    stain('painted_wooden_chair_01', (.1, .05, .026)); stain('painted_wooden_bench', (.42, .3, .24)); stain('wall_clock', (.85, .74, .52))
    for o in bpy.data.objects:   # bottles one can see through cost more than they show: dark glass
        for q in o.material_slots if o.type == 'MESH' else ():
            n = q.material.name if q.material else ''
            if n.startswith('wine_bottles_01_glass'): c = next((c for c in ('green', 'orange', 'yellow') if c in n), 'clear'); q.material = mat('bottle_' + c, tint={'green': (.012, .04, .014), 'orange': (.09, .028, .004), 'yellow': (.05, .05, .01), 'clear': (.1, .12, .1)}[c], rough=.07)
    for x, y, z in LAMPS: item('hanging_industrial_lamp', x, y, z, 0, .62, cap=2600)
    settle()
swings = lambda c, n: n in ('door', 'iron', 'brass') and W - .03 < c.x < W + .135 and RD[0] < c.y < RD[1] and c.z < 2.03   # the door, its ledges, hinges and knob
SEATS = {'a': (TABLES[0][0] - .02, TABLES[0][1] - .72, 0), 'b': (TABLES[0][0] + .74, TABLES[0][1] + .06, 90), 'c': (TABLES[0][0] - .1, TABLES[0][1] + .74, 180), 'd': (TABLES[1][0] - .73, TABLES[1][1] - .05, -90), 'e': (TABLES[1][0] + .02, TABLES[1][1] - .73, 0), 'f': (TABLES[1][0] + .73, TABLES[1][1] + .08, 90)}
LAMPS = [(-.05, 1.9, H + .32), (1.3, 1.9, H + .32), (2.65, 1.9, H + .32), (*TABLES[0], H + .14), (*TABLES[1], H + .14)]   # x, y, where the cord starts
def lights(ch):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes.get('Background')
    if bg: bg.inputs[1].default_value = 0
    if ch in ('sky', 'all'):
        for x, y, z in LAMPS[:3]: lamp('POINT', 'bar', (x, y, z - .84), 26, shadow_soft_size=.06)
        lamp('POINT', 'till', (2.95, 2.72, 2.24), 5, shadow_soft_size=.05)
    if ch in ('lamp', 'all'):
        for x, y, z in LAMPS[3:]: lamp('POINT', 'lamp', (x, y, z - .84), 34, shadow_soft_size=.07)
        lamp('POINT', 'pianolamp', (PX, PY - .05, 1.5), 9, shadow_soft_size=.05)
    if ch in ('fire', 'all'):
        for y, e in ((-.14, 22), (.12, 26)): lamp('POINT', 'fire', (-W + .3, hy + y, .34), e, shadow_soft_size=.12)
    if ch in ('sun', 'all'):
        for x, y, z in CANDLES: lamp('POINT', 'candle', (x, y, z + .175), 3.2, shadow_soft_size=.012)
SHOTS = (((3.4, -2.3, 1.62), (-1.0, 1.4, 1.1)), ((.2, .5, 1.5), (-4, .2, 1.1)))
def things():
    steel = lambda: mat('pewter', tint=(.42, .42, .43), rough=.3, metal=1); white = lambda: mat('enamel', tint=(.8, .79, .74), rough=.18); blue = lambda: mat('rim', tint=(.02, .05, .16), rough=.25); ale = lambda: mat('ale', tint=(.33, .13, .02), rough=.05); foam = lambda: mat('foam', tint=(.86, .8, .66), rough=.8)
    cup = [(0, .004), (.043, .004), (.046, 0), (.047, .006), (.0445, .012), (.0425, .03), (.041, .1), (.0405, .118), (.0425, .121), (.0425, .124), (.0395, .124), (.0385, .118), (.0385, .02), (0, .014)]
    can = [(0, .001), (.040, .001), (.0425, .004), (.0425, .096), (.0435, .098), (.0435, .1005), (.0412, .1005), (.0412, .096), (.0408, .006), (0, .005)]
    def mug(name, prof, m, h, full, rim=None):
        L = [lathe('b', (0, 0, 0), prof, m, 28)]; r = max(p[0] for p in prof[3:7]) - .003; L.append(tube('h', [(r, 0, h * .84), (r + .014, 0, h * .9), (r + .03, 0, h * .86), (r + .037, 0, h * .68), (r + .034, 0, h * .46), (r + .02, 0, h * .28), (r, 0, h * .2)], .0048, m, 9))
        if rim: L.append(lathe('r', (0, 0, 0), [(.0438, h - .005), (.0446, h - .001), (.0436, h + .0018), (.041, h + .0008)], rim, 28))
        if full: L.append(lathe('a', (0, 0, 0), [(.0375, h - .02), (.0375, h - .012), (.034, h + .001), (.022, h + .0065), (0, h + .008)], foam(), 24))
        o = join(name, L); return o
    mug('p_mug', cup, steel(), .122, False); mug('p_pint', cup, steel(), .122, True); mug('p_white', can, white(), .1, False, blue()); mug('p_whitepint', can, white(), .1, True, blue())
    glass = mat('glass', tint=(.75, .8, .8), rough=.04); join('p_glass', [lathe('b', (0, 0, 0), [(0, 0), (.031, 0), (.0335, .006), (.0365, .118), (.0345, .118), (.0318, .012), (0, .01)], glass, 24), lathe('a', (0, 0, 0), [(0, .0105), (.0312, .0125), (.0338, .088), (0, .088)], ale(), 24)])
    box('p_plank', -1, 1, -.012, .012, -.075, .075, mat('plank', 'weathered_planks', (.95, .9, .8), .85), 1.5, True, bevel=.003)
    # a blanket round somebody's shoulders, open in front, in folds; the middle of the neck is its origin
    bm = bmesh.new(); nu, nv = 40, 14; g = []
    for i in range(nu + 1):
        a = math.radians(-148 + 296 * i / nu); row = []
        for j in range(nv + 1):
            t = j / nv; rx = .085 + .165 * min(1, t * 2.6) ** .7 + .03 * t; ry = .085 + .06 * min(1, t * 2.4) ** .8 + .05 * t; f = .012 * math.sin(i * 1.15 + 2 * math.sin(t * 3)) * (.2 + t) + .006 * math.sin(i * 2.7 + 1); z = .07 - .06 * min(1, t * 2.6) ** 1.6 - .52 * max(0, t - .2) + .012 * math.sin(i * .8) * t; row.append(bm.verts.new((math.sin(a) * (rx + f), math.cos(a) * (ry + f) * (1 if math.cos(a) > 0 else .9), z)))
        g.append(row)
    uv = bm.loops.layers.uv.verify()
    for i in range(nu):
        for j in range(nv):
            for l, (a, b) in zip(bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1])).loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[uv].uv = (a / nu * 2, b / nv)
    bm.normal_update(); obj('p_blanket', bm, mat('blanket', tint=(.2, .055, .04), rough=.98), True)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/props_raw.glb', export_format='GLB', export_yup=True)
