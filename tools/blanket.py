"""The blanket round Pike's shoulders in the pub: cloth let fall over his own body (Blender's bpy).
python3 blanket.py <pike.json> <out.glb>      pike.json: [{pos, idx}] of his posed shape in the blanket's frame (metres, y up, z ahead, the middle of the neck at 0)
It is held at the nape and, by both edges, at the breastbone; the rest falls. Then `node blanket.mjs <props.glb> <out.glb> <new props.glb>` puts it in the place of the old one."""
import bpy, bmesh, json, math, sys
import numpy as np
SRC, OUT = sys.argv[1:3]
W, H, NU, NV = 1.90, 1.0, 95, 50            # how wide and how long, and how many squares each way
HOLD = .57                                  # metres along the top edge from the nape to each fist
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.fps = 25; S.frame_end = 170
up = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)            # y up, z ahead -> Blender
def mesh(name, V, F):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); m.update(); o = bpy.data.objects.new(name, m); S.collection.objects.link(o); return o
for i, part in enumerate(json.load(open(SRC))[:2]):                 # body and head, without the hair
    V = up(np.array(part['pos']).reshape(-1, 3)); F = np.array(part['idx']).reshape(-1, 3); mesh(f'him{i}', V, F)
# what the cloth falls on: one closed skin of even squares round both, 6 mm fatter (the figure's own long thin triangles let cloth through)
body = mesh('fat', *(lambda A, B: (np.concatenate([A[0], B[0]]), np.concatenate([A[1], B[1] + len(A[0])])))(*[(np.array([v.co[:] for v in o.data.vertices]), np.array([f.vertices[:] for f in o.data.polygons])) for o in (bpy.data.objects['him0'], bpy.data.objects['him1'])]))
m = body.modifiers.new('one', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .018; m = body.modifiers.new('even', 'SMOOTH'); m.iterations = 4; m = body.modifiers.new('fat', 'DISPLACE'); m.strength = .008; m.mid_level = 0
e = body.evaluated_get(bpy.context.evaluated_depsgraph_get()); fat = bpy.data.meshes.new_from_object(e); body.modifiers.clear(); body.data = fat
bm = bmesh.new(); bm.from_mesh(fat); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1.05], context='VERTS'); bm.to_mesh(fat); bm.free(); print('falls on', len(fat.polygons), flush=True); body.hide_render = True
body.modifiers.new('hit', 'COLLISION'); body.collision.thickness_outer = .008; body.collision.cloth_friction = 15; body.collision.damping = .6
# it starts as a cape: gathered round the neck, over the shoulders, then straight down; `flat` is what it is when nothing pulls at it
U = np.linspace(-W / 2, W / 2, NU + 1); T = np.linspace(0, H, NV + 1); V = []; n = NU + 1
def round_(rx, ry, far):                                             # a walk along an ellipse from the back, by length: how far round each thread stands
    a = np.linspace(0, math.pi * 1.1, 4000); per = np.concatenate([[0], np.cumsum(np.hypot(np.diff(rx * np.sin(a)), np.diff(ry * np.cos(a))))]); return lambda u: np.interp(abs(u) * far, per, a)
for t in T:
    k = min(1, t / .24); k = k * k * (3 - 2 * k); rx, ry = .15 + .19 * k, .135 + .085 * k; half = math.pi * math.sqrt((rx * rx + ry * ry) / 2); w = round_(rx, ry, half / (W / 2) * 1.04)
    for u in U: q = w(u); side = 1 if u > 0 else -1; g = 1 + .05 * (u > 0) * max(0, q - 2.6); V.append((side * rx * g * math.sin(q), .01 + ry * g * math.cos(q), .075 - .13 * k - max(0, t - .24)))
V = np.array(V); F = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(NV) for i in range(NU)]; o = mesh('blanket', V, F)
pin = o.vertex_groups.new(name='pin'); ends = {}
at = lambda u: int(round((u + W / 2) / W * NU))
for d in range(-3, 4): ends[at(0) + d] = (d * .019, .098 - abs(d) ** 2 * .0016, .035)                                         # the nape
for s, off in ((-1, .012), (1, -.012)):
    for d in range(-3, 4): ends[at(s * HOLD) + d] = (off + s * .004 * d, -.158 - .012 * (s > 0) - .006 * (d % 2), -.125 - .012 * abs(d))       # the two fists' worth of cloth at the breastbone
pin.add(list(ends), 1, 'REPLACE'); o.shape_key_add(name='Basis'); R = o.shape_key_add(name='flat'); R.value = 0; [setattr(R.data[j * n + i], 'co', (U[i], 0, -T[j])) for j in range(NV + 1) for i in range(n)]; K = o.shape_key_add(name='held'); [setattr(K.data[i], 'co', p) for i, p in ends.items()]
K.value = 0; K.keyframe_insert('value', frame=1); K.value = 1; K.keyframe_insert('value', frame=45)
c = o.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.rest_shape_key = R; s.quality = 9; s.mass = .35; s.air_damping = 2; s.tension_stiffness = s.compression_stiffness = 25; s.shear_stiffness = 12; s.bending_stiffness = 1.2; s.bending_damping = 2; s.tension_damping = s.compression_damping = 10; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1
q = c.collision_settings; q.use_collision = True; q.distance_min = .006; q.collision_quality = 4; q.use_self_collision = True; q.self_distance_min = .006; q.self_friction = 8; c.point_cache.frame_end = S.frame_end
for f in range(1, S.frame_end + 1):
    S.frame_set(f)
    if f % 10 == 0: print(f, flush=True)
g = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); P = np.array([v.co[:] for v in g.vertices]); print('falls from', P[:, 2].max().round(3), 'to', P[:, 2].min().round(3), 'x', P[:, 0].min().round(3), P[:, 0].max().round(3), 'y', P[:, 1].min().round(3), P[:, 1].max().round(3))
np.save(OUT + '.npy', P)
# finer, a thick edge, and the cloth's own measures as picture places
b = mesh('p_blanket', P, F); uv = b.data.uv_layers.new(name='uv')
for l in b.data.loops: i = l.vertex_index; uv.data[l.index].uv = (U[i % n] / .32, T[i // n] / .32)          # one picture every 32 cm
for f in b.data.polygons: f.use_smooth = True
m = b.modifiers.new('thick', 'SOLIDIFY'); m.thickness = .007; m.offset = 1; m.use_even_offset = False
mt = bpy.data.materials.new('blanket'); mt.use_nodes = True; B = mt.node_tree.nodes['Principled BSDF']; B.inputs['Roughness'].default_value = .96; b.data.materials.append(mt)
bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); bpy.context.view_layer.objects.active = b
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, use_selection=True, export_apply=True)
# a look at it from four sides
import os
if os.environ.get('LOOK'):
    for k in ('him0', 'him1'): bpy.data.objects[k].data.materials.append(bpy.data.materials.new('skin')); [setattr(f, 'use_smooth', True) for f in bpy.data.objects[k].data.polygons]
    o.hide_render = True; mt.diffuse_color = (.5, .12, .1, 1); S.render.engine = 'CYCLES'; S.cycles.samples = 12; S.cycles.device = 'CPU'; B.inputs['Base Color'].default_value = (.35, .08, .06, 1); S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.35, .37, .4, 1)
    L = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); L.data.energy = 3; L.rotation_euler = (.8, .3, .9); S.collection.objects.link(L); C = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(C); S.camera = C; C.data.lens = 50; S.render.resolution_x = S.render.resolution_y = 520
    from mathutils import Vector
    for i, w in enumerate((-90, -40, 20, 90)): r = math.radians(w); C.location = (2.5 * math.cos(r), 2.5 * math.sin(r), .15); C.rotation_euler = (Vector((0, 0, -.28)) - C.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = f"{os.environ['LOOK']}_{i}.png"; bpy.ops.render.render(write_still=True)
