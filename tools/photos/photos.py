# the snapshots -> one sheet of framed photographs (4 by 2 cells) with the sea chart: python3 photos.py <sheet.webp>
from PIL import Image, ImageFilter, ImageDraw, ImageFont; import numpy as np, sys
D='/home/user/work/out/'; W,H=384,512; rnd=np.random.default_rng(4); S=Image.new('RGB',(W*4,H*2),(200,190,170))
def age(im, sat, fade, warm, border=16, grain=5, vig=.25):
    w,h=W-2*border,H-2*border; a=np.asarray(im.convert('RGB').resize((w,h),Image.LANCZOS)).astype(float)/255; g=a@[.3,.59,.11]; a=g[...,None]*(1-sat)+a*sat; a=np.clip(a*1.32,0,1)**.9; a=a*(1-fade)+fade*np.array([.52,.44,.34])*.9
    a*=np.array(warm); y,x=np.mgrid[-1:1:h*1j,-1:1:w*1j]; a*=(1-vig*(x*x+y*y)/2)[...,None]; a+=rnd.normal(0,grain/255,(h,w,1)); o=Image.new('RGB',(W,H),(226,217,196)); o.paste(Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.5)),(border,border)); return o
P=lambda n: Image.open(D+n+'.jpg')
S.paste(age(P('sn_family'),.55,.14,(1.05,1,.88)),(0,0)); S.paste(age(P('sn_dad'),.6,.1,(1.03,1,.92)),(W,0)); S.paste(age(P('sn_boy'),.5,.18,(1.07,1,.86)),(2*W,0)); S.paste(age(P('sn_boat'),.12,.1,(1.08,.98,.8)),(3*W,0)); S.paste(age(P('pl_light'),.0,.06,(1.08,.98,.8)),(0,H))
if len(sys.argv)>2: S.paste(Image.open(sys.argv[2]).convert('RGB').resize((3*W,H),Image.LANCZOS),(W,H))
S.save(sys.argv[1],quality=84); print(S.size)
