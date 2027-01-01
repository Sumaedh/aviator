# The opening film's sound: wind, sea, boots, bombers, jets and its music, cut to the picture, drawn back under the five spoken lines.
# The voices are in it: the film plays while the page stands still, and then nothing but the film itself can speak. One and a half times as loud as it is mixed, because the game plays a recorded voice that much louder than it is (the lift of `lead` in audio.js).
# python3 sound.py <folder of piano .ogg> <folder of cello .mp3> <out.wav>
import sys, os, json, subprocess, numpy as np
GAME = os.path.abspath(__file__).rsplit('/tools/', 1)[0]; sys.path.insert(0, GAME + '/tools'); import score as M
SR = 44100; LEN = 47.0; CUT = [0, 5.5, 10, 15.2, 20, 24.3, 28, 32.5, 37.3, 42.5]; SAYS = [(0.8, 7.67), (10.0, 9.72), (20.3, 7.02), (28.0, 8.73), (37.7, 4.15)]
T = np.arange(int(LEN * SR)) / SR; R = np.random.default_rng(11)
def band(x, lo, hi, tilt=0):   # noise or sound between two pitches, soft edges; tilt: dB an octave
    X = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR); f[0] = 1; g = 1 / np.sqrt((1 + (lo / f) ** 4) * (1 + (f / hi) ** 4)) * (f / np.sqrt(lo * hi)) ** (tilt / 6.02); return np.fft.irfft(X * (g[:, None] if x.ndim > 1 else g), len(x), axis=0)
def noise(n, lo, hi, tilt=0): x = band(R.standard_normal((n, 2)), lo, hi, tilt); return x / x.std()
def ease(t, a, b): u = np.clip((t - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def shot(a, b, fin=.25, fout=.25): return ease(T, a - fin / 2, a + fin / 2) * (1 - ease(T, b - fout / 2, b + fout / 2))
def slow(n, hz, lo=0, hi=1):   # a wandering level
    k = int(LEN * hz) + 4; p = R.random((k, 2)); t = np.linspace(0, k - 1.001, n); i = t.astype(int); u = (t - i)[:, None]; u = u * u * (3 - 2 * u); return lo + (hi - lo) * (p[i] * (1 - u) + p[np.minimum(i + 1, k - 1)] * u)
out = np.zeros((len(T), 2)); n = len(T); st = lambda v: v[:, None]
def put(x, t, g=1, pan=0): M.put(out, x if x.ndim > 1 else np.stack([x, x], 1), t, g, pan)
# --- air: every place has its own
sea = noise(n, 120, 2600, -4) * (.35 + .65 * slow(n, .55) ** 1.6) ; wind = noise(n, 160, 900, -3) * slow(n, .8, .35, 1); hiss = noise(n, 1800, 7000, -3) * slow(n, 1.6, .2, 1); howl = sum(noise(n, f, f * 1.06) * slow(n, .7) ** 2 for f in (310, 415, 540)) * .5
rush = noise(n, 90, 5000, -4.5)
out += st(shot(-1, 5.5)) * (sea * .050 + wind * .034 + rush * .016) + st(shot(5.5, 10)) * (wind * .055 + hiss * .013 + howl * .016) + st(shot(10, 15.2)) * (sea * .024 + wind * .034 + howl * .012) + st(shot(15.2, 20)) * (wind * .03 + hiss * .010)
hollow = band(wind, 90, 420) * .6 + noise(n, 48, 52) * .22; out += st(shot(20, 24.3)) * (hollow * .040 + howl * .006) + st(shot(24.3, 32.5, .3, .1)) * (noise(n, 60, 260, -5) * .012) + st(shot(37.3, 43.5, .1, 2.0)) * (noise(n, 60, 260, -5) * .012)
# --- boots
def boot(snow, g):
    k = int(.34 * SR); t = np.arange(k) / SR; y = np.zeros((k, 2))
    if snow:   # snow is pressed together grain by grain
        for d, l in ((0, .10), (.085, .16)):
            a = np.exp(-((t - d - l * .4) / (l * .42)) ** 2) * (R.random(k) < .10) * 3; y += band(np.stack([a * R.standard_normal(k)] * 2, 1) + R.standard_normal((k, 2)) * .1 * np.exp(-((t - d - l * .4) / (l * .42)) ** 2)[:, None], 500, 4800, -2)
        y += st(np.sin(2 * np.pi * 82 * t) * np.exp(-t / .03)) * .10
    else:
        for d, l, v in ((0, .011, 1), (.07, .016, .45)): e = np.where(t > d, np.exp(-(t - d) / l), 0); y += band(st(e * v) * R.standard_normal((k, 1)) * np.ones((1, 2)), 220, 3200, -5)
        y += st(np.sin(2 * np.pi * 96 * t) * np.exp(-t / .022)) * .35
    return y / np.abs(y).max() * g * R.uniform(.75, 1.1)
walk = np.zeros_like(out)
def steps(a, b, pace, who, snow, g, wet):
    for p in range(who):
        t = a + R.random() * pace; q = pace * R.uniform(.97, 1.04)
        while t < b: M.put(wet, boot(snow, g), t + R.normal(0, .008), 1, (p - (who - 1) / 2) * .28); t += q
steps(5.6, 9.95, .56, 2, True, .085, out); steps(20.05, 24.2, .54, 5, False, .10, walk); out += (M.hall(walk, 2.4, .9, 3000) * .8) * st(1 - ease(T, 24.2, 24.5))
# --- engines
def crackle(x, k=.55): y = x / x.std(); y = y + k * np.maximum(y, 0) ** 2.2; return y - y.mean(0)   # a jet's roar is lopsided: hard fronts that crackle
drone = np.zeros(n)
for i in range(16): f = R.uniform(47, 63); w = R.uniform(.15, .5); ph = np.cumsum(f * (1 + .006 * np.sin(2 * np.pi * w * T + i)) * (1 + .05 * ease(T, 10, 15.2))) / SR; drone += sum(np.sin(2 * np.pi * (h * ph + R.random())) / h ** 1.1 for h in (1, 2, 3, 4, 6))
drone = np.stack([drone, np.roll(drone, 900)], 1) / drone.std(); far = noise(n, 60, 420, -5); out += st(shot(9.7, 15.2, .8, .08) * (.35 + .65 * ease(T, 10, 15.1) ** 1.4)) * (drone * .058 + far * .060)
# the takeoff: toward the camera, past it at 18.05 s, away
t_ = T - 15.2; y = 285 - 62 * t_ - 8 * t_ ** 2 - 40; d = np.sqrt(y ** 2 + 11 ** 2); v = np.where(y > 0, -1, 1) * np.abs(62 + 16 * t_) * np.abs(y) / d; dop = 1 / (1 + np.clip(v, -150, 150) / 340); back = ease(-y, -25, 60)
roar = crackle(noise(n, 45, 900, -4.5), .8); tear = crackle(noise(n, 300, 5200, -5), 1.0); whine = sum(np.sin(2 * np.pi * np.cumsum(f * dop) / SR) * a for f, a in ((2850, .5), (3420, .3), (5100, .16))); lev = np.clip(26 / (d + 14), 0, 1) ** .85 * (.75 + .9 * ease(T, 19.5, 20.0))
pan = np.clip(y / 120, -.6, .6) * 0; jet = st(shot(15.2, 20.05, .06, .10) * lev) * (roar * st(.10 + .16 * back) + tear * st(.045 + .11 * back) + st(whine) * st(.035 * (1 - back))); out += jet + (M.hall(jet, 3.4, 1.1, 1400) - jet) * st(ease(T, 19.6, 20.1)) * .9   # and it goes on rolling round the hangar in the next picture
# four of them down the fjord, the walls throwing it back
pas = np.zeros(n)
j = crackle(noise(n, 55, 1100, -4.5), .7) * (.75 + .25 * slow(n, 2.2)); j2 = crackle(noise(n, 400, 4200, -5), .8) * slow(n, 1.4, .3, 1); fj = (j * .085 + j2 * .026 + rush * .045) * st(shot(32.5, 37.3, .05, .06) * (.72 + .28 * ease(T, 32.5, 36.9))); out += fj + .5 * np.roll(fj, int(.19 * SR), 0) * st(shot(32.5, 37.3, .05, .06)) * .7
# --- hits: something very large, a long way down
def boom(f0, f1, secs, dirt=.25): k = int(secs * SR); t = np.arange(k) / SR; f = f1 + (f0 - f1) * np.exp(-t / .07); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (secs * .30)); y = np.stack([y, y], 1) + noise(k, 40, 500, -5) * st(np.exp(-t / (secs * .10))) * dirt; return np.tanh(y * 1.4)
hits = np.zeros_like(out)
for t, g, a in ((.15, .20, (70, 36, 3.2)), (10.0, .34, (84, 38, 3.0)), (12.6, .16, (80, 40, 1.6)), (15.2, .18, (90, 44, 1.6)), (18.02, .38, (96, 34, 3.4)), (20.0, .26, (74, 40, 2.6)), (32.5, .34, (90, 38, 2.6)), (42.55, .46, (78, 32, 4.2))): M.put(hits, boom(*a), t, g * .55)
swell = noise(n, 400, 6000, -2) * st(sum(np.where(T < t, np.exp((T - t) * 3.2), 0) * g for t, g in ((10, .05), (32.5, .05), (42.5, .045)))); hits = M.hall(hits, 2.8, .35, 900); hits = band(hits.mean(1, keepdims=True), 24, 160) * np.ones((1, 2)) + band(hits, 160, 6000); out += hits + swell
# --- the music, one beat a second so that it can be written against the picture
def music():
    M.PIANO = {k: f for k, f in M.bank(sys.argv[1] + '/*.ogg').items() if k <= 96}; M.CELLO = M.bank(sys.argv[2] + '/*.mp3', ('As4',)); c = M.Cue(60, 47, 0, 1, 0); c.t = c.b.copy(); c.len = LEN; c.piano = np.zeros((n, 2)); c.bow = np.zeros((n, 2)); K, B = c.key, c.cello
    K(.15, 5, 'D1', .62); K(.15, 5, 'D2', .5); B([(.6, 5.2, 'D2')], .34, who=3, dull=900); B([(1.6, 4.2, 'A2')], .22, who=2, dull=1000)
    for t, m, v in ((2.6, 'A3', .22), (3.8, 'D4', .26), (4.4, 'F4', .24)): K(t, 3, m, v)
    def pulse(a, b, root, v0, v1, step=.375):   # low strings of the piano that keep coming
        k = 0; t = a
        while t < b - .02: K(t, step * 1.5, M.midi(root) + (0, 12, 7, 12, 0, 12, 7, 10)[k % 8] * (1 if k % 2 or k % 8 == 0 else 1), (v0 + (v1 - v0) * (t - a) / (b - a)) * (1.25 if k % 4 == 0 else .82)); t += step; k += 1
    pulse(5.5, 10, 'D2', .22, .34); B([(5.5, 4.4, 'D3')], .22, who=2, dull=1200); c.tune([(6.25, .75, 'D4'), (7, .75, 'F4'), (7.75, 2.2, 'A4')], .5)
    pulse(10, 12.6, 'A#1', .40, .46, .325); pulse(12.6, 15.2, 'C2', .46, .56, .325); B([(10, 2.6, 'A#2'), (12.6, 2.6, 'C3')], .36, who=3, dull=1000); B([(10, 5.1, 'F3')], .26, who=3, dull=1300); B([(12.6, 2.6, 'E3')], .30, who=3, dull=1500); c.tune([(10.65, .65, 'D4'), (11.3, .65, 'F4'), (11.95, 1.3, 'A#4'), (13.25, .65, 'G4'), (13.9, 1.3, 'E4')], .5)
    pulse(15.2, 18.0, 'D2', .52, .72, .28); B([(15.2, 2.8, 'D3')], .42, who=3, dull=1500); B([(15.2, 1.4, 'A3'), (16.6, 1.4, 'A#3')], .40, who=3, dull=1800); c.tune([(15.76, .56, 'D4'), (16.32, .56, 'F4'), (16.88, 1.12, 'A4')], .62); c.tune([(15.76, .56, 'D5'), (16.32, .56, 'F5'), (16.88, 1.12, 'A5')], .40)
    for m, v in (('D1', .9), ('D2', .85), ('A2', .7), ('D3', .7), ('F4', .7), ('A4', .72), ('D5', .8)): K(18.02, 1.95, m, v)
    B([(18.0, 2.0, 'D3')], .5, who=3, dull=1800); B([(18.0, 2.0, 'F3')], .4, who=3, dull=1800)
    for t, r, up in ((20, 'G1', ('D3', 'G3', 'A#3')), (22.1, 'A1', ('E3', 'G3', 'C#4'))):
        K(t, 2.1, r, .7); K(t, 2.1, M.midi(r) + 12, .55); [K(t + .35 * (i + 1), 1.6, m, .36) for i, m in enumerate(up)]; [K(t + .35 * (i + 4), .9, m, .32) for i, m in enumerate(up[1:])]
    B([(20, 2.1, 'G2'), (22.1, 2.15, 'A2')], .44, who=3, dull=1500); B([(20, 2.1, 'D3'), (22.1, 2.15, 'E3')], .38, who=3, dull=1800); c.tune([(20.35, .7, 'D5'), (21.05, 1.05, 'G5'), (22.1, .7, 'E5'), (22.8, 1.4, 'C#5')], .62)
    K(24.35, 3.6, 'D2', .26); K(24.35, 3.6, 'A2', .2); c.tune([(25.0, 1, 'F4'), (26.0, 1, 'E4'), (27.0, 1, 'D4')], .32)   # the empty places in the rack: hardly anything
    for t, r, a, b in ((28, 'A#1', 'F3', 'D4'), (30.2, 'C2', 'G3', 'E4')): K(t, 2.2, r, .42); K(t + .55, 1.6, a, .3); K(t + 1.1, 1.1, b, .3); K(t + 1.65, .55, a, .24)
    B([(28, 2.2, 'A#2'), (30.2, 2.3, 'C3')], .36, who=3, dull=1300); B([(28, 2.2, 'D3'), (30.2, 2.3, 'E3')], .30, who=3, dull=1600); c.tune([(28.55, .55, 'D4'), (29.1, .55, 'F4'), (29.65, 1.1, 'A#4'), (30.75, .55, 'C5'), (31.3, 1.2, 'G4')], .5)
    pulse(32.5, 34.9, 'D2', .62, .7, .3); pulse(34.9, 37.3, 'A1', .7, .86, .3); B([(32.5, 2.4, 'D3'), (34.9, 2.4, 'C#3')], .55, who=3, dull=1800); B([(32.5, 2.4, 'A3'), (34.9, 2.4, 'A3')], .48, who=3, dull=2200); c.tune([(32.5, .6, 'D5'), (33.1, .6, 'F5'), (33.7, 1.2, 'A5'), (34.9, .6, 'G5'), (35.5, .6, 'E5'), (36.1, 1.2, 'C#5')], .84); c.tune([(32.5, .6, 'D4'), (33.1, .6, 'F4'), (33.7, 1.2, 'A4'), (34.9, .6, 'G4'), (35.5, .6, 'E4'), (36.1, 1.2, 'C#4')], .6)
    B([(37.6, 5, 'D2')], .16, who=2, dull=800); c.tune([(38.4, 1.0, 'F#4'), (39.5, 1.1, 'A4'), (41.9, .65, 'C#5')], .34)   # the lamp's tune, in the major for the first time
    for m, v in (('D1', .9), ('D2', .8), ('A2', .6), ('D3', .6), ('F#3', .5), ('A3', .5), ('D5', .72), ('F#4', .55), ('A4', .55)): K(42.55, 4.4, m, v)
    B([(42.5, 4.3, 'D2')], .5, who=3, dull=1200); B([(42.5, 4.3, 'F#3')], .36, who=3, dull=1600); B([(42.5, 4.3, 'A2')], .4, who=3, dull=1500)
    return M.hall(c.piano, 2.6, .42, 3600) + M.hall(c.bow, 3.2, .6, 2800)
if __name__ == '__main__':
    mu = music(); mu *= .13 / np.percentile(np.sqrt(np.maximum(0, M.mean((mu ** 2).mean(1), SR))), 92); duck = np.ones(n); du2 = np.ones(n)
    for a, l in SAYS: e = ease(T, a - .25, a + .1) * (1 - ease(T, a + l - .1, a + l + .7)); duck *= 1 - .62 * e; du2 *= 1 - .66 * e
    np.save('snd/fx.npy', out.astype('f4')); np.save('snd/mu.npy', mu.astype('f4')); x = out * st(du2) + mu * st(duck); sp = 1 - (duck - .38) / .62; x = x - band(x, 650, 3400) * st(sp) * .5; x = x - M.low(x, 24); end = 1 - ease(T, LEN - 1.6, LEN - .05); x *= st(end); p = np.abs(x).max(); x *= .8; x = np.tanh(x / .95) * .95; print('peak before %.2f' % p)
    w = lambda f, y: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', f], input=y.astype('<f4').tobytes(), check=True)
    v = np.zeros_like(x); book = json.load(open(GAME + '/assets/home/hale.json')); tape = M.load(GAME + '/assets/home/hale.mp3'); L = {l[0]: l[2] for l in json.load(open(GAME + '/tools/lines.json'))}
    for i, (a, _) in enumerate(SAYS): s, l = book[L[f'i_0{i}']]; M.put(v, tape[int(s * SR):int((s + l) * SR)], a + .07, 1)
    b = lambda y: np.sqrt((band(y, 500, 3000) ** 2).mean(1)); q = int(.05 * SR); B1, B2 = b(v), b(x)
    for a, l in SAYS: i, k = int(a * SR), int((a + l) * SR); f = lambda y: np.array([np.sqrt((y[j:j + q] ** 2).mean()) for j in range(i, k - q, q)]); V, X = f(B1), f(B2); print('line at %.1f: voice, loud tenth, over the rest: %.1f dB' % (a, 20 * np.log10(np.percentile(V, 90) / np.median(X))))
    y = (x + v) * 1.5; k = 128; e = np.abs(y).max(1); e = np.concatenate([e, np.zeros(-len(e) % k)]).reshape(-1, k).max(1); e = np.minimum(1, .93 / np.maximum(e, 1e-6)); e = np.pad(e, 24, constant_values=1)   # held under full scale: each stretch is turned down a moment before its peak comes
    e = np.lib.stride_tricks.sliding_window_view(e, 25).min(1); h = np.hanning(27)[1:-1]; e = np.convolve(e, h / h.sum(), 'valid'); g = np.interp(np.arange(len(y)), (np.arange(len(e)) + .5) * k, e); y *= st(g); print('turned down by at most %.1f dB, peak %.2f' % (-20 * np.log10(g.min()), np.abs(y).max())); w(sys.argv[3], y)
