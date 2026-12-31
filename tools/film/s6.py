# Two things on walls: the rack where helmets wait for their pilots, and the board with ten names.  python3 s6.py tag=q1 what=rack|board|last
from obj import *; from s2 import opt, shot
def box(name, mat, at, size, bevel=.003, turn=None):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.name = name; o.data.transform(Matrix.Diagonal((*size, 1))); o.location = at; o.data.materials.append(mat)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'NONE'
    for p in o.data.polygons: p.use_smooth = True
    o.modifiers.new('n', 'WEIGHTED_NORMAL'); 
    if turn: o.rotation_euler = turn
    return o
def wood(name, file, size, tint, rough=(.28, .5), kind='Object', turn=0, coat=0, bump=.0012, sat=1):
    m = N(name); c = m.n('TexCoord'); mp = m.n('Mapping'); m.t.links.new(c.outputs[kind], mp.inputs[0]); mp.inputs['Scale'].default_value = (1 / size,) * 3; mp.inputs['Rotation'].default_value = turn if isinstance(turn, tuple) else (0, turn, 0)
    def t(k, data): x = m.n('TexImage', projection='BOX'); x.projection_blend = .2; x.image = bpy.data.images.load(f'{HERE}/tex/{file}_{k}.jpg', check_existing=True); m.t.links.new(mp.outputs[0], x.inputs[0]); x.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return x.outputs[0]
    d = t('diff', False); hs = m.n('HueSaturation'); m.t.links.new(d, hs.inputs['Color']); hs.inputs['Saturation'].default_value = sat; d = hs.outputs[0]; s = m.n('RGBToBW'); m.t.links.new(d, s.inputs[0]); r = m.math('ADD', rough[0], m.math('MULTIPLY', m.ramp(m.noise(.09, 6, .65), .3, .7), rough[1] - rough[0])); m.out(Base_Color=m.mix(1, d, tint, 'MULTIPLY'), Roughness=r, Normal=m.bump(s.outputs[0], bump, 1)); m.b.inputs['Coat Weight'].default_value = coat; m.b.inputs['Coat Roughness'].default_value = .12; return m.m
def brass(name='brass', worn=1.0, col=(.76, .53, .24)):
    m = N(name); g = m.noise((.25, .0016, .0011), 4, .6); sp = m.ramp(m.noise(.05, 7, .7), .45, .75); r = m.math('ADD', .16, m.math('ADD', m.math('MULTIPLY', g, .16), m.math('MULTIPLY', sp, .22 * worn))); return m.out(Base_Color=m.mix(m.math('MULTIPLY', sp, .55 * worn), col, (.30, .17, .07)), Metallic=1, Roughness=r, Normal=m.bump(g, .00012, 1))
def words(text, mat, at, size, font=600, deep=.0006, space=1.12, align='CENTER'):
    c = bpy.data.curves.new('t', 'FONT'); c.body = text; c.font = bpy.data.fonts.load(font if isinstance(font, str) else f'{HERE}/font/cinzel{font}.ttf', check_existing=True); c.size = size; c.align_x = align; c.align_y = 'CENTER'; c.extrude = deep; c.bevel_depth = deep * .4; c.space_character = space; c.materials.append(mat); o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (math.pi / 2, 0, 0); return o
def area(at, to, size, power, col, spread=None):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = col; o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o); look(o, to, at); l.spread = math.radians(spread) if spread else math.pi; return o
def blinds(sun, high, power, col, n, at, sweep=0, slat=.05, gap=.05, wide=2.2, tall=1.9, far=2.6):   # low sun through a window with blinds: (at) is where the middle of the light falls
    a, h = math.radians(sun), math.radians(high); d = Vector((math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h))); l = bpy.data.lights.new('s', 'SUN'); l.energy = power; l.color = col; l.angle = math.radians(.6); o = bpy.data.objects.new('s', l); bpy.context.collection.objects.link(o); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    E = bpy.data.objects.new('w', None); bpy.context.collection.objects.link(E); E.rotation_mode = 'QUATERNION'; E.rotation_quaternion = d.to_track_quat('Y', 'Z'); E.location = Vector(at) + d * far; k = N('black').out(Base_Color=(.01, .01, .01), Roughness=1); B = [((0, 0, tall / 2 + 2), (9, .02, 4)), ((0, 0, -tall / 2 - 2), (9, .02, 4)), ((wide / 2 + 2, 0, 0), (4, .02, 9)), ((-wide / 2 - 2, 0, 0), (4, .02, 9)), ((0, 0, 0), (.06, .02, tall))] + [((0, 0, z), (wide, .01, slat)) for z in np.arange(-tall / 2, tall / 2, slat + gap)]
    for p, z in B: q = box('g', k, p, z, 0); q.parent = E; q.visible_camera = q.visible_glossy = q.visible_diffuse = False
    if sweep: b = E.location.copy(); r = d.cross(Vector((0, 0, 1))).normalized(); path(E, lambda e, t, f: setattr(e, 'location', b + (r * sweep[0] + Vector((0, 0, 1)) * sweep[1]) * t), n)
    return o
def rack(A, n):
    W, H, Dp = .40, .37, .36; wd = wood('rack', 'dark_wooden_planks', .9, (.95, .74, .56), (.4, .62)); wv = wood('rackv', 'dark_wooden_planks', .9, (.85, .66, .50), (.4, .62), turn=math.pi / 2); tape = N('tape').out(Base_Color=(.62, .57, .45), Roughness=.7); ink = N('ink').out(Base_Color=(.012, .012, .016), Roughness=.5); old = N('old').out(Base_Color=(.20, .16, .12), Roughness=.8)
    N_ = 9
    for r in range(-1, 2):
        box('b', wd, (W * (N_ - 1) / 2, Dp / 2, r * H - .012), (W * N_ + .02, Dp, .024))
        for i in range(N_ + 1): box('v', wv, ((i - .5) * W, Dp / 2, r * H + H / 2), (.022, Dp - .004, H - .024))
    box('back', wv, (W * (N_ - 1) / 2, Dp + .006, 0), (W * N_, .012, 3 * H))
    def deep(name, m):
        b = m.b; l = b.inputs['Base Color'].links
        if m.m.name.startswith(('6056', '4218')) or 'visor' in (name or '').lower() or b.inputs['Alpha'].links or b.inputs['Alpha'].default_value < 1: print('Hglass', name, m.m.name); [m.t.links.remove(q) for k in ('Base Color', 'Alpha', 'Roughness', 'Metallic') for q in list(b.inputs[k].links)]; b.inputs['Base Color'].default_value = (.006, .006, .008, 1); b.inputs['Alpha'].default_value = 1; b.inputs['Roughness'].default_value = .06; b.inputs['Metallic'].default_value = 0; b.inputs['Coat Weight'].default_value = 1; return
        print('Hmat', name, m.m.name)
        if not l: return
        c = l[0].from_socket; oi = m.n('ObjectInfo'); s = m.n('RGBToBW'); m.t.links.new(c, s.inputs[0]); pale = m.ramp(s.outputs[0], .32, .5); x = m.n('SeparateXYZ'); tc = m.n('TexCoord'); m.t.links.new(tc.outputs['Object'], x.inputs[0]); at = m.n('Attribute', attribute_type='OBJECT', attribute_name='c2'); st = m.math('LESS_THAN', m.math('ABSOLUTE', m.math('SUBTRACT', m.math('ABSOLUTE', x.outputs[0]), .022)), .011); p = m.mix(st, oi.outputs['Color'], at.outputs['Color']); wr = m.ramp(m.noise(.05, 8, .72), .56, .66); m.set(b, 'Base Color', m.mix(m.math('MULTIPLY', pale, m.math('SUBTRACT', 1, m.math('MULTIPLY', wr, .5))), c, m.mix(1, c, p, 'MULTIPLY')))
    h = take('crew', deep, drop=lambda p, m: '0003' not in p['name']); q = np.empty(len(h.data.vertices) * 3, 'f4'); h.data.vertices.foreach_get('co', q); q = q.reshape(-1, 3); lo, hi = q.min(0), q.max(0); mid = (lo + hi) / 2; keep = q[:, 2] > hi[2] - .32; print('H', lo, hi, keep.mean())
    import bmesh; b = bmesh.new(); b.from_mesh(h.data); bmesh.ops.delete(b, geom=[v for v in b.verts if v.co.z < hi[2] - .33], context='VERTS'); b.to_mesh(h.data); b.free(); z = np.array([v.co for v in h.data.vertices]); lo, hi = z.min(0), z.max(0); h.data.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))); h.location = (0, 0, -50)
    P = [('SABRE', (.16, .19, .23), (.75, .55, .12)), ('ROOK', (.75, .76, .76), (.62, .06, .04)), ('MOOSE', (.09, .17, .12), (.8, .8, .75)), ('GHOST', (.80, .80, .78), (.10, .12, .16)), ('DUTCH', (.55, .20, .05), (.9, .88, .8))]; R = np.random.default_rng(4)
    for r, row in ((0, P), (-1, [None, ('ECHO', (.10, .16, .30), (.8, .8, .8)), None, None, ('PIKE', (.7, .7, .66), (.1, .3, .5))]), (1, [('HAWK', (.3, .3, .28), (.7, .5, .1)), None, None, ('LANCER', (.75, .72, .6), (.5, .1, .1))])):
        for i in range(N_):
            p = row[i] if i < len(row) else None; tilt = (R.random() - .5) * .05
            if p: o = again(h, (i * W, Dp / 2 - .02, r * H + .004), 0); o.rotation_euler = (0, 0, math.pi + (R.random() - .5) * .45 + .5); o.color = (*p[1], 1); o['c2'] = p[2]; box('tape', tape, (i * W + .01, -.0012, r * H - .0115), (.17, .0012, .019), 0, (0, tilt, 0)); words(p[0], ink, (i * W + .01, -.0021, r * H - .0118), .0165, '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', .0001, 1.15).rotation_euler = (math.pi / 2, tilt, 0)
            else: box('old', old, (i * W + .01, -.0006, r * H - .0115), (.17, .0008, .018), 0, (0, tilt, 0))
    blinds(float(A.get('sunb', -48)), 17, 26, (1, .60, .30), n, (1.9, 0, .15), (.05, 0), slat=.055, gap=.075, wide=4.6, tall=1.3); area((1.2, -2.4, 1.6), (1.6, 0, .1), (2.5, 1.2), 16, (.55, .70, 1))
    c = cam(40, focus=1.5, fstop=2.0)
    def go(o, t, f): u = t / (n / 24); e = u * u * (3 - 2 * u); x = .50 + 1.62 * (.4 * u + .6 * e); look(o, (x + .20, 0, .125), (x - .16, -1.42, .21)); o.data.dof.focus_distance = 1.46 + .12 * e; o.data.dof.keyframe_insert('focus_distance', frame=f)
    path(c, go, n)
NAMES = ['SABRE', 'ROOK', 'MOOSE', 'GHOST', 'DUTCH', 'ECHO', 'HAWK', 'LANCER', 'PIKE', '']
def board(A, n, last):
    wd = wood('mah', 'dark_wood', .8, (.62, .60, .60), (.16, .34), coat=.5, sat=.62); fr = wood('fr', 'dark_wood', .5, (.40, .37, .36), (.2, .4), coat=.4, sat=.6); frv = wood('frv', 'dark_wood', .5, (.40, .30, .28), (.2, .4), turn=math.pi / 2, coat=.4, sat=.6); br, nb = brass(), brass('new', .25, (.80, .58, .28)); ink = N('ink').out(Base_Color=(.012, .010, .008), Roughness=.42); gilt = N('gilt'); gm = gilt.out(Base_Color=(.80, .56, .22), Metallic=1, Roughness=gilt.math('ADD', .22, gilt.math('MULTIPLY', gilt.noise(.02, 6), .2)))
    W, H, zc = 1.50, 1.10, .075; box('wall', wood('wall', 'painted_plaster_wall', 1.6, (.20, .27, .25), (.55, .8)), (0, .06, 0), (9, .02, 6), 0); box('p', wd, (0, .02, zc), (W, .03, H), .002)
    for z in (-1, 1): box('f', fr, (0, .008, zc + z * (H / 2 + .035)), (W + .16, .07, .08), .012); box('g', gm, (0, -.004, zc + z * (H / 2 - .012)), (W - .02, .008, .006), .002)
    for x in (-1, 1): box('f', frv, (x * (W / 2 + .035), .008, zc), (.08, .07, H - .008), .012); box('g', gm, (x * (W / 2 - .012), -.004, zc), (.006, .008, H - .02), .002)
    words('KESTREL FIELD', gm, (0, .003, .50), .098, 600, .0022, 1.2); words('OPERATION NORTHLIGHT', gm, (0, .003, .385), .046, 400, .0014, 1.35); box('l', gm, (0, .004, .318), (.9, .004, .004), .001); R = np.random.default_rng(2)
    for i, nm in enumerate(NAMES):
        x, z = (-.345 if i < 5 else .345), .165 - .125 * (i % 5); a = (R.random() - .5) * .008; box('plate', nb if not nm else br, (x, .0025, z), (.60, .006, .088), .0022, (0, a, 0))
        for s_ in (-1, 1): bpy.ops.mesh.primitive_uv_sphere_add(radius=.0062, segments=20, ring_count=10); q = bpy.context.object; q.scale = (1, .45, 1); q.location = (x + s_ * .282, -.0008, z - s_ * .282 * math.sin(a)); q.data.materials.append(br); [setattr(p, 'use_smooth', True) for p in q.data.polygons]; box('slot', ink, (q.location.x, -.0036, q.location.z), (.0098, .0008, .0011), 0, (0, R.random() * 3, 0))
        if nm: words(nm, ink, (x, -.0007, z - .002), .052, 600, .0002, 1.22).rotation_euler = (math.pi / 2, a, 0)
    bpy.ops.mesh.primitive_cylinder_add(radius=.022, depth=.7, vertices=40); t = bpy.context.object; t.data.materials.append(br); t.rotation_euler = (0, math.pi / 2, 0); t.location = (0, -.20, .74); [setattr(p, 'use_smooth', True) for p in t.data.polygons]; [box('arm', br, (x, -.08, .72), (.012, .24, .012), .004) for x in (-.2, .2)]
    area((0, -.20, .71), (0, -.02, .1), (.64, .03), 5.5, (1, .66, .34), 150); area((-2.6, -2.2, .8), (0, 0, 0), (1.2, 1.6), 22, (.50, .66, 1))
    if last:
        X_ = .345
        blinds(-38, 14, 30, (1, .58, .27), n, (-.35, 0, -.34), (.115, 0), slat=.02, gap=.05, wide=1.0, tall=.5); c = cam(85, focus=1.6, fstop=2.2); gl = area((-3, -2.7, -.2), (X_, 0, -.335), (.35, 1.3), 20, (1, .70, .40)); path(gl, lambda o, t, f: look(o, (X_, 0, -.335), (-2.6 + 3.05 * min(1, max(0, t) / 4.6) ** .8, -2.7, -.2)), n); X, Z = .345, .165 - .125 * 4
        def go(o, t, f): u = min(1, t / (n / 24)); e = u * u * (3 - 2 * u); at = Vector((X - .05 * (1 - e), 0, Z + .065 * (1 - e))); eye = Vector((X - .42 + .30 * e, -1.95 + .45 * e, Z + .16 - .11 * e)); look(o, at, eye); o.data.dof.focus_distance = abs(eye.y) / max(.2, (at - eye).normalized().y); o.data.dof.keyframe_insert('focus_distance', frame=f)
    else:
        blinds(-44, 15, 24, (1, .60, .30), n, (-.1, 0, .0), (.05, .02), slat=.045, gap=.06, wide=1.5, tall=1.5); c = cam(40, focus=1.2, fstop=2.4)
        def go(o, t, f): u = min(1, t / (n / 24)); e = u * u * (3 - 2 * u); at = Vector((-.02 + .02 * e, 0, .40 - .47 * e)); eye = Vector((-.52 + .40 * e, -1.05 - .56 * e, .34 - .38 * e)); look(o, at, eye, 1.2 - 1.2 * e); o.data.dof.focus_distance = (at - eye).length; o.data.dof.keyframe_insert('focus_distance', frame=f)
    path(c, go, n)
if __name__ == '__main__':
    A, w, s = opt(); what = A.get('what', 'rack'); n = dict(rack=96, board=108, last=130)[what]; sky('small_hangar_01', float(A.get('turn', 0)), float(A.get('env', .22))); s.cycles.max_bounces = 6; s.cycles.diffuse_bounces = 3; rack(A, n) if what == 'rack' else board(A, n, what == 'last'); shot(A, s, n)
