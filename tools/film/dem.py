import sys,math,numpy as np,cv2,os,subprocess
name,lat,lon,z,n=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5])
N=2**z; cx=(lon+180)/360*N; cy=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*N; x0,y0=int(cx-n/2+.5),int(cy-n/2+.5)
J=[(x0+i,y0+j) for j in range(n) for i in range(n)]; os.makedirs('dem/t',exist_ok=True)
L='\n'.join(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png dem/t/{z}_{x}_{y}.png' for x,y in J if not os.path.exists(f'dem/t/{z}_{x}_{y}.png'))
if L: subprocess.run(['xargs','-P16','-L1','sh','-c','curl -s --retry 3 -o $1 $0'],input=L.encode())
H=np.zeros((n*256,n*256),'f4')
for x,y in J:
    a=cv2.imread(f'dem/t/{z}_{x}_{y}.png').astype('f4'); H[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[:,:,2]*256+a[:,:,1]+a[:,:,0]/256-32768
cell=40075016.7/N/256*math.cos(math.radians(lat)); np.savez(f'dem/{name}.npz',h=H,cell=cell); print(H.shape,cell,H.min(),H.max())
gy,gx=np.gradient(cv2.GaussianBlur(H,(0,0),1),cell); s=np.clip((.6-gx*.7-gy*.4)/np.sqrt(1+gx**2+gy**2),0,1); im=np.dstack([s*255]*3); im[H<.5]=[90,50,20]; k=1400/im.shape[0]; cv2.imwrite(f'dem/{name}.jpg',cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA))
