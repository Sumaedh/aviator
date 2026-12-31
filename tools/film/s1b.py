# Low and fast over the sea at dawn, toward the mountains of the north coast.  python3 s1b.py tag=t4
from s1 import *; from air import *; from s2 import opt, shot
if __name__ == '__main__':
    A, w, s = opt(); SUN = float(A.get('sun', 40)); hi = float(A.get('high', 5)); n = 132; sky('kloppenheim_06_puresky', float(A.get('skyat', 135)), float(A.get('sky', .7)), (SUN, hi, float(A.get('sune', 9)), (1, .55, .28), .6)); land(HERE + '/dem/l1.npz', landmat()); a, b = eval(A.get('a', '((4800,-5200,16),(1500,-1000,260))')); d = eval(A.get('d', '((-48,60,2.2),(-20,0,4))')); sea(a[:2], size=340, res=22, rep=24, wind=float(A.get('wind', 13)), way=.6)
    c = cam(float(A.get('lens', 32))); go = lambda p, v, t: tuple(p[i] + v[i] * t for i in range(3)); path(c, lambda o, t, f: look(o, go(b, d[1], t), go(a, d[0], t), eval(A.get('roll', '-3')) + 1.1 * t), n)
    air(k=float(A.get('k', .00007)), H=float(A.get('H', 260)), sun=(SUN, hi), air=eval(A.get('air', '(.16,.21,.32)')), glow=eval(A.get('glow', '(3.2,1.6,.7)'))); shot(A, s, n)
