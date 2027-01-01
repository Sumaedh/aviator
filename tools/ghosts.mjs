// Takes the last traces of an old unit's letters off the light jet's fin: they were painted over there, and still showed in low sun.   node ghosts.mjs <in.glb> <out.glb>   (after jets.mjs)
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs';
const [was, out] = process.argv.slice(2); await MeshoptDecoder.ready; await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), doc = await io.read(was);
const FINS = [[58, 626, 134, 762], [172, 622, 242, 762]], m = doc.getRoot().listMaterials().find(m => m.getName() === 'fuselage_1');
{ const t = m.getBaseColorTexture(), { data, info: { width: W, height: H } } = await sharp(t.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), k = W / 1024;
  const on = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) on[i] = data[i * 3 + 1] > 40 ? 1 : 0;
  for (const r of FINS) { const [x0, y0, x1, y1] = r.map(v => Math.round(v * k)), w = x1 - x0, h = y1 - y0, R = Math.round(22 * k); let a = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y + y0) * W + x + x0; if (on[i]) { for (let c = 0; c < 3; c++) a[(y * w + x) * 4 + c] = data[i * 3 + c]; a[(y * w + x) * 4 + 3] = 1; } }
    for (let n = 0; n < 2; n++) for (const [dx, dy] of [[1, 0], [0, 1]]) { const b = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let j = -R; j <= R; j++) { const X = x + j * dx, Y = y + j * dy; if (X >= 0 && Y >= 0 && X < w && Y < h) for (let c = 0; c < 4; c++) b[(y * w + x) * 4 + c] += a[(Y * w + X) * 4 + c] / (2 * R + 1); } a = b; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y + y0) * W + x + x0, q = (y * w + x) * 4, e = Math.min(1, Math.min(x, y, w - 1 - x, h - 1 - y) / (8 * k)); if (on[i]) for (let c = 0; c < 3; c++) data[i * 3 + c] += (a[q + c] / a[q + 3] - data[i * 3 + c]) * e; } }
  t.setImage(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp'); }
await io.write(out, doc); console.log(fs.statSync(was).size, fs.statSync(out).size);
