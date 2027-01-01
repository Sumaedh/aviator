// First Light, the cloud scene before chapter 3 (show.js): both records are whole, the fight in them happens as the game's own rule says (lost when cloud hides her for 0.8 s),
// and every camera shot shows what it is for: its subject in the picture and not hidden by cloud, nobody through the lens, and every cut far enough for post.js to see it as one.
//   node tests/show.mjs            "all passed"
//   VERBOSE=1 node tests/show.mjs  a table of every shot: how far the camera is from both, how large they are, where they lie, how much cloud is in the way
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { Battle } from '../battle.js';
import { SKY, cloudAt, veil } from '../cloud.js';
import { SHOW, cast, step, frame } from '../show.js';
const spots = JSON.parse(readFileSync(new URL('../assets/home/show.json', import.meta.url)));   // the recordings: words, then where they start and how long they are
let bad = 0; const ok = (t, what, note = '') => { console.log(t ? 'ok  ' : 'FAIL', what, note); if (!t) bad++; };
const V = !!process.env.VERBOSE, load = async url => { const b = readFileSync(new URL('../' + url.split('?')[0], import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const v = new Vector3(), w = new Vector3(), deg = 180 / Math.PI, pad = (x, n = 6) => String(x).padStart(n);
ok(SHOW.before === 'n3' && SHOW.bit === 15, 'it plays before chapter 3 and has a bit of its own in save.acts');

for (const era of ['jet', 'prop']) {
  SKY.cover = 0.4; SKY.x = 0; SKY.z = 0; SKY.late = 0; SKY.t = 0;   // the sky of SHOW.sky: golden hour over the temperate land
  const B = new Battle(); B.era = era; const S = cast(B, load); await S.ready; const [sabre, pike] = S.crafts, from = S.t, len = era === 'jet' ? 16 : 10;
  ok(B.aircraft.length === 0 && B.bench.length === 2 && S.crafts.every(a => a.waiting && a.show), era + ': the two wait on the bench, in nobody\'s fight');
  ok(Number.isInteger(S.n) && S.n / 20 >= S.end, era + ': the record is whole and long enough', `${S.n / 20} s for ${S.end} s`);
  ok(S.shots.every((h, i) => h.t >= from && h.t < S.end && (!i || h.t > S.shots[i - 1].t)) && S.shots[0].t === from, era + ': shots in order, inside the record');
  ok(S.said.every(l => spots[l[2]]), era + ': every line is recorded', S.said.filter(l => !spots[l[2]]).map(l => l[2]).join(' | '));
  const secs = l => spots[l[2]]?.[1] ?? 9;   // main.js says a line once the one before has been over for 0.1 s
  ok(S.said.every((l, i) => l[0] >= from && l[0] + secs(l) < S.end - 1 && (!i || l[0] >= S.said[i - 1][0] + secs(S.said[i - 1]) + 0.1)), era + ': every line has been said before the next is due', S.said.map((l, i) => i ? (l[0] - S.said[i - 1][0] - secs(S.said[i - 1])).toFixed(1) : '').join(' '));

  // the fight itself, by the game's rule
  let low = 1e9, lost = -1, found = -1, blind = 0, near = 1e9, said = 0; S.seek(0);
  for (let t = 0; t < S.end; t += 1 / 60) { step(S, t ? 1 / 60 : 0); SKY.t = S.t; low = Math.min(low, sabre.pos.y, pike.pos.y); const d = sabre.pos.distanceTo(pike.pos), hid = veil(sabre.pos, pike.pos); near = Math.min(near, d);
    if (lost < 0) { blind = hid > 0.8 ? blind + 1 / 60 : 0; if (blind > 0.8) lost = S.t; } else if (found < 0 && hid < 0.15 && pike.forward(v).dot(w.copy(sabre.pos).sub(pike.pos).normalize()) < 0 && sabre.forward(v).dot(w.copy(pike.pos).sub(sabre.pos).normalize()) > 0.94) found = S.t; }
  ok(low > 2000 && near > 60, era + ': both stay high and apart', `lowest ${low.toFixed(0)} m, nearest ${near.toFixed(0)} m`);
  ok(lost > from + 20 && found > lost + 3 && found < S.end - 8, era + ': he loses her in cloud, and she comes out behind him', `lost ${lost.toFixed(1)} s, on his tail ${found.toFixed(1)} s`);
  const line = n => S.said[n][0]; ok(line(4) > lost - 4 && line(4) < lost + 2 && line(5) > lost + 3 && line(6) > found - 1, era + ': the words come when they are true', `"lost her" ${line(4)}, "check your six" ${line(5)}, "guns" ${line(6)}`);

  // the camera, on three shapes of screen
  for (const [what, aspect] of [['16 to 9', 16 / 9], ['21 to 9', 3440 / 1440], ['upright phone', 390 / 844]]) {
    const cam = new PerspectiveCamera(50, aspect, 1, 60000), rows = []; let R = null, cuts = [], lastP = new Vector3(), lastD = new Vector3(), dir = new Vector3(), first = true; S.seek(from);
    const on = (p, m) => { v.copy(p).project(cam); return v.z < 1 && Math.abs(v.x) < m && Math.abs(v.y) < m * 0.82; };   // the bars take 9% of the height above and below
    for (let t = from; t < S.end; t += 1 / 60) { step(S, first ? 0 : 1 / 60); frame(S, cam, 1 / 60); SKY.t = S.t; cam.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.getWorldDirection(dir);
      if (S.cut) { if (!first) cuts.push([S.shots[S.shot].t, cam.position.distanceTo(lastP), Math.acos(Math.min(1, dir.dot(lastD))) * deg]); R = { h: S.shots[S.shot], n: 0, minA: 1e9, minB: 1e9, dA: 0, dB: 0, inA: 0, inB: 0, vA: 0, vB: 0, fog: 0, fov: 0, spin: 0, at: [] }; rows.push(R); }
      else R.spin = Math.max(R.spin, Math.acos(Math.min(1, dir.dot(lastD))) * deg * 60);
      const A = S.crafts[R.h.on], O = S.crafts[1 - R.h.on], a = cam.position.distanceTo(A.pos), b = cam.position.distanceTo(O.pos);
      if (R.n % 60 === 0) R.at.push([A.pos, O.pos].map(p => { v.copy(p).project(cam); return v.z > 1 ? 'behind' : `${v.x.toFixed(1)},${v.y.toFixed(1)}`; }).join(' '));
      R.n++; R.minA = Math.min(R.minA, a); R.minB = Math.min(R.minB, b); R.dA += a; R.dB += b; R.inA += on(A.pos, 0.9); R.inB += on(O.pos, 0.98); R.fov += cam.fov;
      if (R.n % 6 === 1) { R.vA += veil(cam.position, A.pos) * 6; R.vB += veil(cam.position, O.pos) * 6; R.fog += cloudAt(cam.position.x, cam.position.y, cam.position.z) * 6; }
      lastP.copy(cam.position); lastD.copy(dir); first = false; }
    const size = (d, f) => len / (2 * d * Math.tan(f / 2 / deg)) * 100;   // how much of the picture's height the aircraft's length takes
    if (V) { console.log(`\n${era}, ${what}:   shot  who  secs |  subject: nearest  mean  size%  in view%  cloud | other: nearest  mean  size%  in view%  cloud | camera in cloud  turns deg/s`);
      for (const r of rows) console.log(pad(r.h.t, 14), pad(r.h.spot ? 'spot' : '', 5), pad(['Sabre', 'Pike'][r.h.on]), pad((r.n / 60).toFixed(1)), '|', pad(r.minA.toFixed(0), 14), pad((r.dA / r.n).toFixed(0)), pad(size(r.dA / r.n, r.fov / r.n).toFixed(0)), pad((r.inA / r.n * 100).toFixed(0), 8), pad((r.vA / r.n).toFixed(2), 8), '|', pad(r.minB.toFixed(0), 12), pad((r.dB / r.n).toFixed(0)), pad(size(r.dB / r.n, r.fov / r.n).toFixed(1)), pad((r.inB / r.n * 100).toFixed(0), 8), pad((r.vB / r.n).toFixed(2), 8), '|', pad((r.fog / r.n).toFixed(2), 10), pad(r.spin.toFixed(0), 10), '  each second, subject then other:', r.at.join(' | '));
      console.log('   cuts (m, degrees):', cuts.map(c => `${c[0]}: ${c[1].toFixed(0)} ${c[2].toFixed(0)}`).join('   ')); }
    const tag = `${era}, ${what}: `;
    ok(rows.length === S.shots.length, tag + 'every shot is shown');
    ok(cuts.every(c => c[1] > 60 || c[2] > 21), tag + 'every cut moves the camera 60 m or turns it 21 degrees', cuts.filter(c => !(c[1] > 60 || c[2] > 21)).map(c => c[0]).join(' '));
    ok(rows.every(r => r.minA > (r.h.spot ? 7 : 11) && r.minB > 9), tag + 'nobody flies through the lens', rows.filter(r => !(r.minA > (r.h.spot ? 7 : 11) && r.minB > 9)).map(r => `${r.h.t}: ${r.minA.toFixed(0)} ${r.minB.toFixed(0)}`).join(' '));
    const seen = r => (r.h.to > 0.5 ? r.inB : r.inA) / r.n > (r.h.spot ? 0.5 : 0.9);   // whoever the camera looks at: over a shoulder that is the other one
    ok(rows.every(seen), tag + 'whoever the shot looks at is in the picture', rows.filter(r => !seen(r)).map(r => `${r.h.t}: ${((r.h.to > 0.5 ? r.inB : r.inA) / r.n * 100).toFixed(0)}%`).join(' '));
    ok(rows.every(r => r.spin < 200), tag + 'the camera never whips round within a shot', rows.filter(r => r.spin >= 200).map(r => `${r.h.t}: ${r.spin.toFixed(0)}`).join(' '));
    if (aspect > 1) ok(rows.every(r => size(r.dA / r.n, r.fov / r.n) > 4), tag + 'the subject is more than a dot', rows.filter(r => !(size(r.dA / r.n, r.fov / r.n) > 4)).map(r => r.h.t).join(' '));
  }
}
console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
