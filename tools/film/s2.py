# The airfield at dawn, in snow.  python3 s2.py tag=b1 [w= spp= f=1,2 all=1]
from base import *; from s1 import landmat; from air import *
SUN = 68
def apron():   # one floor for everything: worn concrete with blown snow on the hard places, a white plain round it
    m = N('floor'); g = m.n('NewGeometry'); p = m.n('SeparateXYZ'); m.t.links.new(g.outputs['Position'], p.inputs[0]); x, y = p.outputs[0], p.outputs[1]
    hard = m.math('MULTIPLY', m.math('MULTIPLY', m.ramp(x, -46, -40), m.math('SUBTRACT', 1, m.ramp(x, 318, 326))), m.math('SUBTRACT', 1, m.ramp(m.math('ABSOLUTE', y), 740, 760)))
    n1, n2, n3 = m.noise((26, 7, 9), 8, .62), m.noise((5, 1.6, 3), 8, .62), m.noise(60, 4)   # the wind comes along x and draws the snow out in streaks
    q = m.math('ADD', m.math('ADD', m.math('MULTIPLY', n1, .6), m.math('MULTIPLY', n2, .32)), m.math('MULTIPLY', n3, .3)); cover = m.math('MAXIMUM', m.ramp(q, .56, .70), m.math('SUBTRACT', 1, hard)); thin = m.math('MULTIPLY', m.ramp(q, .42, .62), .55); cover = m.math('MAXIMUM', cover, thin)
    con = m.pic('hangar_concrete_floor_diff', 6, box=False); con = m.mix(1, con, (.30, .31, .33), 'MULTIPLY'); jx = m.math('LESS_THAN', m.math('ABSOLUTE', m.math('SUBTRACT', m.math('FRACT', m.math('DIVIDE', x, 6)), .5)), .497); jy = m.math('LESS_THAN', m.math('ABSOLUTE', m.math('SUBTRACT', m.math('FRACT', m.math('DIVIDE', y, 6)), .5)), .497); con = m.mix(m.math('MULTIPLY', jx, jy), (.03, .03, .03), con)
    yel = m.math('MULTIPLY', m.math('LESS_THAN', m.math('ABSOLUTE', m.math('SUBTRACT', x, 168)), .11), hard)   # the taxi line, and one into every stand
    for z in (105, 80, 55, 30, 5, -45, -70, -95, -120, -145): yel = m.math('MAXIMUM', yel, m.math('MULTIPLY', m.math('LESS_THAN', m.math('ABSOLUTE', m.math('SUBTRACT', y, z)), .09), m.math('MULTIPLY', m.math('GREATER_THAN', x, 168), m.math('LESS_THAN', x, 212))))
    wh = m.math('MULTIPLY', m.math('LESS_THAN', m.math('ABSOLUTE', x), .3), m.math('LESS_THAN', m.math('FRACT', m.math('DIVIDE', y, 50)), .6)); wh = m.math('MAXIMUM', wh, m.math('LESS_THAN', m.math('ABSOLUTE', m.math('SUBTRACT', m.math('ABSOLUTE', x), 21.5)), .45)); con = m.mix(m.math('MULTIPLY', m.math('MULTIPLY', wh, hard), m.ramp(m.noise(.9, 6, .7), .28, .5)), con, (.62, .63, .62))   # runway paint
    con = m.mix(m.math('MULTIPLY', yel, m.ramp(m.noise(.7, 6, .7), .3, .5)), con, (.55, .33, .03)); sn = m.mix(m.noise(1.7, 7), (.70, .75, .83), (.84, .87, .91)); wet = m.ramp(m.noise(7, 5), .45, .7)
    h = m.math('ADD', m.math('MULTIPLY', cover, .03), m.math('MULTIPLY', m.math('MULTIPLY', m.noise((1.2, .35, .6), 8, .62), cover), .05)); mt = m.out(Base_Color=m.mix(cover, con, sn), Roughness=m.math('ADD', m.math('MULTIPLY', m.math('SUBTRACT', 1, cover), m.math('ADD', .16, m.math('MULTIPLY', wet, .4))), m.math('MULTIPLY', cover, .75)), Normal=m.bump(h, 1.0, 1), Specular_IOR_Level=.4)
    b = bpy.data.meshes.new('floor'); b.from_pydata([(-3e4, -3e4, 0), (3e4, -3e4, 0), (3e4, 3e4, 0), (-3e4, 3e4, 0)], [], [(0, 1, 2, 3)]); b.materials.append(mt); o = bpy.data.objects.new('floor', b); bpy.context.collection.objects.link(o); return o
def peaks(eye=(4800, -5200), at=(185, -130), turn=38, f=HERE + '/dem/l1.npz', down=6):   # the mountains of the coast shot, turned to stand behind the field
    d = np.load(f); X, Y = np.meshgrid(d['x'][::2], d['y'][::2]); Z = d['z'][::2, ::2]; o = grid('land', X, Y, np.where(Z < 3, -60, Z), landmat()); a = -math.radians(turn); R = Matrix.Rotation(a, 4, 'Z'); o.matrix_world = Matrix.Translation((at[0], at[1], -down)) @ R @ Matrix.Translation((-eye[0], -eye[1], 0)); return o
def low(j, k=.002): z = np.empty(len(j.data.vertices) * 3, 'f4'); j.data.vertices.foreach_get('co', z); return np.sort(z.reshape(-1, 3)[:, 2])[int(len(z) / 3 * k)]
def snowskin(name, m):   # a light fall lies on an aircraft that stood out all night
    if m.t.nodes.get('Principled BSDF') and name and 'glass' not in name:
        b = m.b; l = b.inputs['Base Color'].links; c, r, _ = snowy(m, l[0].from_socket if l else tuple(b.inputs['Base Color'].default_value)[:3], b.inputs['Roughness'].default_value if not b.inputs['Roughness'].links else b.inputs['Roughness'].links[0].from_socket, .9, .93); m.set(b, 'Base Color', c); m.set(b, 'Roughness', r)
def opt(): A = dict(a.split('=', 1) for a in sys.argv[1:]); w = int(A.get('w', 960)); return A, w, new(w, int(w / 2.39 / 2) * 2, spp=int(A.get('spp', 16)))
def shot(A, s, n): s.frame_end = n; s.render.use_motion_blur = 'nb' not in A; s.render.motion_blur_shutter = .5; T = time.time(); render(A['tag'], range(1, n + 1, int(A.get('step', 1))) if 'all' in A else eval('[' + A.get('f', '1') + ']'), 'all' not in A)
if __name__ == '__main__':
    A, w, s = opt(); T = time.time(); SUN = float(A.get('sun', 50)); sky('kloppenheim_06_puresky', SUN, .8, (SUN, float(A.get('high', 5)), 9, (1, .55, .26), .6)); apron(); peaks(turn=float(A.get('turn', 88)), down=float(A.get('down', 6))); station(lambda n, x, y: x < 640 and y > -210 and not (n in ('tower', 'deflector')))
    j = take('peregrine_down', snowskin); z = .02 - low(j); print('tyres', z); j.location = (0, 0, -500)
    for y in (105, 80, 55, 30, 5, -45, -70, -95, -120, -145): again(j, (199, y, -low(j)), 270)
    put('tower', (372, 62, 0), 90)
    for q in json.load(open(BASE + 'folk.json'))['all']:
        x, y = q['x'], -(q['z'] + 3200)
        if isinstance(q['who'], str) and 150 < x < 330 and -140 < y < 320: person(q['who'], ['work', 'note', 'wait', 'talk', 'listen', 'low'][int(q['r'] * 6)] if q['who'] != 'pilot' else 'talk', q['r'] * 9, (x, y, 0), -math.degrees(q['ry']), None, q['s'])
    if 'walk' in A:
        for who, x, y, q, f0 in (('pilot', 126.2, -170.6, 1.42, .2), ('pilot', 127.4, -171.6, 1.38, .75)): walker(who, 'walk', (x, y, 0), 47 if who == 'pilot' else 20, q, 108, f0)
    c = cam(float(A.get('lens', 40)), focus=float(A.get('focus', 26)), fstop=4); a, b = eval(A.get('a', '((176,-150,1.5),(192,-100,4.0))')); d = eval(A.get('d', '(0,1.1,0.02)')); n = 108; W = eval(A.get('wind', '(-9,2)')); drift(-60, 330, -260, 120, W, much=float(A.get('much', .5))); air(k=float(A.get('k', .0009)), H=float(A.get('H', 60)), sun=(SUN, float(A.get('high', 5))), glow=eval(A.get('glow', '(3.2,1.7,.75)')), air=eval(A.get('air', '(.22,.26,.36)')), skip=[f'drift{i}' for i in range(5)])
    path(c, lambda o, t, f: look(o, (b[0] + d[0] * t, b[1] + d[1] * t, b[2] + d[2] * t), (a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t)), n); print('built', round(time.time() - T, 1), flush=True); shot(A, s, n)
