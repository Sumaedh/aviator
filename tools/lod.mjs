// The last step for an aircraft or landing-gear file: adds the weight seen from afar.   node lod.mjs <file.glb> [most triangles wanted in hi, 0 to leave it] [share of lo's triangles left in far] [seams: the body's paint is in many small pieces, so keep their edges]
// Every `lo` mesh gets a `far` twin with a fraction of its triangles, part for part and in the same space, so the game can swap one shape for the other and keep the material. Vertices are only dropped, never moved.
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'; import { reorder } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
const [file, most, share = 0.1, seams] = process.argv.slice(2); await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), doc = await io.read(file), root = doc.getRoot(), buf = root.listBuffers()[0];
const floats = a => { const n = a.getCount(), s = a.getElementSize(), o = new Float32Array(n * s), e = []; for (let i = 0; i < n; i++) { a.getElement(i, e); for (let k = 0; k < s; k++) o[i * s + k] = e[k]; } return o; };
function thin(p, share, error, flags) {   // p's triangles cut to a share of them; returns a new primitive with only the vertices it still uses
  const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), I = new Uint32Array(p.getIndices().getArray()), want = Math.max(12, Math.round(I.length * share / 3)) * 3;
  const [left, off] = MeshoptSimplifier.simplifyWithAttributes(I, floats(P), 3, floats(N), 3, [0.06, 0.06, 0.06], null, want, error, flags), map = new Map(), from = []; for (const v of left) if (!map.has(v)) { map.set(v, from.length); from.push(v); }
  const q = p.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(from.length > 65535 ? Uint32Array.from(left, v => map.get(v)) : Uint16Array.from(left, v => map.get(v))).setBuffer(buf));
  for (const s of p.listSemantics()) { const a = p.getAttribute(s), n = a.getElementSize(), src = a.getArray(), out = new src.constructor(from.length * n); from.forEach((v, i) => { for (let k = 0; k < n; k++) out[i * n + k] = src[v * n + k]; }); q.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(out).setNormalized(a.getNormalized()).setBuffer(buf)); }
  return [q, left.length / 3, off]; }
const tris = m => m.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
for (const n of root.listNodes()) { const m = n.getMesh(); if (!m) continue; const name = n.getName();
  if (/(^|_)far$/.test(name)) { n.dispose(); m.dispose(); continue; }
  if (/(^|_)hi$/.test(name) && +most && tris(m) > +most * 1.05) { const was = tris(m), part = +most / was; let e = 0; for (const p of m.listPrimitives()) { const [q, , off] = thin(p, part, 0.002, ['LockBorder']); m.addPrimitive(q); p.dispose(); e = Math.max(e, off); } console.log(file, name, was, '->', tris(m), 'error', e.toFixed(5)); } }
for (const n of root.listNodes()) { const m = n.getMesh(), name = n.getName(); if (!m || !/(^|_)lo$/.test(name)) continue; const far = doc.createMesh(name.replace(/lo$/, 'far')); let e = 0;
  for (const p of m.listPrimitives()) { const [q, , off] = thin(p, +share, 0.05, seams && name === 'lo' ? ['Prune'] : ['Permissive', 'Prune']); far.addPrimitive(q); e = Math.max(e, off); }
  const twin = doc.createNode(far.getName()).setMesh(far).setMatrix(n.getMatrix()); (n.getParentNode() || root.listScenes()[0]).addChild(twin); console.log(file, far.getName(), tris(m), '->', tris(far), 'error', e.toFixed(4)); }
for (const a of root.listAccessors()) if (!a.listParents().some(p => p !== root)) a.dispose();
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('NORMAL'); if (a?.getArray() instanceof Int16Array) a.setArray(Int8Array.from(a.getArray(), v => Math.round(v / 258))); }   // one byte is all the files held before they were unpacked
await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' })); await io.write(file, doc);
