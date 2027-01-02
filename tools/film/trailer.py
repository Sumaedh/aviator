# The trailer behind "Watch the trailer" in the menu: Sumaedh's own beat edit (words, order, beats, look), cut again with gameplay filmed on Ultra by trailer_shots.cjs. Two versions, a wide one and a tall one.
# python trailer.py <folder of trailer_shots.cjs> <Anton.ttf> [tall|wide]     needs ffmpeg and "pip install librosa"; Anton is free (github.com/google/fonts, OFL). Writes assets/film/trailer_<shape>.mp4, then checks each cut against the beat
import subprocess, sys, tempfile, os, librosa, numpy as np
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); SHOT, FONT = map(os.path.abspath, sys.argv[1:3])
OPEN, MUSIC, MUSIC_START, FPS, DROP = f'{ROOT}/assets/film/opening.mp4', f'{ROOT}/assets/home/score_fight.mp3', 36.0, 30, 5   # DROP: which shot gets the white flash
SIZE = {'tall': (1080, 1920), 'wide': (1920, 804)}
# a second of the opening film or the name of a gameplay shot, how many beats, which part of the film a tall picture keeps (0 left .. 1 right), word on screen
SHOTS = [(1.5, 2, .30, 'THE'), (8.5, 2, .50, 'SKY'), (24.8, 2, .50, 'IS'), (20.5, 1, .50, ''), ('wheel', 1, 0, ''), (17.2, 2, .50, 'OURS'), ('pass', 1, 0, ''), ('hunt', 2, 0, ''), ('kill', 1, 0, ''), ('strike', 1, 0, ''), ('night', 1, 0, ''),
  (33.8, 2, .62, ''), (35.6, 1, .68, ''), ('ice', 1, 0, ''), ('visor', 1, 0, ''), ('pit', 1, 0, ''), ('burst', 1, 0, ''), (11.0, 2, .55, ''), (18.5, 2, .5, ''), (None, 4, 0, 'AVIATOR')]
LOOK = "eq=contrast=1.18:brightness=-0.06:saturation=0.8,colorbalance=bs=0.06:rs=-0.03:rh=0.05:bh=-0.04,vignette=PI/4.5"
# the game at golden hour is warm already, and its nights are dark already
GAME = "eq=contrast=1.1:brightness={}:saturation=0.86,colorbalance=bs=0.05:rs=-0.02:gh=-0.02:bh=0.04,vignette=PI/5"

def run(*a): subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, a)], check=True)
y, sr = librosa.load(MUSIC, sr=22050); beats = librosa.beat.beat_track(y=y, sr=sr, units='time')[1]; beats = beats[beats >= MUSIC_START]; zero = beats[0]
frames = [round((beats[i] - zero) * FPS) for i in np.cumsum([0] + [s[1] for s in SHOTS])]; T = frames[-1] / FPS   # every cut sits on a beat
for shape in sys.argv[3:] or SIZE:
    W, H = SIZE[shape]; big = W / 720 if W < H else H / 804; out = f'{ROOT}/assets/film/trailer_{shape}.mp4'
    with tempfile.TemporaryDirectory() as tmp:
        for i, (src, _, x, word) in enumerate(SHOTS):
            n = frames[i + 1] - frames[i]; d = n / FPS; game = isinstance(src, str); film = src is not None and not game
            if game: assert len(os.listdir(f'{SHOT}/{src}_{shape}')) >= n, f'{src}: {n} frames wanted'
            inp = ['-framerate', FPS, '-i', f'{SHOT}/{src}_{shape}/%04d.jpg'] if game else ['-ss', src, '-i', OPEN] if film else ['-f', 'lavfi', '-i', f'color=black:s={W}x{H}:r={FPS}']
            f = f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}:(iw-{W})*{x if film else .5}:(ih-{H})/2,setsar=1"
            if film or game: f += f",scale=w='2*trunc({W}*(1.02+0.10*exp(-9*t))/2)':h=-2:eval=frame,crop={W}:{H},{LOOK if film else GAME.format(0.02 if src == 'night' else -0.03)}"   # a quick punch in on each cut
            if word: f += f",drawtext=fontfile={FONT}:text='{word}':fontsize={round((170 if W < H and src is None else 150 if W < H else 260 if src is None else 210) * big)}:fontcolor=white:x=(w-tw)/2:y=(h-th)/2:shadowcolor=black@0.6:shadowx=4:shadowy=4:alpha='min(1,t/0.08)'"
            if i == DROP: f += ",fade=t=in:d=0.2:color=white"
            if src is None: f += f",fade=t=out:st={d - .5}:d=0.5"
            run(*inp, '-vf', f, '-frames:v', n, '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', 12, '-pix_fmt', 'yuv420p', f'{tmp}/p{i:02}.mp4')
        open(f'{tmp}/parts.txt', 'w').write('\n'.join(f"file 'p{i:02}.mp4'" for i in range(len(SHOTS))))
        run('-f', 'concat', '-i', f'{tmp}/parts.txt', '-ss', zero, '-i', MUSIC, '-t', T, '-af', f'afade=t=in:d=0.05,afade=t=out:st={T - 1}:d=1,loudnorm=I=-14:TP=-1.5', '-ar', 48000,
            '-c:v', 'libx264', '-preset', 'slow', '-crf', os.environ.get('CRF', 23), '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out)
        # the finished file: is each cut really there, and how far from a beat in its own sound?
        run('-i', out, '-ac', 1, f'{tmp}/check.wav'); y, sr = librosa.load(f'{tmp}/check.wav', sr=22050); b = librosa.beat.beat_track(y=y, sr=sr, units='time')[1]
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', out, '-vf', 'scale=36:64,format=gray', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
    v = np.frombuffer(raw, np.uint8).reshape(-1, 64, 36).astype(float); jump = np.abs(np.diff(v, axis=0)).mean((1, 2)); miss = max(min(abs(b - f / FPS)) for f in frames[1:-1] if b[0] - .2 < f / FPS < b[-1] + .2) * 1000; lost = [i + 1 for i, f in enumerate(frames[1:-1]) if jump[f - 1] < 2.5 * np.median(jump)]
    print(f'{shape}: {os.path.getsize(out) / 1e6:.1f} MB, {len(v) / FPS:.2f} s (planned {T:.2f}), {len(frames) - 2} cuts, at most {miss:.0f} ms from a beat, not seen: {lost or "none"}')
    assert len(v) == frames[-1] and miss < 60 and not lost
print('all passed')
