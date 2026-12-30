# Takes every picture out of a .glb by number, for trees.mjs:  python3 imgs.py <pack.glb> <folder>
import json,struct,sys,io
from PIL import Image
f=open(sys.argv[1],'rb');f.read(12);n,t=struct.unpack('<I4s',f.read(8));j=json.loads(f.read(n));m,t=struct.unpack('<I4s',f.read(8));b=f.read(m)
for i in map(int,sys.argv[3].split(',')):
  v=j['bufferViews'][j['images'][i]['bufferView']];o=v.get('byteOffset',0);im=Image.open(io.BytesIO(b[o:o+v['byteLength']]));print(i,im.size,im.mode);im.save(sys.argv[2]+'/%d.png'%i)
