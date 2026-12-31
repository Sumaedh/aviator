# The people outdoors, first step: figures and movements out of Microsoft Rocketbox (MIT licence, not in the repository).
#   python3 -I tools/crowd.py figures <Rocketbox/Assets> <work folder> [name ...]    one <name>.arr and <name>.png per figure
#   python3 -I tools/crowd.py clips   <Rocketbox/Assets> <work folder>               clips.arr
# Then: node tools/crowd.mjs <work folder> assets/crowd
# Every man is moved onto one man's bones and every woman onto one woman's, so a movement is kept once for each and heads,
# bodies and helmets of different figures can be put together. Needs bpy, numpy, Pillow.
import bpy, sys, os, glob, json, math
import numpy as np
from collections import defaultdict
from PIL import Image

def store(name, **a):                                                          # arrays in one file: how long the list is, the list, the numbers
    a = {k: np.ascontiguousarray(v) for k, v in a.items()}; at = 0; head = {}
    for k, v in a.items(): head[k] = [v.dtype.str[1:], list(v.shape), at]; at += (v.nbytes + 7) // 8 * 8
    h = json.dumps(head).encode(); h += b' ' * (-(len(h) + 4) % 8)
    with open(f'{OUT}/{name}.arr', 'wb') as f: f.write(len(h).to_bytes(4, 'little') + h); [f.write(v.tobytes() + b'\0' * (-v.nbytes % 8)) for v in a.values()]

MODE, SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
AV, AN = SRC + '/Avatars/', SRC + '/Animations/all_animations_max_motextr_'
G = np.array([[-1., 0, 0], [0, 0, 1], [0, 1, 0]])                            # Blender (faces -y) to the game (faces -z)
BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [s + ' ' + b for s in 'LR' for b in
         ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger02', 'Finger1', 'Finger11', 'Finger2', 'Finger21', 'Thigh', 'Calf', 'Foot', 'Toe0')]
AT = {b: i for i, b in enumerate(BONES)}
# fingers that follow another one: ring and little finger go with the middle one
LIKE = {**{f'{s} Finger{n}': f'{s} Finger2' for s in 'LR' for n in '34'}, **{f'{s} Finger{n}{k}': f'{s} Finger21' for s in 'LR' for n in '34' for k in '12'},
        **{f'{s} Finger22': f'{s} Finger21' for s in 'LR'}, **{f'{s} Finger12': f'{s} Finger11' for s in 'LR'}, **{f'{s} Finger01': f'{s} Finger0' for s in 'LR'}}

def fresh(path):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=path)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')
def short(n): return n.replace('Bip01 ', '')
def home(b):                                                                  # which of the bones we keep a bone belongs to
    while b:
        n = short(b.name); n = LIKE.get(n, n)
        if n in AT: return AT[n]
        b = b.parent
    return 0
def parents(arm):
    out = []
    for b in BONES:
        p = arm.data.bones['Bip01 ' + b].parent
        while p and short(p.name) not in AT: p = p.parent
        out.append(AT[short(p.name)] if p else -1)
    return out
def rest(arm):
    W = np.array(arm.matrix_world); return np.array([W @ np.array(arm.data.bones['Bip01 ' + b].matrix_local) for b in BONES])

def unit(M):                                                                  # turns only, without the centimetres
    R = M[..., :3, :3]; return R / np.linalg.norm(R, axis=-2, keepdims=True)
def ref(sex):
    p = f'{OUT}/ref_{sex}.npz'
    if not os.path.exists(p):
        arm = fresh(glob.glob(AV + ('Professions/Construction_Male_08' if sex == 'm' else 'Adults/Female_Adult_05') + '/Export/*.fbx')[0])
        for o in bpy.data.objects: o.animation_data_clear()
        bpy.context.view_layer.update(); B = rest(arm); np.savez(p, B=B, parent=parents(arm))
    d = np.load(p); return d['B'], d['parent']

# ---- figures
SLOT = {'body': (0, 0, 648, 648), 'head': (0, 648, 648, 376), 'x1': (648, 0, 376, 512), 'x2': (648, 512, 376, 512)}
POLICE, SOLDIER, SAILOR = 'Professions/Police_Male_02', 'Professions/Military_Male_01', 'Professions/Military_Male_02'
H7, H8 = 'Professions/Construction_Male_07', 'Professions/Construction_Male_08'
def near(c, x, y, z): return abs(abs(c[0]) - x) < .03 and abs(c[1] - y) < .03 and abs(c[2] - z) < .03
def cup(V, lo, hi):                                                           # the ear defenders, grown to the size a flight deck wears
    c = (lo + hi) / 2; s = np.sign(c[0]); V = (V - c) * [1.5, 1.42, 1.38] + c; V[:, 0] += s * .021; V[:, 2] -= .004; return V
def down(V, lo, hi, a=math.radians(31)):                                      # goggles from the brow over the eyes
    y, z = V[:, 1] + .02, V[:, 2] - 1.70; V = V.copy(); V[:, 1] = y * math.cos(a) - z * math.sin(a) - .02 - .004; V[:, 2] = y * math.sin(a) + z * math.cos(a) + 1.70; return V
SUIT = (POLICE, 'body', 'body', lambda n, lo, hi: not (n == 96 and hi[2] < .8), None)     # without the holster on the thigh
CUPS = (SOLDIER, 'equipment', 'x2', lambda n, lo, hi: n > 250 and near((lo + hi) / 2, .089, -.009, 1.66), lambda n, V, lo, hi: cup(V, lo, hi))
MIC = (SOLDIER, 'equipment', 'x2', lambda n, lo, hi: n in (62, 49) and lo[2] > 1.6, None)
def helm(lower): return (POLICE, 'helmet', 'x1', None, (lambda n, V, lo, hi: down(V, lo, hi) if n == 366 else V) if lower else None)
def crew(head, lower): return dict(sex='m', kind='crew', parts=[SUIT, (head, 'head', 'head', None, None), helm(lower), CUPS, MIC])
def town(f, sex, **k): return dict(sex=sex, kind='town', parts=[(f, 'body', 'body', None, None), (f, 'head', 'head', None, None), (f, 'opacity', 'x1', None, None)], **k)
FIG = {
    'crew1': crew(POLICE, True), 'crew2': crew(SOLDIER, False), 'crew3': crew(H8, True), 'crew4': crew(H7, False),
    'pilot': dict(sex='m', kind='pilot', parts=[SUIT, (H7, 'head', 'head', None, None)]),
    'sailor': dict(sex='m', kind='sailor', parts=[(SAILOR, 'body', 'body', None, None), (SAILOR, 'head', 'head', None, None)]),
    'airman': dict(sex='m', kind='airman', parts=[(SAILOR, 'body', 'body', None, None), (SAILOR, 'head', 'head', None, None), CUPS]),
    'fitter': dict(sex='m', kind='fitter', parts=[(H8, 'body', 'body', None, None), (H8, 'head', 'head', None, None), CUPS]),
    'docker': dict(sex='m', kind='docker', parts=[(H7, 'body', 'body', None, None), (H7, 'head', 'head', None, None), (H7, 'helmet', 'x1', None, None)]),
    'fireman': dict(sex='m', kind='fireman', parts=[('Professions/Fire_Male_03', p, s, None, None) for p, s in (('body', 'body'), ('head', 'head'), ('helmet', 'x1'))]),
    **{f'f{n:02d}': town(f'Adults/Female_Adult_{n:02d}', 'f') for n in (1, 5, 7, 8, 9, 11, 13)},
    **{f'm{n:02d}': town(f'Adults/Male_Adult_{n:02d}', 'm') for n in (1, 2, 4, 6, 7, 9, 14, 17, 18)},
    'suit': town('Professions/Business_Male_02', 'm'), 'lady': town('Professions/Business_Female_01', 'f'),
}

def pieces(V, F):
    par = np.arange(len(V))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for a, b, c in F: par[find(b)] = find(a); par[find(c)] = find(a)
    C = defaultdict(list)
    for i, f in enumerate(F): C[find(f[0])].append(i)
    return [np.array(x) for x in C.values()]

def load(folder, part, keep, bend, B, cache={}):
    if cache.get('is') != folder:
        cache.clear(); cache['is'] = folder; arm = fresh(glob.glob(AV + folder + '/Export/*.fbx')[0])
        for o in bpy.data.objects: o.animation_data_clear()
        bpy.context.view_layer.update(); cache['arm'] = arm; cache['me'] = next(o for o in bpy.data.objects if o.type == 'MESH')
    arm, ob = cache['arm'], cache['me']; me = ob.data; me.calc_loop_triangles(); M = np.array(ob.matrix_world); n = len(me.vertices)
    mats = [i for i, m in enumerate(me.materials) if m.name.split('.')[0].endswith('_' + part)]
    if not mats: return None
    V = np.empty(n * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    T = [t for t in me.loop_triangles if t.material_index in mats]; F = np.array([t.vertices[:] for t in T]); L = np.array([t.loops[:] for t in T])
    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    N = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3) @ np.linalg.inv(M[:3, :3])  # inverse transpose, as rows
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    own = [home(arm.data.bones.get(g.name)) if arm.data.bones.get(g.name) else 0 for g in ob.vertex_groups]
    W = np.zeros((n, len(BONES)))
    for v in me.vertices:
        for g in v.groups: W[v.index, own[g.group]] += g.weight
    W /= W.sum(1, keepdims=True) + 1e-9
    X = B @ np.linalg.inv(rest(arm)); V = np.einsum('vb,bij,vj->vi', W, X[:, :3, :3], V) + W @ X[:, :3, 3]     # onto the bones everyone shares
    ok = np.ones(len(F), bool)
    if keep or bend:
        for c in pieces(V, F):
            vs = np.unique(F[c]); lo, hi = V[vs].min(0), V[vs].max(0)
            if keep and not keep(len(c), lo, hi): ok[c] = False
            elif bend: V[vs] = bend(len(c), V[vs], lo, hi)
    pic = glob.glob(AV + folder + f'/Textures/*_{part}_color*.tga'); im = Image.open(pic[0]) if pic else None
    return V, F[ok], uv[L[ok]], N[L[ok]], W, im

def shape(t, w, h):                                                            # the texels of a triangle and where in it each one is
    lo = np.floor(t.min(0) - .5).astype(int); hi = np.ceil(t.max(0) + .5).astype(int); lo = np.maximum(lo, 0); hi = np.minimum(hi, [w - 1, h - 1])
    if (hi < lo).any(): return None
    gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); p = np.stack([gx.ravel() + .5, gy.ravel() + .5], 1)
    d = (t[1, 1] - t[2, 1]) * (t[0, 0] - t[2, 0]) + (t[2, 0] - t[1, 0]) * (t[0, 1] - t[2, 1])
    if abs(d) < 1e-9: return None
    a = ((t[1, 1] - t[2, 1]) * (p[:, 0] - t[2, 0]) + (t[2, 0] - t[1, 0]) * (p[:, 1] - t[2, 1])) / d
    b = ((t[2, 1] - t[0, 1]) * (p[:, 0] - t[2, 0]) + (t[0, 0] - t[2, 0]) * (p[:, 1] - t[2, 1])) / d
    far = abs(d) / (np.linalg.norm(t[[2, 0, 1]] - t[[1, 2, 0]], axis=1) + 1e-9)     # height over each side, in texels
    k = np.stack([a, b, 1 - a - b], 1); ok = (k * far > -.8).all(1); return gx.ravel()[ok], gy.ravel()[ok], np.clip(k[ok], 0, 1)

def fill(rgb, m):                                                              # spread the colours over the empty places between the pieces
    if min(m.shape) < 2: return rgb * (m[..., None] > 0) + (rgb[m > 0].mean(0) if (m > 0).any() else 0) * (m[..., None] <= 0)
    h, w = (m.shape[0] + 1) // 2 * 2, (m.shape[1] + 1) // 2 * 2; r = np.pad(rgb, ((0, h - m.shape[0]), (0, w - m.shape[1]), (0, 0)), 'edge'); k = np.pad(m, ((0, h - m.shape[0]), (0, w - m.shape[1])), 'edge')
    s = (r * k[..., None]).reshape(h // 2, 2, w // 2, 2, -1).sum((1, 3)); q = k.reshape(h // 2, 2, w // 2, 2).sum((1, 3)); low = fill(s / np.maximum(q, 1e-6)[..., None], np.minimum(q, 1))
    up = low.repeat(2, 0).repeat(2, 1)[:m.shape[0], :m.shape[1]]; return rgb * m[..., None] + up * (1 - m[..., None])

lum = lambda c: c @ np.array([.3, .59, .11])
def smooth(a, b, x): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def cloth(px, to, soft=1.0):                                                   # dye: keep the folds, change the colour
    l = lum(px); g = l / (np.median(l) + 1e-4); return np.clip(np.array(to) * (1 + (np.clip(g, 0, 2.6) - 1) * soft)[..., None], 0, 1)

def paint(kind, slot, src, c, a, P, bone):                                     # c colours, a the mask of cloth that takes a role's colour, P place on the body, bone who moves it
    up = np.isin(bone, [AT[b] for b in ('Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L Clavicle', 'R Clavicle', 'L UpperArm', 'R UpperArm', 'L Forearm', 'R Forearm')])
    leg = np.isin(bone, [AT[b] for b in ('Pelvis', 'L Thigh', 'R Thigh', 'L Calf', 'R Calf')]); foot = np.isin(bone, [AT[b] for b in ('L Foot', 'R Foot', 'L Toe0', 'R Toe0')])
    x, y, z = P[..., 0], P[..., 1], P[..., 2]                                  # x to the left hand, y backwards, z up
    if kind in ('crew', 'pilot') and slot == 'body':
        c = patch(c, P)
        arm = np.isin(bone, [AT[b] for b in ('L UpperArm', 'R UpperArm', 'L Forearm', 'R Forearm')]); vest = up & ~arm & (P[..., 3] > 5000); hand = lum(c) > .42
        belt = z < 1.03
        if kind == 'crew':
            g = np.where(arm[..., None], cloth(c, (.5, .5, .5), .8), cloth(c, (.47, .47, .47), .62)); k = (arm | vest) & (z > 1.0) & ~(hand & arm)
            c = np.where(k[..., None], g, c); a = np.where(k, 1., a)
            tape = vest & (np.abs(z - 1.235) < .024) | arm & (np.abs(np.abs(x) - .415) < .02) & (z > .8)      # reflective tape round the chest and the arms
            c = np.where(tape[..., None], np.clip(.66 + (lum(c)[..., None] - .5) * .5, 0, 1), c); a = np.where(tape, 0., a)
            c = np.where((leg & ~k & (z > .12))[..., None], cloth(c, (.085, .105, .16), 1.1), c)                # navy trousers
        else:
            suit = (arm & ~hand) | leg & (z < .99); c = np.where(suit[..., None], cloth(c, (.29, .31, .20), .95), c); v = vest & ~belt; c = np.where(v[..., None], cloth(c, (.2, .22, .15), 1.2), c)
        c = np.where(foot[..., None], cloth(c, (.10, .085, .07), 1.1), c)
    if kind == 'crew' and slot == 'x1':                                       # the shell of the helmet takes the colour; goggles and straps stay
        shell = (z > 1.655) & (P[..., 3] == 618); c = np.where(shell[..., None], cloth(c, (.52, .52, .52), .55), c); a = np.where(shell, 1., a)
    if kind == 'crew' and slot == 'head' and src == POLICE:                   # a scarf in the deck's own colours is enough: a warmer black
        pass
    if slot == 'x2' and kind in ('crew', 'airman', 'fitter'): c = c * [.62, .62, .62] if kind != 'fitter' else cloth(c, (.45, .08, .06), 1.)
    if kind in ('sailor', 'airman') and slot == 'body': c = flags(c, P)
    if kind == 'sailor' and (slot == 'body' or slot == 'head'):               # the same pattern in the navy's blues
        boots = foot | (z < .26) & (c[..., 0] - c[..., 2] > .05) | (z < .13); grey = np.abs(c.max(-1) - c.min(-1)) < .16 if slot == 'body' else (P[..., 3] == 366)
        k = grey & ~boots; l = lum(c)[..., None]; blue = np.array([.55, .68, .98]) * (l * .78 - .06); c = np.where(k[..., None], np.clip(blue, .02, 1), c)
        if slot == 'body': c = np.where(boots[..., None], cloth(c, (.07, .065, .06), 1.1), c)
    if kind == 'fitter' and slot == 'body':
        pass
    return c, a
def patch(c, P):                                                              # no lettering: cover it with the cloth beside it
    yellow = (c[..., 0] - c[..., 2] > .10) & (c[..., 0] > .25) & (P[..., 2] > 1.05) & (np.abs(P[..., 0]) < .25)
    if not yellow.any(): return c
    yy, xx = np.nonzero(yellow); out = c.copy(); h, w = yellow.shape; done = np.zeros_like(yellow)
    for y, x in zip(yy, xx):                                                  # boxes round what was found, grown a little
        done[max(0, y - 5):y + 6, max(0, x - 6):x + 7] = True
    ys, xs = np.nonzero(done); out[ys, xs] = c[np.clip(ys + int(h * .055), 0, h - 1), xs]
    still = done & (out[..., 0] - out[..., 2] > .08); out[still] = np.median(c[done & ~yellow], 0); return out
def flags(c, P):                                                              # badges on the sleeves and chest go under more of the same pattern
    b = ((np.abs(P[..., 0]) > .20) & (P[..., 2] > 1.27) & (P[..., 2] < 1.46)) | ((P[..., 2] > 1.27) & (P[..., 2] < 1.40) & (P[..., 1] < -.06) & (np.abs(P[..., 0]) < .16))
    b &= (np.abs(c.max(-1) - c.min(-1)) > .13) | (lum(c) < .17); g = np.zeros_like(b)
    for dy in range(-4, 5):
        for dx in range(-4, 5): g |= np.roll(np.roll(b, dy, 0), dx, 1)
    out = c.copy(); ys, xs = np.nonzero(g); h, w = g.shape
    for dy in (.075, -.075, .12, -.12):
        q = np.clip(ys + int(h * dy), 0, h - 1); good = ~g[q, xs] & (lum(c[q, xs]) > .2); out[ys[good], xs[good]] = c[q[good], xs[good]]; ys, xs = ys[~good], xs[~good]
    return out

def figure(name):
    f = FIG[name]; B, par = ref(f['sex']); pic = np.zeros((1024, 1024, 4), np.float32); pic[..., 3] = .5; ALL = []; fills = {}
    for src, part, slot, keep, bend in f['parts']:
        got = load(src, part, keep, bend, B)
        if got is None: continue
        V, F, uv, N, W, im = got; x0, y0, w, h = SLOT[slot]; top = W.argmax(1); size = np.zeros(len(F))
        for c in pieces(V, F): size[c] = len(c)
        uv = uv - np.floor(uv.reshape(-1, 6)[:, None, :].reshape(-1, 3, 2).mean(1, keepdims=True))
        st = fills.setdefault((slot, src), dict(m=np.zeros((h, w), np.float32), P=np.zeros((h, w, 4), np.float32), bone=np.zeros((h, w), int), im=im, part=part))
        if len(st['m']) and st['im'] is not im and im is not None: st['im'] = im
        for i, t in enumerate(F):
            s = shape(np.stack([uv[i, :, 0] * w, (1 - uv[i, :, 1]) * h], 1), w, h)
            if s is None: continue
            gx, gy, k = s; st['m'][gy, gx] = 1; st['P'][gy, gx, :3] = k @ V[t]; st['P'][gy, gx, 3] = size[i]; st['bone'][gy, gx] = np.bincount(top[t]).argmax()
        A = np.empty((len(F) * 3, 5)); A[:, 0] = F.ravel(); A[:, 1:3] = np.round(uv.reshape(-1, 2) * 4096) / 4096; A[:, 3:] = np.round(N.reshape(-1, 3)[:, :2] * 6)
        _, first, inv = np.unique(A, axis=0, return_index=True, return_inverse=True); vi = F.ravel()[first]; u = uv.reshape(-1, 2)[first]
        U = np.stack([(x0 + np.clip(u[:, 0], .002, .998) * w) / 1024, (y0 + np.clip(1 - u[:, 1], .002, .998) * h) / 1024], 1)
        ALL.append((V[vi] @ G.T, N.reshape(-1, 3)[first] @ G.T, U, W[vi], inv.reshape(-1, 3), part))
    for (slot, src), st in fills.items():
        x0, y0, w, h = SLOT[slot]; im = st['im']; hole = None
        if im.mode == 'RGBA': hole = np.asarray(im.getchannel('A').resize((w, h), Image.BOX), np.float32) / 255
        c = np.asarray(im.convert('RGB').resize((w, h), Image.BOX), np.float32) / 255
        if hole is not None:                                                   # hair: the colour behind the holes comes from the hair itself
            big = np.asarray(im, np.float32) / 255; s = (big[..., :3] * big[..., 3:] * 255).astype(np.uint8); c = np.asarray(Image.fromarray(s).resize((w, h), Image.BOX), np.float32) / 255 / np.maximum(hole, .02)[..., None]
        a = np.zeros((h, w), np.float32); c, a = paint(f['kind'], slot, src, c.astype(np.float32), a, st['P'], st['bone'])
        if f['kind'] == 'town' and slot == 'body': a = dye(name, c, st)
        m = st['m'] if hole is None else np.minimum(st['m'], (hole > .3)); c = fill(np.clip(c, 0, 1), m); al = .5 + .5 * a
        if hole is not None: al = np.where(st['m'] > 0, .5 * smooth(.12, .6, hole), 0)
        old = pic[y0:y0 + h, x0:x0 + w]; part2 = len([k for k in fills if k[0] == slot]) > 1 and (slot, src) != next(k for k in fills if k[0] == slot)
        k = (st['m'] > 0)[..., None] if part2 else np.ones((h, w, 1), bool); pic[y0:y0 + h, x0:x0 + w] = np.where(k, np.dstack([c, al]), old)
    o = 0; V, N, U, W, F, K = [], [], [], [], [], []
    for v, n, u, w, t, part in ALL: V.append(v); N.append(n); U.append(u); W.append(w); F.append(t + o); K.append(np.full(len(t), 1 if part == 'opacity' else 0)); o += len(v)
    V, N, U, W, F, K = (np.concatenate(x) for x in (V, N, U, W, F, K))
    J = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, J, 1); w /= w.sum(1, keepdims=True)
    Image.fromarray((np.clip(pic, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.png')
    top = np.asarray(pic[..., 3] > .75); mean = float(np.median(lum(pic[..., :3])[top])) if top.any() else .5
    store(name, V=V.astype(np.float32), N=N.astype(np.float32), U=U.astype(np.float32), J=J.astype(np.uint8), W=w.astype(np.float32), F=F.astype(np.uint32), K=K.astype(np.uint8), info=np.array([f['sex'] == 'f', mean], np.float32))
    print('FIG', name, 'verts', len(V), 'tris', len(F), 'height %.3f' % V[:, 1].max(), 'mean %.2f' % mean, flush=True)

def dye(name, c, st):                                                          # clothes above the belt that may be another colour on another person
    top = np.isin(st['bone'], [AT[b] for b in ('Spine1', 'Spine2', 'L Clavicle', 'R Clavicle', 'L UpperArm', 'R UpperArm')]); leg = np.isin(st['bone'], [AT[b] for b in ('L Thigh', 'R Thigh', 'L Calf', 'R Calf')])
    may = top | np.isin(st['bone'], [AT[b] for b in ('Spine', 'Neck', 'L Forearm', 'R Forearm', 'Pelvis')]); in_ = st['m'] > 0; hand = np.isin(st['bone'], [AT[b] for b in ('L Hand', 'R Hand')])
    look = lambda q: np.concatenate([np.stack([q[..., 0] - q[..., 1], q[..., 1] - q[..., 2]], -1) / (lum(q)[..., None] + .1), lum(q)[..., None] * .5], -1)
    mid = [look(np.median(c[k & in_], 0)) for k in (top, leg, hand)]; q = look(c); d = np.stack([np.linalg.norm(q - m, axis=-1) for m in mid], -1)
    return np.where(may & in_ & (d.argmin(-1) == 0) | leg & in_ & (d[..., 0] < .45 * d[..., 1]) & (st['P'][..., 2] > .62), 1., 0.)


# ---- movements. A pose is the place of the pelvis and, for each bone, how far it has turned from the pose the figures were made in.
FPS = 30
def turn(axis, a):
    x, y, z = np.asarray(axis, float) / (np.linalg.norm(axis) + 1e-12); c, s = math.cos(a), math.sin(a); t = 1 - c
    return np.array([[t*x*x + c, t*x*y - s*z, t*x*z + s*y], [t*x*y + s*z, t*y*y + c, t*y*z - s*x], [t*x*z - s*y, t*y*z + s*x, t*z*z + c]])
def quat(M):
    M = np.asarray(M); t = np.einsum('...ii', M); q = np.stack([np.sqrt(np.maximum(0, 1 + M[..., 0, 0] - M[..., 1, 1] - M[..., 2, 2])), np.sqrt(np.maximum(0, 1 - M[..., 0, 0] + M[..., 1, 1] - M[..., 2, 2])),
        np.sqrt(np.maximum(0, 1 - M[..., 0, 0] - M[..., 1, 1] + M[..., 2, 2])), np.sqrt(np.maximum(0, 1 + t))], -1) / 2
    q[..., 0] *= np.where(M[..., 2, 1] < M[..., 1, 2], -1, 1); q[..., 1] *= np.where(M[..., 0, 2] < M[..., 2, 0], -1, 1); q[..., 2] *= np.where(M[..., 1, 0] < M[..., 0, 1], -1, 1)
    return q / np.linalg.norm(q, axis=-1, keepdims=True)
def mat(q):
    x, y, z, w = np.moveaxis(np.asarray(q), -1, 0)
    return np.stack([np.stack([1 - 2*(y*y + z*z), 2*(x*y - z*w), 2*(x*z + y*w)], -1), np.stack([2*(x*y + z*w), 1 - 2*(x*x + z*z), 2*(y*z - x*w)], -1), np.stack([2*(x*z - y*w), 2*(y*z + x*w), 1 - 2*(x*x + y*y)], -1)], -2)
def mix(A, B, k):                                                             # between two sets of turns
    a, b = quat(A), quat(B); b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); k = np.asarray(k)[..., None] if np.ndim(k) else k; q = a * (1 - k) + b * k
    return mat(q / np.linalg.norm(q, axis=-1, keepdims=True))
def frame(a, b): a = a / np.linalg.norm(a); b = b - a * (a @ b); b = b / np.linalg.norm(b); return np.stack([a, b, np.cross(a, b)], 1)

class Rig:
    def __init__(r, sex):
        r.sex = sex; B, r.par = ref(sex); r.j = B[:, :3, 3]; r.R = unit(B); r.kids = [[k for k in range(len(BONES)) if r.under(k, b)] for b in range(len(BONES))]
    def under(r, k, b):
        while k >= 0:
            if k == b: return True
            k = r.par[k]
        return False
    def place(r, p, A):                                                       # where the joints are
        out = np.zeros((len(BONES), 3)); out[0] = p
        for b in range(1, len(BONES)): q = r.par[b]; out[b] = out[q] + A[q] @ (r.j[b] - r.j[q])
        return out
    def swing(r, A, b, X):
        for k in r.kids[AT[b]]: A[k] = X @ A[k]
    def bend(r, A, fwd=0, side=0, yaw=0, head=0):                             # the back: forward, to the left, turned to the left (radians); head lifts or drops by itself
        X = turn([0, 0, 1], yaw / 2) @ turn([0, 1, 0], side / 2) @ turn([1, 0, 0], fwd / 2)
        for b in ('Spine1', 'Spine2'): r.swing(A, b, X)
        if head: r.swing(A, 'Neck', turn([1, 0, 0], head * .4)); r.swing(A, 'Head', turn([1, 0, 0], head * .6))
    def arm(r, p, A, s, hand, pole, f, n, grip='flat', k=1.0, from_=None, lift=.35):   # put a hand somewhere: hand from the shoulder (or a place in the world), pole where the elbow goes, f the way the fingers point, n the way the palm looks
        N = lambda b: AT[s + ' ' + b]; sg = 1 if s == 'L' else -1; old = A.copy(); U, E, H = N('UpperArm'), N('Forearm'), N('Hand')
        J = r.place(p, A); tgt = np.asarray(hand, float) + (J[U] if from_ is None else 0); up = max(0, (tgt - J[U])[2] / .6)
        if lift: r.swing(A, s + ' Clavicle', turn([0, -1, 0], -sg * lift * up * -1)); J = r.place(p, A)
        a, b = np.linalg.norm(r.j[E] - r.j[U]), np.linalg.norm(r.j[H] - r.j[E]); d = tgt - J[U]; L = np.linalg.norm(d); D = d / L; L = min(L, (a + b) * .998)
        ca = (a*a + L*L - b*b) / (2*a*L); po = np.asarray(pole, float); po = po - D * (D @ po); po /= np.linalg.norm(po); el = D * a * ca + po * a * math.sqrt(max(0, 1 - ca*ca)); wr = D * L
        n0 = np.cross(r.j[E] - r.j[U], r.j[H] - r.j[E]); n1 = np.cross(el, wr - el); n1 = n1 if np.linalg.norm(n1) > 1e-6 else np.cross(D, po)
        A[U] = frame(el, n1) @ frame(r.j[E] - r.j[U], n0).T; A[E] = frame(wr - el, n1) @ frame(r.j[H] - r.j[E], n0).T
        f0 = r.j[N('Finger2')] - r.j[H]; t0 = r.j[N('Finger0')] - r.j[H]; p0 = np.cross(f0, t0) * sg; f, n = np.asarray(f, float), np.asarray(n, float); A[H] = frame(f, n) @ frame(f0, p0).T
        ax = (wr - el) / np.linalg.norm(wr - el); v = lambda M: (lambda q: q - ax * (q @ ax))(M @ t0); a1, a2 = v(A[E]), v(A[H]); th = math.atan2(ax @ np.cross(a1, a2), a1 @ a2)
        A[E] = turn(ax, np.clip(th, -2, 2) * .6) @ A[E]
        F = frame(f, n); curl = lambda q: turn(np.cross(F[:, 0], F[:, 1]), math.radians(q)); out = turn(F[:, 1], math.radians(1)); th0 = F[:, 0] * 1.; thumb = A[H] @ (r.j[N('Finger02')] - r.j[N('Finger0')]); side = np.cross(F[:, 1], F[:, 0]) * -sg * -1
        q = dict(flat=(4, 8, 4, 8), relax=(22, 45, 28, 55), fist=(72, 165, 76, 170), thumb=(72, 165, 76, 170), point=(0, 3, 76, 170))[grip]
        A[N('Finger1')] = curl(q[0]) @ A[H]; A[N('Finger11')] = curl(q[1]) @ A[H]; A[N('Finger2')] = curl(q[2]) @ A[H]; A[N('Finger21')] = curl(q[3]) @ A[H]
        want = dict(flat=thumb, relax=thumb, fist=F[:, 0] * .5 + F[:, 1] * .9, point=F[:, 0] * .5 + F[:, 1] * .9, thumb=side * sg * -1 if False else A[H] @ (t0 - f0 * (f0 @ t0) / (f0 @ f0)))[grip]
        w = np.cross(thumb, want); s_ = np.linalg.norm(w); g = turn(w, math.atan2(s_, thumb @ want)) if s_ > 1e-6 else np.eye(3); A[N('Finger0')] = g @ A[H]; A[N('Finger02')] = (g if grip != 'fist' else turn(w, .5) @ g) @ A[H]
        if k < 1:
            q = [b for b in r.kids[N('Clavicle')]]; A[q] = mix(old[q], A[q], k)

RAW = {}
def raw(rig, name, walk=False):                                               # a recorded movement, put onto our bones; with walk, without the way it covers
    if name not in RAW:
        arm = fresh(glob.glob(AN + '*/' + name + '.max.fbx')[0]); S = bpy.context.scene; a, b = (int(v) for v in max((x.frame_range for x in bpy.data.actions), key=lambda q: q[1] - q[0])); P, Q = [], []
        for t in range(a, b + 1):
            S.frame_set(t); W = np.array(arm.matrix_world); M = np.array([W @ np.array(arm.pose.bones['Bip01 ' + n].matrix) for n in BONES]); P.append(M[0, :3, 3]); Q.append(unit(M))
        P, Q = np.array(P), np.array(Q); hip = ref(name[0])[0][0, 2, 3]
        arm.animation_data_clear(); RAW[name] = (P, Q)
    P, Q = RAW[name]; A = Q @ np.swapaxes(rig.R, -1, -2)[None]; P = P.copy(); way = 0
    if walk: d = P[-1] - P[0]; way = np.linalg.norm(d[:2]); P -= np.linspace(0, 1, len(P))[:, None] * d * [1, 1, 0]; P[:, :2] -= P[:, :2].mean(0)
    else: P[:, :2] -= P[0, :2] if name.endswith(('_in', '_out')) else P[:, :2].mean(0)
    return P, A, way
def at(clip, t, loop=True): P, A = clip[:2]; i = int(round(t * FPS)); i = i % (len(P) - 1) if loop else min(i, len(P) - 1); return P[i].copy(), A[i].copy()
def ease(a, b, t): return float(smooth(a, b, np.float64(t)))

CLIPS = {}
def keep(rig, name, P, A, fps, loop=True, way=0, src=FPS):                     # resample and store; a loop ends on its first pose
    T = (len(P) - 1) / src; n = max(2, int(round(T * fps))); t = np.linspace(0, len(P) - 1, n + 1); i = np.minimum(t.astype(int), len(P) - 2); k = t - i
    p = P[i] * (1 - k[:, None]) + P[i + 1] * k[:, None]; a = mix(A[i], A[i + 1], k[:, None])
    if loop: p[-1], a[-1] = p[0], a[0]
    CLIPS[rig.sex + name] = dict(P=p, A=a, fps=n / T, loop=loop, way=way / T, sex=rig.sex); print('CLIP', rig.sex + name, n + 1, 'rows %.1f s' % T, 'speed %.2f' % (way / T), flush=True)
def cut(c, a, b, fade=.6):                                                    # a stretch out of a long one, its end led into its beginning
    P, A = c[0], c[1]; i, j, m = int(a * FPS), int(b * FPS), int(fade * FPS); P1, A1 = P[i:j + 1].copy(), A[i:j + 1].copy(); n = len(P1)
    for q in range(m + 1):
        k = float(smooth(0, 1, np.float64(q / m))); z = n - 1 - m + q; b0 = max(0, i - m + q); P1[z] = P1[z] * (1 - k) + P[b0] * k; A1[z] = mix(A1[z], A[b0], k)
    return P1, A1

def signals(rig):
    r = rig; idle = raw(r, 'm_idle_neutral_02'); low = raw(r, 'm_crouch_idle'); down_ = raw(r, 'm_crouch_in'); I = lambda t: at(idle, t)
    def make(name, T, fps, fn, loop=True):
        ps = [fn(q / FPS) for q in range(int(T * FPS) + 1)]; keep(r, name, np.array([p for p, _ in ps]), np.array([a for _, a in ps]), fps, loop)
    w = 2 * math.pi
    def still(t, T): p, A = I(2 + .8 * math.sin(w * t / T)); return p, A       # the body never quite stands still
    if r.sex == 'm':
        def hold(t):                                                          # stay where you are: both fists up
            p, A = still(t, 4); s = .015 * math.sin(w * t / 2)
            for q, x in (('L', 1), ('R', -1)): r.arm(p, A, q, [x * .16, -.10, .47 + s], [x, -.1, -.2], [-x * .25, 0, 1], [0, -1, 0], 'fist')
            return p, A
        make('hold', 4, 8, hold)
        def beckon(t):                                                        # come ahead: forearms wave from upright back past the head
            p, A = still(t, 1.1); c = .5 - .5 * math.cos(w * t / 1.1); r.bend(A, .03 * c)
            for q, x in (('L', 1), ('R', -1)):
                an = math.radians(-32 + 72 * c); d = np.array([-x * .10, math.sin(an), math.cos(an)]); e = np.array([x * .235, -.10, .10]); r.arm(p, A, q, e + d * .27, [x, -.05, -.45], [d[0], math.sin(an + .35 - .5 * c), math.cos(an + .35 - .5 * c)], [0, math.cos(an), -math.sin(an)], 'flat')
            return p, A
        make('beckon', 1.1, 14, beckon)
        def spool(t):                                                         # full power: a finger going round over the head, the other hand held out to the pilot
            p, A = still(t, 1); a = w * t; r.arm(p, A, 'R', [-.10 + .10 * math.cos(a), -.10 + .10 * math.sin(a), .50], [-1, .1, -.1], [.18 * math.cos(a), .18 * math.sin(a) - .1, 1], [0, -1, .1], 'point')
            r.arm(p, A, 'L', [.40, -.33, .10], [.2, .3, -1], [.6, -.5, .62], [.5, -.86, 0], 'flat'); return p, A
        make('spool', 1, 14, spool)
        def thumbs(t):
            p, A = still(t, 4); s = .02 * math.sin(w * t / 2); r.arm(p, A, 'R', [-.13, -.16, .49 + s], [-1, .2, -.3], [.75, -.55, .12], [.1, .2, -1] if False else [.55, .8, 0], 'thumb'); return p, A
        make('thumbs', 4, 8, thumbs)
        def salute(t):
            p, A = still(t, 4); J = r.place(p, A); h = J[AT['Head']]; r.arm(p, A, 'R', h + [-.135, -.125, .115], [-1, -.35, -.25], [.72, -.18, .60], [.25, -.55, -.62], 'flat', from_=1, lift=.1)
            r.arm(p, A, 'L', [.10, .0, -.53], [.3, 1, 0], [0, -.05, -1], [-1, 0, 0], 'relax'); return p, A
        make('salute', 4, 8, salute)
        def aim(t):                                                           # this way: one arm out, the other waves on
            p, A = still(t, 1.1); c = .5 - .5 * math.cos(w * t / 1.1); an = math.radians(-32 + 72 * c); d = np.array([-.10, math.sin(an), math.cos(an)]); r.bend(A, 0, 0, -.12)
            r.arm(p, A, 'L', np.array([.235, -.10, .10]) + d * .27, [1, -.05, -.45], [d[0], math.sin(an + .2), math.cos(an + .2)], [0, math.cos(an), -math.sin(an)], 'flat')
            r.arm(p, A, 'R', [-.52, -.12, .03], [0, .3, -1], [-1, -.2, 0], [0, -.2, -1], 'point'); return p, A
        make('aim', 1.1, 14, aim)
        def launch(t):                                                        # down on one knee towards the bow, a hand to the deck, then the arm along the track
            p, A = at(down_, .55 + 2.9 * ease(0, 1.15, t), False); touch = ease(.45, 1.05, t) * (1 - ease(1.3, 1.65, t)); go = ease(1.3, 1.75, t); r.bend(A, .80 * touch + .12 * go, 0, .10 * touch, -.55 * touch)
            J = r.place(p, A); sh = J[AT['R UpperArm']]; up_ = 1 - ease(.1, .8, t); hi = np.array([-.15, -.2, .45]); dn = np.array([-.10, -.36, .03 - sh[2] + .06]); fw = np.array([-.03, -.55, .07])
            h = hi * up_ + dn * (1 - up_); h = h * (1 - go) + fw * go; f = np.array([0, -.4, 1]) * up_ + np.array([0, -.85, -.35]) * (1 - up_); f = f * (1 - go) + np.array([0, -1, .05]) * go
            r.arm(p, A, 'R', h, [-1, .4, .1], f, np.array([.1, -.25, -1]) * (1 - go) + np.array([.6, 0, -.8]) * go, 'flat', ease(0, .25, t))
            J = r.place(p, A); knee = J[AT['L Calf']]; r.arm(p, A, 'L', knee + [.02, .02, .10], [1, .4, 0], [-.1, -.7, -.7], [0, .3, -1], 'relax', ease(.7, 1.2, t), from_=1, lift=0); return p, A
        make('launch', 2.6, 15, launch, False)
        def ready(t):                                                         # kneeling clear, thumb up to the officer
            p, A = at(low, t); r.bend(A, -.05, 0, 0); r.arm(p, A, 'R', [-.30, -.18, .40], [-1, .2, -.4], [.7, -.6, .1], [.55, .8, 0], 'thumb'); return p, A
        make('ready', 6.8, 6, ready)
        def hook(t):                                                          # both hands at the nose wheel
            p, A = at(low, t); s = math.sin(w * t / 1.7); c = math.sin(w * t / .85); r.bend(A, .55, 0, 0, -.15)
            r.arm(p, A, 'R', [.02 + .03 * s, -.45, -.27 + .04 * c], [-1, .3, -.2], [.25, -.9, -.2], [.9, .1, -.4], 'relax', lift=0); r.arm(p, A, 'L', [-.02 + .02 * c, -.47, -.30 + .03 * s], [1, .3, -.2], [-.25, -.9, -.2], [-.9, .1, -.4], 'relax', lift=0); return p, A
        make('hook', 6.8, 12, hook)
    def duck(t):                                                              # small, with the arms over the head
        p, A = at(low, t); return cover(p, A)
    def cover(p, A, k=1.):
        r.bend(A, .62 * k, 0, 0, .25 * k); J = r.place(p, A); h = J[AT['Head']]
        for q, x in (('L', 1), ('R', -1)): r.arm(p, A, q, h + [x * .05, .045, .155], [x, -.75, -.2], [-x * .75, .45, -.1], [0, -.3, -1], 'flat', k, from_=1, lift=.15)
        return p, A
    make('duck', 6.8, 6, duck)
    def flat(t):                                                              # flat on the face: knees go, hands catch, then the arms go over the head
        p, A = at(down_, .5 + 2.6 * ease(0, .45, t), False); k = ease(.22, .72, t); lie = turn([1, 0, 0], math.radians(86)); B = np.stack([lie] * len(BONES)); q = np.array([0, -.42, .135])
        for b in r.kids[AT['L Thigh']]: B[b] = turn([0, 1, 0], -.16) @ lie
        for b in r.kids[AT['R Thigh']]: B[b] = turn([0, 1, 0], .20) @ lie
        for b in r.kids[AT['R Calf']]: B[b] = turn([0, 1, 0], -.12) @ lie
        for s in 'LR':
            for b in ('Foot', 'Toe0'): B[AT[s + ' ' + b]] = turn([1, 0, 0], math.radians(48)) @ B[AT[s + ' Calf']]
        r.swing(B, 'Neck', turn([1, 0, 0], -.22)); J = r.place(q, B); h = J[AT['Head']]
        for s, x in (('L', 1), ('R', -1)): r.arm(q, B, s, h + [x * .06, -.10, .07], [x, -.15, .1], [-x * .9, .15, .1], [0, .4, -1], 'flat', from_=1, lift=0)
        return p * (1 - k) + q * k, mix(A, B, k)
    make('flat', 1.2, 15, flat, False)

if MODE == 'clips':
    for sex in 'mf':
        r = Rig(sex); W = lambda n, a, fps: (lambda c: keep(r, a, c[0], c[1], fps, True, c[2]))(raw(r, sex + '_' + n, True))
        W('walk_neutral_01', 'walk', 15); W('walk_neutral_02', 'walk2', 15); W('walk_stroll_01', 'stroll', 12); W('run_neutral_01', 'run', 24)
        if sex == 'm': W('walk_fast_01', 'fast', 15)
        L = [('idle_neutral_02', 'idle', 0, 11, 6), ('idle_waiting_01', 'wait', 4, 26, 7), ('gestic_talk_neutral_03', 'talk', 3, 21, 10), ('gestic_talk_relaxed_01', 'talk2', 2, 18, 10), ('gestic_listen_neutral_02', 'listen', 2, 20, 6),
             ('cell_phone_textmessage', 'text', 4.5, 16, 6), ('take_picture', 'photo', 1.6, 6.6, 8)]
        if sex == 'm': L += [('cell_phone_talk_01', 'phone', 5, 22, 7), ('work_mid', 'work', 1, 11, 11), ('documents_note', 'note', 2, 9, 9), ('crouch_gestic', 'fix', 1, 10, 9), ('crouch_idle', 'low', 0, 6.8, 5), ('wave_02', 'wave', 1, 5, 11)]
        else: L += [('wave_01', 'wave', 1.2, 4.4, 11)]
        for n, a, t0, t1, fps in L: c = raw(r, sex + '_' + n); keep(r, a, *cut(c, t0, min(t1, (len(c[0]) - 1) / FPS)), fps)
        signals(r)
    out = {}; J = {}
    for sex in 'mf': B, par = ref(sex); J[sex] = ((B[:, :3, 3]) @ G.T)
    for n, c in CLIPS.items():
        A = G @ c['A'] @ G.T; P = c['P'] @ G.T; par = ref(c['sex'])[1]; L = A.copy()
        for b in range(1, len(BONES)): L[:, b] = np.swapaxes(A[:, par[b]], -1, -2) @ A[:, b]
        q = quat(L)
        for i in range(1, len(q)): q[i] = np.where((q[i] * q[i - 1]).sum(-1, keepdims=True) < 0, -q[i], q[i])
        out[n + '.q'] = q.astype(np.float32); out[n + '.p'] = P.astype(np.float32); out[n + '.i'] = np.array([c['fps'], c['loop'], c['way'], c['sex'] == 'f'], np.float32)
    store('clips', jm=J['m'].astype(np.float32), jf=J['f'].astype(np.float32), parent=ref('m')[1].astype(np.int32), **out); print('rows', sum(len(c['P']) for c in CLIPS.values()))

if MODE == 'figures':
    for n in sys.argv[4:] or FIG: figure(n)
