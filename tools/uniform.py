# Hale's tweed jacket made into a service uniform worn with an open collar: python3 uniform.py <body_color> <out.png>. Called by people.mjs. The badge is our own; no real service's.
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
im = Image.open(sys.argv[1]).convert('RGB'); N = im.size[0]; a = np.asarray(im).astype(np.float32) / 255; y, x = np.mgrid[:N, :N] / N; lum = a @ np.array([.3, .6, .1], np.float32)
soft = lambda m, r: np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
red = (a[..., 0] > a[..., 1] * 1.7) & (a[..., 0] > a[..., 2] * 1.5) & ~((y > .83) & (a[..., 0] > .5)); red = soft(soft(red, 5) > .5, 1.2); skin = (y > .83) & ((x < .245) | (x > .755)) & (a[..., 0] > .45)
side = np.abs(x - .5); cloth = (side < .18) & (y < .905) | (side > .225) & (y > .425) & (y < .835) & ~((side < .285) & (y > .7) & (side < .285 - (.835 - y) * .12)); cloth = soft(cloth & ~skin & (red < .5), 1.2) * (1 - red)
shade = soft(lum, N / 90); fine = (soft(lum, 1) - soft(lum, 5)) * .22; rng = np.random.default_rng(2); weave = soft(np.clip(.5 + rng.standard_normal((N, N)) * .25, 0, 1), .8) - .5
seam = np.clip(soft(lum, 3) - shade, -1, 0) * .5; k = (shade / .33) ** .9 + (fine + seam) * 2 + weave * .16
b = a * (1 - cloth[..., None]) + np.clip(np.array([.115, .150, .215]) * k[..., None], 0, 1) * cloth[..., None]
legs = ((side > .2) & (y < .45))[..., None]; b = np.where(legs, np.clip(lum[..., None] * np.array([.85, 1.1, 1.55]) * 1.25, 0, 1), b)
sh = np.clip(soft(lum, 2) / .17, .25, 1.25); b = b * (1 - red[..., None]) + np.array([.64, .69, .76]) * sh[..., None] * red[..., None]
o = Image.fromarray((np.clip(b, 0, 1) * 255).astype('uint8')); S = 2; top = Image.new('RGBA', (N * S, N * S), (0, 0, 0, 0)); d = ImageDraw.Draw(top); P = lambda *p: [(u * N * S, v * N * S) for u, v in p]
for cx in (.138, .862):
    for v in (.762, .779, .796): d.line(P((cx - .108, v), (cx + .108, v)), fill=(168, 142, 74, 255), width=int(.0062 * N * S))   # three rings: wing commander
bx, by = .578, .585
for s in (-1, 1):
    for i in range(5): d.line(P((bx + s * .004, by + i * .0016), (bx + s * (.030 - i * .0045), by - .005 + i * .0032)), fill=(196, 170, 96, 255), width=6)
d.ellipse(P((bx - .0055, by - .0055), (bx + .0055, by + .0065)), fill=(204, 178, 102, 255), outline=(70, 56, 24, 255), width=2)
for r in range(2):
    for i, c in enumerate([(120, 30, 34), (40, 66, 120), (190, 176, 130), (56, 92, 62)][r * 1:r * 1 + 3]): d.rectangle(P((bx - .021 + i * .014, by + .013 + r * .0065), (bx - .0075 + i * .014, by + .0188 + r * .0065)), fill=c + (255,), outline=(20, 20, 24, 255), width=1)
for v in (.6455, .6965, .7485, .800): d.ellipse(P((.4955, v - .005), (.5055, v + .005)), fill=(190, 160, 84, 255), outline=(66, 52, 22, 255), width=2)
top = top.resize((N, N), Image.LANCZOS); o.paste(top.convert('RGB'), mask=top.getchannel('A')); o.save(sys.argv[2])
