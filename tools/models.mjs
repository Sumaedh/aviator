// raw generated model -> game model: cut unwanted parts, nose to -Z, metres, a light second mesh for distance, small textures, compressed geometry
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplifyPrimitive, textureCompress, meshopt, prune, transformPrimitive, compactPrimitive } from '@gltf-transform/functions';
import { writeFileSync, readFileSync } from 'fs'; import { execFileSync } from 'child_process';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp';
const [name, yawDeg, size, axis] = process.argv.slice(2), src = `raw/${name}_raw.glb`, out = `out/${name}.glb`;
const CUTS = { // in the raw model's own axes; true = drop the triangle whose centre is (x, y, z). The blades are drawn spinning by the game, and the wheels by the physics.
  swift: (x, y, z) => (z > 0.340 && z < 0.372 && Math.hypot(x - 0.001, y - 0.001) > 0.046) || y < -0.072 || (Math.abs(x) > 0.03 && Math.abs(x) < 0.15 && y < -0.055 && z > -0.2),
  marlin: (x, y, z) => { const r = Math.hypot(z + 0.002, y - 0.017); return (x > 0.387 && r > 0.022) || (x > 0.376 && r > 0.082); },
};
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), doc = await io.read(src), root = doc.getRoot();
const mesh = root.listMeshes()[0], prim = mesh.listPrimitives()[0], pos = prim.getAttribute('POSITION'), v = [0, 0, 0];
prim.setAttribute('TANGENT', null); // stored tangents do not survive the resize and repacking (the model drew black); the renderer works them out per pixel instead
if (CUTS[name]) { const idx = prim.getIndices().getArray(), keep = [], a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0]; for (let t = 0; t < idx.length; t += 3) { pos.getElement(idx[t], a); pos.getElement(idx[t + 1], b); pos.getElement(idx[t + 2], c); if (!CUTS[name]((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3)) keep.push(idx[t], idx[t + 1], idx[t + 2]); }
  console.log('cut', (idx.length - keep.length) / 3, 'triangles'); prim.getIndices().setArray(new Uint32Array(keep)); compactPrimitive(prim); }
const P = prim.getAttribute('POSITION'), mn = [9, 9, 9], mx = [-9, -9, -9]; for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); } }
const c = mn.map((m, k) => (m + mx[k]) / 2), s = +size / (mx[+axis] - mn[+axis]), th = +yawDeg * Math.PI / 180, C = Math.cos(th), S = Math.sin(th);
// x' = s (x C + z S), z' = s (-x S + z C), with the middle of the bounding box moved to the origin
transformPrimitive(prim, [s * C, 0, -s * S, 0, 0, s, 0, 0, s * S, 0, s * C, 0, -s * (c[0] * C + c[2] * S), -s * c[1], -s * (-c[0] * S + c[2] * C), 1]);
// Clean-up outside node (tools/paint.py): smooth the surface, ray-trace occlusion, repaint every texel from where it is on the aircraft.
{ const A = k => prim.getAttribute(k).getArray(), I = prim.getIndices().getArray(), nv = A('POSITION').length / 3, f = `/tmp/bake/${name}`, base = prim.getMaterial().getBaseColorTexture();
  writeFileSync(f + '.bin', Buffer.concat([Buffer.from(new Int32Array([nv, I.length / 3]).buffer), ...[new Float32Array(A('POSITION')), new Float32Array(A('NORMAL')), new Float32Array(A('TEXCOORD_0')), new Uint32Array(I)].map(x => Buffer.from(x.buffer, x.byteOffset, x.byteLength))]));
  writeFileSync(f + '_orig.img', base.getImage()); execFileSync('python3', [new URL('paint.py', import.meta.url).pathname, name, ...process.argv.slice(6)], { stdio: 'inherit' });
  const g = new Float32Array(readFileSync(f + '.out').buffer.slice(0)); prim.getAttribute('POSITION').setArray(g.slice(0, nv * 3)); prim.getAttribute('NORMAL').setArray(g.slice(nv * 3, nv * 6));
  const m = prim.getMaterial(); base.setImage(readFileSync(f + '_base.png')).setMimeType('image/png'); m.getMetallicRoughnessTexture().setImage(readFileSync(f + '_orm.png')).setMimeType('image/png'); m.setOcclusionTexture(m.getMetallicRoughnessTexture()); m.setNormalTexture(null); m.setRoughnessFactor(1).setMetallicFactor(1).setBaseColorFactor([1, 1, 1, 1]); }
const lo = prim.clone(); for (const sem of lo.listSemantics()) lo.setAttribute(sem, lo.getAttribute(sem).clone()); lo.setIndices(lo.getIndices().clone());
await doc.transform(weld());
simplifyPrimitive(lo, { simplifier: MeshoptSimplifier, ratio: 0.2, error: 0.004 }); compactPrimitive(lo);
const loMesh = doc.createMesh('lo').addPrimitive(lo); mesh.setName('hi'); for (const n of root.listNodes()) n.setName('hi'); root.listScenes()[0].addChild(doc.createNode('lo').setMesh(loMesh));
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, resize: [2048, 2048], quality: 80 }), textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /metallicRoughness|occlusion/, resize: [1024, 1024], quality: 82 }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, doc);
const tri = p => p.getIndices().getCount() / 3; console.log(out, 'hi', tri(prim), 'lo', tri(lo));
