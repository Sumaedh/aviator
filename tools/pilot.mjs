// raw rigged pilot (raw/pilot_<pose>.glb, the pose named on the command line: 1 unit tall, 22 joints, one idle animation) -> assets/pilot.glb and assets/pilot_mask.webp. Run from the asset workshop, where the node modules and ./bake are: node <tools>/pilot.mjs
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress, meshopt, prune, resample } from '@gltf-transform/functions';
import { writeFileSync, readFileSync } from 'fs'; import { execFileSync } from 'child_process';
import { MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), doc = await io.read(`raw/pilot_${process.argv[2] || 'rig'}.glb`), prim = doc.getRoot().listMeshes()[0].listPrimitives()[0], m = prim.getMaterial(), f = '/tmp/bake/pilot';
const A = k => prim.getAttribute(k).getArray(), I = prim.getIndices().getArray(), nv = A('POSITION').length / 3, tex = { base: m.getBaseColorTexture(), mr: m.getMetallicRoughnessTexture(), n: m.getNormalTexture() };
writeFileSync(f + '.bin', Buffer.concat([Buffer.from(new Int32Array([nv, I.length / 3]).buffer), ...[new Float32Array(A('POSITION')), new Float32Array(A('NORMAL')), new Float32Array(A('TEXCOORD_0')), new Uint32Array(I)].map(x => Buffer.from(x.buffer, x.byteOffset, x.byteLength))]));
writeFileSync(f + '_base.jpg', tex.base.getImage()); writeFileSync(f + '_mr.img', tex.mr.getImage()); writeFileSync(f + '_n.img', tex.n.getImage());
execFileSync('python3', [new URL('pilot.py', import.meta.url).pathname], { stdio: 'inherit' });   // classifies the texels, paints out the shoulder patch, bakes occlusion
tex.base.setImage(readFileSync(f + '_base.png')).setMimeType('image/png'); tex.mr.setImage(readFileSync(f + '_orm.png')).setMimeType('image/png'); tex.n.setImage(readFileSync(f + '_n.png')).setMimeType('image/png'); m.setOcclusionTexture(tex.mr);
await doc.transform(resample(), textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, quality: 84 }), textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /metallicRoughness|occlusion/, quality: 84 }), textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal/, quality: 92 }), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write('out/pilot.glb', doc); await sharp(f + '_mask.png').webp({ lossless: true }).toFile('out/pilot_mask.webp');
console.log('out/pilot.glb', readFileSync('out/pilot.glb').length, 'bytes; mask', readFileSync('out/pilot_mask.webp').length, 'bytes;', readFileSync(f + '.json', 'utf8'));
