import numpy as np
from PIL import Image
a=np.fromfile('/tmp/w/bake/walls.rgba',np.uint8).reshape(1536,1536,4);m=a[...,3:4].repeat(3,2);Image.fromarray(np.vstack([a[...,:3],m])).save('/home/user/aviator/assets/walls.webp',quality=82,method=6)
import os;print(os.path.getsize('/home/user/aviator/assets/walls.webp'),np.unique(a[...,3],return_counts=True)[0][:20])
