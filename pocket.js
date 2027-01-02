// What a phone gets in place of what a computer gets. index.html says whether this is one (window.__pocket: a finger is the main pointer; ?pocket=1 tries it anywhere) before anything loads:
// the picture workers then fetch from assets/pocket/ (tools/pocket.py), every other model's colour pictures are packed here, and the rest comes in at half its size.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const POCKET = !!globalThis.__pocket;
const asked = new Map(), PLAIN = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, two = v => 2 ** Math.round(Math.log2(v)); let how = '', next = 0, asks = 0;
/** stock.js says which format the chip reads, and hands over what a worker sends back. */
export const reads = form => { how = form; };
export const pressed = ([id, mips, w, h]) => { asked.get(id)(mips && { mips, w, h }); asked.delete(id); };
/** A canvas at half its size. */
export function slim(c) { if (!POCKET) return c; const o = Object.assign(document.createElement('canvas'), { width: c.width >> 1, height: c.height >> 1 }), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); return o; }
/** A colour picture packed by a worker, a quarter of the memory. Give it before the texture is used; what comes back takes its place (the same one where nothing can be packed). most: its longer side. */
export async function press(t, most = 1024) { if (!POCKET || !how) return t; const im = t.image instanceof ImageBitmap ? t.image : await make(t.image, PLAIN), k = Math.min(1, most / Math.max(im.width, im.height)), w = two(im.width * k), h = two(im.height * k), id = asks++;
  const got = await new Promise(done => { asked.set(id, done); window.__hands[next++ % window.__hands.length].postMessage({ press: id, im, w, h, how }); }); if (!got) return t;   // the picture is copied over, not given away: if it cannot be packed it is still here
  const c = new THREE.CompressedTexture(got.mips.map((data, l) => ({ data, width: Math.max(1, w >> l), height: Math.max(1, h >> l) })), w, h, how === 'bc' ? THREE.RGBA_S3TC_DXT5_Format : THREE.RGBA_ETC2_EAC_Format, THREE.UnsignedByteType, t.mapping, t.wrapS, t.wrapT, t.magFilter, THREE.LinearMipmapLinearFilter, t.anisotropy, t.colorSpace);
  for (const k of ['name', 'channel', 'rotation', 'matrixAutoUpdate']) c[k] = t[k]; for (const k of ['offset', 'repeat', 'center']) c[k].copy(t[k]); c.onUpdate = () => { for (const m of c.mipmaps) m.data = null; }; c.needsUpdate = true; im.close(); t.version = 0; t.dispose(); return c; }

/** Colour pictures packed, all others (relief, gloss) at 512 at most: they cannot be packed without steps in the light. */
async function lighten(root) { const all = new Map(); root.traverse(o => { for (const m of [o.material].flat()) if (m) for (const k in m) { const t = m[k]; if (!t?.isTexture || !t.image) continue; const e = all.get(t) || all.set(t, { at: [], colour: true }).get(t); e.at.push([m, k]); e.colour &&= k === 'map' || k === 'emissiveMap'; } });
  await Promise.all([...all].map(async ([t, { at, colour }]) => { if (colour) { const c = await press(t); for (const [m, k] of at) m[k] = c; } else { const { width: w, height: h } = t.image, s = 512 / Math.max(w, h); if (s < 1) { const was = t.image; t.image = await make(was, { ...PLAIN, resizeWidth: w * s, resizeHeight: h * s, resizeQuality: 'medium' }); was.close?.(); } } })); }

let make = null;
if (POCKET && globalThis.createImageBitmap) { make = createImageBitmap.bind(window);
  window.createImageBitmap = async (from, ...o) => { const full = await make(from, ...o); if (Math.max(full.width, full.height) <= 1024) return full; const half = await make(full, { resizeWidth: full.width >> 1, resizeHeight: full.height >> 1, resizeQuality: 'medium', ...PLAIN }); full.close(); return half; };
  const load = GLTFLoader.prototype.loadAsync; GLTFLoader.prototype.loadAsync = async function (...a) { const g = await load.apply(this, a); await lighten(g.scene); return g; }; }
