# The keeper's cottage from the inside: python3 home.py <folder of Poly Haven models and textures> <out folder> shot <channel|all> <samples> <exposure> | prep | bake <channel> <samples> | export | props   (bpy package)
# prep writes home.blend; bake makes one picture and one list of points from it, a channel at a time (they can run side by side); export writes home_raw.glb for home.mjs, props writes props_raw.glb (what moves from scene to scene)
# Furniture is Poly Haven's (CC0); walls, hearth, beams, window and door are built here. Metres, z up, the window looks toward +y; home.js turns that to -z.
# Light is baked as four grey pictures (sky through the windows, the lamp over the table, the fire, a low sun through the big window), which home.js colours and mixes: one room, every hour.
import bpy, bmesh, sys, os, math, random, numpy as np
from mathutils import Vector, Matrix
PH, OUT, MODE = sys.argv[1], sys.argv[2], sys.argv[3]
W, D, H, T = 3.2, 2.6, 2.55, 0.5                                                        # half width, half depth, height, wall thickness
wx0, wx1, wz0, wz1 = -.95, 1.55, .86, 2.08; sy0, sy1, sz0, sz1 = .62, 1.42, 1.12, 1.98; dx0, dx1, dz = 1.15, 2.05, 2.0   # the big window, the small one, the door
hy, hw, hd, ow, oh = -.35, .82, .46, .46, .78; x1 = -W + hd
TX, TY = .3, 1.42                                                                     # the table under the window
if MODE in ('bake', 'export'): bpy.ops.wm.open_mainfile(filepath=f'{OUT}/home.blend')
else: bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def item(n, x, y, z=0, turn=0, s=1, only=None, drop=None, lie=None, name=None, cap=3500):   # cap: triangles a piece may have
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/{n}/{n}.gltf'); new = [o for o in bpy.data.objects if o not in old]; bpy.context.view_layer.update(); M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ (lie or Matrix()) @ Matrix.Scale(s, 4); keep = []
    for o in new:
        if o.type != 'MESH' or (only and not any(k in o.name for k in only)) or (drop and any(k in o.name for k in drop)): continue
        w = o.matrix_world.copy(); o.parent = None; o.matrix_world = M @ w; o.name = name or 'it_' + n; keep.append(o)
        t = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if t > cap: k = o.modifiers.new('d', 'DECIMATE'); k.ratio = cap / t
    for o in new:
        if o not in keep: bpy.data.objects.remove(o)
    return keep
MATS = {}
def mat(name, tex=None, tint=(1, 1, 1), rough=None, emit=0, metal=0, plain=False):   # plain: only the weave of the picture, not its colour
    key = name
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(name); MATS[key] = m; m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(b.outputs[0], o.inputs[0])
    b.inputs['Base Color'].default_value = (*tint, 1); b.inputs['Roughness'].default_value = rough or .8; b.inputs['Metallic'].default_value = metal
    if tex:
        i = nt.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(tex if '/' in tex else f'{PH}/tex/{tex}_Diffuse.jpg', check_existing=True)
        if '/' in tex: nt.links.new(i.outputs[0], b.inputs['Base Color']); return m
        if plain: nt.nodes.remove(i)
        elif tint == (1, 1, 1): nt.links.new(i.outputs[0], b.inputs['Base Color'])
        else: x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; nt.links.new(i.outputs[0], x.inputs[6]); x.inputs[7].default_value = (*tint, 1); nt.links.new(x.outputs[2], b.inputs['Base Color'])
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f'{PH}/tex/{tex}_nor_gl.jpg', check_existing=True); n.image.colorspace_settings.name = 'Non-Color'; q = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs[0], q.inputs['Color']); nt.links.new(q.outputs[0], b.inputs['Normal'])
        if rough is None: r = nt.nodes.new('ShaderNodeTexImage'); r.image = bpy.data.images.load(f'{PH}/tex/{tex}_Rough.jpg', check_existing=True); r.image.colorspace_settings.name = 'Non-Color'; s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(r.outputs[0], s.inputs[0]); nt.links.new(s.outputs[1], b.inputs['Roughness'])
    if emit: b.inputs['Emission Color'].default_value = (*tint, 1); b.inputs['Emission Strength'].default_value = emit
    return m
wall = lambda: mat('wall', 'painted_plaster_wall', (1.25, 1.2, 1.08)); stone = lambda: mat('stone', 'rustic_stone_wall', (.95, .93, .92)); wood = lambda: mat('beam', 'dark_wooden_planks', (.9, .72, .56)); white = lambda: mat('paint', 'white_planks_clean', (1, .99, .95), .55)
def obj(name, bm, m, smooth=False):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(m)
    for p in me.polygons: p.use_smooth = smooth
    return o
def box(name, x0, x1, y0, y1, z0, z1, m, size=1.6, turn=False, skip='', bevel=0):   # pictures laid on flat, `size` metres a repeat; turn: grain along the longer way; skip: faces nobody sees
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); L = Vector((x1 - x0, y1 - y0, z1 - z0)); c = Vector((x0 + x1, y0 + y1, z0 + z1)) / 2
    for v in bm.verts: v.co = Vector((v.co.x * L.x, v.co.y * L.y, v.co.z * L.z)) + c
    names = {'-x': (0, -1), '+x': (0, 1), '-y': (1, -1), '+y': (1, 1), '-z': (2, -1), '+z': (2, 1)}
    bm.normal_update(); bmesh.ops.delete(bm, geom=[f for f in bm.faces for s in skip.split() if f.normal[names[s][0]] * names[s][1] > .9], context='FACES')
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=.6)
    lay(bm, size, turn); return obj(name, bm, m)
def lay(bm, size, turn=False, off=(0, 0)):
    uv = bm.loops.layers.uv.verify(); bm.normal_update()
    for f in bm.faces:
        n = f.normal; a = max(range(3), key=lambda i: abs(n[i])); u, v = [(1, 2), (0, 2), (0, 1)][a]
        if turn: u, v = v, u
        for l in f.loops: l[uv].uv = (l.vert.co[u] / size + off[0], l.vert.co[v] / size + off[1])
def cyl(name, p, r, h, m, axis='z', seg=20, r2=None, size=.6):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h, matrix={'z': Matrix(), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]); lay(bm, size); bmesh.ops.translate(bm, verts=bm.verts, vec=p); o = obj(name, bm, m, True); return o
oak = lambda: mat('oak', 'weathered_planks', (1.5, 1.15, .85), .6)
iron = lambda: mat('iron', tint=(.045, .045, .05), rough=.45, metal=.85)
bark = lambda: mat('log', 'dark_wooden_planks', (.5, .36, .27), .95)
def window(axis, a0, a1, z0, z1, at, nx, nz):
    f = .055; P = lambda n, u0, u1, v0, v1, d0=.0, d1=.06: box(n, u0, u1, at + d0, at + d1, v0, v1, white(), .9, bevel=.006) if axis == 'y' else box(n, at + d0, at + d1, u0, u1, v0, v1, white(), .9, bevel=.006)
    P('fr', a0, a0 + f, z0, z1); P('fr', a1 - f, a1, z0, z1); P('fr', a0, a1, z0, z0 + f); P('fr', a0, a1, z1 - f, z1)
    for i in range(1, nx): u = a0 + (a1 - a0) * i / nx; P('fr', u - .024, u + .024, z0, z1, .005, .055)
    for i in range(1, nz): u = z0 + (z1 - z0) * i / nz; P('fr', a0, a1, u - .015, u + .015, .012, .048)
def hearth():   # on the left wall, its middle at hy
    box('breast_l', -W, x1, hy - hw, hy - ow, 0, H, stone(), 1.5, False, '-x -z +z'); box('breast_r', -W, x1, hy + ow, hy + hw, 0, H, stone(), 1.5, False, '-x -z +z'); box('breast_t', -W, x1, hy - ow, hy + ow, oh, H, stone(), 1.5, False, '-x -y +y +z')
    soot = lambda: mat('soot', 'rustic_stone_wall', (.16, .14, .13)); box('back', -W - .02, -W + .02, hy - ow, hy + ow, 0, oh + .1, soot(), 1.2, False, '-x'); box('hearth', -W, x1 + .42, hy - hw - .02, hy + hw + .02, 0, .055, mat('slab', 'plastered_stone_wall', (2.2, 2.05, 1.9)), 1.8, False, '-x -z', bevel=.012)
    box('mantelbeam', x1 - .1, x1 + .06, hy - ow - .22, hy + ow + .22, oh, oh + .17, wood(), 1.2, True, bevel=.014); box('mantel', x1 - .05, x1 + .2, hy - hw - .03, hy + hw + .03, 1.24, 1.29, oak(), 1.2, True, bevel=.01)
    for dy in (-.62, .62): box('corbel', x1, x1 + .13, hy + dy - .05, hy + dy + .05, 1.1, 1.24, oak(), .8, bevel=.01)
    for i, (dy, dx, z, a, r) in enumerate(((-.16, .2, .13, .1, .05), (.13, .26, .13, -.12, .055), (0, .16, .2, .25, .045), (.02, .27, .22, -.2, .04))): o = cyl('log', (0, 0, 0), r, .52, bark(), 'y', 12, size=.4); o.matrix_world = Matrix.Translation((-W + dx, hy + dy * .3, z)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(dy, 4, 'X')
    for dy in (-.26, -.13, 0, .13, .26): cyl('grate', (-W + .23, hy + dy, .085), .009, .34, iron(), 'x', 8)
    for dx in (.09, .37): cyl('grate', (-W + dx, hy, .075), .011, .6, iron(), 'y', 8)
def top(x, y, z):   # the first thing a plumb line from (x, y, z) meets
    bpy.context.view_layer.update(); d = bpy.context.evaluated_depsgraph_get(); ok, p, *_ = sc.ray_cast(d, Vector((x, y, z)), Vector((0, 0, -1))); return p.z if ok else 0
def put(n, x, y, z, turn=0, s=1, **k): return item(n, x, y, top(x, y, z), turn, s, **k)
def picture(name, axis, u, z, at, w, h, cell, cells=(1, 1), lean=0):   # axis: the way it faces; at: the wall
    f = .022; q = []
    for a, b, c, d, t in ((-w / 2 - f, w / 2 + f, h / 2, h / 2 + f, .02), (-w / 2 - f, w / 2 + f, -h / 2 - f, -h / 2, .02), (-w / 2 - f, -w / 2, -h / 2, h / 2, .02), (w / 2, w / 2 + f, -h / 2, h / 2, .02)): q.append(box('frame', a, b, 0, t, c, d, oak(), .7, b - a > d - c, '-y', bevel=.003))
    bm = bmesh.new(); v = [bm.verts.new(p) for p in ((w / 2, .008, -h / 2), (-w / 2, .008, -h / 2), (-w / 2, .008, h / 2), (w / 2, .008, h / 2))]; k = bm.faces.new(v); uv = bm.loops.layers.uv.verify(); g = .004; c0, c1 = cell[0] / 4 + g, (cell[0] + cells[0]) / 4 - g; r1, r0 = 1 - cell[1] / 2 - g, 1 - (cell[1] + cells[1]) / 2 + g
    for l, t in zip(k.loops, ((c0, r0), (c1, r0), (c1, r1), (c0, r1))): l[uv].uv = t
    q.append(obj(name, bm, mat('photo', tint=(.6, .55, .48), rough=.35))); p = {'+x': ((at, u, z), -90), '-x': ((at, u, z), 90), '+y': ((u, at, z), 0), '-y': ((u, at, z), 180)}[axis]
    for o in q: o.matrix_world = Matrix.Translation(p[0]) @ Matrix.Rotation(math.radians(p[1]), 4, 'Z') @ Matrix.Rotation(math.radians(lean), 4, 'X')
def settle():
    for o in list(bpy.data.objects):   # pieces carrying a decimate step are baked down now
        if o.type == 'MESH' and o.modifiers: me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
def build():
    random.seed(4)
    # --- the shell: walls half a metre thick, so the windows sit deep
    O = W + T
    box('floor', -W, W, -D, D, -.1, 0, mat('floor', 'old_wood_floor', (1, .82, .66)), 1.5, True, '-x +x -y +y -z')
    box('ceiling', -W, W, -D, D, H, H + .1, white(), 1.3, False, '-x +x -y +y +z')
    for n, a in {'w_a': (-W, wx0, D, D + T, 0, H, '-x +y -z +z'), 'w_b': (wx1, W, D, D + T, 0, H, '+x +y -z +z'), 'w_c': (wx0, wx1, D, D + T, 0, wz0, '-x +x +y -z'), 'w_d': (wx0, wx1, D, D + T, wz1, H, '-x +x +y +z'),
      's_a': (W, O, -D, sy0, 0, H, '+x -y -z +z'), 's_b': (W, O, sy1, D, 0, H, '+x +y -z +z'), 's_c': (W, O, sy0, sy1, 0, sz0, '+x -y +y -z'), 's_d': (W, O, sy0, sy1, sz1, H, '+x -y +y +z'),
      'b_a': (-W, dx0, -D - .3, -D, 0, H, '-x -y -z +z'), 'b_b': (dx1, W, -D - .3, -D, 0, H, '+x -y -z +z'), 'b_d': (dx0, dx1, -D - .3, -D, dz, H, '-x +x -y +z'), 'l_a': (-O, -W, -D, D, 0, H, '-x -y +y -z +z')}.items(): box(n, *a[:6], wall(), 1.7, False, a[6])
    box('dark', dx0, dx1, -D - .32, -D - .3, 0, dz, mat('black', tint=(.01, .01, .01)), 1, False, '-y -x +x -z +z')
    # windows: painted frames, bars, a board for the sill
    window('y', wx0, wx1, wz0, wz1, D + .3, 3, 2); window('x', sy0, sy1, sz0, sz1, W + .3, 2, 2)
    box('sill', wx0 - .06, wx1 + .06, D - .05, D + .3, wz0 - .035, wz0 + .005, oak(), 1.2, True, bevel=.008); box('sill2', W - .04, W + .3, sy0 - .05, sy1 + .05, sz0 - .03, sz0 + .005, oak(), 1.2, bevel=.008)
    box('lintel', wx0 - .15, wx1 + .15, D - .012, D + .12, wz1, wz1 + .16, wood(), 1.4, True, '+z', bevel=.01)
    for x in (-2.3, -.75, .8, 2.35): box('beam', x - .09, x + .09, -D, D, H - .17, H + .01, wood(), 1.4, True, '+z -y +y', bevel=.014)
    for a in ((-W, dx0 - .06, -D, -D + .018), (dx1 + .06, W, -D, -D + .018), (-W, W, D - .018, D)): box('skirt', a[0], a[1], a[2], a[3], 0, .13, white(), .9, bevel=.004)
    box('skirt', W - .018, W, -D, D, 0, .13, white(), .9, bevel=.004)
    # the door: planks, ledges, iron
    blue = lambda: mat('door', 'wood_planks_grey', (.75, 1.0, 1.12), .6)
    box('door', dx0 + .04, dx1 - .04, -D - .1, -D - .05, .01, dz - .04, blue(), 1.0, False, '-y', bevel=.004)
    for z in (.35, 1.02, 1.68): box('ledge', dx0 + .08, dx1 - .08, -D - .05, -D - .025, z - .06, z + .06, blue(), 1.0, True, '-y', bevel=.005)
    for j0, j1 in ((dx0 - .07, dx0 + .04), (dx1 - .04, dx1 + .07)): box('jamb', j0, j1, -D - .1, -D + .02, 0, dz + .06, white(), .9, bevel=.006)
    box('jamb', dx0 - .07, dx1 + .07, -D - .1, -D + .02, dz - .04, dz + .07, white(), .9, bevel=.006)
    for z in (.35, 1.68): box('hinge', dx0 + .06, dx0 + .5, -D - .026, -D - .018, z - .018, z + .018, iron(), 1, bevel=.003)
    cyl('knob', (dx1 - .14, -D + .015, 1.0), .027, .045, iron(), 'y'); box('latch', dx1 - .17, dx1 - .11, -D - .05, -D - .02, .9, 1.1, iron(), 1, bevel=.004)
    box('step', dx0 - .02, dx1 + .02, -D - .3, -D + .04, -.02, .022, oak(), 1.0, True, bevel=.006)
    # the hearth, on the left wall
    hearth()
    # cloth: curtains gathered at the sides of the window, a rug
    def curtain(x0, x1):
        bm = bmesh.new(); nx, nz = 46, 14; g = [[bm.verts.new((x0 + (x1 - x0) * i / nx, D - .075 + .034 * math.sin(i * 1.05 + math.sin(j * .35) * .5) * (.55 + .45 * j / nz) + .012 * math.sin(i * .37 + 1), 2.2 - 1.5 * j / nz)) for j in range(nz + 1)] for i in range(nx + 1)]
        uv = bm.loops.layers.uv.verify()
        for i in range(nx):
            for j in range(nz):
                f = bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
                for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[uv].uv = (a * .03, b * .22)
        bm.normal_update(); o = obj('curtain', bm, mat('curtain', 'quatrefoil_jacquard_fabric', (.62, .55, .43), .95, plain=True), True); return o
    curtain(wx0 - .42, wx0 + .02); curtain(wx1 - .02, wx1 + .42); cyl('rail', ((wx0 + wx1) / 2, D - .075, 2.215), .012, wx1 - wx0 + 1.0, iron(), 'x', 10)
    def rug():
        from PIL import Image
        r = np.random.default_rng(3); w, h = 512, 1024; y = 0; a = np.zeros((h, w, 3)); C = [(.36, .09, .07), (.55, .47, .36), (.10, .16, .24), (.42, .25, .10), (.60, .54, .44), (.22, .10, .09), (.16, .24, .26)]
        while y < h: t = int(r.integers(5, 12)); a[y:y + t] = np.array(C[int(r.choice(7, p=[.26, .2, .16, .1, .1, .1, .08]))]) * r.uniform(.75, 1.15); a[y:y + 1] *= .55; y += t
        x = np.arange(w); a *= (.86 + .14 * np.sin(x * 1.57 + np.arange(h)[:, None] * .8))[..., None] * (1 + .10 * r.standard_normal((h, w, 1))) * (.9 + .2 * np.repeat(np.repeat(r.random((16, 8, 1)), 64, 0), 64, 1)); Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype('uint8')).save(f'{OUT}/rug.png')
    rug(); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=16, y_segments=10, size=1)
    for v in bm.verts: v.co = Vector((-1.45 + v.co.x * .95, -.3 + v.co.y * 1.25, .014 + .003 * math.sin(v.co.x * 9 + v.co.y * 7)))
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops: l[uv].uv = ((l.vert.co.x + 2.4) / 1.9, (l.vert.co.y + 1.55) / 2.5)
    obj('rug', bm, mat('rug', f'{OUT}/rug.png', rough=.98), True)
    # --- furniture
    item('painted_wooden_table', TX, TY, 0, 0, .775)
    CH = {'a': (TX - 1.16, TY, 90), 'b': (TX + 1.16, TY, -90), 'c': (TX, TY - .72, 180), 'd': (TX + .1, TY + .74, 0)}
    for k, (x, y, t) in CH.items(): item('painted_wooden_chair_01' if k != 'b' else 'painted_wooden_chair_02', x, y, 0, t, .97 if k != 'b' else .82, name='seat_' + k)
    item('Rockingchair_01', -1.75, .72, -.1, 72, 1.0, name='rocker', cap=5500); item('ArmChair_01', -1.62, -1.42, 0, 128, .95, cap=4200)
    item('painted_wooden_cabinet_02', W - .33, -.62, 0, -90, .95); item('electric_stove', W - .36, .24, 0, -90, 1, cap=2200); item('painted_wooden_cabinet', W - .3, 1.12, 0, -90, .74)
    item('vintage_grandfather_clock_01', -.12, -D + .24, 0, 180, 1, cap=4500); item('small_wooden_table_01', -1.35, -D + .33, 0, 180, 1.38); item('vintage_radio_transceiver', -1.35, -D + .33, .735, 180, 1, drop=['antenna'], cap=2500); item('wooden_stool_01', -1.3, -D + .95, 0, 20, 1, cap=1600); item('wooden_bookshelf_worn', -2.62, -D + .3, 0, 180, .82, cap=2600)
    for z, x in ((1.15, -2.78), (1.5, -2.46), (.85, -2.7)): put('book_encyclopedia_set_01', x + .1, -D + .32, z, 180, .95, cap=160)
    item('life_jacket', 2.62, -D + .1, 1.42, 180, .8, cap=3000); item('rubber_boots', 2.5, -D + .22, 0, 170, .9, cap=1400, only=['boots_l', 'boots_r']); item('fishermans_hat', .62, -D + .1, 1.72, 180, 1, lie=Matrix.Rotation(math.radians(62), 4, 'X'), cap=1600); item('lifebuoy', -W + .11, 1.75, 1.55, 90, .85, cap=2600)
    for x in (.5, .74, .98): cyl('peg', (x, -D + .05, 1.7), .014, .1, oak(), 'y', 8)
    box('pegboard', .38, 1.06, -D, -D + .022, 1.65, 1.75, oak(), 1, True, '-y', bevel=.005)
    item('mantel_clock_01', x1 + .08, hy - .02, 1.29, 90, 1.15, cap=2000); item('Lantern_01', wx1 - .28, D + .12, wz0 + .005, 30, 1, cap=2600); item('vintage_binocular', wx0 + .42, D + .1, wz0 + .045, 25, 1, cap=1500); item('potted_plant_04', wx0 + .2, D + .15, wz0 + .005, 0, 1, cap=2500); item('seadogs_compass', -1.0, -D + .3, .735, 20, 1.2, cap=1200)
    item('fancy_picture_frame_01', x1 + .012, hy, 1.86, 90, 1.25); item('wall_clock', W - .01, 1.05, 2.25, -90, .9, cap=1500)
    put('vintage_electric_kettle', W - .28, 1.0, 1.05, -60, .8, cap=2400); put('jug_01', W - .22, 1.36, 1.05, 10, 1, cap=1600); put('wooden_bowl_01', W - .3, -.45, 1.15, 0, .8, cap=1000); put('brass_pan_01', W - .3, .1, 1.1, -120, .9, cap=1600); put('pot_enamel_01', W - .28, .4, 1.1, 40, 1, cap=1600); item('wicker_basket_01', -W + .62, hy + 1.12, 0, 90, 1.25, cap=5000); item('wooden_broom', -W + .1, -1.7, .12, 80, .95, cap=1000)
    put('tea_set_01', W - .24, -.62, 1.86, -90, .92, cap=380); put('brass_pot_01', W - .24, -.42, 1.55, 30, .7, cap=1200); put('wooden_bowl_02', W - .24, -.66, 1.55, 0, .7, cap=800); put('ceramic_vase_01', W - .24, -.86, 1.55, 0, .62, cap=1000); put('brass_goblets', W - .24, -.5, 2.12, 0, .8, cap=500); put('modified_thermos', W - .24, -.8, 2.12, 0, .8, cap=1200)
    item('hanging_industrial_lamp', TX, TY - .1, H - .02, 0, .7, cap=4200)
    for i in range(4): o = cyl('log', (-W + .5 + .1 * (i % 2), hy + 1.12 + .09 * (i - 1.5), .13 + .05 * (i % 2)), .045, .34, bark(), 'x', 10, size=.4)
    # pictures on the walls: a thin oak frame round one cell of the sheet home.js draws (four across, two down; the chart takes four cells)
    picture('photo_family', '+x', hy + .42, 1.405, x1 + .1, .15, .2, (0, 0), lean=9); picture('photo_dad', '+x', hy - .4, 1.40, x1 + .1, .13, .18, (1, 0), lean=9); picture('photo_boy', '-x', .3, 1.62, W, .24, .32, (2, 0)); picture('photo_boat', '-x', -.03, 1.6, W, .2, .26, (3, 0)); picture('photo_light', '-y', 2.5, 1.62, D, .36, .48, (0, 1)); picture('chart', '+y', -1.38, 1.55, -D, .98, .65, (1, 1), (3, 1))
    settle()
SHOTS = (((2.6, -2.2, 1.6), (-.8, 1.2, 1.0)), ((-2.6, 2.0, 1.65), (1.2, -1.2, .95)), ((1.9, 1.0, 1.4), (-3, -.6, 1.0)))
# --- light
def lamp(kind, name, p, e, **k):
    l = bpy.data.lights.new(name, kind); l.energy = e; o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = p
    for a, b in k.items(): setattr(l, a, b)
    return o
def lights(ch):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; q = w.node_tree.nodes; bg = q.get('Background') or q.new('ShaderNodeBackground'); wo = q.get('World Output') or q.new('ShaderNodeOutputWorld'); w.node_tree.links.new(bg.outputs[0], wo.inputs[0]); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1 if ch in ('sky', 'all') else 0
    if ch in ('sky', 'all'):
        for p, r, a, b in (((( wx0 + wx1) / 2, D + T, (wz0 + wz1) / 2), (math.pi / 2, 0, math.pi), wx1 - wx0, wz1 - wz0), ((W + T, (sy0 + sy1) / 2, (sz0 + sz1) / 2), (math.pi / 2, 0, math.pi / 2), sy1 - sy0, sz1 - sz0)):
            o = lamp('AREA', 'portal', p, 1, shape='RECTANGLE', size=a, size_y=b); o.rotation_euler = r; o.data.cycles.is_portal = True
    if ch in ('lamp', 'all'): lamp('POINT', 'lamp', (TX, TY - .1, 1.66), 60, shadow_soft_size=.09)
    if ch in ('fire', 'all'):
        for y, e in ((-.14, 22), (.12, 26)): lamp('POINT', 'fire', (-W + .3, hy + y, .34), e, shadow_soft_size=.12)
    if ch in ('sun', 'all'): o = lamp('SUN', 'sun', (0, 0, 0), 4, angle=.012); az, el = math.radians(28), math.radians(11); o.rotation_euler = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el))).to_track_quat('Z', 'Y').to_euler()
if os.environ.get('ROOM'): exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), os.environ['ROOM'] + '.py')).read())   # another room on the same workbench: ROOM=pub (tools/pub.py) brings its own build(), lights() and measures
if MODE in ('shot', 'prep'): build()
sc.render.engine = 'CYCLES'; sc.cycles.max_bounces = 10; sc.cycles.diffuse_bounces = 8; sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False; sc.view_settings.view_transform = 'AgX'
meshes = [o for o in bpy.data.objects if o.type == 'MESH']; tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
print('TRIS', sum(map(tri, meshes)), 'objects', len(meshes), sorted(((tri(o), o.name) for o in meshes), reverse=True)[:14])
if MODE == 'shot':
    lights(sys.argv[4]); cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.lens = 18; sc.cycles.samples = int(sys.argv[5]); sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 960, 540; sc.view_settings.exposure = float(sys.argv[6])
    for i, (p, t) in enumerate(SHOTS): co.location = p; co.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{OUT}/shot{i}.png'; bpy.ops.render.render(write_still=True)
CH4 = ('sky', 'lamp', 'fire', 'sun')
def join(name, L):
    for o in L:
        o.data = o.data.copy(); o.data.transform(o.matrix_world); o.matrix_world = Matrix(); u = o.data.uv_layers
        if u: keep = (u.active or u[0]).name; [u.remove(u[n]) for n in [x.name for x in u] if n != keep]; u[0].name = 'UV'
        for a in [a.name for a in o.data.color_attributes]: o.data.color_attributes.remove(o.data.color_attributes[a])
    bpy.context.view_layer.update(); bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active = L[0]; bpy.ops.object.join(); L[0].name = name; return L[0]
if MODE == 'prep':   # large plain faces take their light from a picture, dense small things from their own points
    area = lambda o: sum(p.area for p in o.data.polygons) * o.matrix_world.to_scale().x ** 2
    A = [o for o in meshes if tri(o) / max(area(o), 1e-6) < 900]; B = [o for o in meshes if o not in A]; print('flat', len(A), sum(map(tri, A)), sum(map(area, A)), 'dense', len(B), sum(map(tri, B)), sorted(o.name for o in A if o.name.startswith(('it_', 'seat', 'rock'))))
    a, b = join('flat', A), join('dense', B); a.data.uv_layers.new(name='LIGHT'); a.data.uv_layers.active = a.data.uv_layers['LIGHT']; bpy.ops.object.select_all(action='DESELECT'); a.select_set(True); bpy.context.view_layer.objects.active = a
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0016, area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    print('packed', sum(abs(sum((a.data.uv_layers['LIGHT'].data[p.loop_indices[i]].uv.cross(a.data.uv_layers['LIGHT'].data[p.loop_indices[(i + 1) % len(p.loop_indices)]].uv)) for i in range(len(p.loop_indices)))) / 2 for p in a.data.polygons))
    a.data.uv_layers['UV'].active_render = True; bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/home.blend')
def denoise(p):   # Intel's denoiser, which Blender carries for its compositor
    h, w = p.shape; sc = bpy.context.scene; im = bpy.data.images.new('n', w, h, float_buffer=True, alpha=True); a = np.ones((h, w, 4), np.float32); a[..., :3] = p[..., None]; im.pixels.foreach_set(a.ravel())
    g = bpy.data.node_groups.new('g', 'CompositorNodeTree'); g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); i = g.nodes.new('CompositorNodeImage'); i.image = im; d = g.nodes.new('CompositorNodeDenoise'); o = g.nodes.new('NodeGroupOutput'); g.links.new(i.outputs[0], d.inputs[0]); g.links.new(d.outputs[0], o.inputs[0])
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    sc.compositing_node_group = g; sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100; sc.render.engine = 'CYCLES'; sc.cycles.samples = 1; sc.render.compositor_device = 'CPU'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.filepath = f'{OUT}/dn_{sys.argv[4]}.exr'; bpy.ops.render.render(write_still=True)
    r = bpy.data.images.load(f'{OUT}/dn_{sys.argv[4]}.exr', check_existing=False); b = np.empty(w * h * r.channels, np.float32); r.pixels.foreach_get(b); return b.reshape(h, w, -1)[..., 0]
if MODE == 'bake':
    ch, n = sys.argv[4], int(sys.argv[5]); lights(ch); a, b = bpy.data.objects['flat'], bpy.data.objects['dense']; sc.cycles.samples = n; sc.cycles.use_adaptive_sampling = False; sc.cycles.sample_clamp_indirect = 6; sc.cycles.sample_clamp_direct = 0; K = sc.render.bake; K.use_pass_direct = K.use_pass_indirect = True; K.use_pass_color = False; K.margin = 6
    im = bpy.data.images.new('light', 1024, 1024, float_buffer=True, is_data=True)
    for m in a.data.materials: q = m.node_tree.nodes.new('ShaderNodeTexImage'); q.image = im; m.node_tree.nodes.active = q
    for m in {*a.data.materials, *b.data.materials}:   # only diffuse surfaces store light: metal counts as paint here, and colour kept in the points (join() drops it) must not turn a thing black
        for q in [q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED']:
            for l in list(q.inputs['Metallic'].links): m.node_tree.links.remove(l)
            q.inputs['Metallic'].default_value = 0
        for q in [q for q in m.node_tree.nodes if q.type == 'ATTRIBUTE']:
            for l in list(q.outputs['Color'].links): i = l.to_socket; m.node_tree.links.remove(l); i.default_value = (1, 1, 1, 1)
    a.data.uv_layers.active = a.data.uv_layers['LIGHT']; c = b.data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); b.data.color_attributes.active_color = c
    for o, t in ((b, 'VERTEX_COLORS'), (a, 'IMAGE_TEXTURES')): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='DIFFUSE', target=t)
    v = np.zeros(len(b.data.vertices) * 4, 'f4'); b.data.color_attributes['light'].data.foreach_get('color', v); p = np.zeros(1024 * 1024 * 4, 'f4'); im.pixels.foreach_get(p); v = v.reshape(-1, 4)[:, :3].mean(1); E = np.zeros(len(b.data.edges) * 2, 'i4'); b.data.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
    m, k = v.copy(), np.ones(len(v)); np.add.at(m, E[:, 0], v[E[:, 1]]); np.add.at(m, E[:, 1], v[E[:, 0]]); np.add.at(k, E[:, 0], 1); np.add.at(k, E[:, 1], 1)   # each point takes the mean of itself and its neighbours: less grain
    np.savez_compressed(f'{OUT}/light_{ch}.npz', v=(m / k).astype('f4'), p=np.maximum(0, denoise(p.reshape(1024, 1024, 4)[:, :, :3].mean(2)))[::-1].astype('f4'))
if MODE == 'export':   # brightest useful value of each channel becomes 1, cube root for the dark end; the four pictures side by side in one
    from PIL import Image
    a, b = bpy.data.objects['flat'], bpy.data.objects['dense']; Z = [np.load(f'{OUT}/light_{c}.npz') for c in CH4]; top4 = [float(np.percentile(z['p'][z['p'] > 0], q)) for z, q in zip(Z, (99, 99.5, 96, 99))]; print('PEAK', dict(zip(CH4, [round(x, 4) for x in top4]))); e = lambda x, t: np.cbrt(np.clip(x / t, 0, 1)); S = np.zeros((2048, 2048))
    for i, (z, t) in enumerate(zip(Z, top4)): S[i // 2 * 1024:i // 2 * 1024 + 1024, i % 2 * 1024:i % 2 * 1024 + 1024] = e(z['p'], t)
    Image.fromarray((S * 255 + .5).astype('uint8')).save(f'{OUT}/light.png'); at = b.data.attributes.new('_LIGHT', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.stack([e(z['v'], t) for z, t in zip(Z, top4)], 1).astype('f4').ravel())
    for o in (a, b) if 'swings' in globals() else ():   # what turns on a hinge gets materials of its own, so home.js can take hold of it
        for p in o.data.polygons:
            m = o.data.materials[p.material_index]; n = m.name.split('.')[0]
            if n[:6] != 'swing_' and swings(p.center, n):
                k = o.data.materials.find('swing_' + n)
                if k < 0: c = m.copy(); c.name = 'swing_' + n; o.data.materials.append(c); k = len(o.data.materials) - 1
                p.material_index = k
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/home_raw.glb', export_format='GLB', export_attributes=True, export_apply=False, export_yup=True, export_vertex_color='NONE', export_materials='EXPORT')
if MODE == 'props' and 'things' in globals(): things()
elif MODE == 'props':   # each stands on its own origin; home.js puts them where a scene wants them
    def prop(name, n, cap=1500, s=1, **k):
        L = item(n, 0, 0, 0, 0, s, cap=cap, **k); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
        for o in L: me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
        o = join(name, L); v = [x.co for x in o.data.vertices]; c = Vector([(max(p[i] for p in v) + min(p[i] for p in v)) / 2 for i in (0, 1)] + [min(p[2] for p in v)]); o.data.transform(Matrix.Translation(-c)); return o
    prop('p_cup', 'tea_set_01', 700, only=['cup_small_01']); prop('p_plate', 'tea_set_01', 420, 1.15, only=['plate_large_circular']); prop('p_pot', 'tea_set_01', 1600, 1.1, only=['teapot']); prop('p_bottle', 'wine_bottles_01', 900, only=['bordeaux']); prop('p_case', 'vintage_suitcase', 1200, 1.35, only=['suitcase_01']); prop('p_tools', 'metal_toolbox', 1000); prop('p_cake', 'carrot_cake', 2200); prop('p_lamp', 'vintage_oil_lamp', 2500, .8); prop('p_book', 'binder_notebook', 900, only=['closed']); prop('p_board', 'wooden_cutting_board', 900)
    for n, w, h in (('p_letter', .19, .13), ('p_sheet', .15, .21)):
        bm = bmesh.new(); uv = bm.loops.layers.uv.verify(); N = 8; g = [[bm.verts.new((w * (i / N - .5), h * (j / N - .5), .0015 + (.010 * (abs(j / N - .5) * 2) ** 2 + .004 * math.sin(i * .6) if n == 'p_sheet' else .0016 * math.sin(i / N * math.pi)))) for j in range(N + 1)] for i in range(N + 1)]
        for i in range(N):
            for j in range(N):
                for l, (a, b) in zip(bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1])).loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[uv].uv = (a / N, b / N)
        bm.normal_update(); obj(n, bm, mat(n, tint=(.86, .81, .70), rough=.9), True)
    box('p_plank', -1, 1, -.012, .012, -.075, .075, mat('plank', 'weathered_planks', (.95, .9, .8), .85), 1.5, True, bevel=.003)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/props_raw.glb', export_format='GLB', export_yup=True)
