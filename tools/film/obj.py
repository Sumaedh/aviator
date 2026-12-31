# What exp/*.js took out of the game, as one Blender mesh with several materials. The nose points to +y, up is +z.
from lib import *
def mat_(k, r, deep):
    m = N(r['name'] or k[:6]); t = m.t; b = m.b; hasmap = r.get('map'); col = r['color'] or [1, 1, 1]; uvn = 'uv'
    def tex(q, data):
        i = m.n('TexImage'); i.image = bpy.data.images.load(f"{HERE}/obj/{q['id']}.png", check_existing=True)
        if data: i.image.colorspace_settings.name = 'Non-Color'
        u = m.n('UVMap', uv_map='uv' + (str(q['ch']) if q['ch'] else '')); mp = m.n('Mapping'); sx, sy = q['rep']; ox, oy = q['off']; t.links.new(u.outputs[0], mp.inputs[0]); mp.inputs['Scale'].default_value = (sx, sy if q['flip'] else -sy, 1); mp.inputs['Location'].default_value = (ox, oy if q['flip'] else 1 - oy, 0); t.links.new(mp.outputs[0], i.inputs[0]); return i
    c = (*col, 1)
    if hasmap: i = tex(hasmap, False); c = m.mix(1, i.outputs[0], tuple(col), 'MULTIPLY')
    if r['vc']: a = m.n('Attribute', attribute_name='color'); c = m.mix(1, a.outputs['Color'], c if hasmap else tuple(col), 'MULTIPLY')
    m.set(b, 'Base Color', c); ro, me = r['rough'] if r['rough'] is not None else .6, r['metal'] or 0
    if r.get('roughnessMap'): s = m.n('SeparateColor'); t.links.new(tex(r['roughnessMap'], True).outputs[0], s.inputs[0]); m.set(b, 'Roughness', m.math('MULTIPLY', s.outputs[1], ro)); m.set(b, 'Metallic', m.math('MULTIPLY', s.outputs[2], me) if r.get('metalnessMap') else me)
    else: b.inputs['Roughness'].default_value = ro; b.inputs['Metallic'].default_value = me
    if r.get('normalMap'): x = m.n('NormalMap', uv_map='uv' + (str(r['normalMap']['ch']) if r['normalMap']['ch'] else '')); t.links.new(tex(r['normalMap'], True).outputs[0], x.inputs['Color']); m.set(b, 'Normal', x.outputs[0])
    if r['emissive'] and sum(r['emissive']) > 0 and not r.get('emissiveMap'): b.inputs['Emission Color'].default_value = (*r['emissive'], 1); b.inputs['Emission Strength'].default_value = 1
    if 'glass' in (r['name'] or '') or 'side_color' in (r['name'] or ''): glass_(m)
    elif r['transparent'] and r.get('map') is None and r['opacity'] < 1: b.inputs['Alpha'].default_value = r['opacity']
    elif (r['alphaTest'] or r['transparent']) and hasmap: m.set(b, 'Alpha', i.outputs[1])
    if deep: deep(r['name'], m)
    return m.m
def glass_(m, tint=(.93, .9, .82)):   # a canopy: seen through, with the sky on it, and no bending
    t = m.t; tr = m.n('BsdfTransparent'); gl = m.n('BsdfGlossy'); fr = m.n('Fresnel'); mx = m.n('MixShader'); tr.inputs[0].default_value = (*tint, 1); gl.inputs['Roughness'].default_value = .015; fr.inputs[0].default_value = 1.5
    t.links.new(fr.outputs[0], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(gl.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
def take(name, deep=None, drop=None, link=True, scale=1):
    J = json.load(open(f'{HERE}/obj/{name}.json')); B = open(f'{HERE}/obj/{name}.bin', 'rb').read(); g = lambda r, k: np.frombuffer(B, '<' + r[2], r[1], r[0]).reshape(-1, k) if k > 1 else np.frombuffer(B, '<' + r[2], r[1], r[0])
    P, I, M, UV, UV1, C, NR, ids, base, W = [], [], [], [], [], [], [], [], 0, {}; order = list(J['mats'])
    for p in J['parts']:
        if drop and drop(p, J['mats'][p['mat']]): continue
        pos = g(p['pos'], 3); i = g(p['idx'], 3); key_ = p['pos'][0]
        if key_ not in W:
            W[key_] = base; P.append(pos); base += len(pos); a = p['attr']; uv = g(a['uv'][0], 2) if 'uv' in a else np.zeros((len(pos), 2), 'f4'); UV.append(uv); UV1.append(g(a['uv1'][0], 2) if 'uv1' in a else uv); c = g(a['color'][0], a['color'][1])[:, :3] if 'color' in a else np.ones((len(pos), 3), 'f4'); C.append(c)
            NR.append(g(p['nor'], 3) if p['nor'] else np.full((len(pos), 3), np.nan, 'f4'))
        I.append(i.astype('i8') + W[key_]); M.append(np.full(len(i), order.index(p['mat'])))
    P, I, M, UV, UV1, C, NR = map(np.concatenate, (P, I, M, UV, UV1, C, NR)); fl = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    bad = (I[:, 0] == I[:, 1]) | (I[:, 1] == I[:, 2]) | (I[:, 0] == I[:, 2]); I, M = I[~bad], M[~bad]; me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', (fl(P) * scale).astype('f4').ravel()); me.loops.add(I.size); me.loops.foreach_set('vertex_index', I.ravel().astype('i4')); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start', np.arange(0, I.size, 3, dtype='i4')); me.polygons.foreach_set('material_index', M.astype('i4')); me.polygons.foreach_set('use_smooth', np.ones(len(I), bool))
    L = I.ravel()
    for n, u in (('uv', UV), ('uv1', UV1)): me.uv_layers.new(name=n).data.foreach_set('uv', u[L].astype('f4').ravel())
    ca = me.color_attributes.new('color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.hstack([C, np.ones((len(C), 1), 'f4')]).astype('f4').ravel())
    for k in order: me.materials.append(mat_(k, J['mats'][k], deep))
    me.update(calc_edges=True); nn = fl(NR)[L]; own = np.empty(len(L) * 3, 'f4'); me.corner_normals.foreach_get('vector', own); own = own.reshape(-1, 3); b = ~np.isfinite(nn).all(1) | (np.abs(nn).sum(1) < .1); nn = np.where(b[:, None], own, nn); me.normals_split_custom_set(nn.tolist())
    o = bpy.data.objects.new(name, me)
    if link: bpy.context.collection.objects.link(o)
    return o
def again(o, at, turn=0, **k):   # the same mesh once more; turn: compass bearing of the nose
    q = bpy.data.objects.new(o.name, o.data); bpy.context.collection.objects.link(q); q.location = at; q.rotation_euler = (0, 0, -math.radians(turn)); return q
