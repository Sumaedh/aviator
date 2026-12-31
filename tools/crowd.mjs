// The people outdoors, second step: packs what tools/crowd.py wrote into assets/crowd (people.bin and one picture each).
//   node tools/crowd.mjs <work folder> <assets/crowd>        needs meshoptimizer and sharp
// Vertex blocks are written in the format of version 0: the decoder that comes with three.js r181 knows no other.
// people.bin: how long the list is (4 bytes), the list, then blocks packed by meshoptimizer. A corner is 24 bytes: place (3 x 16 bits, 8192 to the metre) and picture, normal, place in the picture, four bones, four shares.
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp'; import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'fs';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
const [IN, OUT] = process.argv.slice(2), WHO = ['crew1', 'crew2', 'crew3', 'crew4', 'pilot', 'sailor', 'airman', 'fitter', 'docker', 'fireman', 'f01', 'f05', 'f07', 'f08', 'f09', 'f11', 'f13', 'm01', 'm02', 'm04', 'm06', 'm07', 'm09', 'm14', 'm17', 'm18', 'suit', 'lady'];
const TYPES = { f4: Float32Array, u4: Uint32Array, i4: Int32Array, u1: Uint8Array }; mkdirSync(OUT, { recursive: true });
const read = name => { const b = readFileSync(`${IN}/${name}.arr`), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n)), o = {}; for (const [k, [t, s, at]] of Object.entries(h)) { const len = s.reduce((a, c) => a * c, 1), A = TYPES[t]; o[k] = new A(b.buffer.slice(b.byteOffset + 4 + n + at, b.byteOffset + 4 + n + at + len * A.BYTES_PER_ELEMENT)); } return o; };
const blocks = []; let at = 0; const put = b => { const o = { at, len: b.length }; blocks.push(b, Buffer.alloc((4 - b.length % 4) % 4)); at += b.length + (4 - b.length % 4) % 4; return o; };
const WEIGHTS = [[6200, 4, 0.02], [1500, 2, 0.1], [330, 1, 1]], head = { who: [], clips: [] };
for (const [i, name] of WHO.entries()) {
  const a = read(name), nv = a.V.length / 3, A = new Float32Array(nv * 5); for (let v = 0; v < nv; v++) A.set([a.N[v * 3], a.N[v * 3 + 1], a.N[v * 3 + 2], a.U[v * 2], a.U[v * 2 + 1]], v * 5);
  const w = { name, female: !!a.info[0], mean: +a.info[1].toFixed(3), lod: [] };
  for (const [want, bones, err] of WEIGHTS) { let I = new Uint32Array(want < 1000 ? [...a.F].filter((_, k) => !a.K[k / 3 | 0]) : a.F);
    if (I.length > want * 3) [I] = MeshoptSimplifier.simplifyWithAttributes(I, a.V, 3, A, 5, [0.3, 0.3, 0.3, 0.8, 0.8], null, want * 3, err, ['Prune', 'Permissive']);
    const [map, n] = MeshoptSimplifier.compactMesh(I), B = Buffer.alloc(n * 24), sum = [];
    for (let v = 0; v < nv; v++) { const t = map[v]; if (t === undefined || t === 0xffffffff) continue; const o = t * 24; for (let k = 0; k < 3; k++) { B.writeInt16LE(Math.round(a.V[v * 3 + k] * 8192), o + k * 2); B.writeInt8(Math.round(a.N[v * 3 + k] * 127), o + 8 + k); } B.writeInt16LE(i, o + 6); for (let k = 0; k < 2; k++) B.writeUInt16LE(Math.round(a.U[v * 2 + k] * 65535), o + 12 + k * 2);
      let s = 0, left = 255; for (let k = 0; k < bones; k++) s += a.W[v * 4 + k]; for (let k = bones - 1; k >= 0; k--) { const q = k ? Math.round(a.W[v * 4 + k] / s * 255) : left; left -= q; B[o + 20 + k] = q; B[o + 16 + k] = q ? a.J[v * 4 + k] : 0; } }
    const [order, u] = MeshoptEncoder.reorderMesh(I, true, true), C = Buffer.alloc(u * 24); for (let v = 0; v < n; v++) if (order[v] !== 0xffffffff) B.copy(C, order[v] * 24, v * 24, v * 24 + 24);
    w.lod.push({ verts: u, corners: I.length, v: put(MeshoptEncoder.encodeVertexBufferLevel(C, u, 24, 2, 0)), i: put(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(I.buffer, I.byteOffset, I.byteLength), I.length, 4)) }); }
  head.who.push(w); console.log(name, w.lod.map(l => l.corners / 3).join(' '));
  writeFileSync(`${OUT}/${i}.webp`, await sharp(`${IN}/${name}.png`).webp({ quality: 82, alphaQuality: 90, effort: 5, smartSubsample: true }).toBuffer()); }
// movements: turns bone after bone, each bone's own through time, which packs well
const c = read('clips'), NB = c.parent.length; head.parent = [...c.parent]; head.joints = [c.jm, c.jf].map(j => [...j].map(v => +v.toFixed(5))); let rows = 0; const names = Object.keys(c).filter(k => k.endsWith('.i')).map(k => k.slice(0, -2));
for (const n of names) { const [fps, loop, way, f] = c[n + '.i'], len = c[n + '.p'].length / 3; head.clips.push({ name: n.slice(1), female: !!f, row: rows, len, fps: +fps.toFixed(4), loop: !!loop, way: +way.toFixed(3) }); rows += len; }
const Q = new Int16Array(NB * rows * 4), P = new Int16Array(rows * 4); let r = 0; for (const n of names) { const q = c[n + '.q'], p = c[n + '.p'], len = p.length / 3; for (let t = 0; t < len; t++, r++) { for (let b = 0; b < NB; b++) for (let k = 0; k < 4; k++) Q[(b * rows + r) * 4 + k] = Math.round(q[(t * NB + b) * 4 + k] * 4095); for (let k = 0; k < 3; k++) P[r * 4 + k] = Math.round(p[t * 3 + k] * 8192); } }
head.rows = rows; head.q = put(MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(Q.buffer), NB * rows, 8, 2, 0)); head.p = put(MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(P.buffer), rows, 8, 2, 0));
const h = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - h.length % 4) % 4, ' '), n4 = Buffer.alloc(4); n4.writeUInt32LE(h.length + pad.length); writeFileSync(`${OUT}/people.bin`, Buffer.concat([n4, h, pad, ...blocks.map(b => Buffer.from(b))]));
const size = f => readFileSync(`${OUT}/${f}`).length; console.log('people.bin', (size('people.bin') / 1e6).toFixed(2), 'MB, turns', (head.q.len / 1e6).toFixed(2), 'pictures', (readdirSync(OUT).filter(f => f.endsWith('.webp')).reduce((a, f) => a + size(f), 0) / 1e6).toFixed(2), 'MB, rows', rows);
