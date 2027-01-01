# several frames of one shot under each other: strip.py tag f1,f2.. "look options" [columns]
import sys, subprocess, cv2, numpy as np
t, fs, o = sys.argv[1:4]; n = int(sys.argv[4]) if len(sys.argv) > 4 else 1; L = []
for f in fs.split(','): subprocess.run([sys.executable, 'look.py', f'tag={t}', f'f={f}', f'o={o}'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); L.append(cv2.imread(f'out/{t}.png'))
while len(L) % n: L.append(L[-1] * 0)
cv2.imwrite('out/_s.jpg', np.vstack([np.hstack(L[i:i + n]) for i in range(0, len(L), n)]))
