# The music under the home scenes and the opening, written here note by note and played with recorded instruments:
#   piano: Salamander Grand Piano V3 by Alexander Holm (CC BY 3.0; npm @audio-samples/piano-velocity4)
#   cello: tonejs-instruments cello (CC BY 3.0; npm tonejs-instrument-cello-mp3)
# python3 tools/score.py <folder of piano .ogg> <folder of cello .mp3> <out folder> [cue ...]   writes score_<cue>.mp3
# One tune runs through all of it, the lamp's: two rising steps and a long note.
import sys, os, re, glob, subprocess, numpy as np
SR = 44100; N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(n): m = re.match(r'([A-G])([s#b]?)(\d)', n); return N[m[1]] + {'': 0, 's': 1, '#': 1, 'b': -1}[m[2]] + 12 * (int(m[3]) + 1)
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').reshape(-1, 2).astype(np.float64)
def bank(pattern, skip=()): return {midi(os.path.basename(f)): f for f in glob.glob(pattern) if os.path.basename(f).split('.')[0] not in skip and ' v2' not in f}
R = np.random.default_rng(7); kept = {}
def note(B, m, nth=0):
    """the recording nearest to a pitch (`nth` takes the next nearest), brought to it (the cello's E is a little flat)"""
    k = sorted(B, key=lambda a: (abs(a - m), a))[nth]
    if (B[k], m) not in kept:
        x = load(B[k]); q = 2 ** ((m - k + (0.14 if B is CELLO and k == 52 else 0)) / 12); a = np.abs(x).max(1); x = x[max(0, np.argmax(a > a.max() * 0.04) - 200):]
        if q != 1: t = np.arange(0, len(x) - 1, q); x = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
        kept[B[k], m] = x
    return kept[B[k], m]
def low(x, hz):   # a gentle low pass, 6 dB an octave, twice
    X = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR)[:, None]; return np.fft.irfft(X / (1 + (f / hz) ** 2), len(x), axis=0)
def mean(x, n): c = np.cumsum(np.concatenate([np.zeros(n - n // 2), x, np.zeros(n // 2)])); return (c[n:] - c[:-n])[:len(x)] / n   # a moving average
def put(out, x, t, g, pan=0):
    i = int(t * SR); n = min(len(x), len(out) - i)
    if n > 0: out[i:i + n] += x[:n] * g * np.array([1 - max(0, pan), 1 + min(0, pan)])
def hall(x, secs, wet, dark):
    n = int(secs * SR); t = np.arange(n) / SR; h = R.standard_normal((n, 2)) * np.exp(-6.9 * t / secs)[:, None]; k = 1 - np.exp(-t / 0.03); h *= k[:, None]; h = low(h, dark)
    for _ in range(10): h[int(R.uniform(0.012, 0.07) * SR), R.integers(2)] += R.uniform(0.2, 0.5) * h.std() * 40 * R.choice([-1, 1])
    h /= np.sqrt((h ** 2).sum()); L = 1
    while L < len(x) + n: L *= 2
    return x + wet * np.fft.irfft(np.fft.rfft(x, L, axis=0) * np.fft.rfft(h, L, axis=0), L, axis=0)[:len(x)]

class Cue:
    def __init__(s, bpm, bars, tail=5, beats=4, slack=0.07):
        # Time breathes: each four-bar phrase leans forward in the middle and settles at its end, the last bar most of all.
        s.beats = beats; n = bars * beats; b = np.arange(n * 8 + 1) / 8; ph = (b % (4 * beats)) / (4 * beats); rate = 1 + slack * (0.5 - np.cos(ph * 2 * np.pi)) * 0.6; last = np.clip((b - (n - beats)) / beats, 0, 1); rate *= 1 - 0.28 * last
        s.t = np.concatenate([[0], np.cumsum(60 / bpm / 8 / rate[:-1])]) + 0.15; s.b = b; s.bars = bars; s.len = s.t[-1] + tail; s.piano = np.zeros((int(s.len * SR), 2)); s.bow = np.zeros_like(s.piano)
    def at(s, b): return float(np.interp(b, s.b, s.t))
    def key(s, b, d, n, v, touch=0.012):
        """a piano note: beat, beats held (the pedal), pitch, strength"""
        m = midi(n) if isinstance(n, str) else n; x = note(PIANO, m); t = s.at(b) + abs(R.normal(0, touch)); e = s.at(min(b + d, s.b[-1])) + (3.5 if b + d >= s.b[-1] else 0) - t; k = int(max(0.2, e) * SR); x = x[:k + int(0.35 * SR)].copy(); x[k:] *= np.linspace(1, 0, len(x[k:]))[:, None] ** 2 if len(x) > k else 1
        v *= R.uniform(0.92, 1.08); put(s.piano, x if v > 0.55 else low(x, 1200 + 5200 * v), t, v, (m - 62) / 90)   # a softer touch is a duller one
    def tune(s, line, v, up=0, start=0):
        for b, d, n in line: s.key(start + b, d + 0.15, midi(n) + up, v * (1 + 0.16 * np.sin((b % 16) / 16 * np.pi)) * (1.06 if d >= 1.5 else 0.94), 0.006)
    def hand(s, bar, notes, v, step=0.5):   # broken chord, held by the pedal to the end of the bar
        for i, n in enumerate(notes):
            if n: s.key(bar * s.beats + i * step, s.beats - i * step + 0.1, n, v * (1.15 if i == 0 else 0.86 + 0.1 * ((i % 4) == 2)))
    def cello(s, line, v, start=0, who=1, pan=-0.12, dull=2600):
        """bowed notes, each running into the next; a long one changes bow; `who` players, each a little off the others"""
        for p in range(who):
            for b, d, n in line:
                m = midi(n); t0, t1 = s.at(start + b), s.at(start + b + d); t = t0 + (R.normal(0, 0.03) if p else 0); j = 0
                while t < t1 - 0.05:
                    x = note(CELLO, m, (p + j) % 3 if who > 1 else j % 2); L = min(len(x) / SR * 0.74, t1 - t + 0.16); rest = t1 - (t + L); L = L if rest > 0.7 or rest < 0 else L; k = int(L * SR); y = x[:k].copy(); a = int((0.1 if j == 0 and who == 1 else 0.28) * SR); r = int((0.22 if t + L >= t1 else 0.4) * SR); a, r = min(a, k // 2), min(r, k // 2)
                    y[:a] *= np.sin(np.linspace(0, np.pi / 2, a))[:, None]; y[-r:] *= np.cos(np.linspace(0, np.pi / 2, r))[:, None]; w = np.sqrt(np.maximum(0, mean((y ** 2).mean(1), 8820))) + 0.05; y *= (0.2 / w)[:, None] ** 0.85   # evens out the swell each recording has of its own
                    put(s.bow, low(y, dull), t, v * (1 + 0.14 * np.sin(np.pi * (b % 16) / 16) if who == 1 else 0.6 + 0.55 * np.sin(np.pi * (b + 2) / (line[-1][0] + 8))) / who ** 0.6, pan + (p - (who - 1) / 2) * 0.22); t += L - 0.4 if t + L < t1 else 9; j += 1
    def save(s, name, out):
        x = hall(s.piano, 2.6, 0.42, 3600) + hall(s.bow, 3.2, 0.6, 2800); x = x - low(x, 30); x[-int(2 * SR):] *= np.linspace(1, 0, int(2 * SR))[:, None] ** 1.5
        w = np.sqrt(np.maximum(0, mean((x ** 2).mean(1), SR))); x *= 0.11 / np.percentile(w, 90); p = np.abs(x).max(); x = np.tanh(x / 0.9) * 0.9 if p > 0.8 else x
        f = f'{out}/score_{name}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '80k', f], input=x.astype('<f4').tobytes(), check=True); print(name, '%.1f s, peak %.2f, %d kB' % (len(x) / SR, p, os.path.getsize(f) // 1024))

# The tune, in D: eight bars, and eight that answer and come home.
LAMP = [(0, 1, 'F#4'), (1, 1, 'A4'), (2, 2, 'D5'), (4, 1.5, 'C#5'), (5.5, .5, 'B4'), (6, 2, 'A4'), (8, 1, 'F#4'), (9, 1, 'A4'), (10, 1.5, 'E5'), (11.5, .5, 'D5'), (12, 1, 'D5'), (13, 3, 'B4'),
        (16, 1, 'A4'), (17, 1, 'D5'), (18, 1.5, 'F#5'), (19.5, .5, 'E5'), (20, 1, 'G5'), (21, 1, 'E5'), (22, 2, 'B4'), (24, 2, 'D5'), (26, 1, 'B4'), (27, 1, 'A4'), (28, 3.6, 'C#5')]
HOME = [(0, 1, 'F#4'), (1, 1, 'A4'), (2, 2, 'D5'), (4, 1.5, 'E5'), (5.5, .5, 'D5'), (6, 2, 'C#5'), (8, 1, 'D5'), (9, 1, 'B4'), (10, 1.5, 'G4'), (11.5, .5, 'A4'), (12, 1, 'B4'), (13, 3, 'A4'),
        (16, 1, 'B4'), (17, 1, 'D5'), (18, 2, 'G5'), (20, 1.5, 'F#5'), (21.5, .5, 'E5'), (22, 2, 'D5'), (24, 2, 'E5'), (26, 1, 'D5'), (27, 1, 'C#5'), (28, 4, 'D5')]
UNDER = [['D2', 'A2', 'D3', 'F#3', 'A3', 'F#3', 'D3', 'A2'], ['C#2', 'A2', 'C#3', 'E3', 'A3', 'E3', 'C#3', 'A2'], ['B1', 'F#2', 'B2', 'D3', 'F#3', 'D3', 'B2', 'F#2'], ['G1', 'D2', 'G2', 'B2', 'D3', 'B2', 'G2', 'D2'],
         ['F#2', 'A2', 'D3', 'F#3', 'A3', 'F#3', 'D3', 'A2'], ['E2', 'B2', 'E3', 'G3', 'B3', 'G3', 'E3', 'B2'], ['A1', 'E2', 'A2', 'D3', 'E3', 'D3', 'A2', 'E2'], ['A1', 'E2', 'A2', 'C#3', 'E3', 'C#3', 'A2', None]]
BACK = [UNDER[0], ['A1', 'E2', 'A2', 'C#3', 'E3', 'C#3', 'A2', 'E2'], ['G1', 'D2', 'G2', 'B2', 'D3', 'B2', 'G2', 'D2'], ['D2', 'A2', 'D3', 'F#3', 'A3', 'F#3', 'D3', 'A2'],
        ['G1', 'D2', 'G2', 'B2', 'D3', 'B2', 'G2', 'D2'], ['B1', 'F#2', 'B2', 'D3', 'F#3', 'D3', 'B2', 'F#2'], ['A1', 'E2', 'A2', 'D3', 'E3', 'C#3', 'A2', 'E2'], ['D2', 'A2', 'D3', 'F#3', 'A3', None, None, None]]
def lamp(out):   # at home: the tune alone on the piano, once bare, once with the left hand moving
    c = Cue(60, 18)
    for i, ns in enumerate([['D2', 'A2'], ['D2', 'A2']]): c.hand(i, [ns[0], None, ns[1], None, 'D3', None, 'F#3', None], 0.34)
    c.tune(LAMP, 0.62, start=8); c.tune(HOME, 0.6, start=40)
    for i, b in enumerate(UNDER): c.hand(2 + i, [b[0], None, b[2], None, b[4], None, b[3], None], 0.34)
    for i, b in enumerate(BACK): c.hand(10 + i, b, 0.33)
    c.save('lamp', out)
def count(out):   # waiting up: one low bell, a cello that hardly moves, and the first notes of the tune, which never get to the end
    c = Cue(52, 16)
    for i, (r, up) in enumerate([('B1', 'F#3'), ('B1', 'F#3'), ('G1', 'D3'), ('F#1', 'C#3')] * 4):
        c.key(i * 4, 4, r, 0.5); c.key(i * 4 + 1.5, 2.5, up, 0.26); c.key(i * 4 + 2.5, 1.5, midi(up) + {'B1': 5, 'G1': 4, 'F#1': 9}[r], 0.22)
    for s0, line in ((8, [(0, 1, 'D4'), (1, 1, 'F#4'), (2, 4, 'B4')]), (16, [(0, 1, 'D4'), (1, 1, 'F#4'), (2, 1.5, 'C#5'), (3.5, .5, 'B4'), (4, 4, 'A#4')]), (32, [(0, 1, 'D4'), (1, 1, 'F#4'), (2, 3, 'B4'), (5, 1, 'A4'), (6, 2, 'F#4')]), (40, [(0, 1, 'G4'), (1, 1, 'B4'), (2, 2, 'D5'), (4, 1.5, 'C#5'), (5.5, .5, 'B4'), (6, 2, 'A#4')]), (52, [(0, 1, 'D4'), (1, 1, 'F#4'), (2, 8, 'B4')])): c.tune(line, 0.46, start=s0)
    c.cello([(16, 4, 'B2'), (20, 4, 'B2'), (24, 4, 'G2'), (28, 4, 'F#2'), (32, 8, 'B2'), (40, 4, 'G2'), (44, 4, 'F#2'), (48, 8, 'B2'), (56, 7, 'B2')], 0.3, who=2, dull=1100)
    c.save('count', out)
def down(out):   # he could not close his hand: the tune in the minor, low, on one cello
    c = Cue(54, 14)
    c.cello([(4, 1, 'D3'), (5, 1, 'F#3'), (6, 2, 'B3'), (8, 1.5, 'A3'), (9.5, .5, 'G3'), (10, 2, 'F#3'), (12, 1, 'D3'), (13, 1, 'F#3'), (14, 1.5, 'C#4'), (15.5, .5, 'B3'), (16, 1, 'B3'), (17, 3, 'G3'),
             (20, 1, 'E3'), (21, 1, 'G3'), (22, 2, 'B3'), (24, 1.5, 'A3'), (25.5, .5, 'G3'), (26, 2, 'F#3'), (28, 2, 'G3'), (30, 2, 'E3'), (32, 4, 'F#3'), (36, 1, 'D3'), (37, 1, 'F#3'), (38, 2, 'B3'), (40, 2, 'A3'), (42, 2, 'G3'), (44, 2, 'F#3'), (46, 2, 'E3'), (48, 6, 'D3')], 0.62)
    for i, (r, a, b) in enumerate([('B1', 'F#3', 'D4'), ('B1', 'F#3', 'D4'), ('D2', 'F#3', 'A3'), ('B1', 'F#3', 'D4'), ('G1', 'D3', 'B3'), ('E2', 'G3', 'B3'), ('D2', 'F#3', 'A3'), ('E2', 'G3', 'B3'), ('F#1', 'C#3', 'A#3'), ('B1', 'F#3', 'D4'), ('D2', 'F#3', 'A3'), ('G1', 'D3', 'B3'), ('G1', 'D3', 'B3'), ('G1', 'D3', 'B3')]):
        c.key(i * 4, 4, r, 0.42); c.key(i * 4 + 1, 3, a, 0.24); c.key(i * 4 + 2, 2, b, 0.24)
    c.save('down', out)
def lit(out):   # the lamp comes on: the tune on the cello, then handed to the piano over the whole section
    c = Cue(64, 18)
    c.hand(0, ['D2', 'A2', 'D3', 'F#3', 'A3', 'F#3', 'D3', 'A2'], 0.36); c.hand(1, ['D2', 'A2', 'D3', 'F#3', 'A3', 'F#3', 'D3', 'A2'], 0.38)
    c.cello([(b, d, n[:-1] + str(int(n[-1]) - 1)) for b, d, n in LAMP], 0.6, start=8)
    for i, b in enumerate(UNDER): c.hand(2 + i, b, 0.36 + 0.012 * i)
    c.tune(HOME, 0.78, start=40); c.tune([x for x in HOME if x[1] >= 1], 0.34, up=-12, start=40)
    for i, b in enumerate(BACK): c.hand(10 + i, b, 0.46)
    for part, v in (('D3 E3 D3 F#3 B2 D3 E3 D3', 0.36), ('A2 C#3 B2 A2 G2 F#2 A2 A2', 0.36), ('D2 A2 G2 D2 G2 D2 A2 D2', 0.42)): c.cello([(i * 4, 4, n) for i, n in enumerate(part.split())], v, start=40, who=3, dull=1700)
    c.save('lit', out)
def north(out):   # the opening: low strings that keep coming, and the tune far off over them
    c = Cue(66, 14)
    for bar in range(13):
        r = ['D2', 'D2', 'D2', 'D2', 'A#1', 'A#1', 'C2', 'C2', 'D2', 'D2', 'G1', 'A1', 'D2'][bar]; v = 0.26 + 0.24 * min(1, bar / 9)
        for i in range(8 if bar < 12 else 1): c.key(bar * 4 + i * 0.5, 0.75 if bar < 12 else 8, midi(r) + (12 if i % 4 == 3 else 7 if i % 2 else 0), v * (1.2 if i in (0, 3, 6) else 0.8))
    c.tune([(8, 1, 'D4'), (9, 1, 'F4'), (10, 4, 'A4'), (14, 1, 'G4'), (15, 1, 'E4'), (16, 1, 'D4'), (17, 1, 'F4'), (18, 4, 'A#4'), (22, 1, 'A4'), (23, 1, 'G4'), (24, 1, 'E4'), (25, 1, 'G4'), (26, 4, 'C5'), (30, 1, 'D5'), (31, 1, 'E5'), (32, 1, 'A4'), (33, 1, 'D5'), (34, 4, 'F5'), (38, 1, 'E5'), (39, 1, 'D5'), (40, 2, 'A#4'), (42, 2, 'D5'), (44, 4, 'C#5'), (48, 7, 'D5')], 0.6)
    for part, v in (('D3 D3 D3 D3 D3 D3 E3 E3 F3 F3 D3 C#3 D3', 0.3), ('A2 A2 A2 A2 A#2 A#2 G2 G2 A2 A2 A#2 A2 A2', 0.3), ('D2 D2 D2 D2 D2 D2 C2 C2 D2 D2 G2 A2 D2', 0.36)): c.cello([(i * 4, 4 if i < 12 else 7, n) for i, n in enumerate(part.split()) if i > 1], v, who=3, dull=1300)
    c.save('north', out)
def pub(out):   # Rook at the pub's upright: the same tune, but as a jig, with the left hand going back and forth. Two strings to a note, not quite in tune with each other
    c = Cue(318, 49, 3, 6, 0.03)
    A = 'F#4 2 A4 1 D5 2 A4 1|C#5 2 B4 1 A4 3|F#4 2 A4 1 E5 2 D5 1|D5 1 C#5 1 D5 1 B4 3|A4 2 D5 1 F#5 2 E5 1|G5 2 E5 1 B4 3|D5 2 B4 1 A4 2 B4 1|C#5 1 D5 1 E5 1 A4 3'
    B = 'F#4 2 A4 1 D5 2 A4 1|E5 2 D5 1 C#5 3|D5 2 B4 1 G4 2 A4 1|B4 2 G4 1 A4 3|B4 2 D5 1 G5 2 B5 1|F#5 2 E5 1 D5 3|E5 2 D5 1 E5 1 D5 1 C#5 1|D5 3 D5 2 A4 1'
    def line(text, bar, v, oct=0):
        b = bar * 6
        for m in text.split('|'):
            n = m.split()
            for p, d in zip(n[::2], n[1::2]):
                acc = 1.12 if b % 3 == 0 else 0.9; c.key(b, float(d) * 0.92, p, v * acc, 0.009)
                if oct: c.key(b, float(d) * 0.92, midi(p) + 12, v * 0.62 * acc, 0.012)
                b += int(d)
    D, Ac, Bm, G, Df, Em, Aa = ('D2', 'A2', 'A3 D4 F#4'), ('C#2', 'A2', 'A3 C#4 E4'), ('B1', 'F#2', 'B3 D4 F#4'), ('G1', 'D2', 'G3 B3 D4'), ('F#2', 'A2', 'A3 D4 F#4'), ('E2', 'B2', 'G3 B3 E4'), ('A1', 'E2', 'A3 C#4 G4')
    left = [D, Ac, Bm, G, Df, Em, Aa, Aa, D, Aa, G, D, G, Bm, Aa, D]
    for bar in range(48):
        r, f, ch = left[bar % 16]; v = 0.4 + 0.06 * (bar >= 16) + 0.05 * (bar >= 32)
        for beat, n in ((0, [r] + ([midi(r) + 12] if bar >= 16 else [])), (2, ch.split()), (3, [f]), (5, ch.split())):
            for q in n: c.key(bar * 6 + beat, 1.0 if beat in (2, 5) else 1.6, q, v * (1 if beat in (0, 3) else 0.62), 0.01)
    line(A, 0, 0.6); line(B, 8, 0.62); line(A, 16, 0.68, 1); line(B, 24, 0.7, 1); line(A, 32, 0.72); line(B, 40, 0.78, 1)
    for q in 'D2 D3 A3 D4 F#4 D5'.split(): c.key(48 * 6, 5, q, 0.7)
    x = c.piano; t = np.arange(len(x)); w = np.interp(t * 1.0042, t, x[:, 0]); c.piano = np.stack([x[:, 0] * 0.8 + w * 0.5, x[:, 1] * 0.7 + np.interp(t * 0.9968, t, x[:, 1]) * 0.55], 1); c.piano = c.piano - low(c.piano, 170) * 0.7   # a small wooden case has little bass
    c.save('pub', out)
if __name__ == '__main__':
    PIANO = {k: f for k, f in bank(sys.argv[1] + '/*.ogg').items() if k <= 96}; CELLO = bank(sys.argv[2] + '/*.mp3', ('As4',))
    for n in sys.argv[4:] or ['lamp', 'count', 'down', 'lit', 'north', 'pub']: globals()[n](sys.argv[3])
