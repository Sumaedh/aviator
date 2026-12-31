# What a full pub sounds like, put together from single voices: python3 tools/pubsound.py <folder of recordings> <folder of picked lines> <out folder>
#   <recordings>/crowd_<who>.wav  one voice counting from one to ten with pauses; light_<who>.wav "The light." twice; cheer_<who>.wav shouts and laughter
#   writes <picked lines>/c_01..c_11.wav (tools/voices.py takes them from there), <out>/pub_cheer.mp3 and <out>/pub_murmur.mp3 (goes round without a seam)
import sys, os, glob, subprocess, numpy as np, soundfile as sf, librosa
SR = 44100; R = np.random.default_rng(3); RAW, PICK, OUT = sys.argv[1:4]
load = lambda f: librosa.load(f, sr=SR)[0]
def parts(a, gap, db=34):
    g = []
    for s, e in librosa.effects.split(a, top_db=db, frame_length=2048, hop_length=256):
        if g and s - g[-1][1] < gap * SR: g[-1][1] = e
        else: g.append([s, e])
    return [a[max(0, s - 700):e + 2600] for s, e in g if e - s > .12 * SR]
even = lambda x: x / (np.sqrt((x ** 2).mean()) + 1e-9) * .1
def shift(x, st): return librosa.effects.pitch_shift(x, sr=SR, n_steps=st) if st else x
def hall(x, secs, wet, seed):   # a low room full of people: short and dull
    r = np.random.default_rng(seed); n = int(secs * SR); h = r.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n); h = np.convolve(h, np.ones(9) / 9, 'same'); h /= np.sqrt((h ** 2).sum()); return np.concatenate([x, np.zeros(n)]) + wet * np.convolve(np.concatenate([x, np.zeros(n)]), h)[:len(x) + n] if len(x) < 5 * SR else x
def mp3(x, f, rate): p = f'{OUT}/{f}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', rate, p], input=(np.tanh(x * 1.1) / 1.1).astype('<f4').tobytes(), check=True); print(f, round(len(x) / SR, 1), 's', os.path.getsize(p) // 1024, 'kB')
who = [os.path.basename(f)[6:-4] for f in sorted(glob.glob(RAW + '/crowd_*.wav'))]; C = {w: parts(load(f'{RAW}/crowd_{w}.wav'), .16) for w in who}; assert all(len(c) == 10 for c in C.values()), {w: len(c) for w, c in C.items()}
def chorus(words, twice, spread):   # everybody at once: each voice a little early or late, and a second person beside each
    x = np.zeros(int(1.5 * SR))
    for w, a in words.items():
        for j in range(1 + twice):
            b = even(shift(a, 0 if j == 0 else R.choice([-1.6, -.9, 1.1, 1.9]))) * (1 if j == 0 else .7) * R.uniform(.75, 1.1); i = int(R.uniform(0, spread) * SR); n = min(len(b), len(x) - i); x[i:i + n] += b[:n]
    x = hall(x, .35, .5, 5); on = np.nonzero(np.abs(x) > .03)[0]; return x[max(0, on[0] - 400):on[-1] + 4000] / np.abs(x).max() * .8
for i in range(10):   # Pike begins alone; by six the whole room is in it
    say = {w: C[w][i] for w in who if i > 0 or w == 'pike'}; sf.write(f'{PICK}/c_{i + 1:02}.wav', chorus(say, i > 0, .03 + .05 * (i > 0)), SR)
sf.write(f'{PICK}/c_11.wav', chorus({w: parts(load(f'{RAW}/light_{w}.wav'), .3)[-1] for w in who}, True, .12), SR)
S = {w: parts(load(f'{RAW}/cheer_{w}.wav'), .25) for w in who}; x = np.zeros((int(5.5 * SR), 2))
for w in who:   # a burst of shouts, laughter running on under it
    for j in range(3):
        t = R.uniform(0, .25) + j * R.uniform(.02, .1)
        for a in [S[w][k] for k in R.permutation(len(S[w]))]:
            if t > 3.6: break
            b = even(shift(a, R.uniform(-2, 2))) * np.exp(-t / 2.2) * R.uniform(.5, 1); p = R.uniform(.15, .85); k = int(t * SR); n = min(len(b), len(x) - k); x[k:k + n] += b[:n, None] * [1 - p, p]; t += len(a) / SR * R.uniform(.5, .95)
e = [hall(x[:int(4.9 * SR), c], .5, .7, 7 + c) for c in (0, 1)]; x = np.stack(e, 1); x *= .8 / np.abs(x).max(); x[-SR:] *= np.linspace(1, 0, SR)[:, None]; mp3(x, 'pub_cheer', '96k')
L = 13 * SR; x = np.zeros((L, 2)); T = [f for f in sorted(glob.glob(PICK + '/*.wav')) if os.path.basename(f)[:2] in ('h1', 'h3', 'h6', 'h8', 'p1', 'p3', 'h9')]
for v in range(11):   # talk: pieces of sentences end to end, out of order, too many to follow
    t = R.uniform(0, 1.5); st = R.uniform(-2.5, 2); p = R.uniform(.05, .95); far = R.uniform(.35, 1)
    while t < 13:
        a = load(T[R.integers(len(T))]); n = int(R.uniform(.5, 1.6) * SR); s = R.integers(max(1, len(a) - n)); a = even(shift(a[s:s + n], st)) * far; k = min(len(a) // 3, 2600); a[:k] *= np.linspace(0, 1, k); a[-k:] *= np.linspace(1, 0, k); x[(int(t * SR) + np.arange(len(a))) % L] += a[:, None] * [1 - p, p]; t += len(a) / SR + (R.uniform(.4, 2.2) if R.random() < .4 else .02)
f = np.fft.rfftfreq(L, 1 / SR)[:, None]; x = np.fft.irfft(np.fft.rfft(x, axis=0) / (1 + (f / 1500) ** 2) * (f > 110), L, axis=0); x *= .3 / np.abs(x).max(); mp3(x, 'pub_murmur', '64k')
