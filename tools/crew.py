# The pilot in the seat, from a standing figure without a skeleton: python3 crew.py <fighter_pilot_character.glb> <out folder> rig | pose | bake | pack   (bpy package)
import bpy, sys, os, math, numpy as np
from mathutils import Vector, Matrix, Quaternion
SRC, OUT, MODE = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)
K = 1.86 / 6.71
L, R = 1, -1                                                                            # the figure looks along -y, so its left hand is at +x
def mirror(n, h, t, p, s): return (n + ('.L' if s > 0 else '.R'), (h[0] * s, h[1], h[2]), (t[0] * s, t[1], t[2]), p if p in ('chest', 'hips') else p + ('.L' if s > 0 else '.R'))
BONES = [('hips', (0, .05, .95), (0, .05, 1.08), None), ('waist', (0, .05, 1.08), (0, .06, 1.26), 'hips'), ('chest', (0, .06, 1.26), (0, .05, 1.54), 'waist'), ('neck', (0, .05, 1.54), (0, .02, 1.64), 'chest'), ('head', (0, .02, 1.64), (0, .0, 1.86), 'neck')]
for s in (L, R):
    for n, h, t, p in [('arm', (.195, .06, 1.475), (.365, .045, 1.275), 'chest'), ('fore', (.365, .045, 1.275), (.527, 0, 1.075), 'arm'), ('hand', (.527, 0, 1.075), (.588, -.028, .985), 'fore'),
        ('thigh', (.09, .05, .93), (.087, .045, .54), 'hips'), ('shin', (.087, .045, .54), (.09, .07, .11), 'thigh'), ('foot', (.09, .07, .11), (.1, -.06, .035), 'shin'), ('toe', (.1, -.06, .035), (.1, -.16, .03), 'foot')]: BONES.append(mirror(n, h, t, p, s))
def start(): bpy.ops.wm.read_factory_settings(use_empty=True)
def only(*o):
    bpy.ops.object.select_all(action='DESELECT')
    for k in o: k.select_set(True)
    bpy.context.view_layer.objects.active = o[-1]
if MODE == 'hand':                                                                       # where the fingers are
    start(); bpy.ops.import_scene.gltf(filepath=SRC); o = next(o for o in bpy.data.objects if 'GLOVES' in o.name); z0 = -.16 * K
    P = np.array([list(o.matrix_world @ v.co) for v in o.data.vertices]) * K; lo = 1e9
    for q in bpy.data.objects:
        if q.type == 'MESH': lo = min(lo, min((q.matrix_world @ v.co).z for v in q.data.vertices))
    P[:, 2] -= lo * K; P = P[(P[:, 0] > .5) & (P[:, 2] > .8)]
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    f, a = plt.subplots(1, 3, figsize=(27, 11))
    for ax, (i, j) in zip(a, ((1, 2), (0, 2), (1, 0))): ax.scatter(P[:, i], P[:, j], s=2, c=P[:, 3 - i - j], cmap='turbo'); ax.set_aspect('equal'); ax.locator_params(nbins=25); ax.grid(lw=.4)
    plt.tight_layout(); plt.savefig(f'{OUT}/hand.png', dpi=60)
FING = dict(thumb=[(.545, -.045, 1.02), (.558, -.068, .975), (.567, -.095, .92)], index=[(.598, -.05, .972), (.62, -.065, .93), (.645, -.079, .89)], middle=[(.6, -.028, .97), (.628, -.036, .925), (.657, -.042, .884)], ring=[(.598, -.004, .968), (.625, -.005, .925), (.651, -.007, .889)], little=[(.594, .016, .966), (.61, .016, .93), (.628, .016, .9)])
for s in (L, R):
    for n, (a, b, c) in FING.items(): BONES.append(mirror(n + '1', a, b, 'hand', s)); BONES.append(mirror(n + '2', b, c, n + '1', s))
SUIT, KIT, HELM, VISOR = 0, 1, 2, 3
PART = {'GLOVES': ('gloves', KIT), 'JACKET': ('jacket', SUIT), 'LIFEVEST': ('vest', KIT), 'NECKWRAP': ('wrap', KIT), 'PANTS': ('pants', SUIT), 'C-STRAPS': ('cstraps', KIT), 'FACEMASK': ('mask', KIT), 'HELMET': ('helmet', HELM), 'PIPE': ('pipe', KIT), 'H-STRAPS': ('hstraps', KIT), 'OPACITY': ('visor', VISOR), 'H-VISOR': ('frame', HELM)}
# where each part's square of picture goes: x, y, size, in 1024ths of a sheet three wide and two high
TILE = dict(gloves=(0, 0, 1), jacket=(1, 0, 1), pants=(2, 0, 1), vest=(0, 1, 1), wrap=(1, 1, .5), cstraps=(1.5, 1, .5), helmet=(1, 1.5, .5), frame=(1.5, 1.5, .5), mask=(2, 1, .5), hstraps=(2.5, 1, .5), pipe=(2, 1.5, .5), visor=(2.5, 1.5, .5))
if MODE == 'rig':
    start(); bpy.ops.import_scene.gltf(filepath=SRC); obs = [o for o in bpy.data.objects if o.type == 'MESH']; bpy.context.view_layer.update(); lo = 1e9; hi = -1e9
    for o in obs:
        w = o.matrix_world.copy(); o.parent = None; o.data.transform(w); o.matrix_world = Matrix(); z = [v.co.z for v in o.data.vertices]; lo = min(lo, min(z)); hi = max(hi, max(z))
    k = 1.86 / (hi - lo); mats = [bpy.data.materials.new(n) for n in ('suit', 'kit', 'helmet', 'visor')]
    for o in obs:
        o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -lo))); key = next(q for q in PART if q in o.name and not (q == 'H-VISOR' and 'OPACITY' in o.name)); name, slot = PART[key]; o.name = name; me = o.data
        for l in list(me.uv_layers)[1:]: me.uv_layers.remove(l)
        me.uv_layers[0].name = 'uv'; n = len(me.loops); u = np.zeros(n * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2); u -= np.floor(u.min(0) + 1e-3); assert u.min() > -.02 and (u.max() < 1.02 or name in ('jacket', 'vest')), (name, u.min(0), u.max(0))
        u -= np.floor(np.clip(u, 0, None) - 1e-4).clip(0); x, y, s = TILE[name]; u = np.clip(u, .001, .999); u = np.stack([(x + u[:, 0] * s) / 3, 1 - (y + (1 - u[:, 1]) * s) / 2], 1); me.uv_layers[0].data.foreach_set('uv', u.astype(np.float32).ravel())
        me.materials.clear(); [me.materials.append(m) for m in mats]; me.polygons.foreach_set('material_index', [slot] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        g = o.vertex_groups.new(name='is_' + name); g.add(range(len(me.vertices)), 1, 'REPLACE')
    only(*obs); bpy.ops.object.join(); body = bpy.context.object; body.name = 'body'
    proxy = body.copy(); proxy.data = body.data.copy(); proxy.name = 'proxy'; bpy.context.collection.objects.link(proxy); proxy.vertex_groups.clear()
    m = proxy.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .011; only(proxy); bpy.ops.object.modifier_apply(modifier='r'); print('proxy', len(proxy.data.polygons))
    # the voxel shell has shells inside it: keep the outer one, or the heat has nowhere to go
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT'); bits = [o for o in bpy.context.selected_objects]; bits.sort(key=lambda o: -len(o.data.polygons)); print('shells', [len(o.data.polygons) for o in bits[:8]], len(bits)); proxy = bits[0]
    for o in bits[1:]: bpy.data.objects.remove(o)
    m = proxy.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 60000 / len(proxy.data.polygons)); only(proxy); bpy.ops.object.modifier_apply(modifier='d')
    arm = bpy.data.objects.new('rig', bpy.data.armatures.new('rig')); bpy.context.collection.objects.link(arm); only(arm); bpy.ops.object.mode_set(mode='EDIT')
    for n, h, t, p in BONES:
        b = arm.data.edit_bones.new(n); b.head, b.tail = h, t; b.parent = arm.data.edit_bones[p] if p else None
    bpy.ops.object.mode_set(mode='OBJECT'); only(proxy, arm); print(bpy.ops.object.parent_set(type='ARMATURE_AUTO')); w = np.array([sum(g.weight for g in v.groups) for v in proxy.data.vertices]); print('unweighted', (w < .01).sum(), 'of', len(w))
    m = body.modifiers.new('t', 'DATA_TRANSFER'); m.object = proxy; m.use_vert_data = True; m.data_types_verts = {'VGROUP_WEIGHTS'}; m.vert_mapping = 'POLYINTERP_NEAREST'; m.layers_vgroup_select_src = 'ALL'; m.layers_vgroup_select_dst = 'NAME'
    only(body); bpy.ops.object.datalayout_transfer(modifier='t'); bpy.ops.object.modifier_apply(modifier='t'); body.parent = arm; body.modifiers.new('a', 'ARMATURE').object = arm; proxy.hide_render = True
    # what is stiff turns with one bone: the helmet, the mask and all that hangs on them with the head, the life vest with the chest
    G = {g.name: g for g in body.vertex_groups}; idx = {g.name: g.index for g in body.vertex_groups}; bones = {n for n, *_ in BONES}
    stiff = {'helmet': 'head', 'frame': 'head', 'visor': 'head', 'mask': 'head', 'hstraps': 'head'}
    for v in body.data.vertices:
        part = next(body.vertex_groups[g.group].name[3:] for g in v.groups if body.vertex_groups[g.group].name.startswith('is_')); to = stiff.get(part)
        if to and v.co.z > 1.5:
            for g in list(v.groups):
                if body.vertex_groups[g.group].name in bones: g.weight = 0
            G[to].add([v.index], 1, 'REPLACE')
        elif part == 'vest':
            for g in list(v.groups):
                n = body.vertex_groups[g.group].name
                if n.split('.')[0] in ('arm', 'fore', 'neck', 'head', 'thigh', 'hand'): g.weight = 0
            if sum(g.weight for g in v.groups if body.vertex_groups[g.group].name in bones) < .05: G['chest'].add([v.index], 1, 'REPLACE')
    # the shell is too coarse for fingers: each point of a glove goes with the nearest finger joints
    pos = {n: (np.array(h), np.array(t)) for n, h, t, p in BONES}
    for v in body.data.vertices:
        c = np.array(v.co)
        if abs(c[0]) < .5 or c[2] < .8 or not any(body.vertex_groups[g.group].name == 'is_gloves' for g in v.groups): continue
        S = '.L' if c[0] > 0 else '.R'; near = []
        for n in ['hand'] + [f + k for f in FING for k in '12']:
            a, b = pos[n + S]; e = b - a; t = np.clip((c - a) @ e / (e @ e), 0, 1); near.append((np.linalg.norm(c - a - e * t) - (.012 if n == 'hand' else 0), n + S))
        near.sort(); d0 = near[0][0]; w = [(math.exp(-(d - d0) / .004), n) for d, n in near[:4]]; tot = sum(q for q, _ in w); up = np.clip(((c - pos['hand' + S][0]) @ (pos['hand' + S][1] - pos['hand' + S][0])) / .0119 / 1.2 + .5, 0, 1)   # and the cuff with the forearm
        for g in list(v.groups):
            if body.vertex_groups[g.group].name in bones: g.weight = 0
        for q, n in w: G[n].add([v.index], q / tot * up, 'REPLACE')
        if up < 1: G['fore' + S].add([v.index], 1 - up, 'REPLACE')
    bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/rig.blend')
V = lambda *a: Vector(a)
def turn(a, b): return a.normalized().rotation_difference(b.normalized())
def basis(f, p):                                                                           # a frame from where the fingers point and where the palm looks
    f = f.normalized(); p = (p - f * p.dot(f)).normalized(); return Matrix((f, p, f.cross(p))).transposed().to_quaternion()
def sit(arm, lean=17, grip=(-.0, -.27, .23), lever=(.31, -.2, .17), knee=.12, down=52, curl=(50, 70), look=0):
    """Seats the figure: hip joint at the origin, back leaning `lean` degrees, right hand round `grip`, left on `lever`."""
    rest = {b.name: (b.head_local.copy(), b.tail_local.copy(), b.matrix_local.to_quaternion()) for b in arm.data.bones}; par = {b.name: b.parent.name if b.parent else None for b in arm.data.bones}; Q, H = {}, {}
    rx = lambda d: Quaternion((1, 0, 0), -math.radians(d)); O = V(0, .05, .93); t = lean
    def put(n, q):
        p = par[n]; Q[n] = q; H[n] = H[p] + Q[p] @ (rest[n][0] - rest[p][0]) if p else q @ (rest[n][0] - O)
        pb = arm.pose.bones[n]; pb.matrix = Matrix.Translation(H[n]) @ (q @ rest[n][2]).to_matrix().to_4x4(); bpy.context.view_layer.update()
    put('hips', rx(t)); put('waist', rx(t - 3)); put('chest', rx(t - 6)); put('neck', rx(t - 16)); put('head', rx(look - 2) @ Quaternion((0, 0, 1), 0))
    for S, s in (('.L', 1), ('.R', -1)):
        d = lambda n: rest[n + S][1] - rest[n + S][0]
        put('thigh' + S, turn(d('thigh'), V(s * .13, -1, knee))); a = math.radians(down); put('shin' + S, turn(d('shin'), V(s * .02, -math.cos(a), -math.sin(a)))); put('foot' + S, Quaternion((1, 0, 0), math.radians(-(90 - down) + 8))); put('toe' + S, Q['foot' + S])
        hf, hp = rest['middle1' + S][0] - rest['hand' + S][0], V(-.8 * s, 0, -.6)
        if s < 0: f, p, goal = V(.38, -.9, .12), V(.9, .38, -.05), V(*grip)
        else: f, p, goal = V(-.2, -.93, -.22), V(-.28, .2, -1), V(*lever)
        q = basis(f, p) @ basis(hf, hp).inverted(); held = rest['hand' + S][0] + hf * .92 + hp.normalized() * .035   # the middle of what the fingers close on
        wrist = goal - q @ (held - rest['hand' + S][0]); sh = H['chest'] + Q['chest'] @ (rest['arm' + S][0] - rest['chest'][0]); l1, l2 = d('arm').length, d('fore').length; D = wrist - sh; r = D.length
        if r > (l1 + l2) * .995: print('short by', S, round(r - (l1 + l2), 3)); D *= (l1 + l2) * .995 / r; r = D.length
        x = (l1 * l1 - l2 * l2 + r * r) / (2 * r); h = math.sqrt(max(0, l1 * l1 - x * x)); u = D / r; pole = V(s * .5, .3, -.75); pole = (pole - u * pole.dot(u)).normalized(); el = sh + u * x + pole * h
        put('arm' + S, turn(d('arm'), el - sh)); qf = turn(Q['arm' + S] @ d('fore'), sh + D - el) @ Q['arm' + S]; axis = (sh + D - el).normalized()
        tw = q @ qf.inverted(); a = 2 * math.atan2(V(tw.x, tw.y, tw.z).dot(axis), tw.w); a = (a + math.pi) % (2 * math.pi) - math.pi; put('fore' + S, Quaternion(axis, a * .55) @ qf); put('hand' + S, q)
        side = (q @ basis(hf, hp)) @ V(0, 0, 1); side = side if (q @ (rest['index1' + S][0] - rest['little1' + S][0])).dot(side) > 0 else -side; pal = (q @ basis(hf, hp)) @ V(0, 1, 0); fin = (q @ basis(hf, hp)) @ V(1, 0, 0); ax = fin.cross(pal).normalized()
        for n in ('index', 'middle', 'ring', 'little'):
            c1, c2 = curl if s < 0 else (32, 45); c1 += {'index': -8, 'middle': 0, 'ring': 3, 'little': 6}[n]; q1 = Quaternion(ax, math.radians(c1)) @ q; put(n + '1' + S, q1); put(n + '2' + S, Quaternion(ax, math.radians(c2)) @ q1)
        q1 = Quaternion(ax, math.radians(22)) @ Quaternion(fin, math.radians((-1 if s < 0 else 1) * 18)) @ q; put('thumb1' + S, q1); put('thumb2' + S, Quaternion(ax, math.radians(18)) @ q1)
    return Q, H
def light(): 
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .66, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.data.energy = 3.2; s.data.angle = .02; s.rotation_euler = (math.radians(48), 0, math.radians(35)); bpy.context.collection.objects.link(s)
def shot(path, at, to, fov=40, size=(700, 700), n=24):
    sc = bpy.context.scene; c = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if c.name not in sc.collection.objects: sc.collection.objects.link(c)
    c.location = at; c.rotation_euler = (V(*to) - V(*at)).to_track_quat('-Z', 'Y').to_euler(); c.data.angle = math.radians(fov); c.data.clip_start = .02; sc.camera = c; sc.render.engine = 'CYCLES'; sc.cycles.samples = n; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = size; sc.render.image_settings.file_format = 'JPEG'; sc.view_settings.view_transform = 'Standard'; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
def dressed(tex=True):
    """Materials for a picture of it here: the sheet, with the suit and the helmet in their colours."""
    for m, c in zip(('suit', 'kit', 'helmet', 'visor'), ((.36, .4, .24), (1, 1, 1), (1.0, 1.0, .98), (.012, .012, .014))):
        b = bpy.data.materials[m]; b.use_nodes = True; nt = b.node_tree; p = nt.nodes['Principled BSDF']; p.inputs[0].default_value = (*c, 1)
        if m == 'visor': p.inputs['Roughness'].default_value = .06; continue
        im = lambda n, cs: (lambda t: (setattr(t, 'image', bpy.data.images.load(f'{OUT}/{n}.webp', check_existing=True)), setattr(t.image.colorspace_settings, 'name', cs), t)[-1])(nt.nodes.new('ShaderNodeTexImage'))
        c1 = im('crew_c', 'sRGB'); x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; nt.links.new(c1.outputs[0], x.inputs[6]); x.inputs[7].default_value = (*c, 1); nt.links.new(x.outputs[2], p.inputs[0])
        n = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(im('crew_n', 'Non-Color').outputs[0], n.inputs[1]); nt.links.new(n.outputs[0], p.inputs['Normal']); q = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(im('crew_r', 'Non-Color').outputs[0], q.inputs[0]); nt.links.new(q.outputs[1], p.inputs['Roughness']); nt.links.new(q.outputs[2], p.inputs['Metallic'])
if MODE == 'pose':
    bpy.ops.wm.open_mainfile(filepath=f'{OUT}/rig.blend'); arm = bpy.data.objects['rig']; sit(arm); light(); dressed()
    for g, z in (((-.0, -.27, .23), .3), ((.31, -.2, .17), .05)): bpy.ops.mesh.primitive_cylinder_add(radius=.018, depth=z, location=(g[0], g[1], g[2] - z / 2 + .05))
    big = dict(size=(900, 900), n=32); shot(f'{OUT}/p1.jpg', (-1.5, -1.6, .7), (0, -.1, .2), **big); shot(f'{OUT}/p2.jpg', (.55, -.95, .95), (0, .05, .6), 45, **big); shot(f'{OUT}/p3.jpg', (.0, -.1, .84), (0, -.5, .05), 72, **big)
def seat(lean=0, k=(6.9, 7.6, 8.0), at=(0, .045, -.17)):                                     # the ejection seat, facing the way the figure does
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(SRC), 'fighter_jet_ejection_seat.glb')); new = [o for o in bpy.data.objects if o not in old]; bpy.context.view_layer.update(); ms = [o for o in new if o.type == 'MESH']
    M = Matrix.Translation(at) @ Matrix.Rotation(-math.radians(lean), 4, 'X') @ Matrix.Diagonal((*k, 1)) @ Matrix.Rotation(math.radians(90), 4, 'Z')
    for o in ms: w = o.matrix_world.copy(); o.parent = None; o.data.transform(M @ w); o.matrix_world = Matrix()
    for o in new:
        if o.type != 'MESH': bpy.data.objects.remove(o)
    only(*ms); bpy.ops.object.join(); s = bpy.context.object; s.name = 'seat'; s.data.transform(Matrix()); c = np.array([v.co for v in s.data.vertices]); print('seat', c.min(0).round(3), c.max(0).round(3)); return s
if MODE == 'fit':
    bpy.ops.wm.open_mainfile(filepath=f'{OUT}/rig.blend'); arm = bpy.data.objects['rig']; sit(arm); light(); dressed(); seat()
    big = dict(size=(900, 900), n=16); shot(f'{OUT}/p1.jpg', (-3, -.1, .25), (0, -.1, .25), 32, **big); shot(f'{OUT}/p2.jpg', (1.2, -1.8, .9), (0, -.05, .3), 40, **big); shot(f'{OUT}/p3.jpg', (-1.3, 1.6, .9), (0, .1, .3), 45, **big)
HEAD = ('helmet', 'frame', 'visor', 'mask', 'hstraps')
def light_weight(o, tris): 
    n = sum(len(p.vertices) - 2 for p in o.data.polygons); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / n); m.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d'); print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
def cut(o, keep):                                                                          # leaves only the points for which keep(part, z in the standing pose) holds
    import bmesh; g = {x.index: x.name[3:] for x in o.vertex_groups if x.name.startswith('is_')}; b = bmesh.new(); b.from_mesh(o.data); d = b.verts.layers.deform.active; bad = [v for v in b.verts if not keep(next((g[i] for i in v[d].keys() if i in g), ''), v.co.z)]; bmesh.ops.delete(b, geom=bad, context='VERTS'); b.to_mesh(o.data); b.free()
def twin(o, name): t = o.copy(); t.data = o.data.copy(); t.name = name; bpy.context.collection.objects.link(t); return t
def strip(o):
    for g in [g for g in o.vertex_groups if g.name.startswith('is_')]: o.vertex_groups.remove(g)
if MODE == 'pack':
    bpy.ops.wm.open_mainfile(filepath=f'{OUT}/rig.blend'); arm = bpy.data.objects['rig']; body = bpy.data.objects['body']; [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.startswith('proxy')]; Q, H = sit(arm); half = Matrix.Rotation(math.pi, 4, 'Z')
    eye = H['head'] + Q['head'] @ (V(0, -.1, 1.725) - V(0, .02, 1.64)); print('eye', [round(x, 3) for x in (-eye.x, eye.z, eye.y)])
    lo = twin(body, 'pilot_lo'); head = twin(body, 'head'); cut(head, lambda p, z: p in HEAD); cut(body, lambda p, z: p not in HEAD); light_weight(body, 23000); light_weight(head, 7000); strip(body); strip(head)
    cut(lo, lambda p, z: p not in ('hstraps', 'frame') and not (p in ('cstraps', 'pipe') and z < 1.1)); light_weight(lo, 3400); only(lo); bpy.ops.object.modifier_apply(modifier='a'); lo.parent = None; lo.vertex_groups.clear()
    st = seat(); sl = twin(st, 'seat_lo'); light_weight(sl, 900); arm.matrix_world = half
    for o in (lo, st, sl): o.data.transform(half)
    only(body, head, lo, st, sl, arm); bpy.ops.export_scene.gltf(filepath=f'{OUT}/crew_raw.glb', export_format='GLB', use_selection=True, export_image_format='NONE', export_materials='EXPORT', export_animations=False, export_skins=True, export_rest_position_armature=False, export_tangents=False)
