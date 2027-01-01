# Four jets low through the fjord, round a bend and into the sun.  python3 s7.py tag=n1
from base import *; from s1 import landmat, sea, land; from air import *; from s2 import opt, shot; from s4 import shells
W_ = np.load(HERE + '/dem/way.npz'); V = 205
def on(s, d, h):   # a place s metres along the fjord, d to the right of its middle, and which way it runs there
    f = lambda k: float(np.interp(s, W_['s'], W_[k])); a = f('th'); return Vector((f('x') + d * math.cos(a), f('y') - d * math.sin(a), h)), a
bend = lambda s: float(np.interp(s + 30, W_['s'], W_['th']) - np.interp(s - 30, W_['s'], W_['th'])) / 60
if __name__ == '__main__':
    A, w, s = opt(); hi = float(A.get('high', 5.5)); SUN = float(A.get('sun', -46)); n = 115; S0 = float(A.get('s0', 930)); sky('kloppenheim_06_puresky', SUN, float(A.get('sky', .7)), (SUN, hi, float(A.get('sune', 12)), (1, .55, .28), .6)); land(HERE + '/dem/fj.npz', landmat()); m, _ = on(S0 + 700, 0, 0); sea((m.x, m.y), size=340, res=20, rep=20, wind=7, way=.9)
    j = take('peregrine_up'); jets = []
    for i, (b, d, h) in enumerate(eval(A.get('form', '((0,-4,27),(-46,24,33),(-88,-26,30),(-142,14,39))'))):
        o = j if i == 0 else bpy.data.objects.new('j', j.data); i and bpy.context.collection.objects.link(o); r = np.random.default_rng(i + 5).random(5) * 6.28; o.rotation_mode = 'QUATERNION'
        def go(o, t, f, b=b, d=d, h=h, r=r):
            q = S0 + b + V * t; p, a = on(q, d + 2.5 * math.sin(.8 * t + r[0]), h + 1.6 * math.sin(1.1 * t + r[1])); o.location = p; k = bend(q + 26); bank = math.atan(.5 * V * V * k / 9.81) + math.radians(2.5 * math.sin(1.7 * t + r[2]) + 1.1 * math.sin(4.3 * t + r[3])); o.rotation_quaternion = Quaternion((0, 0, 1), -a) @ Quaternion((0, 1, 0), bank) @ Quaternion((1, 0, 0), math.radians(3 + 2.2 * abs(math.sin(bank))))
        path(o, go, n); jets.append(o)
        for q in shells(f'hot{i}_', 5.5, .40, .24, ((1, .86, .66), (1, .42, .12)), float(A.get('fire', 30)), 4, 1.4, 0): q.parent = o; q.location = (0, float(A.get('ny', -7.2)), .06)
    c = cam(float(A.get('lens', 38))); hb = A.get('back', '-196'); wob = lambda t, a: math.sin(t * 6.1 + a) + .6 * math.sin(t * 12.7 + a * 2.3) + .4 * math.sin(t * 27 + a * 5)
    def chase(o, t, f):
        q = S0 + float(hb) + V * t * 1.02; p, a = on(q, float(A.get('cd', 6)), float(A.get('ch', 38)) - 1.2 * t); to, _ = on(S0 + V * t - float(A.get('tb', 25)), float(A.get('td', 0)), float(A.get('th', 48)) - t); look(o, to, p, -math.degrees(math.atan(.5 * V * V * bend(q + 60) / 9.81)) * float(A.get('lean', .38))); g = .0022; o.rotation_quaternion = o.rotation_quaternion @ Quaternion((1, 0, 0), wob(t, 1) * g) @ Quaternion((0, 1, 0), wob(t, 2) * g)
    path(c, chase, n); air(k=float(A.get('k', .00022)), H=float(A.get('H', 220)), sun=(SUN, hi), air=eval(A.get('air', '(.15,.20,.31)')), glow=eval(A.get('glow', '(3.0,1.45,.6)')), skip=[f'hot{i}_{k}' for i in range(4) for k in range(4)]); shot(A, s, n)
