# Shared by every shot: scene, sky, land from real heights, sea, rendering to EXR (colour, depth as distance, position).
import bpy, math, os, sys, time, numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion
GAME = os.path.abspath(__file__).rsplit('/tools/', 1)[0]
HERE = os.environ.get('FILM', os.path.expanduser('~/film'))
def new(w=1280, h=536, fps=24, spp=32):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage, s.render.fps = w, h, 100, fps
    c.device = 'CPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.adaptive_min_samples = 8; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'; c.max_bounces = 5; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.transmission_bounces = 4; c.transparent_max_bounces = 8
    c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 4; c.sample_clamp_direct = 0; c.use_light_tree = True; s.render.use_persistent_data = True; s.render.threads_mode = 'AUTO'; c.blur_glossy = .5
    s.view_settings.view_transform = 'Raw'; v = s.view_layers[0]; v.use_pass_position = False
    s.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'; s.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; s.render.image_settings.color_depth = '16'; s.render.image_settings.exr_codec = 'DWAA'
    return s
SUNU = dict(klop16=.607, kloppenheim_06_puresky=.607, klop8=.607, belfast_sunset_puresky=.605, stierberg_sunrise=.6, small_hangar_01=.492)
def sky(name, turn=0, strength=1, sun=None):   # turn: compass bearing (degrees) the picture's sun is turned to
    w = bpy.data.worlds.new('sky'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']; e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f'{HERE}/hdr/{name}.hdr'); e.interpolation = 'Cubic'
    m = t.nodes.new('ShaderNodeMapping'); c = t.nodes.new('ShaderNodeTexCoord'); m.inputs['Rotation'].default_value[2] = math.radians(270 - 360 * SUNU[name] + turn); t.links.new(c.outputs['Generated'], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength
    w.cycles.sampling_method = 'MANUAL'; w.cycles.sample_map_resolution = 2048
    if sun: # (bearing, height, strength, colour, size) : a lamp of its own, for a harder light than the picture gives
        l = bpy.data.lights.new('sun', 'SUN'); o = bpy.data.objects.new('sun', l); bpy.context.collection.objects.link(o); l.energy = sun[2]; l.color = sun[3]; l.angle = math.radians(sun[4]); o.rotation_euler = Euler((math.radians(90 - sun[1]), 0, math.radians(180 - sun[0])), 'XYZ')
    return w
def cam(lens=50, focus=None, fstop=4):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); bpy.context.collection.objects.link(o); bpy.context.scene.camera = o; c.lens = lens; c.sensor_width = 36; c.clip_start = .05; c.clip_end = 2e5
    if focus: c.dof.use_dof = True; c.dof.focus_distance = focus; c.dof.aperture_fstop = fstop; c.dof.aperture_blades = 9; c.dof.aperture_ratio = 1.6
    return o
def look(o, at, frm=None, roll=0):
    if frm is not None: o.location = frm
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(at) - o.location).to_track_quat('-Z', 'Y') @ Quaternion((0, 0, 1), math.radians(roll))
def key(o, f, *paths):
    for p in paths: o.keyframe_insert(p, frame=f)
def path(o, fn, n):   # a key for every frame, so motion blur and movement are exact; one before and one after
    q = None
    for f in range(0, n + 2):
        fn(o, (f - 1) / 24, f)
        if q is not None and o.rotation_mode == 'QUATERNION' and q.dot(o.rotation_quaternion) < 0: o.rotation_quaternion.negate()
        q = o.rotation_quaternion.copy(); key(o, f, 'location', 'rotation_quaternion' if o.rotation_mode == 'QUATERNION' else 'rotation_euler')
class N:   # a short way to write node trees
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.b = s.t.nodes['Principled BSDF']; s.co = None; s.im = {}
    def n(s, kind, **k):
        x = s.t.nodes.new('ShaderNode' + kind)
        for a, v in k.items(): setattr(x, a, v)
        return x
    def set(s, x, k, v):
        if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, x.inputs[k])
        else: x.inputs[k].default_value = v
    def math(s, op, a, b=0, c=0, clamp=False):
        x = s.n('Math', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)): s.set(x, i, v)
        return x.outputs[0]
    def ramp(s, v, lo, hi): x = s.n('MapRange', interpolation_type='SMOOTHSTEP'); s.set(x, 0, v); s.set(x, 1, lo); s.set(x, 2, hi); return x.outputs[0]
    def mix(s, f, a, b, kind='MIX'):
        x = s.n('Mix', data_type='RGBA', blend_type=kind); s.set(x, 0, f); s.set(x, 6, a if isinstance(a, bpy.types.NodeSocket) else (*a, 1)[:4]); s.set(x, 7, b if isinstance(b, bpy.types.NodeSocket) else (*b, 1)[:4]); return x.outputs[2]
    def where(s, size, kind='Object', at=(0, 0, 0)):
        c = s.n('TexCoord'); m = s.n('Mapping'); s.t.links.new(c.outputs[kind], m.inputs[0]); m.inputs['Scale'].default_value = (1 / size,) * 3 if not isinstance(size, tuple) else tuple(1 / q for q in size); m.inputs['Location'].default_value = at; return m.outputs[0]
    def pic(s, file, size, box=True, data=False, kind='Object', at=(0, 0, 0)):
        x = s.n('TexImage', projection='BOX' if box else 'FLAT'); x.projection_blend = .3; x.image = bpy.data.images.load(file if file[0] == '/' else f'{HERE}/tex/{file}.jpg', check_existing=True)
        if data: x.image.colorspace_settings.name = 'Non-Color'
        s.t.links.new(s.where(size, kind, at), x.inputs[0]); return x.outputs[0]
    def noise(s, size, detail=5, rough=.55, at=(0, 0, 0), kind='Object', lac=2): x = s.n('TexNoise'); s.t.links.new(s.where(size, kind, at), x.inputs['Vector']); x.inputs['Scale'].default_value = 1; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough; x.inputs['Lacunarity'].default_value = lac; return x.outputs[0]
    def bump(s, h, dist, strength=1, n=None):
        x = s.n('Bump'); s.set(x, 'Height', h); x.inputs['Distance'].default_value = dist; x.inputs['Strength'].default_value = strength
        if n is not None: s.t.links.new(n, x.inputs['Normal'])
        return x.outputs[0]
    def out(s, **k):
        for a, v in k.items(): s.set(s.b, a.replace('_', ' '), v if isinstance(v, (bpy.types.NodeSocket, int, float)) else (*v, 1)[:4])
        return s.m
def grid(name, X, Y, Z, mat):   # a mesh from arrays of points
    h, w = Z.shape; me = bpy.data.meshes.new(name); co = np.stack([X, Y, Z], -1).reshape(-1, 3).astype('f4'); i = np.arange(w * h).reshape(h, w); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel()); me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.ravel().astype('i4')); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype='i4')); me.polygons.foreach_set('use_smooth', np.ones(len(q), bool)); me.update(calc_edges=True)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat); return o
def render(tag, frames, still=False):
    s = bpy.context.scene; os.makedirs(f'{HERE}/out/{tag}', exist_ok=True)
    for f in frames:
        p = f'{HERE}/out/{tag}/{f:04d}.exr'
        if not still and os.path.exists(p): continue
        t = time.time(); s.frame_set(f); s.render.filepath = p[:-4] + '.tmp.exr'; bpy.ops.render.render(write_still=True); os.replace(p[:-4] + '.tmp.exr', p); print(tag, f, round(time.time() - t, 1), 's', flush=True)
import json
_r = render
def render(tag, frames, still=False):   # with each frame, where the camera was: the haze is laid on afterwards
    s = bpy.context.scene; os.makedirs(f'{HERE}/out/{tag}', exist_ok=True); C = {}
    for f in ([*frames] if still else range(s.frame_start, s.frame_end + 1)): s.frame_set(f); c = s.camera; m = c.matrix_world; C[f] = dict(eye=[*m.translation], right=[*m.col[0].xyz], up=[*m.col[1].xyz], fwd=[*(-m.col[2].xyz)], lens=c.data.lens)
    json.dump(C, open(f'{HERE}/out/{tag}/cam.json', 'w')); _r(tag, frames, still)
