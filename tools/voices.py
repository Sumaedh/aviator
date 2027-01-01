# The spoken lines, from single recordings to the six files the game reads: python3 tools/voices.py <lines.json> <out folder> <folder of recordings> [<folder that wins> ...]
# lines.json (tools/lines.json): [key, who, words exactly as the game shows them, how it is acted, home|walk|intro|radio|aces|calls|show]; a recording is <key>.wav or .mp3. The named pilots and the calls halfway through a level are tools/lines_aces.json; the calls of an endless run and what wingmen answer, tools/lines_calls.json. Writes voice.wav, hale.wav, radio.wav, aces.wav and pub.wav with { words: [start, seconds] } beside each.
# The recordings: first set by VoxCPM2 (Apache 2.0, run on our own machine), voices invented from a description; second set, in the game since release 39, by ElevenLabs (Multilingual v2, stock voices). Nobody's real voice is copied.
import sys, json, os, numpy as np, soundfile as sf, librosa
SR = 44100; L = json.load(open(sys.argv[1])); out = sys.argv[2]; dirs = sys.argv[3:][::-1]; books = {'voice': ([], {}, [0.0]), 'hale': ([], {}, [0.0]), 'radio': ([], {}, [0.0]), 'aces': ([], {}, [0.0]), 'pub': ([], {}, [0.0]), 'calls': ([], {}, [0.0]), 'show': ([], {}, [0.0])}; missing = []
level = lambda a: np.sqrt(np.mean(a[np.abs(a) > .02 * np.abs(a).max() + 1e-4] ** 2))
find = lambda key: next((p for d in dirs for x in ('.mp3', '.wav') if os.path.exists(p := f'{d}/{key}{x}')), None)
usual = {}   # how loud each voice speaks in the middle of its lines
for key, who, *_ in L:
    if f := find(key): usual.setdefault(who, []).append(level(librosa.load(f, sr=SR, mono=True)[0]))
usual = {who: float(np.median(v)) for who, v in usual.items()}
for key, who, words, _, kind in L:
    f = find(key)
    if not f: missing.append(key); continue
    a, _ = librosa.load(f, sr=SR, mono=True); a = librosa.effects.trim(a, top_db=38, frame_length=1024, hop_length=256)[1]; b, _ = librosa.load(f, sr=SR, mono=True); a = b[max(0, a[0] - 900):a[1] + 2600]
    loud = level(a); a = np.tanh(a * (.09 / loud) * np.clip((loud / usual[who]) ** .4, .75, 1.35)); a[:300] *= np.linspace(0, 1, 300); a[-1200:] *= np.linspace(1, 0, 1200)   # every speaker as loud as the next, but a shout stays louder than a whisper
    tape, spots, at = books[kind if kind in ('aces', 'calls', 'show') else 'pub' if key[:2] in ('p1', 'p2', 'p3', 'c_') else {'home': 'voice', 'radio': 'radio'}.get(kind, 'hale')]; spots[words] = [round(at[0], 3), round(len(a) / SR, 3)]; gap = np.zeros(int(SR * .25)); tape += [a, gap]; at[0] += (len(a) + len(gap)) / SR
for n, (tape, spots, at) in books.items():
    if tape: sf.write(f'{out}/{n}.wav', np.concatenate(tape), SR); json.dump(spots, open(f'{out}/{n}.json', 'w'), ensure_ascii=False); print(n, len(spots), 'lines', round(at[0]), 's')
print('missing:', ' '.join(missing) or 'none')
