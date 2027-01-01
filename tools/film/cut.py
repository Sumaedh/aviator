# The finished film out of the rendered frames: colour, light bloom, the title, sound.  python cut.py <out.mp4> [enc]   first a nearly lossless copy (MID), then two passes to a file of MB megabytes; enc: only the second step.  GRAIN=.017 adds film grain, which costs more than this size can pay;   a frame that is not there yet is replaced by the nearest one that is
import sys, subprocess, glob, os; from post import *; from multiprocessing import Pool; from PIL import Image, ImageDraw, ImageFont
W, H, FPS, LEN = 1920, 804, 24, 47; GRAIN = float(os.environ.get('GRAIN', 0)); MB = float(os.environ.get('MB', 9.6)); MID = os.environ.get('MID', 'out/_mid.mkv')
SHOT = [('f1', 0, 'ev=1.1,pow=1.35', 't4'), ('f2', 5.5, 'ev=.72,pow=1.3', 'u62'), ('f3', 10, 'ev=.75,pow=1.35', 'r2'), ('f4', 15.2, 'ev=.72,pow=1.3', 'k1'), ('f5', 20, 'ev=.75,pow=1.3', 'h1'), ('f6', 24.3, 'ev=1.35,pow=1.3', 'q1'), ('f7', 28, 'ev=1,pow=1.3', 'q2'), ('f8', 32.5, 'ev=.9,pow=1.35', 'n1'), ('f9', 37.3, 'ev=1,pow=1.3', 'q3'), ('', 42.5, '', '')]
ease = lambda t, a, b: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, (t - a) / (b - a))))
def words():   # drawn once at twice the size, moved a little each frame
    im = Image.new('L', (W * 2, H * 2)); d = ImageDraw.Draw(im)
    def line(s, font, size, gap, y): f = ImageFont.truetype(f'{HERE}/font/{font}.ttf', size); w = sum(d.textlength(c, font=f) for c in s) + gap * (len(s) - 1); x = W - w / 2; [(d.text((x + sum(d.textlength(q, font=f) + gap for q in s[:i]), y), c, font=f, fill=255, anchor='ls')) for i, c in enumerate(s)]; return w
    w = line('AVIATOR', 'cinzel600', 300, 74, H + 40); d.rectangle((W - w / 2, H + 118, W + w / 2, H + 121), fill=150); line('AIR COMBAT', 'cinzel400', 84, 62, H + 236); return np.asarray(im).astype('f4') / 255
TITLE = None
def title(t, i):
    global TITLE; TITLE = words() if TITLE is None else TITLE; u = t - 42.5; k = .5 * (.965 + .012 * u); m = cv2.warpAffine(TITLE, np.array([[k, 0, W / 2 - k * W], [0, k, H / 2 - k * H]], 'f4'), (W, H), flags=cv2.INTER_AREA); x = np.arange(W, dtype='f4'); sweep = np.exp(-((x - W * (.05 + .42 * u)) / (W * .10)) ** 2) * ease(u, .3, 1.0) * (1 - ease(u, 2.2, 3.0))
    c = m[..., None] * np.array([.93, .84, .66], 'f4') * (.62 + .9 * sweep)[None, :, None]; c = c + cv2.GaussianBlur(c, (0, 0), 18) * .55 + cv2.GaussianBlur(c, (0, 0), 70) * .5; return np.clip(c * ease(u, .02, .55) * (1 - ease(t, 45.3, 46.7)), 0, 1)
def one(i):
    t = i / FPS; tag, t0, o, alt = [s for s in SHOT if s[1] <= t + 1e-6][-1]
    if not tag: c = title(t, i)
    else:
        f = 1 + round((t - t0) * FPS); have = sorted(int(os.path.basename(p)[:4]) for p in glob.glob(f'out/{tag}/[0-9]*[0-9].exr') if 'tmp' not in p); d = tag if have else alt; have = have or sorted(int(os.path.basename(p)[:4]) for p in glob.glob(f'out/{alt}/[0-9]*[0-9].exr') if 'tmp' not in p); g = min(have, key=lambda q: abs(q - f)); c, _ = read(f'out/{d}/{g:04d}.exr'); c = finish(c, eval(f'dict({o},grain=0)'), f)[..., ::-1].astype('f4') / 255; c = cv2.resize(c, (W, H), interpolation=cv2.INTER_LANCZOS4); c = c + .45 * (c - cv2.GaussianBlur(c, (0, 0), 1.1)); c *= ease(t, .12, 1.0) * (1 - ease(t, 42.28, 42.5))
    r = np.random.default_rng(i); g = cv2.GaussianBlur(r.standard_normal((H, W)).astype('f4'), (0, 0), .62); l = c.mean(2); c = c + (g * GRAIN * (.18 + 1.5 * np.sqrt(np.clip(l, 0, 1)) * np.clip(1 - l, 0, 1)))[..., None] if tag else c; return (np.clip(c, 0, 1) * 255 + r.random((H, W, 1))).clip(0, 255).astype('u1').tobytes()   # a little unevenness, or a dark sky shows steps
if __name__ == '__main__':
    if 'enc' not in sys.argv:
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '6', '-g', '24', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', MID], stdin=subprocess.PIPE)
        with Pool(3) as P:
            for i, b in enumerate(P.imap(one, range(LEN * FPS), 4)): p.stdin.write(b)
        p.stdin.close(); p.wait(); print('copy', os.path.getsize(MID) / 1e6, 'MB')
    kb = int(MB * 8000 / LEN - 132); vf = os.environ.get('VF', ''); x = ['-c:v', 'libx264', '-profile:v', 'high', '-preset', 'veryslow', '-b:v', f'{kb}k', '-maxrate', f'{kb * 2.2:.0f}k', '-bufsize', f'{kb * 4}k', '-tune', 'film', '-g', '48', '-x264-params', 'aq-mode=3', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-passlogfile', MID + '.log'] + (['-vf', vf] if vf else [])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', MID, *x, '-pass', '1', '-an', '-f', 'null', '/dev/null'], check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', MID, '-i', 'snd/film.wav', *x, '-pass', '2', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', sys.argv[1]], check=True); print(os.path.getsize(sys.argv[1]) / 1e6, 'MB')
