import numpy as np; from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H=1536,1024; g=np.fromfile('/home/user/work/out/grid.f32','<f4').reshape(384,576); a=np.asarray(Image.fromarray(g).resize((W,H),Image.BICUBIC)); r=np.random.default_rng(2)
im=np.zeros((H,W,3)); sea=a<0; im[:]=(222,212,186); im[~sea]=(205,186,140); shal=sea&(a>-14); im[shal]=(178,196,190); im[sea&(a<=-14)&(a>-30)]=(204,208,190)
def line(level,col,k=1.):
    b=a>level; e=np.zeros_like(b); e[1:]|=b[1:]!=b[:-1]; e[:,1:]|=b[:,1:]!=b[:,:-1]; m=np.asarray(Image.fromarray((e*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.8))).astype(float)/255*1.8*k; im[:]=im*(1-np.clip(m,0,1)[...,None])+np.array(col)*np.clip(m,0,1)[...,None]
for l in (60,140,260,400,600,850): line(l,(150,118,74),.6)
for l in (-8,-20): line(l,(110,130,132),.5)
line(0,(48,40,34),1.6)
i=Image.fromarray(im.clip(0,255).astype('uint8')); d=ImageDraw.Draw(i); F='/usr/share/fonts/truetype/liberation/LiberationSerif-%s.ttf'; f=lambda n,s='Regular': ImageFont.truetype(F%s,n); X=lambda x,z:((x+15000)/27000*W,(z+17000)/18000*H); ink=(52,44,40)
for _ in range(520):
    x,y=r.integers(40,W-40),r.integers(40,H-40)
    if a[y,x]<-3 and a[max(0,y-14):y+14,max(0,x-14):x+14].max()<-1: d.text((x,y),str(int(-a[y,x]/1.83)+1),font=f(13,'Italic'),fill=(92,88,84),anchor='mm')
for k in range(1,9): d.line([(k*W/9,0),(k*W/9,H)],fill=(170,158,134),width=1)
for k in range(1,6): d.line([(0,k*H/6),(W,k*H/6)],fill=(170,158,134),width=1)
def rose(x,y,R):
    for q in range(0,360,5): t=np.radians(q); L=R*(.86 if q%30==0 else .93); d.line([(x+np.sin(t)*L,y-np.cos(t)*L),(x+np.sin(t)*R,y-np.cos(t)*R)],fill=(150,50,60),width=2 if q%30==0 else 1)
    d.ellipse([x-R,y-R,x+R,y+R],outline=(150,50,60)); 
    for q in range(8): t=np.radians(q*45); L=R*(.8 if q%2==0 else .45); s=R*.09; d.polygon([(x+np.sin(t)*L,y-np.cos(t)*L),(x+np.cos(t)*s,y+np.sin(t)*s),(x-np.cos(t)*s,y-np.sin(t)*s)],fill=(150,50,60) if q%2==0 else (190,120,110))
    d.text((x,y-R-16),'N',font=f(26,'Bold'),fill=(150,50,60),anchor='mm')
rose(1290,300,120)
x,y=X(-3420,-7700); 
for q in range(0,360,12): t=np.radians(q); d.line([(x+np.sin(t)*60,y-np.cos(t)*60),(x+np.sin(t)*66,y-np.cos(t)*66)],fill=(150,40,60),width=2)
d.regular_polygon((x,y,9),5,fill=(150,40,60)); d.text((x-14,y+22),'Skerry Pt.  Fl. 6s 70m',font=f(21,'Italic'),fill=ink,anchor='rm')
x,y=X(0,-3200); d.line([(x,y-70),(x,y+70)],fill=ink,width=5); d.text((x-14,y+88),'Kestrel Field',font=f(24,'Bold'),fill=ink,anchor='mm')
d.line([X(-3420,-7700),X(600,-900)],fill=(60,70,120),width=1); d.text((560,60),'THE  NORTH  COAST',font=f(44,'Bold'),fill=ink,anchor='mm'); d.text((560,104),'Skerry Point to the Strait. Soundings in fathoms',font=f(22,'Italic'),fill=ink,anchor='mm')
d.rectangle([12,12,W-13,H-13],outline=ink,width=3); d.rectangle([22,22,W-23,H-23],outline=ink,width=1)
b=np.asarray(i).astype(float); yy,xx=np.mgrid[0:H,0:W]; fold=sum(np.exp(-((xx-W*k/4)/3)**2) for k in (1,2,3))+np.exp(-((yy-H/2)/3)**2); st=np.asarray(Image.fromarray((r.random((12,18))*255).astype('uint8')).resize((W,H),Image.BICUBIC)).astype(float)/255; b*=(1-.13*fold-.1*st)[...,None]
Image.fromarray(b.clip(0,255).astype('uint8')).save('/home/user/work/out/chart.png')
