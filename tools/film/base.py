# The game's airbase in Blender: every model where the game has it, with snow on what looks up. Origin: middle of the runway; x east, y north, z up.
from obj import *
BASE = HERE + '/base/'; LAYER, SIZE = json.load(open(BASE + 'layers.json')); KEYS = {v: k for k, v in LAYER.items()}; mats, shapes = {}, {}
def snowy(m, col, rough, how=1.0, edge=.62):   # snow lies on what looks up, in patches with an edge
    g = m.n('NewGeometry'); s = m.n('SeparateXYZ'); m.t.links.new(g.outputs['Normal'], s.inputs[0]); w = m.n('Mapping'); m.t.links.new(g.outputs['Position'], w.inputs[0]); w.inputs['Scale'].default_value = (.9, .9, .9); n = m.n('TexNoise'); m.t.links.new(w.outputs[0], n.inputs['Vector']); n.inputs['Detail'].default_value = 6; n.inputs['Scale'].default_value = 1; n.inputs['Roughness'].default_value = .6
    k = m.math('MULTIPLY', m.ramp(m.math('ADD', s.outputs[2], m.math('MULTIPLY', m.math('SUBTRACT', n.outputs[0], .5), .7)), edge, edge + .14), how); return m.mix(k, col, (.80, .83, .88)), m.math('ADD', m.math('MULTIPLY', rough, m.math('SUBTRACT', 1, k)), m.math('MULTIPLY', k, .7)), k
def stockmat(layer, kind, snow=1.0):
    q = (layer, kind, snow)
    if q in mats: return mats[q]
    m = N(f'stock{layer}_{kind}'); i = m.n('TexImage'); i.image = bpy.data.images.load(f'{GAME}/assets/stock/{layer}.webp', check_existing=True); i.image.alpha_mode = 'CHANNEL_PACKED'; u = m.n('UVMap', uv_map='uv'); m.t.links.new(u.outputs[0], i.inputs[0])
    t = m.n('Attribute', attribute_name='tint'); k = m.n('Attribute', attribute_name='kind'); ks = m.n('SeparateColor'); m.t.links.new(k.outputs[0], ks.inputs[0]); col = m.mix(1, i.outputs[0], t.outputs[0], 'MULTIPLY'); ro, me = ks.outputs[0], ks.outputs[1]; oi = m.n('ObjectInfo'); em = None
    if kind == 1: col = m.mix(1, col, oi.outputs['Color'], 'MULTIPLY')
    if kind == 0:
        gl = m.math('SUBTRACT', 1, m.ramp(i.outputs[1], .69, .74)); col = m.mix(gl, m.mix(.3, col, m.mix(1, col, oi.outputs['Color'], 'MULTIPLY')), m.mix(1, col, (.35, .38, .42), 'MULTIPLY')); ro = m.mix(gl, (.75,) * 3, (.12,) * 3)
        w = m.n('TexWhiteNoise', noise_dimensions='1D'); m.set(w, 'W', m.math('ADD', m.math('FLOOR', m.math('MULTIPLY', i.outputs[1], 255), 0), m.math('MULTIPLY', oi.outputs['Random'], 97))); em = m.math('MULTIPLY', gl, m.math('MULTIPLY', m.ramp(w.outputs[0], .60, .62), .9))
    if kind == 4: em = m.math('MULTIPLY', 1, 5)
    if kind == 5: col = (.16, .16, .165)
    c, r, _ = snowy(m, col, ro if isinstance(ro, bpy.types.NodeSocket) else .8, snow); m.set(m.b, 'Base Color', c); m.set(m.b, 'Roughness', r); m.set(m.b, 'Metallic', me)
    if em is not None: m.set(m.b, 'Emission Color', m.mix(1, i.outputs[0], (1, .68, .36), 'MULTIPLY')); m.set(m.b, 'Emission Strength', em)
    if kind == 2: m.set(m.b, 'Alpha', m.math('GREATER_THAN', i.outputs[1], .64))
    mats[q] = m.m; return m.m
def shape(name, snow=1.0):
    if (name, snow) in shapes: return shapes[name, snow]
    H = json.load(open(BASE + name + '.json')); B = open(BASE + name + '.bin', 'rb').read(); g = lambda k, t, n: np.frombuffer(B, t, H[k][1] // np.dtype(t).itemsize, H[k][0]).reshape(-1, n)
    P, Nn, U, K, T, I = g('p', '<f4', 3), g('n', 'i1', 4)[:, :3] / 127, g('u', '<i2', 2) / 2048, g('k', 'u1', 4), g('t', 'u1', 4) / 255, g('i', '<u4', 3); fl = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; L = I.ravel(); q = K[I[:, 0], 0].astype(int) * 8 + K[I[:, 0], 1]; uq, mi = np.unique(q, return_inverse=True); me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', fl(P).astype('f4').ravel()); me.loops.add(len(L)); me.loops.foreach_set('vertex_index', L.astype('i4')); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start', np.arange(0, len(L), 3, dtype='i4')); me.polygons.foreach_set('material_index', mi.astype('i4')); me.polygons.foreach_set('use_smooth', np.ones(len(I), bool))
    uv = np.stack([U[:, 0], 1 - U[:, 1]], 1); me.uv_layers.new(name='uv').data.foreach_set('uv', uv[L].astype('f4').ravel())
    for n, v in (('tint', np.hstack([T[:, :3] ** 2, T[:, 3:]])), ('kind', np.hstack([K[:, 2:] / 255, np.zeros((len(K), 1)), np.ones((len(K), 1))]))): me.color_attributes.new(n, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', v.astype('f4').ravel())
    for x in uq: me.materials.append(stockmat(int(x) // 8, int(x) % 8, snow))
    me.update(calc_edges=True); me.normals_split_custom_set(fl(Nn)[L].tolist()); shapes[name, snow] = me; return me
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
def put(name, at, turn=0, s=1, c=(1, 1, 1), snow=1.0): o = bpy.data.objects.new(name, shape(name, snow)); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (0, 0, math.radians(turn)); o.scale = (s,) * 3; o.color = (*c, 1); return o
def station(keep=lambda n, x, y: True, snow=1.0):
    k = 0
    for name, m, c, lit in json.load(open(BASE + 'placed.json')):
        x, y = m[12], -(m[14] + 3200)
        if abs(y) > 900 or x < -100 or x > 720 or not os.path.exists(BASE + name + '.json') or not keep(name, x, y): continue
        M = Matrix([[m[c_ * 4 + r] for c_ in range(4)] for r in range(4)]); M = C @ M @ C.inverted(); M.translation = (x, y, m[13] - 18); o = bpy.data.objects.new(name, shape(name, snow)); bpy.context.collection.objects.link(o); o.matrix_world = M; o.color = (*c[:3], 1); k += 1
    print('placed', k)
# ---- people
FOLK = json.load(open(BASE + 'folk.json')); CLIP = dict(FOLK['clips']); D = np.frombuffer(open(BASE + 'moves.bin', 'rb').read(), '<f2').astype('f4').reshape(FOLK['rows'], 34, 3, 4); WHO = {w['name']: i for i, w in enumerate(FOLK['folk'])}; fm = {}
def folkmat(i, dye=None):
    if (i, dye) in fm: return fm[i, dye]
    m = N(f'folk{i}'); t = m.n('TexImage'); t.image = bpy.data.images.load(f'{GAME}/assets/crowd/{i}.webp', check_existing=True); t.image.alpha_mode = 'CHANNEL_PACKED'; u = m.n('UVMap', uv_map='uv'); m.t.links.new(u.outputs[0], t.inputs[0]); c = t.outputs[0]
    if dye: c = m.mix(m.math('MULTIPLY', m.math('SUBTRACT', t.outputs[1], .5), 2, clamp=True), c, m.mix(1, m.mix(.6, c, (.5,) * 3), tuple(d * 2 for d in dye), 'MULTIPLY'))
    m.set(m.b, 'Base Color', c); m.b.inputs['Roughness'].default_value = .8; m.set(m.b, 'Alpha', m.math('GREATER_THAN', t.outputs[1], .25)); fm[i, dye] = m.m; return m.m
def posed(i, clip, t):   # where every point of figure i is, t seconds into a movement
    c = CLIP[('f' if FOLK['folk'][i]['female'] else 'm') + clip]; n = c['len'] - 1; r = (t * c['fps']) % n if c.get('loop') else min(t * c['fps'], n - .001); a = int(r); k = r - a; M = D[c['row'] + a] * (1 - k) + D[c['row'] + a + 1] * k
    g = lambda k, dt, w: np.frombuffer(open(f'{BASE}folk{i}.{k}', 'rb').read(), dt).reshape(-1, w); P = g('p', '<i2', 4)[:, :3] / 32767 * 3.9998779; Q = g('n', 'i1', 4)[:, :3] / 127; b = g('b', 'u1', 4); w = g('w', 'u1', 4) / 255; T = np.einsum('vj,vjkl->vkl', w, M[b]); return np.einsum('vkl,vl->vk', T[:, :, :3], P) + T[:, :, 3], np.einsum('vkl,vl->vk', T[:, :, :3], Q)
def person(who, clip, t, at, turn=0, dye=None, s=1.0):   # stands still; turn: compass bearing he faces
    i = WHO[who]; P, Q = posed(i, clip, t); g = lambda k, dt, w: np.frombuffer(open(f'{BASE}folk{i}.{k}', 'rb').read(), dt).reshape(-1, w); I = g('i', '<u4', 3); U = g('u', '<u2', 2) / 65535; fl = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); L = I.ravel(); me = bpy.data.meshes.new(who); me.vertices.add(len(P)); me.vertices.foreach_set('co', fl(P).astype('f4').ravel()); me.loops.add(len(L)); me.loops.foreach_set('vertex_index', L.astype('i4')); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start', np.arange(0, len(L), 3, dtype='i4')); me.polygons.foreach_set('use_smooth', np.ones(len(I), bool)); me.uv_layers.new(name='uv').data.foreach_set('uv', np.stack([U[:, 0], 1 - U[:, 1]], 1)[L].astype('f4').ravel()); me.materials.append(folkmat(i, dye)); me.update(calc_edges=True); o = bpy.data.objects.new(who, me); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (0, 0, -math.radians(turn)); o.scale = (s,) * 3; return o
def walker(who, clip, start, turn, pace, n, t0=0, s=1.0, dye=None):   # someone who walks through the shot: a point cache drives the mesh, so motion blur follows the limbs
    i = WHO[who]; o = person(who, clip, t0, start, turn, dye, s); c = CLIP[('f' if FOLK['folk'][i]['female'] else 'm') + clip]; k = pace / (c['way'] * s); import struct; p = f'{HERE}/cache/{who}_{clip}_{len(bpy.data.objects)}.pc2'; os.makedirs(HERE + '/cache', exist_ok=True); fl = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    with open(p, 'wb') as f:
        f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, len(o.data.vertices), 0, 1, n + 3))
        for q in range(n + 3): f.write(fl(posed(i, clip, t0 + (q - 1) / 24 * k)[0]).astype('<f4').tobytes())
    m = o.modifiers.new('c', 'MESH_CACHE'); m.cache_format = 'PC2'; m.filepath = p; m.frame_start = 0; m.interpolation = 'LINEAR'; a = math.radians(turn); o.rotation_mode = 'XYZ'
    for q in (0, n + 1): o.location = (start[0] + math.sin(a) * pace * (q - 1) / 24, start[1] + math.cos(a) * pace * (q - 1) / 24, start[2]); o.keyframe_insert('location', frame=q)
    for l in o.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
        for kf in l.keyframe_points: kf.interpolation = 'LINEAR'
    return o
