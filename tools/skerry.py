# Skerry Point from outside: python3 skerry.py <folder of Poly Haven textures> <out folder>   (bpy package). Writes skerry_raw.glb for skerry.mjs.
# The cottage's window, door and hearth stand where home.py has them (same axes: metres, z up, the big window looks toward +y); the shade in corners is baked into the points' colours. Two meshes: `hi`, and `lamp` (the glass that glows).
import bpy, bmesh, sys, math, random, numpy as np
from mathutils import Vector, Matrix
PH, OUT = sys.argv[1:3]; random.seed(3); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; MATS = {}; parts = []
def mat(name, tex=None, tint=(1, 1, 1), rough=.8, metal=0, emit=0):
    if name in MATS: return MATS[name]
    m = MATS[name] = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*tint, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if tex:
        i = nt.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{PH}/tex/{tex}_Diffuse.jpg'); nt.links.new(i.outputs[0], b.inputs['Base Color'])
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f'{PH}/tex/{tex}_nor_gl.jpg'); n.image.colorspace_settings.name = 'Non-Color'; q = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs[0], q.inputs['Color']); nt.links.new(q.outputs[0], b.inputs['Normal'])
    return m
white, stone, slate = mat('limewash', 'painted_plaster_wall'), mat('stone', 'rustic_stone_wall'), mat('slate', 'roof_slates_02')
trim, iron, glass, dark, red = mat('trim', tint=(.72, .72, .68), rough=.5), mat('iron', tint=(.025, .03, .032), rough=.45, metal=.3), mat('pane', tint=(.02, .028, .034), rough=.06), mat('door', tint=(.03, .09, .1), rough=.5), mat('band', tint=(.27, .03, .022), rough=.5)
def add(bm, m, size=2.0, cut=.9, uv='box', smooth=False, mesh='hi'):   # cut: longest edge, so the shade has points to sit on
    bm.normal_update()
    for _ in range(6):
        E = [e for e in bm.edges if e.calc_length() > cut]
        if not E: break
        bmesh.ops.subdivide_edges(bm, edges=E, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update(); L = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal; c = f.calc_center_median()
        for l in f.loops:
            p = l.vert.co
            if uv == 'round': a = math.atan2(p.y - uv0.y, p.x - uv0.x); ca = math.atan2(c.y - uv0.y, c.x - uv0.x); a += 2 * math.pi * round((ca - a) / (2 * math.pi)); q = (a * 2.0 / size, p.z / size)
            elif uv == 'roof': q = (p.x / size, p.y / math.cos(PITCH) / size * (1 if n.y > 0 else -1))
            else: k = max(range(3), key=lambda i: abs(n[i])); q = [(p.y, p.z), (p.x, p.z), (p.x, p.y)][k]; q = (q[0] / size, q[1] / size)
            l[L].uv = q
        f.smooth = smooth
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(mesh, me); sc.collection.objects.link(o); me.materials.append(m); o['mesh'] = mesh; parts.append(o); return o
def box(x0, x1, y0, y1, z0, z1, m, rot=None, **k):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=(rot or Matrix()) @ Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Diagonal((x1 - x0, y1 - y0, z1 - z0, 1))); return add(bm, m, **k)
def ring(p, prof, m, seg=36, caps=False, **k):   # a turned shape: prof = [(radius, height)]
    global uv0; uv0 = Vector((p[0], p[1])); bm = bmesh.new(); R = [[bm.verts.new((p[0] + r * math.cos(2 * math.pi * i / seg), p[1] + r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)] for r, z in prof]
    for a, b in zip(R, R[1:]):
        for i in range(seg): j = (i + 1) % seg; bm.faces.new((a[i], a[j], b[j], b[i]))
    if caps: bm.faces.new(R[-1])
    return add(bm, m, uv='round', smooth=seg > 12, **k)
uv0 = Vector((0, 0)); X0, X1, Y0, Y1, EAVE, PITCH = -8.4, 3.7, -3.1, 3.1, 2.75, math.radians(41); RIDGE = EAVE + (Y1 + .3) * math.tan(PITCH)
# --- walls with real holes for the windows and the door: [u0, u1, z0, z1]
def front(y0, y1, holes, axis='y', u0=X0, u1=X1, top=EAVE):   # one skin: no faces where two pieces of wall meet, or the shade shows a seam there
    us = sorted({u0, u1, *[h[0] for h in holes], *[h[1] for h in holes]}); zs = sorted({-.1, top, *[max(-.1, h[2]) for h in holes], *[h[3] for h in holes]}); bm = bmesh.new(); V = {}
    solid = lambda i, j: 0 <= i < len(us) - 1 and 0 <= j < len(zs) - 1 and not any(h[0] <= us[i] and h[1] >= us[i + 1] and h[2] <= zs[j] and h[3] >= zs[j + 1] for h in holes)
    P = lambda u, d, z: V.setdefault((u, d, z), None) or V.__setitem__((u, d, z), bm.verts.new((u, d, z) if axis == 'y' else (d, u, z))) or V[(u, d, z)]
    for i in range(len(us) - 1):
        for j in range(len(zs) - 1):
            if not solid(i, j): continue
            a, b, c, e = us[i], us[i + 1], zs[j], zs[j + 1]; F = [((a, y0, c), (b, y0, c), (b, y0, e), (a, y0, e)), ((b, y1, c), (a, y1, c), (a, y1, e), (b, y1, e))]
            if not solid(i - 1, j): F.append(((a, y1, c), (a, y0, c), (a, y0, e), (a, y1, e)))
            if not solid(i + 1, j): F.append(((b, y0, c), (b, y1, c), (b, y1, e), (b, y0, e)))
            if not solid(i, j - 1): F.append(((a, y1, c), (b, y1, c), (b, y0, c), (a, y0, c)))
            if not solid(i, j + 1): F.append(((a, y0, e), (b, y0, e), (b, y1, e), (a, y1, e)))
            for f in F: f = [P(*p) for p in f]; bm.faces.new(f if axis == 'y' else f[::-1])
    add(bm, white, size=2.2)
def window(axis, a0, a1, z0, z1, at, out, nx, nz):   # out: which way is outdoors
    P = lambda u0, u1, v0, v1, d0, d1, m: box(*((u0, u1, at + min(d0 * out, d1 * out), at + max(d0 * out, d1 * out)) if axis == 'y' else (at + min(d0 * out, d1 * out), at + max(d0 * out, d1 * out), u0, u1)), v0, v1, m, cut=2)
    for u in (a0 + .03, a1 - .03): P(u - .035, u + .035, z0, z1, -.03, .05, trim)
    for v in (z0 + .03, z1 - .03): P(a0, a1, v - .035, v + .035, -.03, .05, trim)
    for i in range(1, nx): u = a0 + (a1 - a0) * i / nx; P(u - .022, u + .022, z0, z1, -.02, .04, trim)
    for i in range(1, nz): v = z0 + (z1 - z0) * i / nz; P(a0, a1, v - .02, v + .02, -.02, .04, trim)
    P(a0, a1, z0, z1, -.05, -.03, mat('lit', tint=(.05, .05, .05), rough=.08) if (axis, a0) == ('y', -.95) or axis == 'x' and a0 == .62 else glass); P(a0 - .08, a1 + .08, z0 - .09, z0 - .01, .1, .44, stone)
big, small, door = [-.95, 1.55, .86, 2.08], [.62, 1.42, 1.12, 1.98], [1.15, 2.05, -.1, 2.0]
front(2.6, Y1, [big, [-7.2, -6.1, .95, 2.05], [-4.9, -3.9, .95, 2.05]]); front(Y0, -2.6, [door, [-6.8, -5.9, 1.05, 2.0], [-2.1, -1.2, 1.1, 1.95]])
front(3.2, X1, [small], 'x', -2.6, 2.6); front(X0, X0 + .5, [], 'x', -2.6, 2.6)
window('y', *big, 2.72, 1, 3, 2); window('y', -7.2, -6.1, .95, 2.05, 2.75, 1, 2, 2); window('y', -4.9, -3.9, .95, 2.05, 2.75, 1, 2, 2); window('x', *small, 3.36, 1, 2, 2); window('y', -6.8, -5.9, 1.05, 2.0, -2.75, -1, 2, 2); window('y', -2.1, -1.2, 1.1, 1.95, -2.75, -1, 2, 2)
box(1.15, 2.05, -2.86, -2.8, 0, 2.0, dark, cut=3); [box(u - .012, u + .012, -2.87, -2.85, .03, 1.97, iron, cut=3) for u in (1.375, 1.6, 1.825)]; box(1.0, 2.2, -4.0, -2.9, -2.4, -.04, stone, cut=1.2)
for x0, x1 in ((X0, X0 + .5), (X1 - .5, X1)):   # gables
    bm = bmesh.new(); A, B = [[bm.verts.new((x, y, z)) for y, z in ((-Y1, EAVE), (Y1, EAVE), (Y1, EAVE + .1), (0, RIDGE - .12), (-Y1, EAVE + .1))] for x in (x0, x1)]; bm.faces.new(A[::-1]); bm.faces.new(B); [bm.faces.new((A[i], A[(i + 1) % 5], B[(i + 1) % 5], B[i])) for i in range(1, 5)]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); add(bm, white, size=2.2)
for s in (1, -1):   # slates, the ridge, gutters, bargeboards
    R = Matrix.Translation((0, 0, RIDGE)) @ Matrix.Rotation(-s * PITCH, 4, 'X'); w = (Y1 + .42) / math.cos(PITCH); box(X0 - .22, X1 + .22, *((0, w) if s > 0 else (-w, 0)), -.09, .02, slate, R, uv='roof', size=2.4, cut=.8)
    for x in (X0 - .25, X1 + .2): box(x, x + .05, *((0, w) if s > 0 else (-w, 0)), -.24, .03, trim, R, cut=1.5)
    ez = RIDGE - (Y1 + .46) * math.tan(PITCH); box(X0 - .2, X1 + .2, s * (Y1 + .47) - .06, s * (Y1 + .47) + .06, ez - .1, ez - .01, iron, cut=3); box(X1 - .1, X1 - .02, s * (Y1 + .08) - .04, s * (Y1 + .08) + .04, -1, ez - .05, iron, cut=3)
box(X0 - .22, X1 + .22, -.12, .12, RIDGE - .06, RIDGE + .07, stone, cut=1.2)
for x in (-3.2, X0 + .5):   # chimneys: the near one over the hearth indoors
    box(x - .5, x + .4, -.75, .05, RIDGE - 1.1, RIDGE + 1.25, white, size=1.8, cut=.5); box(x - .57, x + .47, -.82, .12, RIDGE + 1.2, RIDGE + 1.36, stone, cut=.6); [ring((x - .25 + k * .42, -.35), [(.13, RIDGE + 1.36), (.11, RIDGE + 1.75), (.14, RIDGE + 1.78), (.14, RIDGE + 1.84), (.06, RIDGE + 1.84)], mat('pot', tint=(.34, .13, .07), rough=.85), 12) for k in (0, 1)]
box(X0 - .07, X1 + .07, Y0 - .07, Y1 + .07, -2.6, -.12, stone, size=1.8)   # the footing, seen where the ground falls away
# --- the tower, joined to the cottage's far end by a passage
C = (-13.2, 0.4); box(-11.4, X0 + .1, -1.1, 1.3, -2.5, 2.3, white, size=2.2); box(-11.6, X0, -1.35, 1.55, 2.3, 2.42, stone, cut=1.2)
TH = 16.5; r = lambda z: 2.75 - .95 * (max(0, z) / TH) ** .8; ring(C, [(3.05, -3), (3.0, .5), (2.85, .62)], stone, 40); ring(C, [(r(z), z) for z in np.linspace(.6, TH - 4.6, 14)], white, 40, size=2.4); ring(C, [(r(z) + .004, z) for z in np.linspace(TH - 4.6, TH - 2.2, 5)], red, 40); ring(C, [(r(z), z) for z in np.linspace(TH - 2.2, TH - .5, 4)], white, 40, size=2.4)
ring(C, [(r(TH - .5), TH - .5), (2.2, TH - .15), (2.75, TH), (2.75, TH + .16), (1.5, TH + .16)], iron, 40)   # the gallery
for i in range(24):
    a = 2 * math.pi * i / 24; ring((C[0] + 2.62 * math.cos(a), C[1] + 2.62 * math.sin(a)), [(.025, TH + .16), (.025, TH + 1.15)], iron, 5, cut=2)
for z in (.55, .85, 1.15): ring(C, [(2.64, TH + z), (2.6, TH + z + .025), (2.64, TH + z + .05), (2.67, TH + z + .025), (2.64, TH + z)], iron, 32, cut=2)
ring(C, [(1.55, TH + .16), (1.55, TH + 1.0), (1.62, TH + 1.04), (1.5, TH + 1.08)], white, 28); ring(C, [(1.6, TH + 3.0), (1.85, TH + 3.02), (1.85, TH + 3.12), (1.3, TH + 3.75), (.45, TH + 4.2), (.28, TH + 4.25), (.28, TH + 4.6), (.1, TH + 4.75), (.03, TH + 4.8), (.02, TH + 6.2)], iron, 28)
for i in range(12): a = 2 * math.pi * i / 12; ring((C[0] + 1.5 * math.cos(a), C[1] + 1.5 * math.sin(a)), [(.03, TH + 1.0), (.03, TH + 3.05)], iron, 5, cut=3)
ring(C, [(1.46, TH + 2.02), (1.52, TH + 2.02), (1.52, TH + 2.07), (1.46, TH + 2.07)], iron, 28, cut=2)
ring(C, [(.35, TH + 1.0), (.35, TH + 1.35), (.7, TH + 1.4), (.7, TH + 1.45)], iron, 20); ring(C, [(.62, TH + 1.45), *[(.62 + .06 * (k % 2) + .16 * math.sin(math.pi * k / 14), TH + 1.45 + k * .095) for k in range(1, 14)], (.6, TH + 2.78)], mat('lens', tint=(.55, .62, .6), rough=.08), 24, cut=3, mesh='lamp')   # the lens in its rings
for k, z in enumerate((3.6, 7.2, 10.6)):   # stair windows, turning with the stair
    a = -1.9 + k * 1.25; T = Matrix.Translation((C[0], C[1], z)) @ Matrix.Rotation(a, 4, 'Z'); q = r(z); box(q - .12, q + .03, -.3, .3, -.5, .5, trim, T, cut=2); box(q - .1, q + .045, -.22, .22, -.42, .42, glass, T, cut=2)
T = Matrix.Translation((C[0], C[1], 0)) @ Matrix.Rotation(1.9, 4, 'Z'); box(2.6, 2.86, -.62, .62, -.1, 2.2, stone, T, cut=1); box(2.6, 2.9, -.45, .45, 0, 2.05, dark, T, cut=2)
# --- a low wall of field stone round the garden, broken for the gate, and slabs from the gate to the door
ground = lambda x, y: -.55 + .0667 * (x - y)   # how the headland lies here; the floor stands half a metre over its middle (SITE.y in skerry.js)
def wall(p, q):
    d = Vector(q) - Vector(p); n = max(1, int(d.length / .45)); s = Vector((-d.y, d.x)).normalized(); bm = bmesh.new(); R = []
    for i in range(n + 1): c = Vector(p) + d * i / n; g = ground(c.x, c.y); h = g + .85 + random.uniform(-.05, .05); w = random.uniform(.2, .26); R.append([bm.verts.new((*(c + s * k), z)) for k, z in ((w + .06, g - 1.2), (w, h - .06), (w * .6, h), (-w * .6, h), (-w, h - .06), (-w - .06, g - 1.2))])
    for a, b in zip(R, R[1:]): [bm.faces.new((a[k], b[k], b[k + 1], a[k + 1])) for k in range(5)]
    bm.faces.new(R[0]); bm.faces.new(R[-1][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); add(bm, stone, size=1.5, cut=1.4)
for p, q in (((8.5, -9), (8.5, 8)), ((8.5, 8), (-17, 8)), ((-17, 8), (-17, -9)), ((-17, -9), (.6, -9)), ((2.6, -9), (8.5, -9))): wall(p, q)
for i in range(7): x = 1.6 + random.uniform(-.1, .1); y = -8.6 + i * .72; box(x - .5, x + .5, y - .3, y + .3, ground(x, y) - .5, ground(x, y) + .05 + random.uniform(-.02, .02), stone, Matrix(), size=1.1, cut=1.5)
box(3.85, 4.4, -1.6, .2, .3, .36, mat('bench', tint=(.2, .15, .1)), cut=3); [box(3.9, 4.35, y, y + .08, -.9, .3, mat('bench'), cut=3) for y in (-1.5, .02)]
# --- shade: how much sky each point sees
bpy.ops.object.select_all(action='DESELECT'); out = []
for m, L in [(m, [o for o in parts if o['mesh'] == m]) for m in ('hi', 'lamp')]:
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active = L[0]; bpy.ops.object.join(); L[0].name = m; out.append(L[0])
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -.55), rotation=(-.0667, -.0667, 0)); g = bpy.context.object
sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; w = sc.world = bpy.data.worlds.new('w'); w.light_settings.distance = 6
o = out[0]; o.data.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER'); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
bpy.data.objects.remove(g); print('TRIS', [len(o.data.polygons) for o in out]); bpy.ops.export_scene.gltf(filepath=f'{OUT}/skerry_raw.glb', export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_apply=True)
