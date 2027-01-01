#!/usr/bin/env python3
"""The game's sound effects, cut from recordings: engines, guns, explosions, hits.
   python3 tools/sounds.py <folder of <id>.wav> assets/sounds      (needs numpy, scipy and ffmpeg)
The recordings are clips of FSD50K (huggingface.co/datasets/Fhrozen/FSD50k, clips/dev/<id>.wav and clips/eval/391516.wav), each CC0 or CC BY: see assets/CREDITS.md.
Writes one mp3 with everything in it and a json saying where each piece starts and how long it is. A loop is written with PAD seconds of itself before and after, so it closes without a click wherever the mp3 puts its first sample."""
import sys, json, subprocess, numpy as np
from scipy.signal import butter, sosfilt, resample_poly
R, PAD, GAP = 44100, 0.25, 0.15; src, out = sys.argv[1], sys.argv[2]; rng = np.random.default_rng(7)

def take(k, a=0, b=None):
    w = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{src}/{k}.wav', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
    return w[int(a * R):None if b is None else int(b * R)].copy()
def band(w, lo=None, hi=None, n=2):
    if lo: w = sosfilt(butter(n, lo, 'high', fs=R, output='sos'), w)
    if hi: w = sosfilt(butter(n, hi, 'low', fs=R, output='sos'), w)
    return w
def speed(w, k): return np.interp(np.arange(0, len(w) - 1, k), np.arange(len(w)), w)
def fade(w, i=0.003, o=0.3): w = w.copy(); a, b = int(i * R), min(len(w), int(o * R)); w[:a] *= np.linspace(0, 1, a); w[-b:] *= np.linspace(1, 0, b) ** 2; return w
def peak(w, v=0.9): return w * v / np.abs(w).max()
def level(w, db=-18): return w * 10 ** (db / 20) / np.sqrt((w ** 2).mean())
def add(*ws): n = max(len(w) for w in ws); return sum(np.pad(w, (0, n - len(w))) for w in ws)
def steady(w, secs=0.35):   # evens out a passage that swells
    n = int(secs * R) | 1; c = np.cumsum(np.concatenate([[0], np.pad(w ** 2, n // 2, 'reflect')])); e = np.sqrt(np.maximum(c[n:] - c[:-n], 0) / n) + 1e-4; return w / e
def loop(w, x=0.7):   # the end laid over the beginning
    n = int(x * R); t = np.linspace(0, np.pi / 2, n); h = w[:-n].copy(); h[:n] = h[:n] * np.sin(t) + w[-n:] * np.cos(t); return h
def rattle(shots, rate, secs, loose=0.0008):   # single shots laid in a ring: what runs over the end comes in again at the start
    n = int(secs * R); o = np.zeros(n)
    for i in range(round(rate * secs)): s = shots[rng.integers(len(shots))] * rng.uniform(0.7, 1); at = int(i * n / round(rate * secs) + rng.normal(0, loose) * R); o[(at + np.arange(len(s))) % n] += s
    return o

# one shot each from machine guns fired in the open, cut before the next
def cut(k, at, secs, hi=None): w = take(k, at, at + secs); w = w[max(0, np.argmax(np.abs(w) > 0.3 * np.abs(w).max()) - 40):]; return fade(peak(band(w, 45, hi)), 0.001, secs * 0.6)
fifty = [cut('239138', a, 0.12) for a in (0.1, 0.22, 0.34, 1.26, 1.38, 2.84)] + [cut('160355', a, 0.09) for a in (0.6, 0.78, 0.96)]
chain = loop(speed(take('67578'), 1.4), 0.1); over = lambda w, v: w + v[:len(w)] if len(v) >= len(w) else w + np.resize(v, len(w))
echo = fade(band(take('160355', 3.9, 6.0), 60), 0.02, 1.2)

rush = peak(speed(take('162417', 0.1, 6.1), 1.6))[:int(2.6 * R)]; rush *= np.exp(-np.arange(len(rush)) / R * 1.4)

LOOPS = {   # name: the loop and how loud it is written
    'idle': (loop(steady(take('187734', 1, 10))), -20), 'roar': (over(level(loop(steady(take('187708', 0.2, 9.4), 1.5))), level(loop(steady(take('189446', 2.7, 7), 1.5)))), -18), 'reheat': (over(level(loop(steady(take('276291', 5, 13), 1.5))), 0.6 * level(loop(steady(band(take('162408', 0.6, 8.7), 30), 1.5)))), -17),
    'inside': (loop(steady(take('184723', 0.2, 9.8), 1.5)), -20), 'wind': (loop(steady(take('162417', 0.1, 6.1))), -20), 'tick': (loop(steady(band(take('143556', 0.9, 6.6), None, 1200, 1))), -20), 'drone': (loop(steady(band(take('391516', 9.3, 19.6), 40, 1500, 1))), -18),
    'gun_prop': (loop(take('160355', 0.6, 2.3), 0.077), -15), 'gun_jet': (chain + 0.7 * rattle(fifty, 50, len(chain) / R)[:len(chain)], -14) }
b = take('189778'); far = lambda w, hi: fade(band(w, 30, hi), 0.004, 0.35)
SHOTS = {
    'boom1': add(b[int(4.05 * R):int(8 * R)], 0.7 * band(take('67458'), None, 900)), 'boom2': add(b[int(1.98 * R):int(3.9 * R)], 0.8 * speed(take('182429', 0, 1.5), 0.75)), 'boom3': add(take('388329', 0, 3.2), 0.5 * take('67464')),
    'far1': add(far(take('182797', 0.45, 5), 900), far(speed(take('67480'), 0.6), 500)), 'far2': add(far(speed(b[int(4.05 * R):int(8 * R)], 0.8), 700), far(speed(take('67475'), 0.55), 400)),
    'launch': add(peak(speed(take('404435', 8.55, 9.2), 0.5)), 0.4 * rush, 0.4 * peak(take('162361', 0, 0.6))),   # a firework rocket leaving the ground, slowed down
    'hit1': add(peak(take('400866', 1.7, 2.4)), 0.35 * peak(take('386113'))), 'hit2': add(peak(take('400866', 5.23, 5.9)), 0.3 * peak(speed(take('386113'), 0.8))), 'hit3': add(peak(take('267893', 0.22, 0.9)), 0.4 * peak(take('400866', 7.08, 7.7))),
    'pass': fade(take('215447', 2.3, 6.3), 0.15, 2.5),   # a fighter going by with everything lit
    'pass0': fade(take('143560', 6.4, 10.2), 0.15, 2),   # and a propeller fighter
    'echo': echo, 'flare': take('404436', 5.85, 6.3), 'thunder': take('394071', 0, 6), 'gear': add(fade(speed(take('386278'), 0.45)[:int(1.4 * R)], 0.15, 0.3) * 0.5, np.pad(peak(take('400866', 3.45, 4.1)), (int(1.25 * R), 0))) }
tape, spots, at = [], {}, 0.0
def lay(w): global at; tape.append(w); tape.append(np.zeros(int(GAP * R))); at += (len(w) + int(GAP * R)) / R
for k, (w, db) in LOOPS.items():
    w = level(w, db); w = np.tanh(w * 1.1) / 1.1; n = int(PAD * R); spots[k] = [round(at + PAD, 4), round(len(w) / R, 4), 1]; lay(np.concatenate([w[-n:], w, w[:n]]))
for k, w in SHOTS.items(): w = fade(peak(np.tanh(peak(w, 1.3)), 0.92)); spots[k] = [round(at, 4), round(len(w) / R, 4)]; lay(w)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', out + '.mp3'], input=np.concatenate(tape).astype(np.float32).tobytes(), check=True)
json.dump(spots, open(out + '.json', 'w')); print(len(spots), 'pieces,', round(at, 1), 's')
