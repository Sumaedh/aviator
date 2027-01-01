# Out of the dark of the hangar into the morning: five pilots walk between two jets toward the open door.  python3 s5.py tag=h1
from base import *; from air import *; from s2 import apron, peaks, snowskin, low, opt, shot
def slab(name, mat, boxes, parent):   # boxes: (middle), (size)
    V, F = [], []
    for (x, y, z), (a, b, c) in boxes:
        k = len(V); V += [(x + i * a / 2, y + j * b / 2, z + l * c / 2) for l in (-1, 1) for j in (-1, 1) for i in (-1, 1)]; F += [tuple(k + q for q in f) for f in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5))]
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.materials.append(mat); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.parent = parent; return o
def hangar(E, W=17.5, H=12.5, D=46):   # half an oval on low walls, ribs, purlins, lamps, sliding doors pushed aside
    arch = lambda a, r=0: (math.cos(a) * (W - r), 2.2 + math.sin(a) * (H - 2.2 - r)); A = np.linspace(0, math.pi, 49); m = N('sheet'); g = m.n('TexCoord'); s = m.n('SeparateXYZ'); m.t.links.new(g.outputs['Object'], s.inputs[0]); wv = m.math('SINE', m.math('MULTIPLY', s.outputs[1], 6.283 / .16)); rust = m.ramp(m.noise((3, .5, 3), 7, .65), .52, .72)
    sheet = m.out(Base_Color=m.mix(m.math('MULTIPLY', rust, .6), (.23, .25, .26), (.16, .10, .06)), Roughness=.55, Metallic=.35, Normal=m.bump(wv, .02, 1)); V = [(x, y, z) for y in (0, -D) for x, z in [(W, 0)] + [arch(a) for a in A] + [(-W, 0)]]; n = len(V) // 2; F = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)] + [tuple(range(n, 2 * n))]
    me = bpy.data.meshes.new('shell'); me.from_pydata(V, [], F); me.materials.append(sheet); o = bpy.data.objects.new('shell', me); bpy.context.collection.objects.link(o); o.parent = E
    st = N('steel').out(Base_Color=(.09, .10, .11), Roughness=.5, Metallic=.5); V, F = [], []
    for y in np.arange(-.3, -D, -4.4):   # each rib: an inner and an outer flange with a lattice between them
        for r in (.12, .75):
            k = len(V)
            for a in np.concatenate([[-1], A, [-2]]):
                x, z = arch(a, r) if a >= 0 else (((W - r) if a == -1 else -(W - r)), 0); q = max(a, 0) if a >= 0 else (0 if a == -1 else math.pi); nx, nz = math.cos(q) * .07, math.sin(q) * .07
                V += [(x - nx, y - .09, z - nz), (x + nx, y - .09, z + nz), (x + nx, y + .09, z + nz), (x - nx, y + .09, z - nz)]
            for i in range(len(A) + 1): F += [(k + i * 4 + a, k + i * 4 + (a + 1) % 4, k + i * 4 + 4 + (a + 1) % 4, k + i * 4 + 4 + a) for a in range(4)]
        for i in range(0, 48):
            (x0, z0), (x1, z1) = arch(A[i], .12 if i % 2 else .75), arch(A[i + 1], .75 if i % 2 else .12); d = Vector((x1 - x0, 0, z1 - z0)); u = d.normalized().cross(Vector((0, 1, 0))) * .025; k = len(V); V += [(x0 - u.x, y, z0 - u.z), (x0 + u.x, y, z0 + u.z), (x1 + u.x, y, z1 + u.z), (x1 - u.x, y, z1 - u.z)]; F.append((k, k + 1, k + 2, k + 3))
    me = bpy.data.meshes.new('ribs'); me.from_pydata(V, [], F); me.materials.append(st); o = bpy.data.objects.new('ribs', me); bpy.context.collection.objects.link(o); o.parent = E
    slab('purlins', st, [((arch(a, .06)[0], -D / 2, arch(a, .06)[1]), (.1, D, .1)) for a in A[2:-2:4]], E); dm = N('door').out(Base_Color=(.12, .15, .17), Roughness=.6, Metallic=.2)
    slab('doors', dm, [((s_ * (W - 1.6 - .5 * i), .35 + .28 * i, 4.2), (3.2, .16, 8.4)) for s_ in (-1, 1) for i in range(3)] + [((0, .5, 8.75), (2 * W, .9, .7))], E)
    tm = N('truss').out(Base_Color=(.10, .11, .12), Roughness=.6); fill = [(x, z) for x, z in [arch(a) for a in A] if z > 9.0]; me = bpy.data.meshes.new('gable'); V = [(x, .05, z) for x, z in fill] + [(fill[-1][0], .05, 9), (fill[0][0], .05, 9)]; me.from_pydata(V, [], [tuple(range(len(V)))]); me.materials.append(sheet); o = bpy.data.objects.new('gable', me); bpy.context.collection.objects.link(o); o.parent = E
    lm = N('hot'); em = lm.n('Emission'); em.inputs[0].default_value = (1, .73, .42, 1); em.inputs[1].default_value = 38; lm.t.links.new(em.outputs[0], next(q for q in lm.t.nodes if q.type == 'OUTPUT_MATERIAL').inputs[0]); bpy.ops.mesh.primitive_cone_add(radius1=.34, radius2=.08, depth=.36, vertices=24, end_fill_type='NOTHING'); shade = bpy.context.object; shade.data.materials.append(st); shade.location = (0, 0, -90); bpy.ops.mesh.primitive_circle_add(radius=.27, fill_type='NGON'); bulb = bpy.context.object; bulb.data.materials.append(lm.m); bulb.location = (0, 0, -90)
    for y in np.arange(-7, -D, -8.8):
        for x in (-9, 0, 9):
            z = 8.2; [setattr(q, 'parent', E) or setattr(q, 'location', (x, y, z + dz)) or bpy.context.collection.objects.link(q) for q, dz in ((bpy.data.objects.new('shade', shade.data), .1), (bpy.data.objects.new('bulb', bulb.data), -.06))]; l = bpy.data.lights.new('l', 'SPOT'); l.energy = 420; l.color = (1, .70, .40); l.spot_size = 2.3; l.spot_blend = .8; l.shadow_soft_size = .25; lo = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(lo); lo.parent = E; lo.location = (x, y, z - .12)
    slab('cords', st, [((x, y, 9.6), (.02, .02, 2.6)) for y in np.arange(-7, -D, -8.8) for x in (-9, 0, 9)], E)
    f = N('hfloor'); con = f.pic('hangar_concrete_floor_diff', 5, box=False); con = f.mix(1, con, (.30, .29, .28), 'MULTIPLY'); stain = f.ramp(f.noise((2.4, 3, 1), 8, .62), .5, .68); con = f.mix(f.math('MULTIPLY', stain, .55), con, (.02, .02, .022)); g = f.n('TexCoord'); s = f.n('SeparateXYZ'); f.t.links.new(g.outputs['Object'], s.inputs[0]); yl = f.math('MULTIPLY', f.math('LESS_THAN', f.math('ABSOLUTE', s.outputs[0]), .08), f.ramp(f.noise(.5, 6, .7), .3, .5)); con = f.mix(yl, con, (.5, .30, .03)); jt = f.math('GREATER_THAN', f.math('ABSOLUTE', f.math('SUBTRACT', f.math('FRACT', f.math('DIVIDE', s.outputs[1], 5)), .5)), .4985); con = f.mix(jt, con, (.02, .02, .02))
    wet = f.ramp(f.noise((1.7, 2.3, 1), 6, .6), .42, .62); fm_ = f.out(Base_Color=con, Roughness=f.math('ADD', .10, f.math('MULTIPLY', wet, .38)), Specular_IOR_Level=.5, Normal=f.bump(f.noise(.12, 5, .6), .004, 1)); slab('hfloor', fm_, [((0, -D / 2 + .3, .0), (2 * W, D + .6, .05))], E)
if __name__ == '__main__':
    A, w, s = opt(); SUN = float(A.get('sun', 50)); hi = float(A.get('high', 5)); n = 104; sky('kloppenheim_06_puresky', SUN, .8, (SUN, hi, 9, (1, .55, .26), .6)); apron(); peaks(turn=88, down=6); station(lambda n_, x, y: x < 640 and y > -210 and not (n_ in ('tower', 'deflector')))
    put('tower', (372, 62, 0), 90); P = Vector(eval(A.get('door', '(112,-188)')) + (0,)); face = float(A.get('face', 49)); E = bpy.data.objects.new('hangar', None); bpy.context.collection.objects.link(E); E.location = P; E.rotation_euler = (0, 0, -math.radians(face)); bpy.context.view_layer.update(); M = E.matrix_world.copy(); hangar(E); to = lambda x, y, z=0: tuple(M @ Vector((x, y, z)))
    j = take('peregrine_down'); lo = low(j); j.location = to(-8.6, -11.5, .025 - lo); j.rotation_euler = (0, 0, -math.radians(face)); again(j, to(10.4, -16.5, .025 - lo), -face); k = take('peregrine_down', snowskin); k.location = (0, 0, -500); [again(k, (199, y, -lo), 270) for y in (5, -45, -70, -95, -120, -145)]
    for nm, x, y, t in (('ladder', -5.9, -6.4, 90), ('cart', -12.6, -20, 20), ('genset', 13.4, -9, 90), ('drums', -15, -24, 0), ('crates', 14.6, -26, 15), ('powercart', 4.6, -23.5, 0), ('bombcart', -4.4, -21.5, 90)): put(nm, to(x, y, .025), t - face, snow=0)
    R = np.random.default_rng(5)
    for i, (x, y, v, c) in enumerate(((-.35, -14.2, 1.36, 'walk'), (.75, -14.9, 1.40, 'walk2'), (-1.55, -15.6, 1.34, 'walk2'), (1.75, -16.3, 1.38, 'walk'), (.2, -17.0, 1.33, 'walk'))): walker('pilot', c, to(x, y, .025), face + (R.random() - .5) * 3, v, n, R.random() * 1.1, s=(1.0, .97, 1.02, .985, 1.01)[i])
    c = cam(float(A.get('lens', 32)), focus=float(A.get('focus', 11)), fstop=2.8); ca = eval(A.get('at', '(.55,-27,1.15)')); path(c, lambda o, t, f: look(o, to(ca[0] * .4 - .1, 0, 2.7), to(ca[0] - .06 * t, ca[1] + .75 * t, ca[2] + .05 * t)), n)
    air(k=float(A.get('k', .0016)), H=float(A.get('H', 60)), sun=(SUN, hi), air=eval(A.get('air', '(.16,.19,.27)')), glow=eval(A.get('glow', '(3.6,1.75,.7)')), skip=['hot']); shot(A, s, n)
