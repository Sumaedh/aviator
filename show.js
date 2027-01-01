// Loser Buys: two of the squadron's best fight through the morning cloud, seen from outside, before chapter 3. Both flights were flown once by the game's own physics and pilots (tools/show.mjs writes assets/show/<era>.bin)
// and are only played back here: nothing is simulated while it runs, so every player sees the same fight through the same clouds (main.js holds the clouds' clock to the record's).
import { Vector3, Quaternion } from 'three';

export const SHOW = { before: 'n3', bit: 15, title: 'Loser Buys', place: 'Over Kestrel Field. 07:10', sky: ['golden', 'temperate', 'clear'] };   // the record was flown under this sky: cloud.js SKY cover 0.4, x 0, z 0
const RATE = 20, ROW = 12, STAMP = new URL(import.meta.url).search;   // the record: 20 rows a second, twelve numbers for each of the two (place, attitude, throttle, reheat, g, aileron, elevator)
const CAST = { jet: ['peregrine', 'condor'], prop: ['swift', 'marlin'] }, NAMES = ['Sabre', 'Pike'], PAINT = { jet: ['airshow', 'aggressor'], prop: ['testpilot', 'aggressor'] };   // pale against blue in both eras: from below the Swift's airshow paint is as blue as the Marlin
const HALE = 'Wing Commander Hale';

// A shot: t when it begins (seconds of the record), on whom it is hung (0 Sabre, 1 Pike), at where the camera is from them in metres (right, up, behind), by how that moves each second,
// to how far the look goes over to the other one (0 to 1), aim a point looked at beside them, fov the lens (a pair zooms), roll how much of their own attitude the camera takes (0 keeps the horizon level), lag how slowly it follows.
// spot: the camera stands still in the air, where its subject will be in that many seconds, and watches them come.
// line: the camera's frame is the line from its subject to the other one, so 'behind' is away from the other and both stay in one picture whatever they do. zoom: the lens follows the subject so that it fills that share of the height (fov is then the narrowest and the widest lens).
// A cut has to move the camera more than 60 m or turn it more than 21 degrees, or post.js drags the old clouds along: tests/show.mjs measures every one.
const SHOTS = {
  jet: [
    { t: 0, on: 0, spot: 2.4, at: [-110, -18, 0], zoom: 0.3, fov: [5, 30], pan: 150 },   // she comes out of the morning and goes by, he a second behind her
    { t: 4.4, on: 1, line: 1, at: [11, 7, 130], fov: 8, to: 0.6, lag: 0.7 },   // behind him on a long lens: she is what he looks at
    { t: 12, on: 0, at: [-8, 2.6, -30], by: [0.4, 0, 0], fov: 30, to: 0.08, roll: 0.8, lag: 0.35 },   // she breaks left
    { t: 19.6, on: 0, line: 1, at: [-12, 7, 120], fov: 8, to: 0.35, lag: 0.7 },   // from ahead of her, looking back: he is still there
    { t: 23.6, on: 1, at: [7, 2.2, -24], fov: 28, roll: 0.7, lag: 0.35 },   // him, pulling after her
    { t: 27, on: 0, spot: 2.5, at: [-130, -20, 0], zoom: 0.3, fov: [5, 30], pan: 150 },   // she turns back the other way
    { t: 32, on: 0, at: [0, 4.6, 25], fov: 52, aim: [0, 1, -40], roll: 1, lag: 0.22 },   // with her through the hard turn, reheat lit
    { t: 38.2, on: 1, line: 1, at: [-9, 5, 120], fov: 8, to: 0.6, lag: 0.5 },   // behind him: she runs for the cloud
    { t: 42, on: 1, at: [2.5, 3, 12], fov: 7, to: 1, lag: 0.4 },   // what he sees: she goes into the grey
    { t: 45.6, on: 1, at: [7, 1.6, -17], fov: 32, roll: 0.9, lag: 0.3 },   // him, in it
    { t: 48.4, on: 0, at: [-6, 9, 28], fov: 40, aim: [0, -5, -30], roll: 0.35, lag: 0.4 },   // she is over the top of it, in the sun, and rolls in
    { t: 53, on: 0, line: 1, at: [5, 2.5, 110], fov: 9, to: 0.45, lag: 0.22 },   // behind her: down on to his tail
    { t: 58, on: 0, at: [-5, 1.5, -22], fov: 26, roll: 0.8, lag: 0.3 },   // her: guns
    { t: 61.6, on: 1, line: 1, at: [6, 2.5, 74], fov: 16, to: 0.12, lag: 0.5 },   // him from ahead, her behind him
    { t: 64.6, on: 0, line: 1, at: [18, 10, 110], fov: 11, to: 0.5, lag: 1 },   // both, going home
    { t: 71.5, on: 0, line: 1, at: [-12, 4, 36], by: [2, 1, 45], fov: 22, to: 0.5, lag: 1 }   // and the camera is left behind
  ],
  prop: [
    { t: 37, on: 0, spot: 2.3, at: [-45, -8, 0], zoom: 0.3, fov: [6, 34], pan: 150 },
    { t: 41.6, on: 1, line: 1, at: [11, 4.5, 110], fov: 8, to: 0.6, lag: 0.7 },
    { t: 47.5, on: 0, line: 1, at: [-6, 4, 100], fov: 8, to: 0.35, lag: 0.4 },
    { t: 53, on: 0, at: [0, 3.6, 19], fov: 52, aim: [0, 1, -40], roll: 1, lag: 0.22 },
    { t: 58, on: 1, at: [6, 1.8, -18], fov: 28, roll: 0.7, lag: 0.35 },
    { t: 63, on: 1, line: 1, at: [-8, 5, 100], fov: 8, to: 0.6, lag: 0.7 },
    { t: 69.5, on: 1, at: [2.5, 3, 12], fov: 7, to: 1, lag: 0.4 },
    { t: 72.7, on: 1, at: [6, 1.4, -13], fov: 32, roll: 0.9, lag: 0.3 },
    { t: 78, on: 0, at: [-5, 7, 22], fov: 40, aim: [0, -4, -30], roll: 0.35, lag: 0.4 },
    { t: 84, on: 1, line: 1, at: [8, 3, 60], fov: 10, to: 0.12, lag: 0.5 },
    { t: 89.5, on: 0, at: [-4, 1.2, -16], fov: 26, roll: 0.8, lag: 0.3 },
    { t: 94, on: 1, at: [-5, 1.6, -14], fov: 30, roll: 0.8, lag: 0.3 },
    { t: 99, on: 0, line: 1, at: [3, 1.8, 24], fov: 20, to: 0.5, lag: 0.5 },   // over her shoulder as she calls guns, and not through a long lens: down there is only the sea's glitter, which a long lens turns into blotches
    { t: 103.4, on: 1, line: 1, at: [5, 2, 30], fov: 16, to: 0.12, lag: 0.5 },
    { t: 106.6, on: 0, line: 1, at: [16, 9, 90], fov: 13, to: 0.5, lag: 1 },
    { t: 113, on: 0, line: 1, at: [-10, 3, 24], by: [1.5, 0.8, 22], fov: 24, to: 0.5, lag: 1 }
  ]
};
// What is said and when (seconds of the record). The words are the key of a recording: tools/lines_show.json, the book assets/home/show.mp3.
const SAID = [['Pike', 'Morning, Sabre. Loser buys the first round tonight.'], ['Sabre', 'Then bring your wallet. Catch me if you can.'], ['Pike', 'I’ve got you. I’ve had you since the coast.'], ['Sabre', 'Have you? Keep up, then.'], ['Pike', 'Into the cloud. Where is she? I’ve lost her.'], ['Sabre', 'Check your six, Pike.'], ['Sabre', 'Guns, guns, guns.'], ['Pike', 'Every single time.'], [HALE, 'That’s enough, you two. Bring them home. Briefing at eight.'], ['Sabre', 'Coming down, sir. Drinks are on Pike.']];
const WHEN = { jet: [1.4, 6.6, 20.4, 28.6, 43.2, 52.4, 58.4, 61.8, 64.6, 70.4], prop: [38, 43.2, 49.6, 55.4, 70.4, 85.2, 100.2, 103.6, 106.6, 112.6] };
const FROM = { jet: 0, prop: 37 }, TO = { jet: 76, prop: 117.4 }, HEAT = { jet: [[0, 0.5], [51, 1], [64.6, 0]], prop: [[0, 0.5], [84, 1], [106.6, 0]] };   // HEAT: how hot the music runs from when

const UP = new Vector3(0, 1, 0), EAST = new Vector3(1, 0, 0), v = new Vector3(), w = new Vector3(), q = new Quaternion(), q2 = new Quaternion(), rad = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ramp = (x, u) => Array.isArray(x) ? x[0] + (x[1] - x[0]) * u * u * (3 - 2 * u) : x;
const level = (quat, out) => { v.set(0, 0, -1).applyQuaternion(quat); return out.setFromAxisAngle(UP, -Math.atan2(v.x, -v.z)); };   // the same heading with the wings level

/** Where one of the two was at a time of the record: place (a curve through four rows, so it does not step at 240 frames a second) and attitude. Returns the row it starts from and how far past it. */
function where(S, i, t, pos, quat, vel) {
  const R = S.rec, x = clamp(t * RATE, 0, S.n - 1.001), k = Math.floor(x), f = x - k, row = j => (clamp(j, 0, S.n - 1) * 2 + i) * ROW, a = row(k - 1), b = row(k), c = row(k + 1), d = row(k + 2);
  for (let e = 0; e < 3; e++) { const p0 = R[a + e], p1 = R[b + e], p2 = R[c + e], p3 = R[d + e], A = 2 * p0 - 5 * p1 + 4 * p2 - p3, B = 3 * p1 - p0 - 3 * p2 + p3;
    pos.setComponent(e, 0.5 * (2 * p1 + (p2 - p0) * f + A * f * f + B * f * f * f)); vel?.setComponent(e, 0.5 * (p2 - p0 + 2 * A * f + 3 * B * f * f) * RATE); }
  quat.set(R[b + 3], R[b + 4], R[b + 5], R[b + 6]).slerp(q2.set(R[c + 3], R[c + 4], R[c + 5], R[c + 6]), f);
  S.b = b; S.c = c; S.f = f;
}
/** Puts an aircraft where the record has it, with everything the picture and the sound read from it. */
function pose(S, ac, i) {
  where(S, i, S.t, ac.pos, ac.quat, ac.vel); const R = S.rec, L = e => R[S.b + e] + (R[S.c + e] - R[S.b + e]) * S.f, speed = ac.vel.length();
  ac.thr = ac.input.throttle = L(7); ac.ab = L(8); ac.g = L(9); ac.da = ac.stick.roll = L(10); ac.de = ac.stick.pitch = L(11); ac.dr = 0;
  ac.ias = speed; ac.mach = speed / 328; ac.alpha = 0.04; ac.beta = 0; ac.agl = 3000; ac.gear = 0; ac.gearDown = false; ac.onGround = false; ac.wow = 0; ac.alive = true; ac.crashed = false; ac.buffet = 0; ac.ice = 0; ac.waiting = false; ac.omega.set(0, 0, 0);
}

/** The two who fly it, built with the mission's own aircraft and kept out of sight and out of the fight (battle.reserve), and the record on its way. load(url) fetches a file (the test reads it from disk). */
export function cast(battle, load = url => fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(url + ' ' + r.status)))) {
  const era = battle.era === 'prop' ? 'prop' : 'jet', said = SAID.map((l, i) => [WHEN[era][i], ...l]);
  const S = { era, len: era === 'jet' ? 15 : 10, t: FROM[era], end: TO[era], shots: SHOTS[era], said, next: 0, shot: -1, on: null, cut: false, heat: 0, seen: false, rec: null, n: 0, Q: new Quaternion(), eye: new Vector3(), look: new Vector3(), b: 0, c: 0, f: 0 };
  S.crafts = CAST[era].map((key, i) => { const ac = battle.reserve(key, 0, { name: NAMES[i] }); ac.scheme = PAINT[era][i]; ac.show = true; for (const k in ac.stores) ac.stores[k] = 0; return ac; });   // a morning's sparring: guns only, nothing under the wings
  S.ready = load(`assets/show/${era}.bin${STAMP}`).then(b => { S.rec = new Float32Array(b); S.n = S.rec.length / (2 * ROW); });
  S.seek = t => { S.t = clamp(t, FROM[era], S.end); S.shot = -1; S.next = said.findIndex(l => l[0] >= S.t); if (S.next < 0) S.next = said.length; };   // for tests: the next step() then cuts to the shot of that moment
  return S;
}

/** One frame on: both aircraft to their place, the shot of the moment (S.cut says a new one began), how hot the music runs. Returns [who, words] when a line is due and the one before it has been said (free). */
export function step(S, dt, free) {
  S.t = Math.min(S.end, S.t + dt); S.cut = false; let n = S.shot; if (n < 0) n = 0; while (n + 1 < S.shots.length && S.shots[n + 1].t <= S.t) n++;
  if (n !== S.shot) { S.shot = n; S.cut = true; }
  S.crafts.forEach((ac, i) => pose(S, ac, i)); S.on = S.crafts[S.shots[n].on];
  for (const [t, h] of HEAT[S.era]) if (S.t >= t) S.heat = h;
  return free && S.next < S.said.length && S.said[S.next][0] <= S.t ? S.said[S.next++].slice(1) : null;
}

/** The camera of the shot that is on. camera.fov, near, up, position and attitude are set; the caller updates the projection. */
export function frame(S, camera, dt) {
  const h = S.shots[S.shot], A = S.crafts[h.on], B = S.crafts[1 - h.on], s = S.t - h.t, u = clamp(s / ((S.shots[S.shot + 1]?.t ?? S.end) - h.t), 0, 1), at = h.at;
  const spot = !!h.spot; if (spot) { if (S.cut) { where(S, h.on, h.t + h.spot, S.eye, q); S.eye.add(w.fromArray(at).applyQuaternion(level(q, S.Q))); } camera.position.copy(S.eye); camera.up.copy(UP); }
  else { if (h.line) { w.copy(B.pos).sub(A.pos); q.setFromAxisAngle(UP, -Math.atan2(w.x, -w.z)).multiply(q2.setFromAxisAngle(EAST, Math.atan2(w.y, Math.hypot(w.x, w.z)))); } else { level(A.quat, q); if (h.roll) q.slerp(A.quat, h.roll); } if (S.cut) S.Q.copy(q); else S.Q.slerp(q, 1 - Math.exp(-dt / (h.lag || 0.5)));
    w.fromArray(at); if (h.by) w.addScaledVector(v.fromArray(h.by), s); camera.position.copy(A.pos).add(w.applyQuaternion(S.Q)); camera.up.copy(UP).applyQuaternion(S.Q); }
  w.copy(A.pos).lerp(B.pos, h.to || 0); if (h.aim) w.add(v.fromArray(h.aim).applyQuaternion(S.Q));
  if (spot) { w.sub(S.eye).normalize(); const a = S.cut ? 0 : S.look.angleTo(w), most = (h.pan || 110) * rad * dt; if (a > most) w.copy(S.look).lerp(w, most / a).normalize(); S.look.copy(w); w.add(S.eye); }   // a hand cannot swing a camera faster than that: what passes close goes through the picture and is then followed
  camera.lookAt(w);
  const fov = h.zoom ? clamp(2 * Math.atan(S.len / 2 / camera.position.distanceTo(A.pos)) / rad / h.zoom, h.fov[0], h.fov[1]) : ramp(h.fov, u), T = S.t, k = fov * rad * 0.01;   // a hand on the camera: a hundredth of the picture, slowly
  camera.rotateX(k * (Math.sin(T * 1.13) * 0.6 + Math.sin(T * 2.71 + 1) * 0.4)); camera.rotateY(k * (Math.sin(T * 0.89 + 2) * 0.6 + Math.sin(T * 2.33) * 0.4));
  camera.fov = 2 * Math.atan(Math.tan(fov * rad / 2) * Math.max(1, 1.6 / camera.aspect)) / rad;   // on an upright phone as wide as on a desk, not as tall
  camera.near = clamp(Math.min(camera.position.distanceTo(A.pos), camera.position.distanceTo(B.pos)) * 0.25, 0.5, 2);
}
