# The music of a fight, written here and played with recorded instruments (tonejs-instruments, CC BY 3.0: npm tonejs-instrument-<name>-mp3) and drums made from sines and noise.
#   python3 tools/score_fight.py <node_modules> <out folder>     writes score_chase.mp3, score_fight.mp3 and score_won.mp3
# `chase` and `fight` are two layers of one piece: the same 32 bars at the same pace, so audio.js can run them side by side and bring the second in when it gets close. Both go round without a seam:
# whatever rings on past the last bar is laid over the first, and the file holds a little more than one round (LOOP below is what audio.js calls ROUND).
# The brass has the lamp's tune from score.py, two rising steps and a long note, in the minor and in a hurry.
import sys, os, subprocess, numpy as np, score
from score import SR, midi, low, put, hall, note, bank
R = np.random.default_rng(3); BPM = 144; BAR = 4 * 60 / BPM; LOOP = 32 * BAR; at = lambda b: b * 60 / BPM
def high(x, hz): return x - low(x, hz)
def shape(x, secs, rise=0.004, fall=0.05):
    k = min(len(x), int(secs * SR)); y = x[:k].copy(); a, r = min(k // 3, int(rise * SR)), min(k // 2, int(fall * SR)); y[:a] *= np.linspace(0, 1, a)[:, None]; y[-r:] *= np.linspace(1, 0, r)[:, None] ** 1.5; return y
def level(x): return x * 0.2 / (np.sqrt((x[:int(0.4 * SR)] ** 2).mean()) + 1e-6)   # recordings differ in loudness: all start out alike
class Band:
    def __init__(s, secs): s.n = int((secs + 7) * SR); s.bus = {k: np.zeros((s.n, 2)) for k in ('drum', 'room', 'bass', 'gtr', 'str', 'brass')}
    def hit(s, bus, x, b, g, pan=0): put(s.bus[bus], x, max(0, at(b) + R.normal(0.004, 0.002)), g, pan)
    def play(s, bus, B, b, d, n, g, pan=0, who=1, rise=0.02, fall=0.09, dull=9000):
        m = midi(n) if isinstance(n, str) else n
        for p in range(who): s.hit(bus, low(shape(level(note(B, m, p)), at(d), rise, fall), dull), b + (R.normal(0, 0.02) if p else 0), g * R.uniform(0.92, 1.06) / who ** 0.6, pan + (p - (who - 1) / 2) * 0.3)

# Drums.
t_ = lambda s: np.arange(int(s * SR)) / SR
def noise(s): return R.standard_normal((int(s * SR), 2))
def kick(): t = t_(0.32); x = np.sin(2 * np.pi * (48 * t + 78 * 0.03 * (1 - np.exp(-t / 0.03)))) * np.exp(-t / 0.11); x[:200] += R.standard_normal(200) * np.linspace(0.5, 0, 200); return np.stack([x, x], 1)
def snare(): t = t_(0.3)[:, None]; return np.sin(2 * np.pi * (185 * t + 60 * 0.012 * (1 - np.exp(-t / 0.012)))) * np.exp(-t / 0.055) * 0.8 + high(low(noise(0.3), 7500), 1400) * np.exp(-t / 0.075) * 0.9
def hat(s=0.05): return high(noise(s * 4), 8000) * np.exp(-t_(s * 4) / s)[:, None]
def crash(): x = high(noise(2.4), 3800); return low(x, 11000) * np.exp(-t_(2.4) / 0.6)[:, None]
def drum(hz, s=0.9): t = t_(s)[:, None]; return np.sin(2 * np.pi * (hz * t + hz * 0.6 * 0.025 * (1 - np.exp(-t / 0.025)))) * np.exp(-t / (s * 0.28)) + low(noise(s), 900) * np.exp(-t / 0.05) * 1.6   # a big skin struck with a soft stick
def swell(s): x = high(noise(s), 3000); return x * (np.linspace(0, 1, len(x)) ** 3)[:, None]

# Guitars: three strings of a chord, driven until they square off, through a small speaker. Each chord is played twice, by the left hand and the right one.
def amp(x, drive, top): x = high(x, 110); x = np.tanh(x * drive + 0.15) - np.tanh(0.15); x = high(low(low(x, top), 5200), 90); return x + 0.5 * (low(x, 1100) - low(x, 450))
riff = {}
def chord(b, S, d, root, g, mute=False):
    m = midi(root); K = (m, round(d, 2), mute)
    if K not in riff: riff[K] = [amp(shape(sum(level(note(GTR, m + i, side))[:int(3 * SR)] * v if len(note(GTR, m + i, side)) >= 3 * SR else np.pad(level(note(GTR, m + i, side)), ((0, 3 * SR - len(note(GTR, m + i, side))), (0, 0))) * v for i, v in ((0, 1), (7, 0.9), (12, 0.6))) * (np.exp(-t_(3) / 0.07)[:, None] if mute else 1), at(d), 0.002, 0.03), 5 if mute else 7, 2300 if mute else 3600) for side in (0, 1)]
    for side, x in enumerate(riff[K]): S.hit('gtr', x.mean(1, keepdims=True).repeat(2, 1), b + side * 0.01, g, -0.75 if side == 0 else 0.75)

PULSE = ['D2', 'D2', 'F2', 'C2', 'D2', 'D2', 'A#1', 'C2']; TALE = ['D2', 'A#1', 'F2', 'C2', 'G2', 'A#1', 'C2', 'A1']; HOLD = ['D2', 'D2', 'D#2', 'D#2', 'D2', 'D2', 'A#1', 'A1']; ROOTS = PULSE + TALE + HOLD + TALE
THIRD = {'D2': 3, 'A#1': 4, 'F2': 4, 'C2': 4, 'G2': 3, 'A1': 4, 'D#2': 4}
SONG = [(0, 1, 'D4'), (1, 1, 'F4'), (2, 2, 'A4'), (4, 1.5, 'A#4'), (5.5, .5, 'A4'), (6, 2, 'F4'), (8, 1, 'F4'), (9, 1, 'A4'), (10, 2, 'C5'), (12, 1.5, 'E5'), (13.5, .5, 'D5'), (14, 2, 'C5'),
        (16, 1, 'D5'), (17, 1, 'C5'), (18, 2, 'A#4'), (20, 1.5, 'F5'), (21.5, .5, 'D5'), (22, 2, 'A#4'), (24, 1, 'C5'), (25, 1, 'D5'), (26, 2, 'E5'), (28, 3.6, 'C#5')]
def chase(S):   # eighths low in the strings that never let go, a stick on a rim, and a drum far off
    for bar, r in enumerate(ROOTS):
        b = bar * 4; m = midi(r) + 12; third = THIRD[r]; quiet = 16 <= bar < 24
        for i, k in enumerate((0, 0, 12, 0, 7, 0, third + 12, 7)):
            g = (0.5 if i in (0, 3, 6) else 0.34) * (0.8 if quiet else 1); S.play('str', CELLO, b + i / 2, 0.36, m + k, g, -0.35, 2, 0.008, 0.07, 3200)
            if not quiet or i % 2 == 0: S.play('str', BASS, b + i / 2, 0.4, m - 12 if m > 38 else m, g * 0.9, 0.2, 1, 0.008, 0.08, 1400)
        for i in range(16): S.hit('drum', hat(0.018), b + i / 4, (0.075 if i % 4 == 2 else 0.035) * (0.6 if quiet else 1), 0.3)
        for b1, g in ((0, 0.42), (1.5, 0.24), (3, 0.3)) if not quiet else ((0, 0.42),): S.hit('room', drum(58), b + b1, g)
        if bar % 8 >= 4: S.play('str', VIOLIN, b, 4.1, m + 24 + (third if bar % 2 else 7), 0.16, 0.45, 2, 0.5, 0.4, 5000)
    for bar in (7, 15, 23, 31): S.hit('drum', swell(1.6), bar * 4 + 4 - 1.6 * BPM / 60, 0.10)
def fight(S):   # the whole band
    for bar, r in enumerate(ROOTS):
        b = bar * 4; quiet = 16 <= bar < 24; big = 8 <= bar < 16 or bar >= 24; m = midi(r)
        if bar % 8 == 0: S.hit('drum', crash(), b, 0.3, 0.2); S.hit('room', drum(46, 1.4), b, 0.8)
        if quiet:   # the floor drops away: great drums and held chords
            for b1, g in ((0, 0.75), (1, 0.4), (1.5, 0.5), (2.5, 0.65), (3.25, 0.4), (3.5, 0.5)): S.hit('room', drum(62 if b1 % 1 else 52), b + b1, g * (0.8 + 0.05 * (bar - 16)), (b1 - 1.7) * 0.2)
            if bar % 2 == 0: chord(b, S, 7.6, r, 0.12)
            S.play('brass', BONE, b, 3.8, m + 12, 0.24, -0.3, 2, 0.05, 0.3, 1900); S.play('brass', BONE, b, 3.8, m + 19, 0.18, 0.3, 1, 0.05, 0.3, 1900)
            if bar == 23: [S.hit('drum', snare(), b + i / 4, 0.1 + 0.025 * i) for i in range(16)]
            continue
        for k in ((0, 0.75, 1.5, 2, 2.75, 3.5) if bar % 2 else (0, 0.75, 2, 2.5, 3.5)): S.hit('drum', kick(), b + k, 0.78)
        for k in (1, 3): S.hit('drum', snare(), b + k, 0.5); S.hit('room', snare(), b + k, 0.12)
        for i in range(8): S.hit('drum', hat(0.03 if i % 2 == 0 else 0.07), b + i / 2, 0.13 if i % 2 == 0 else 0.09, -0.3)
        if bar % 4 == 3:
            for i, hz in enumerate((150, 150, 118, 118, 92, 92)): S.hit('drum', drum(hz, 0.45), b + 2.5 + i / 4, 0.4, 0.5 - i * 0.2)
        if big: chord(b, S, 1.9, r, 0.15); chord(b + 2, S, 0.9, r, 0.14); chord(b + 3, S, 0.45, r, 0.13); chord(b + 3.5, S, 0.45, r, 0.13)
        else:
            for k in (0, 0.5, 0.75, 1, 1.5, 1.75, 2, 2.5, 2.75): chord(b + k, S, 0.24, r, 0.2, True)
            chord(b + 3, S, 0.95, r, 0.15)
        for k in range(8): S.play('bass', EBASS, b + k / 2, 0.44, m if m >= 28 else m + 12, 0.62 if k in (0, 3, 6) else 0.46, 0, 1, 0.003, 0.03, 1500)
    for bar in (0, 4): [S.play('brass', BONE, bar * 4 + b, d, n, 0.42, 0.25, 2, 0.02, 0.1, 2600) for b, d, n in ((0, 0.4, 'D3'), (1.5, 0.4, 'D3'), (3, 0.9, 'F3'), (8, 0.4, 'F3'), (9.5, 0.4, 'F3'), (11, 0.9, 'E3'))]
    for start, up, v in ((32, 0, 0.5), (96, 0, 0.52)):
        for b, d, n in SONG:
            S.play('brass', HORN, start + b, d * 0.98, n, v, -0.15, 2, 0.03, 0.12, 4200); S.play('brass', BONE, start + b, d * 0.98, midi(n) - 12, v * 0.6, 0.3, 1, 0.03, 0.12, 2800)
            if start == 96: S.play('brass', TRUMPET, start + b, d * 0.97, n, 0.3, 0.1, 1, 0.02, 0.1, 6000); S.play('str', VIOLIN, start + b, d, midi(n) + 12, 0.24, 0.5, 2, 0.04, 0.12, 7000)
def won(S):   # home, in the major: two rising steps and the long note
    for b, d, n in ((0, .5, 'F#4'), (.5, .5, 'A4'), (1, 1.4, 'D5'), (2.5, .5, 'E5'), (3, 1, 'F#5'), (4, 6, 'D5')): S.play('brass', HORN, b, d, midi(n) - 12, 0.5, -0.2, 2, 0.02, 0.5 if d > 3 else 0.1, 4500); S.play('brass', TRUMPET, b, d, n, 0.34, 0.15, 1, 0.02, 0.6 if d > 3 else 0.1, 6500)
    for b, d, ns in ((0, .9, 'D3 A3'), (1, 1.4, 'G2 B3'), (2.5, 1.4, 'A2 C#4'), (4, 6, 'D2 A3 F#4 A2')): [S.play('brass', BONE, b, d, n, 0.32, 0.3, 1, 0.02, 0.6 if d > 3 else 0.12, 2600) for n in ns.split()]; S.hit('room', drum(50, 1.3), b, 0.7)
    chord(4, S, 6, 'D2', 0.12); S.hit('drum', crash(), 4, 0.34); [S.hit('drum', snare(), 3 + i / 4, 0.16 + 0.07 * i) for i in range(4)]
def master(S, name, out, loop=True, loud=0.13):
    B = S.bus; dry = lambda k: B[k]
    for k, g in dict(drum=0.62, room=0.7, bass=1.1, gtr=1.25, str=1.7, brass=1.7).items(): B[k] *= g
    x = dry('drum') + hall(B['drum'], 0.7, 0.13, 6000)[:S.n] - B['drum'] + hall(B['room'], 2.2, 0.5, 2600)[:S.n] + dry('bass') + hall(B['gtr'], 0.5, 0.10, 4000)[:S.n] + hall(B['str'], 1.5, 0.3, 4200)[:S.n] + hall(B['brass'], 1.9, 0.34, 4200)[:S.n]
    x = high(x, 32); L = int(round(LOOP * SR))
    if loop: y = x[:L].copy(); tail = x[L:]; y[:len(tail)] += tail; x = y[np.arange(-int(0.1 * SR), L + int(0.2 * SR)) % L]
    else: x = x[:int(8.5 * SR)]; x[-int(2.5 * SR):] *= np.linspace(1, 0, int(2.5 * SR))[:, None] ** 1.5
    x *= loud / np.sqrt((x ** 2).mean()); x = np.tanh(x * 1.1) / 1.1; p = np.abs(x).max(); x *= min(1, 0.92 / p); f = f'{out}/score_{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '80k', f], input=x.astype('<f4').tobytes(), check=True); print(name, '%.3f s, peak %.2f, rms %.3f, %d kB' % (len(x) / SR, p, np.sqrt((x ** 2).mean()), os.path.getsize(f) // 1024))
if __name__ == '__main__':
    I = lambda n, skip=(): bank(f'{sys.argv[1]}/tonejs-instrument-{n}-mp3/*.mp3', skip); score.CELLO = CELLO = I('cello', ('As4',)); BASS, VIOLIN, HORN, BONE, TRUMPET, GTR, EBASS = [I(n) for n in ('contrabass', 'violin', 'french-horn', 'trombone', 'trumpet', 'guitar-electric', 'bass-electric')]
    print('LOOP', LOOP)
    for f, secs, loop, loud in ((chase, LOOP, True, 0.10), (fight, LOOP, True, 0.15), (won, 9, False, 0.15)): S = Band(secs); f(S); [print('  ', k, '%.3f' % np.sqrt((v ** 2).mean())) for k, v in S.bus.items()]; master(S, f.__name__, sys.argv[2], loop, loud)
