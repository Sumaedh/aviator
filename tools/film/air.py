# Haze worked out where the ray hits, so edges, focus and motion blur are right: thicker low down, brighter toward the sun. Call air() last, when every material is there.
from lib import *
def vec(b, e): b, e = math.radians(b), math.radians(e); return (math.sin(b) * math.cos(e), math.cos(b) * math.cos(e), math.sin(e))
def group(k, H, air, glow, sun, world, near=0):
    g = bpy.data.node_groups.new('air' + ('w' if world else ''), 'ShaderNodeTree'); g.interface.new_socket('t', in_out='OUTPUT', socket_type='NodeSocketFloat'); g.interface.new_socket('c', in_out='OUTPUT', socket_type='NodeSocketColor'); L = g.links; o = g.nodes.new('NodeGroupOutput')
    def m(op, a, b=0, c=0, clamp=False):
        x = g.nodes.new('ShaderNodeMath'); x.operation = op; x.use_clamp = clamp
        for i, v in enumerate((a, b, c)):
            if isinstance(v, bpy.types.NodeSocket): L.new(v, x.inputs[i])
            else: x.inputs[i].default_value = v
        return x.outputs[0]
    geo = g.nodes.new('ShaderNodeNewGeometry'); lp = g.nodes.new('ShaderNodeLightPath'); inc = g.nodes.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Incoming'], inc.inputs[0]); up = m('MULTIPLY', inc.outputs[2], -1)
    dot = g.nodes.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; L.new(geo.outputs['Incoming'], dot.inputs[0]); dot.inputs[1].default_value = tuple(-q for q in sun); s = m('MAXIMUM', dot.outputs['Value'], 0)
    if world: tau = m('MULTIPLY', k * H, m('DIVIDE', 1, m('MAXIMUM', up, .004)))
    else:
        l = m('MAXIMUM', m('SUBTRACT', lp.outputs['Ray Length'], near), 0); p = g.nodes.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], p.inputs[0]); z1 = p.outputs[2]; dz = m('MULTIPLY', up, l); z0 = m('SUBTRACT', z1, dz); q = m('DIVIDE', dz, H); safe = m('ADD', q, m('MULTIPLY', m('LESS_THAN', m('ABSOLUTE', q), .001), .002)); a = m('DIVIDE', m('SUBTRACT', 1, m('EXPONENT', m('MULTIPLY', m('MINIMUM', m('MAXIMUM', safe, -40), 40), -1))), safe)
        tau = m('MULTIPLY', m('MULTIPLY', k, m('EXPONENT', m('MULTIPLY', m('DIVIDE', m('MAXIMUM', z0, -50), H), -1))), m('MULTIPLY', l, a))
    see = m('MAXIMUM', lp.outputs['Is Camera Ray'], lp.outputs['Is Glossy Ray']); t = m('MULTIPLY', m('SUBTRACT', 1, m('EXPONENT', m('MULTIPLY', m('MINIMUM', tau, 30), -1))), see); L.new(t, o.inputs[0])
    w = m('ADD', m('MULTIPLY', m('POWER', s, 6), .35), m('ADD', m('MULTIPLY', m('POWER', s, 60), .9), m('MULTIPLY', m('POWER', s, 900), 1.6))); v = g.nodes.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'; v.inputs[0].default_value = glow; c = g.nodes.new('ShaderNodeCombineXYZ'); [L.new(w, c.inputs[i]) for i in range(3)]; L.new(c.outputs[0], v.inputs[1]); v.inputs[2].default_value = air; L.new(v.outputs[0], o.inputs[1]); return g, s
def air(k=.0009, H=60, air=(.22, .26, .36), glow=(3.2, 1.7, .75), sun=(50, 5), disc=400, skip=(), near=0):
    sv = vec(*sun); G, _ = group(k, H, air, glow, sv, False, near); n = 0
    for m in list(bpy.data.materials):
        if not m.use_nodes or m.name in skip: continue
        t = m.node_tree; o = next((x for x in t.nodes if x.type == 'OUTPUT_MATERIAL' and x.inputs[0].links), None)
        if not o: continue
        was = o.inputs[0].links[0].from_socket; g = t.nodes.new('ShaderNodeGroup'); g.node_tree = G; e = t.nodes.new('ShaderNodeEmission'); mx = t.nodes.new('ShaderNodeMixShader'); t.links.new(g.outputs[1], e.inputs[0]); fac = g.outputs[0]
        al = next((x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'), None)
        if al and (al.inputs['Alpha'].links or al.inputs['Alpha'].default_value < 1):   # what is cut away has no haze in front of it: that belongs to what stands behind
            q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; t.links.new(fac, q.inputs[0]); q.inputs[1].default_value = al.inputs['Alpha'].default_value
            if al.inputs['Alpha'].links: t.links.new(al.inputs['Alpha'].links[0].from_socket, q.inputs[1])
            fac = q.outputs[0]
        t.links.new(fac, mx.inputs[0]); t.links.new(was, mx.inputs[1]); t.links.new(e.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0]); m.cycles.emission_sampling = 'NONE'; n += 1
    w = bpy.context.scene.world; t = w.node_tree; o = next(x for x in t.nodes if x.type == 'OUTPUT_WORLD'); was = o.inputs[0].links[0].from_socket; W, s = group(k, H, air, glow, sv, True); g = t.nodes.new('ShaderNodeGroup'); g.node_tree = W; e = t.nodes.new('ShaderNodeEmission'); mx = t.nodes.new('ShaderNodeMixShader'); t.links.new(g.outputs[1], e.inputs[0]); t.links.new(g.outputs[0], mx.inputs[0]); t.links.new(was, mx.inputs[1]); t.links.new(e.outputs[0], mx.inputs[2])
    # the sun itself, and the light round it, for the eye only: the lamp does the lighting
    geo = t.nodes.new('ShaderNodeNewGeometry'); d = t.nodes.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; t.links.new(geo.outputs['Incoming'], d.inputs[0]); d.inputs[1].default_value = tuple(-q for q in sv); r = t.nodes.new('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; t.links.new(d.outputs['Value'], r.inputs[0]); r.inputs[1].default_value = math.cos(math.radians(.36)); r.inputs[2].default_value = math.cos(math.radians(.24)); lp = t.nodes.new('ShaderNodeLightPath'); q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; t.links.new(r.outputs[0], q.inputs[0]); t.links.new(lp.outputs['Is Camera Ray'], q.inputs[1]); q2 = t.nodes.new('ShaderNodeMath'); q2.operation = 'MULTIPLY'; t.links.new(q.outputs[0], q2.inputs[0]); q2.inputs[1].default_value = disc; se = t.nodes.new('ShaderNodeEmission'); se.inputs[0].default_value = (1, .62, .3, 1); t.links.new(q2.outputs[0], se.inputs[1]); ad = t.nodes.new('ShaderNodeAddShader'); t.links.new(mx.outputs[0], ad.inputs[0]); t.links.new(se.outputs[0], ad.inputs[1]); t.links.new(ad.outputs[0], o.inputs[0]); print('air on', n)
def drift(x0, x1, y0, y1, wind=(-9, 1.5), zs=(.06, .14, .26, .45, .75), much=.5, grain=(9, 2.2)):   # snow blown along the ground: a few sheets one above another, each thinner than the one below
    for i, z in enumerate(zs):
        m = N(f'drift{i}'); c = m.n('TexCoord'); mp = m.n('Mapping'); m.t.links.new(c.outputs['Object'], mp.inputs[0]); a = math.atan2(wind[1], wind[0]); v = math.hypot(*wind) * (.7 + .12 * i); mp.vector_type = 'TEXTURE'; mp.inputs['Rotation'].default_value[2] = a; mp.inputs['Scale'].default_value = (grain[0], grain[1], 1)
        for f in (0, 2400): t = f / 24; mp.inputs['Location'].default_value = (math.cos(a) * v * t, math.sin(a) * v * t, 0); mp.inputs['Location'].keyframe_insert('default_value', frame=f)
        for l in m.t.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
            for kf in l.keyframe_points: kf.interpolation = 'LINEAR'
        n = m.n('TexNoise', noise_dimensions='4D'); m.t.links.new(mp.outputs[0], n.inputs['Vector']); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = 5; n.inputs['Roughness'].default_value = .62; n.inputs['W'].default_value = i * 3.7; n.inputs['W'].keyframe_insert('default_value', frame=0); n.inputs['W'].default_value = i * 3.7 + 60; n.inputs['W'].keyframe_insert('default_value', frame=2400)
        big = m.noise(34, 3, at=(i * .3, 0, 0)); al = m.math('MULTIPLY', m.math('MULTIPLY', m.ramp(n.outputs[0], .46, .72), m.ramp(big, .40, .62)), much * .75 ** i); tr = m.n('BsdfTransparent'); tl = m.n('BsdfTranslucent'); tl.inputs[0].default_value = (.9, .92, .95, 1); df = m.n('BsdfDiffuse'); df.inputs[0].default_value = (.9, .92, .95, 1); s1 = m.n('MixShader'); s1.inputs[0].default_value = .5; m.t.links.new(tl.outputs[0], s1.inputs[1]); m.t.links.new(df.outputs[0], s1.inputs[2]); s2 = m.n('MixShader'); m.t.links.new(al, s2.inputs[0]); m.t.links.new(tr.outputs[0], s2.inputs[1]); m.t.links.new(s1.outputs[0], s2.inputs[2]); m.t.links.new(s2.outputs[0], next(q for q in m.t.nodes if q.type == 'OUTPUT_MATERIAL').inputs[0])
        b = bpy.data.meshes.new('drift'); b.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)]); b.materials.append(m.m); o = bpy.data.objects.new('drift', b); bpy.context.collection.objects.link(o); o.visible_shadow = False; o.visible_diffuse = False
