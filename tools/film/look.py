import sys; from post import *
def sunat(b, e): b, e = np.radians(b), np.radians(e); return np.array([np.sin(b) * np.cos(e), np.cos(b) * np.cos(e), np.sin(e)], 'f4')
if __name__ == '__main__':
    A = dict(a.split('=', 1) for a in sys.argv[1:]); o = eval('dict(' + A.get('o', '') + ')'); tag = A['tag']; f = int(A.get('f', 1)); c, p = read(f'{HERE}/out/{tag}/{f:04d}.exr'); print(c.shape, np.percentile(c, [1, 50, 99])); cam = json.load(open(f'{HERE}/out/{tag}/cam.json'))[str(f)]; h, w = c.shape[:2]
    if 'k' in o: c = haze(c, p, np.array(cam['eye'], 'f4'), rays(cam, w, h), o)
    cv2.imwrite(f'{HERE}/out/{tag}.png', finish(c, o, f))
