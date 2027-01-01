// The flight drawn on the map afterwards: everybody has a track that ends where he went down, a long flight stays small, an aircraft used again is another one, and the frame holds your whole flight.
import { Battle } from '../battle.js';
import { EVENTS, SANDBOX, startMission, updateMission } from '../missions.js';
import { Record, frame, at, advice } from '../debrief.js';
let bad = 0; const say = (ok, what) => { if (!ok) { bad++; console.log('FAILED', what); } }, DT = 1 / 60;
const fly = (def, key, secs, o = {}) => { const s = startMission(def, new Battle(), key, o), R = new Record(s.player); s.player.ai = { skill: 'ace' }; let n = 0, kills = 0;
  for (; n < secs * 60 && s.status === 'running'; n++) { s.battle.step(DT); updateMission(s, DT); R.step(s.battle, DT); if (s.run?.offer) s.run.take(s.run.offer[0]); for (const e of s.battle.events) { if (e.type === 'kill') kills++; R.note(e); } s.battle.events.length = 0; } return { R, kills, secs: n / 60 }; };
for (const key of ['peregrine', 'swift']) for (const [name, def, secs] of [['a dogfight', EVENTS[0].levels[3], 240], ['the endless run', SANDBOX.endless, 900]]) {
  const { R, kills, secs: flown } = fly(def, key, secs), what = `${key}, ${name}: `, mine = R.tracks.filter(T => T.side === 'me');
  say(R.worth && Math.abs(R.t - flown) < 0.1, what + 'not worth showing'); say(mine.length === 1, `${what}you have ${mine.length} tracks`);
  say(R.tracks.every(T => T.p.length % 4 === 0 && T.p.length / 4 < 860 && T.p.every(Number.isFinite)), what + 'a track is too long or broken');
  say(R.tracks.every(T => { for (let i = 4; i < T.p.length; i += 4) if (T.p[i] < T.p[i - 4]) return false; return true; }), what + 'time runs backwards');
  say(R.marks.filter(m => /shot down|shot you down|crashed/.test(m.text)).length === kills, `${what}${kills} went down, marks: ${R.marks.map(m => m.text)}`);
  for (const wide of [4 / 3, 1]) { const F = frame(R, wide); say(Math.abs(F.w / F.h - wide) < 1e-9, what + 'the map is stretched'); for (const T of mine) for (let i = 0; i < T.p.length; i += 4) if (T.p[i + 1] < F.x || T.p[i + 1] > F.x + F.w || T.p[i + 3] < F.z || T.p[i + 3] > F.z + F.h) { say(false, what + 'you leave the map'); break; } }
  const T = mine[0], mid = at(T, R.t / 2); say(mid && mid.every(Number.isFinite), what + 'nowhere in the middle'); say(at(T, T.p[0] - 1) === null && at(T, 1e6) === null, what + 'there before or after');
  let far = 0; for (let t = T.p[0]; t < T.p.at(-4) - 0.5; t += 0.5) { const a = at(T, t), b = at(T, t + 0.5); far = Math.max(far, Math.hypot(a[0] - b[0], a[1] - b[1])); } say(far < 400, `${what}a jump of ${far.toFixed(0)} m`);
  console.log(`${what}${flown.toFixed(0)} s, ${R.tracks.length} tracks, ${R.marks.length} marks, a point every ${R.gap} s`);
}
// What the card of a lost flight says: the cause that took most, the right key, nothing where there is nothing to say.
{ const s = startMission(EVENTS[3].levels[1], new Battle(), 'swift', {}), R = new Record(s.player), foe = s.battle.aircraft.find(a => a.spec.bomber), p = s.player; s.why = 'You were shot down.';
  say(advice(R, s, false) === '', 'advice to somebody who lives'); p.crashWhy = null; s.battle.hurt(p, 5, foe, 'guns'); s.battle.hurt(p, 2, null, 'missile'); for (const e of s.battle.events) R.note(e); R.note({ type: 'kill', victim: p, by: foe, how: 'guns' }); say(R.marks.at(-1).text === 'A bomber shot you down with guns', 'what the map says: ' + R.marks.at(-1).text); p.alive = false; say(/from below/.test(advice(R, s, false)), 'nothing about the gunners: ' + advice(R, s, false));
  R.hurt = { missile: 9 }; say(/\(X\)/.test(advice(R, s, false)) && /Flare button/.test(advice(R, s, true)), 'the wrong key for flares'); p.crashWhy = 'flew into the ground'; say(advice(R, s, false) === '', 'advice about guns to somebody who flew into the ground'); s.why = 'The bombers got through.'; say(/go for the bombers/.test(advice(R, s, false)), 'nothing about the bombers'); }
console.log(bad ? bad + ' failed' : 'all passed');
