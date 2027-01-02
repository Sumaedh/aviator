# The books of boom.py lit in Blender (Cycles, light bouncing about inside the smoke), each frame from six sides, once by its own fire alone.
#   python3 boomlight.py <name> <folder of boom.py> <folder for pictures> [first] [step]    writes <name>_<frame>.npy: height x width x 8, numbers 0 to about 1
# The eight: light from the right, from above, from behind; from the left, from below, from the front (where the camera is); how much it covers; its fire.
import bpy, sys, os, json, glob, gzip, struct, time
import numpy as np, manta
name, src, out = sys.argv[1:4]; first, step = (int(a) for a in (sys.argv[4:6] + ['0', '1'])[:2]) if len(sys.argv) > 5 else (0, 1); os.makedirs(out, exist_ok=True)
LOOK = {   # px: picture; thick: soot to cover per metre; white: how much light a grain sends on; glow, cold: how strongly it burns, and below which heat not at all
    'burst': dict(px=(256, 256), thick=2.4, white=0.86, glow=1.0, cold=0.45), 'blast': dict(px=(256, 256), thick=2.4, white=0.86, glow=1.0, cold=0.45), 'billow': dict(px=(192, 192), thick=2.0, white=0.88, glow=0, cold=1),
    'flame': dict(px=(144, 192), thick=0.9, white=0.8, glow=1.4, cold=0.5), 'splash': dict(px=(160, 240), thick=3.0, white=0.97, glow=0, cold=1) }[name]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; W, H = LOOK['px']; S.render.engine = 'CYCLES'; C = S.cycles; C.device = 'CPU'; C.samples = 26; C.use_adaptive_sampling = False; C.use_denoising = True; C.max_bounces = C.volume_bounces = 6; C.transparent_max_bounces = 4; C.pixel_filter_type = 'BOX'; C.volume_biased = True; C.volume_step_rate = 2.5; C.volume_max_steps = 256   # marching: twice as fast as the unbiased way and not to be told from it here
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = W, H, 100; S.render.film_transparent = True; S.view_settings.view_transform = 'Raw'; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'; S.render.threads_mode = 'FIXED'; S.render.threads = int(os.environ.get('THREADS', 4))
S.world = bpy.data.worlds.new('dark'); tmp = f'{out}/_{name}_{first}'
HEAD = None
def grid(a, path):   # a number per cell into a VDB file, by way of mantaflow, which reads a plain format and writes that one
    global HEAD
    nz, ny, nx = a.shape; s = manta.FluidSolver(name='s', gridSize=manta.vec3(nx, ny, nz), dim=3); g = s.create(getattr(manta, 'Grid<Real>'), name='density'); g.setConst(0)
    if HEAD is None: g.save(tmp + '.uni'); HEAD = gzip.open(tmp + '.uni').read()[:-nx * ny * nz * 4]
    with gzip.open(tmp + '.uni', 'wb', 1) as f: f.write(HEAD); f.write(a.astype('<f4').tobytes())
    g.load(tmp + '.uni'); g.save(path); KEEP.append((s, g))
KEEP = []
def cloud(tag, fire):
    v = bpy.data.volumes.new(tag); o = bpy.data.objects.new(tag, v); S.collection.objects.link(o); m = bpy.data.materials.new(tag); n = m.node_tree; n.nodes.clear(); L = n.links.new
    a = n.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'density'; end = n.nodes.new('ShaderNodeOutputMaterial')
    if fire: e = n.nodes.new('ShaderNodeEmission'); L(a.outputs['Fac'], e.inputs['Strength'])
    else: e = n.nodes.new('ShaderNodeVolumePrincipled'); e.inputs['Density Attribute'].default_value = 'density'; e.inputs['Density'].default_value = 1; e.inputs['Color'].default_value = (LOOK['white'],) * 3 + (1,); e.inputs['Anisotropy'].default_value = 0.25
    L(e.outputs[0], end.inputs['Volume']); v.materials.append(m); v.render.space = 'WORLD'; return o, e
smoke, _ = cloud('smoke', False); fire, _ = cloud('fire', True)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.type = 'ORTHO'; cam.rotation_euler = (np.pi / 2, 0, 0)
suns = []
for i, (d, c) in enumerate([((0, -np.pi / 2, 0), 0), ((0, 0, 0), 1), ((-np.pi / 2, 0, 0), 2), ((0, np.pi / 2, 0), 0), ((np.pi, 0, 0), 1), ((np.pi / 2, 0, 0), 2)]):   # a sun shines down its own -z: right, above, behind, left, below, front
    l = bpy.data.lights.new(f'sun{i}', 'SUN'); l.energy = np.pi; l.angle = 0.35; l.color = tuple(float(k == c) for k in range(3)); o = bpy.data.objects.new(f'sun{i}', l); o.rotation_euler = d; S.collection.objects.link(o); suns.append(o)
def shot(on, burning):
    for i, s in enumerate(suns): s.hide_render = i not in on
    fire.hide_render = not burning; S.render.filepath = tmp + '.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(tmp + '.exr'); a = np.array(im.pixels[:], 'f4').reshape(H, W, 4)[::-1]; bpy.data.images.remove(im); return a
files = sorted(glob.glob(f'{src}/{name}_*.npz')); began = time.time(); list_ = f'{out}/{name}.json'
# Each frame fills its picture: how many metres it is across is kept in a list, and the game draws it that large. What stands on the ground keeps its foot at the lower edge.
if name == 'flame': z = np.load(files[0]); wide, mid = [7.8] * len(files), 0
else:
    wide, mid, mids = [], 0, []
    for i, f in enumerate(files):
        z = np.load(f); h = float(z['h']); s = 1 - np.exp(-z['soot'].astype('f4').sum(1) * h * LOOK['thick']) > 0.04; k, x = np.nonzero(s); n = s.shape[1]
        if not len(k): k, x = np.array([0]), np.array([n // 2])
        up = (k + 0.5) * h + (float(z['low']) if 'low' in z.files else 0)
        if (i == 0 and name == 'burst') or name == 'billow': mid = float(up.mean())   # a puff is followed as it climbs: the game moves it
        mids.append(mid)
        wide.append(max(1, 2 * np.abs((x + 0.5 - n / 2) * h).max(), 2 * np.abs(up - mid).max() if mid else up.max() * W / H) * 1.06)
    wide = np.maximum.accumulate(wide); wide = np.convolve(np.pad(wide, 3, 'edge'), np.ones(7) / 7, 'valid'); wide = [round(float(max(a, b * 0.98)), 3) for a, b in zip(wide, [w for w in wide])]
json.dump(dict(wide=wide, tall=H / W), open(list_, 'w'))
for f in files[first::step]:
    dst = f"{out}/{os.path.basename(f)[:-4]}.npy"
    if os.path.exists(dst): continue
    z = np.load(f); h = float(z['h']); soot, heat = z['soot'].astype('f4'), z['heat'].astype('f4'); nz, ny, nx = soot.shape; vdb = f'{tmp}_{os.path.basename(f)[:-4]}'; grid(soot * LOOK['thick'], vdb + '_s.vdb'); burns = LOOK['glow'] > 0 and heat.max() > LOOK['cold']
    if burns: grid(np.clip(heat - LOOK['cold'], 0, 3) ** 2.5 * LOOK['glow'], vdb + '_f.vdb')
    for o, k in ((smoke, 's'), (fire, 'f')):
        if k == 'f' and not burns: continue
        o.data.filepath = ''; o.data.filepath = f'{vdb}_{k}.vdb'; o.data.grids.load(); g = max(nx, ny, nz); o.scale = (h * g,) * 3; o.location = (-nx * h / 2, -ny * h / 2, float(z['low']) if 'low' in z.files else 0)   # mantaflow's file measures the longest side as 1
    w = wide[files.index(f)]; cam.location = (0, -60, mids[files.index(f)] if name == 'billow' else mid or w * H / W / 2); cam.data.ortho_scale = w * max(1, H / W); cam.data.clip_end = 200
    A, B = shot((0, 1, 2), False), shot((3, 4, 5), False); E = shot((), True) if burns else A * 0
    np.save(dst, np.concatenate([A[..., :3], B[..., :3], np.maximum(A, B)[..., 3:], E[..., :1]], 2).astype('f2'))
    for k in 'sf' if burns else 's': os.remove(f'{vdb}_{k}.vdb')   # a name of its own for every frame: Blender keeps what it has read under a name
    KEEP[:-4] = []; print(os.path.basename(dst), [round(float(x), 2) for x in np.load(dst).reshape(-1, 8).max(0)], f'{time.time() - began:.0f} s', flush=True)
sys.stdout.flush(); os._exit(0)   # mantaflow's grids do not leave quietly
