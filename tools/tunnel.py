# The doors of chapter 9: python3 tunnel.py <out.glb> [preview.png]   (bpy, numpy, cv2; about 40 s)
# A concrete front set into the foot of a cliff, two steel blast doors in it, walls that hold the rock back on either side, an apron before it. Two pictures (doors and front; the rest), painted here from where each point lies, with its corners shaded by Blender.
# Then: ONLY='^tunnel$' node stock.mjs <folder with strike/tunnel.glb> <out>, and merge.mjs lays it into assets/stock.glb.
# Axes: x across, f towards whoever looks at the doors, h up, metres; the foot of the doors is 0, 0, 0. In the file the front looks along +z. The box of the rules (GROUND.tunnel in battle.js) is 30 wide, 15 high, 18 deep round the same point.
import bpy, sys, math, numpy as np, cv2
OUT = sys.argv[1]; N = 2048; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
V, F, A = [], [], []                                                                                   # A, per face: what it is made of, the height its stains begin at
CON, STEEL, YELLOW, APRON, IRON, LAMP = range(6); W, H = 13., 13.2                                     # half the width of the opening, its height
def face(p, m, top): i = len(V); V.extend(p); F.append(tuple(range(i, i + len(p)))); A.append((m, top))
def hexa(q, m, top=None):                                                                              # eight corners: the lower four, then the upper four, going round
    top = max(p[2] for p in q) if top is None else top
    for a in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): face([q[i] for i in a], m, top)
def box(x0, x1, f0, f1, h0, h1, m, top=None, slope=0., lean=0.):                                       # slope: the upper front edge lower by this; lean: the upper front edge back by this
    hexa([(x0, f1, h0), (x1, f1, h0), (x1, f0, h0), (x0, f0, h0), (x0, f1 - lean, h1 - slope), (x1, f1 - lean, h1 - slope), (x1, f0, h1), (x0, f0, h1)], m, top)
def both(x0, x1, *a, **k): box(x0, x1, *a, **k); box(-x1, -x0, *a, **k)
# the front
both(W, 31, -26, 0, -2, 20, CON); box(-W, W, -26, 0, H, 20, CON)
box(-31.9, 31.9, -4, 1, 20, 21.3, CON); box(-31.2, 31.2, -1.9, -.5, 21.3, 22.5, CON, slope=.25)
for s in (-1, 1):                                                                                      # the upper corners of the opening are cut off
    q = [(s * W, 0, H - 2.6), (s * W, 0, H), (s * (W - 2.6), 0, H)]; r = [(x, -3, h) for x, _, h in q]; q, r = (q, r) if s > 0 else (r, q)
    for a in ([q[0], q[1], q[2]], [r[2], r[1], r[0]], [r[2], r[0], q[0], q[2]]): face(a, CON, H)
both(W, W + 2.1, 0, 1.1, -2, H + 2, YELLOW); box(-W, W, 0, 1.1, H, H + 2, YELLOW)                       # its frame
both(W + 2.1, W + 2.9, 0, .5, -2, H + 2.9, CON); box(-W - 2.1, W + 2.1, 0, .5, H + 2, H + 2.9, CON)
for x in (19.4, 25.1, 30.2): both(x - .7, x + .7, 0, 1.3, -2, 19, CON, slope=1.6, lean=.45)
for x in (-9, -3, 3, 9): box(x - .5, x + .5, 0, .8, H + 2.9, 19.3, CON, slope=1.1, lean=.3)
# the doors: two leaves, ribs, hinges, a small door for people
for s in (-1, 1):
    L = lambda a, b, *r, **k: box(*sorted((s * a, s * b)), *r, **k)
    L(.05, 12.95, -3.3, -2.5, .12, 13.15, STEEL)
    for x in (.05, 3.2, 6.35, 9.5, 12.5): L(x, x + .45, -2.5, -2.08, .12, 13.15, STEEL, 13.15)
    for h in (.12, 2.5, 5.0, 7.5, 10.0, 12.7): L(.5, 12.5, -2.5, -2.16, h, h + .42, STEEL, h + .42)
    L(.05, .5, -2.08, -1.98, .12, 13.15, YELLOW)
    for h in (1.4, 5.6, 10.6): L(11.7, 13, -2.1, -1.55, h, h + 1.1, IRON)
    for h in (3.6, 8.7): L(-.02, 2.9, -2.1, -1.8, h, h + .3, IRON)                                     # bars across the middle
    for x in (2.2, 6.4, 10.6): L(x - .35, x + .35, -2.4, -1.7, .02, .5, IRON)
box(6.9, 8.6, -2.5, -2.3, .55, 2.45, IRON); box(8.1, 8.35, -2.3, -2.15, 1.4, 1.55, STEEL)
for x in (-6.6, 6.6): box(x - .06, x + .06, -1.9, 50, .2, .29, IRON); box(x - .06 + 1.4 * np.sign(-x), x + .06 + 1.4 * np.sign(-x), -1.9, 50, .2, .29, IRON)   # rails for the bomb trolleys
# lamps on brackets, pipes, a ladder, air shafts on the roof
for x in (-22.2, -10.5, 0, 10.5, 22.2): box(x - .1, x + .1, 1, 3.1, 20.4, 20.6, IRON); hexa([(x - .75, 3.6, 19.75), (x + .75, 3.6, 19.75), (x + .75, 2.7, 19.55), (x - .75, 2.7, 19.55), (x - .55, 3.4, 20.5), (x + .55, 3.4, 20.5), (x + .55, 2.7, 20.5), (x - .55, 2.7, 20.5)], IRON); face([(x - .62, 3.5, 19.7), (x - .62, 2.8, 19.54), (x + .62, 2.8, 19.54), (x + .62, 3.5, 19.7)], LAMP, 0)
for s in (-1, 1): box(s * 16.6 - .35, s * 16.6 + .35, .5, .95, 6.1, 6.8, IRON); face([(s * 16.6 - .27, .96, 6.18), (s * 16.6 + .27, .96, 6.18), (s * 16.6 + .27, .96, 6.72), (s * 16.6 - .27, .96, 6.72)], LAMP, 0)
for x in (17.1, 17.45, 17.8): box(x - .11, x + .11, 0, .3, 0, 19.8, IRON)
both(21.8, 23.2, 0, .55, 1, 3.2, IRON)
for x in (-28.1, -27.5): box(x - .04, x + .04, .1, .22, .4, 22.6, IRON)
for h in np.arange(.8, 22.4, .45): box(-28.1, -27.5, .12, .2, h, h + .05, IRON)
both(16, 21, -15, -9, 20, 24.4, CON); both(15.5, 21.5, -15.5, -8.5, 25.6, 26.2, CON); both(16.3, 20.7, -14.7, -9.3, 24.4, 25.6, IRON)
box(-6.05, -5.95, -6.05, -5.95, 20, 33, IRON); box(-6.6, -5.4, -6.03, -5.97, 30.5, 30.58, IRON); box(-6.4, -5.6, -6.03, -5.97, 32, 32.08, IRON)
# walls that hold back the rock: each a little lower than the one before it
for s in (-1, 1):
    for i in range(6): a, b, t = 31 + i * 6.2, 37.2 + i * 6.2, 17.4 - i * 2.3; box(*sorted((s * a, s * b)), -13, -.2, -2, t, CON, lean=t * .07); box(*sorted((s * a, s * (b + .1))), -2.4 - t * .07, .25 - t * .07, t, t + .55, CON); box(*sorted((s * (b - .55), s * (b + .55))), -.2, .9, -2, t - .4, CON, slope=1.2, lean=t * .07 + .2)
# the apron, kerbs, and two rows of blast walls before it
box(-40, 40, 0, 54, -1.4, .2, APRON); box(-W, W, -3.3, .02, -1, .1, APRON); both(39.6, 40.1, 0, 54, -.2, .55, CON)
for s in (-1, 1):
    for i in range(9): x = s * (15 + i * 2.5); box(x - 1.22, x + 1.22, 44.6, 46.4, .2, .75, CON); hexa([(x - 1.22, 45.95, .75), (x + 1.22, 45.95, .75), (x + 1.22, 45.05, .75), (x - 1.22, 45.05, .75), (x - 1.22, 45.65, 4.1), (x + 1.22, 45.65, 4.1), (x + 1.22, 45.35, 4.1), (x - 1.22, 45.35, 4.1)], CON)
for x in (-11, -4.2, 4.2, 11): box(x - .28, x + .28, 5.4, 5.96, .2, 1.35, YELLOW)

me = bpy.data.meshes.new('tunnel'); me.from_pydata([(x, -f, h) for x, f, h in V], [], F); ob = bpy.data.objects.new('tunnel', me); sc.collection.objects.link(ob); me.validate(); A = np.array(A, np.float32)
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
# what lies under a point: steel gets twice the picture of concrete, the apron and what faces away half of it
kind = me.attributes.new('kind', 'FLOAT', 'FACE'); kind.data.foreach_set('value', A[:, 0]); topa = me.attributes.new('top', 'FLOAT', 'FACE'); topa.data.foreach_set('value', A[:, 1]); uv = me.uv_layers.new(name='UVMap')
P = np.array([(x, -f, h) for x, f, h in V]); isl = []; hidden = 0
for k, p in enumerate(me.polygons):
    q = np.array([me.vertices[i].co for i in p.vertices]); n = np.array(p.normal); a = np.cross([0, 0, 1.], n); a = np.array([1., 0, 0]) if np.linalg.norm(a) < .3 else a / np.linalg.norm(a); b = np.cross(n, a); u = np.stack([q @ a, q @ b], 1); u -= u.min(0)
    away = n[1] > .5 or n[2] < -.7 or (q[:, 2].max() < .15) or (q[:, 1].min() > 12.5 and n[2] < .5); hidden += away; m = A[k, 0]; s = .02 if away or m == LAMP else {CON: 1., STEEL: 1.7, YELLOW: 1.35, APRON: .42, IRON: .8}[int(m)]; page = int(q[:, 0].min() < -31.95 or q[:, 0].max() > 31.95 or q[:, 1].min() < -4 or A[k, 0] == APRON); isl.append([u * s, k, page])
# packed in rows, the tallest first
def pack(scale, page, pad=3):
    x = y = row = 0; at = {}
    for u, k, _ in sorted((e for e in isl if e[2] == page), key=lambda e: -(min(e[0].max(0)))):
        w, h = u.max(0) * scale; turn = h > w; w, h = (h, w) if turn else (w, h); w, h = int(math.ceil(w)) + 2 * pad, int(math.ceil(h)) + 2 * pad
        if w > N: return None
        if x + w > N: x, y, row = 0, y + row, 0
        if y + h > N: return None
        at[k] = (x + pad, y + pad, turn); x += w; row = max(row, h)
    return at
at, fine = {}, []
for page in (0, 1):
    lo, hi = 4., 60.
    for _ in range(24): mid = (lo + hi) / 2; lo, hi = (mid, hi) if pack(mid, page) else (lo, mid)
    fine.append(lo); at.update(pack(lo, page))
for u, k, page in isl:                                                                                 # while it is baked both pictures are one, twice as high
    x, y, turn = at[k]; p = me.polygons[k]; u = (u[:, ::-1] if turn else u) * fine[page]
    for j, l in enumerate(p.loop_indices): uv.data[l].uv = ((x + u[j, 0]) / N, (y + u[j, 1]) / N / 2 + page / 2)
print('faces', len(F), 'triangles', sum(len(f) - 2 for f in F), 'points a metre', [round(v, 1) for v in fine], 'seldom seen', hidden)
# --- what each point of the picture is: place, direction, stuff, and how much of the sky it sees
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1; mt = bpy.data.materials.new('concrete'); mt.use_nodes = True; nt = mt.node_tree; me.materials.append(mt); out = nt.nodes['Material Output']; em = nt.nodes.new('ShaderNodeEmission')
def bake(name, link=None, kind='EMIT', samples=1):
    im = bpy.data.images.new(name, N, 2 * N, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.nodes.active = t; sc.cycles.samples = samples
    if link: nt.links.new(link, em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0])
    bpy.ops.object.bake(type=kind, margin=4, use_clear=True); a = np.empty(N * N * 8, np.float32); im.pixels.foreach_get(a); return a.reshape(2 * N, N, 4)[..., :3].copy()
geo = nt.nodes.new('ShaderNodeNewGeometry'); at1 = nt.nodes.new('ShaderNodeAttribute'); at1.attribute_name = 'kind'; at2 = nt.nodes.new('ShaderNodeAttribute'); at2.attribute_name = 'top'
Q = bake('place', geo.outputs['Position']); M = bake('kind', at1.outputs['Fac'])[..., 0]; T = bake('top', at2.outputs['Fac'])[..., 0]
nrm = nt.nodes.new('ShaderNodeVectorMath'); nrm.operation = 'ABSOLUTE'; nt.links.new(geo.outputs['Normal'], nrm.inputs[0]); D = bake('dir', nrm.outputs[0])
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, -200, 0)); bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 140, 90), rotation=(math.radians(62), 0, 0))            # level ground and rock behind, for the shade only
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 9
ao = bake('ao', None, 'AO', 64)[..., 0]; ao = cv2.bilateralFilter(ao, 7, .12, 3)
# --- paint
X, FF, Z = Q[..., 0], -Q[..., 1], Q[..., 2]; m = np.round(M).astype(int); flat = D[..., 2] > .6; side = (D[..., 0] > .7); u = np.where(side, FF, X); v = np.where(flat, FF, Z)
def noise(a, b, size, seed):                                                                           # smooth noise over any two coordinates
    r = np.random.default_rng(seed).random((256, 256)).astype(np.float32); return cv2.remap(np.tile(r, (2, 2))[:257, :257], ((a / size) % 256).astype(np.float32), ((b / size) % 256).astype(np.float32), cv2.INTER_CUBIC) * 2 - 1
def fbm(a, b, size, seed, k=5): return sum(noise(a, b, size / 2 ** i, seed + i) * .5 ** i for i in range(k)) / 1.6
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); w3 = X * .37 + FF * .61
mix = lambda a, b, k: a * (1 - k[..., None]) + np.asarray(b, np.float32) * k[..., None]
con = np.ones((2 * N, N, 3), np.float32) * np.array([.41, .395, .365], np.float32) * (1 + .20 * fbm(u + w3, v, 5, 1) + .10 * fbm(u, v + w3, .6, 20))[..., None]
pu, pv = np.abs(((u + 200) % 2.5) - 1.25), np.abs(((v + 100) % 1.25) - .625); pid = np.floor((u + 200) / 2.5) * 7.3 + np.floor((v + 100) / 1.25) * 3.1; con *= (1 + .10 * np.sin(pid * 12.9))[..., None]   # one casting after another
con *= (1 - .38 * np.maximum(step(1.21, 1.24, pu), step(.595, .615, pv)) * (~flat))[..., None]; tie = np.hypot(np.abs(((u + 200) % 1.25) - .625), pv - .3); con *= (1 - .45 * step(.06, .035, tie) * (~flat))[..., None]
fall = np.clip(T - Z, 0, 40); run = np.clip(fbm(u * 1.0, v * .035 + 9, .55, 40, 4) * 1.5 + .25, 0, 1) * np.exp(-fall / 5.5) * (~flat); con = mix(con, [.10, .095, .085], np.clip(run * 1.15, 0, .8))                # water runs down from every edge
con = mix(con, [.52, .51, .48], np.clip(fbm(u, v * .06 + 4, .4, 60, 3) * 1.6 - .5, 0, 1) * np.exp(-np.abs(fall - 3) / 4) * (~flat) * .7); con = mix(con, [.26, .13, .06], np.clip(fbm(u, v * .04 + 2, .35, 70, 3) * 2.2 - 1.25, 0, 1) * np.exp(-fall / 7) * (~flat))   # lime and rust
con = mix(con, [.09, .085, .07], step(2.2, .1, Z + .8 * fbm(u, v, 2, 80)) * .55 * (~flat)); crack = np.abs(fbm(u, v, 3.2, 90)); con *= (1 - .5 * step(.018, .004, crack) * step(.1, .5, noise(u, v, 7, 97)))[..., None]
st = np.ones((2 * N, N, 3), np.float32) * np.array([.105, .125, .105], np.float32) * (1 + .22 * fbm(X, Z, 3, 101) + .12 * fbm(X, Z, .3, 120))[..., None]; worn = np.clip(fbm(X, Z, 1.1, 130) * 2.4 - .85, 0, 1); drip = np.clip(fbm(X, Z * .05, .3, 140, 3) * 2.2 - .7, 0, 1) * np.exp(-np.clip(T - Z, 0, 20) / 2.2)
low = step(2.6, 0, Z + fbm(X, Z, 1.2, 150)); st = mix(st, [.20, .085, .035], np.clip(worn * .8 + drip * .9 + low * .45, 0, .92)); st = mix(st, [.32, .33, .31], np.clip(noise(X, Z, .1, 160) * step(.1, .7, fbm(X, Z, 1.7, 165)) - .5, 0, 1) * .8)
page = np.zeros((int(20 * 40), int(26 * 40)), np.uint8)                                                # what is lettered on the doors: 40 points a metre, x from -13, h from 0
for x, t in ((-7.9, '4'), (4.6, '4')): cv2.putText(page, t, (int((x + 13) * 40), int((20 - 5.7) * 40)), cv2.FONT_HERSHEY_DUPLEX, 7.6, 255, 26, cv2.LINE_AA)
letter = cv2.remap(page, ((X + 13) * 40).astype(np.float32), ((20 - Z) * 40).astype(np.float32), cv2.INTER_LINEAR, borderValue=0) / 255. * (np.abs(D[..., 1]) > .7); st = mix(st, [.50, .49, .44], letter * np.clip(1.05 - worn - drip * .7, .1, .85))
hz = ((X + np.where(flat, FF, Z)) % 1.7) < .85; yl = np.where(hz[..., None], np.array([.50, .335, .035], np.float32), np.array([.028, .028, .028], np.float32)) * (1 + .15 * fbm(u, v, 1, 170))[..., None]; yl = mix(yl, [.30, .285, .26], np.clip(fbm(u, v, .7, 180) * 2.6 - .7, 0, .95)); yl = mix(yl, [.10, .07, .045], np.clip(run * 1.0 + low * .35, 0, .8))
ap = np.ones((2 * N, N, 3), np.float32) * np.array([.33, .32, .30], np.float32) * (1 + .2 * fbm(X, FF, 6, 190) + .1 * fbm(X, FF, .7, 200))[..., None]; jx, jf = np.abs(((X + 200) % 6) - 3), np.abs(((FF + 200) % 6) - 3); ap *= (1 + .12 * np.sin(np.floor((X + 200) / 6) * 5.7 + np.floor((FF + 200) / 6) * 9.1))[..., None]; ap *= (1 - .6 * np.maximum(step(2.93, 2.97, jx), step(2.93, 2.97, jf)))[..., None]
ap = mix(ap, [.045, .044, .042], np.clip(fbm(X, FF, 2.4, 210) * 2 - .8, 0, 1) * .6); track = sum(np.exp(-((np.abs(X + 1.6 * np.sin(FF * .05 + s)) - w) / .28) ** 2) for s, w in ((0, 1.3), (2, 3.6), (4, 9.2))); ap = mix(ap, [.06, .058, .055], np.clip(track * (.45 + .4 * fbm(X, FF, 3, 220)), 0, .7)); ap = mix(ap, [.48, .33, .05], ((np.abs(np.abs(X) - 12.6) < .12) & (FF < 50) | (np.abs(FF - 9) < .16) & (np.abs(X) < 12.7)) * np.clip(1 - fbm(X, FF, .8, 230) * 1.2, .2, .9))
ir = np.ones((2 * N, N, 3), np.float32) * np.array([.075, .075, .075], np.float32); ir = mix(ir, [.19, .085, .04], np.clip(fbm(u + w3, v, .8, 240) * 1.6 + .15, 0, .9))
rgb = np.select([(m == k)[..., None] for k in (CON, STEEL, YELLOW, APRON)], [con, st, yl, ap], ir) * (.30 + .70 * np.clip(ao, 0, 1) ** 1.25)[..., None]
rgb = np.clip(rgb, 0, 1); srgb = np.where(rgb < .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - .055); me.materials.clear()
for page, name in enumerate(('front', 'rest')):
    im = bpy.data.images.new(name, N, N); im.pixels.foreach_set(np.dstack([srgb[page * N:(page + 1) * N], np.ones((N, N))]).astype(np.float32).ravel()); im.file_format = 'PNG'; im.pack()
    q = bpy.data.materials.new(name); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .9; t = q.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; q.node_tree.links.new(t.outputs[0], b.inputs['Base Color']); me.materials.append(q)
me.materials.append(bpy.data.materials.new('lamp'))
for (u, k, page), a in zip(isl, A):
    p = me.polygons[k]; p.material_index = 2 if a[0] == LAMP else page
    for l in p.loop_indices: uv.data[l].uv = (uv.data[l].uv[0], uv.data[l].uv[1] * 2 - page)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_yup=True, export_image_format='AUTO')
if len(sys.argv) > 2:
    sc.cycles.samples = 24; sc.render.resolution_x, sc.render.resolution_y = 1500, 850; c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; c.lens = 30; sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .8, 1); L = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); L.data.energy = 3; L.rotation_euler = (math.radians(50), 0, math.radians(-40)); sc.collection.objects.link(L)
    import mathutils
    for i, (p, to) in enumerate((((-24, -70, 14), (0, 0, 9)), ((6, -26, 3), (3, 0, 7)))): co.location = p; co.rotation_euler = (mathutils.Vector(to) - mathutils.Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = sys.argv[2].replace('.png', f'{i}.png'); bpy.ops.render.render(write_still=True)
