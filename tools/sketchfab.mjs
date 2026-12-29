// A downloaded model of many parts and materials -> game model: nose to -Z, metres, centred, parts joined by material, plain-coloured parts merged into one
// vertex-coloured mesh, a light second copy ('lo') for other aircraft, small WebP textures, compressed geometry.
// node tools/sketchfab.mjs <raw.glb> <name> <yaw degrees> <length in metres> <axis the length is measured on: 0 x, 2 z>
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { metalRough, transformMesh, transformPrimitive, joinPrimitives, weldPrimitive, simplifyPrimitive, compactPrimitive, textureCompress, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp';
const [src, name, yawDeg, size, axis] = process.argv.slice(2);
const MODEL = { // drop: materials whose parts are left out (the game draws its own wheels). clean: [u0, v0, u1, v1] patches of a material's colour picture where markings are painted out.
  // repaint: the model's pictures are not ours to use, so its painted parts get the game's own two greys by vertex instead. big: materials whose picture stays 2048 wide
  peregrine: { drop: /^gear/, big: /^fuselage(_0)?$/, clean: { fuselage_0: [[0.17, 0.34, 0.28, 0.44], [0.22, 0.66, 0.33, 0.77]], fuselage_1: [[0.04, 0.54, 0.27, 0.77]] } },
  condor: { repaint: true },
}[name] || {};
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), doc = await io.read(src), root = doc.getRoot(), buf = root.listBuffers()[0];
await doc.transform(metalRough());
const prims = []; root.listScenes()[0].traverse(n => { const m = n.getMesh(); if (!m) return; transformMesh(m, n.getWorldMatrix()); for (const p of m.listPrimitives()) if (!(MODEL.drop && MODEL.drop.test(p.getMaterial()?.getName() || ''))) prims.push(p); });
const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], v = [0, 0, 0]; for (const p of prims) { const P = p.getAttribute('POSITION'); for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); } } }
const c = mn.map((m, k) => (m + mx[k]) / 2), s = +size / (mx[+axis] - mn[+axis]), th = +yawDeg * Math.PI / 180, C = Math.cos(th), S = Math.sin(th), M = [s * C, 0, -s * S, 0, 0, s, 0, 0, s * S, 0, s * C, 0, -s * (c[0] * C + c[2] * S), -s * c[1], -s * (-c[0] * S + c[2] * C), 1];
const lin = x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4, acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
const flat = doc.createMaterial('flat').setRoughnessFactor(0.5).setMetallicFactor(0), groups = new Map(), half = +size / 2;
for (const p of prims) { transformPrimitive(p, M); p.setAttribute('TANGENT', null); for (const k of p.listSemantics()) if (!/^(POSITION|NORMAL|TEXCOORD_0)$/.test(k)) p.setAttribute(k, null);   // stored tangents do not survive resizing (see models.mjs)
  let m = p.getMaterial(); let tex = m.getBaseColorTexture(); const glass = m.getAlphaMode() === 'BLEND';
  if (tex && tex.getSize()[0] <= 64) { const st = await sharp(tex.getImage()).removeAlpha().stats(); m.setBaseColorFactor([...st.channels.slice(0, 3).map(ch => lin(ch.mean / 255)), 1]); tex = null; }   // a picture of one colour is a colour
  if (!glass && (!tex || MODEL.repaint)) { const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), n = P.getCount(), col = new Float32Array(n * 3), f = m.getBaseColorFactor(), a = [0, 0, 0], b = [0, 0, 0];   // no picture of its own: the colour moves into the vertices and the part joins the one flat mesh
    for (let i = 0; i < n; i++) { let r = f[0], g = f[1], bl = f[2]; if (tex) { P.getElement(i, a); N.getElement(i, b); [r, g, bl] = (a[2] < -half + 1.7 ? [0.36, 0.38, 0.40] : b[1] > -0.25 ? [0.47, 0.50, 0.53] : [0.63, 0.65, 0.67]).map(lin); } col.set([r, g, bl], i * 3); }
    p.setAttribute('COLOR_0', acc('VEC3', col)).setAttribute('TEXCOORD_0', null); m = flat; p.setMaterial(flat); }
  if (!groups.has(m)) groups.set(m, []); groups.get(m).push(p); }
for (const [m, rects] of Object.entries(MODEL.clean || {})) { const t = root.listMaterials().find(x => x.getName() === m)?.getBaseColorTexture(); if (!t) { console.log('no picture for', m); continue; }   // markings out: inside each patch, whatever is far from the patch's usual colour becomes that colour
  const { data, info } = await sharp(t.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height, L = i => (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
  for (const [u0, v0, u1, v1] of rects) { const px = []; for (let y = v0 * H | 0; y < v1 * H; y++) for (let x = u0 * W | 0; x < u1 * W; x++) { const i = (y * W + x) * 3; if (L(i) > 0.06) px.push(i); }
    const med = px.map(L).sort((a, b) => a - b)[px.length >> 1], near = px.filter(i => Math.abs(L(i) - med) < 0.03), avg = [0, 1, 2].map(k => near.reduce((q, i) => q + data[i + k], 0) / near.length); let n = 0;
    for (const i of px) if (Math.abs(L(i) - med) > 0.12) { data[i] = avg[0]; data[i + 1] = avg[1]; data[i + 2] = avg[2]; n++; } console.log(m, 'patch', n, 'of', px.length, 'pixels repainted'); }
  t.setImage(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer()).setMimeType('image/png'); }
const hi = doc.createMesh('hi'), lo = doc.createMesh('lo'); let th_ = 0, tl = 0;
for (const [m, list] of groups) { const same = list.filter(p => p.listSemantics().join() === list[0].listSemantics().join()), j = same.length > 1 ? joinPrimitives(same) : same[0]; j.setMaterial(m); weldPrimitive(j); hi.addPrimitive(j);
  const l = j.clone(); for (const k of l.listSemantics()) l.setAttribute(k, l.getAttribute(k).clone()); l.setIndices(l.getIndices().clone()); simplifyPrimitive(l, { simplifier: MeshoptSimplifier, ratio: 0.2, error: 0.004 }); compactPrimitive(l); lo.addPrimitive(l);
  th_ += j.getIndices().getCount() / 3; tl += l.getIndices().getCount() / 3; if (same.length < list.length) console.log('left out', list.length - same.length, 'parts of', m.getName(), 'with other attributes'); }
const where = []; for (const p of hi.listPrimitives()) { const P = p.getAttribute('POSITION'), a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], v[k]); b[k] = Math.max(b[k], v[k]); } } where.push('  ' + p.getMaterial().getName() + ' ' + a.map(x => x.toFixed(2)).join() + ' | ' + b.map(x => x.toFixed(2)).join()); }   // where things are, in the game's axes (for SKIN in models.js)
const scene = root.listScenes()[0]; for (const n of scene.listChildren()) scene.removeChild(n); for (const n of root.listNodes()) n.dispose(); scene.addChild(doc.createNode('hi').setMesh(hi)).addChild(doc.createNode('lo').setMesh(lo));
const bigT = new Set(root.listMaterials().filter(m => MODEL.big?.test(m.getName())).map(m => m.getBaseColorTexture())), isBig = t => bigT.has(t);
await doc.transform(prune({ keepSolidTextures: true }));
for (const t of root.listTextures()) { const w = isBig(t) ? 2048 : 1024; t.setImage(await sharp(t.getImage()).resize(w, w, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()).setMimeType('image/webp'); }
doc.createExtension(ALL_EXTENSIONS.find(e => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(`assets/${name}.glb`, doc);
console.log(`assets/${name}.glb`, 'hi', th_, 'lo', tl, 'parts', hi.listPrimitives().length);
console.log(where.join('\n'));
