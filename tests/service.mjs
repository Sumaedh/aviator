// Landing in the middle of a mission: who stops on his own runway or carrier, hurt or short of anything, is mended, armed and put where he can take off; and an endless run that begins later than at the first wave.
import { Battle } from '../battle.js';
import { SANDBOX, STORY, EVENTS, startMission, updateMission } from '../missions.js';
import { HOME, ENEMY_BASE, CARRIER as C } from '../terrain.js';
let bad = 0; const say = (ok, what) => { if (!ok) { bad++; console.log('FAILED', what); } }, DT = 1 / 60;
const sit = (s, secs) => { const seen = []; for (let t = 0; t < secs; t += DT) { s.battle.step(DT); updateMission(s, DT); seen.push(...s.battle.events.map(e => e.type)); s.battle.events.length = 0; } return seen; };
const hurt = p => { p.hp *= 0.3; p.ammo = 0; p.flares = 0; p.torn = 0.5; for (const k in p.stores) p.stores[k] = 0; }, down = (s, x, y, z, h = 0) => { s.player.park(x, y, z, h); s.landing = { sink: 1, speed: 60, kind: 'runway' }; };
const whole = (p, aam = true) => p.hp === p.spec.hp && p.ammo === p.spec.gun.ammo && p.flares === p.spec.flares && !p.torn && Object.keys(p.spec.stores).every(k => p.stores[k] === (k === 'aam' && !aam ? 0 : p.spec.stores[k]));
for (const key of ['peregrine', 'condor', 'swift', 'marlin']) {
  const fresh = (def, o) => { const s = startMission(def, new Battle(), key, o); s.player.assist = true; return s; };
  for (const [where, x, y, z] of [['runway', HOME.x + 5, HOME.elev, HOME.z - 900], ['apron', HOME.x + 200, HOME.elev, HOME.z + 200], ['carrier', C.x - 4, C.deck, C.z + 40]]) { const s = fresh(SANDBOX.free, { start: 'air' }), p = s.player; hurt(p); down(s, x, y, z);
    const ev = sit(s, 5); say(whole(p) && ev.filter(t => t === 'crew').length === 1 && ev.filter(t => t === 'served').length === 1, `${key}, ${where}: not served (${ev.filter(t => t === 'crew' || t === 'served')})`);
    p.input.throttle = 1; p.input.pitch = 0; let t = 0, up = false; for (; t < 45 && !up; t += DT) { p.input.pitch = p.ias > p.spec.vStall * 1.15 ? 0.45 : 0; s.battle.step(DT); updateMission(s, DT); up = p.agl > 25 && !p.onGround; } say(up && p.alive, `${key}, ${where}: did not get off again (${p.crashWhy || Math.round(p.ias) + ' m/s'})`); }
  { const s = fresh(SANDBOX.free, { start: 'air' }); hurt(s.player); down(s, ENEMY_BASE.x, ENEMY_BASE.elev, ENEMY_BASE.z); sit(s, 5); say(!whole(s.player), key + ': served by the enemy'); }
  { const s = fresh(SANDBOX.free, { start: 'runway' }); hurt(s.player); sit(s, 5); say(!whole(s.player), key + ': served before he ever flew'); }
  { const s = fresh(SANDBOX.free, { start: 'air' }); hurt(s.player); down(s, HOME.x, HOME.elev, HOME.z); sit(s, 2); say(s.player.hp < s.player.spec.hp, key + ': served at once'); s.player.vel.set(0, 0, -20); s.player.input.throttle = 0.3; sit(s, 1); say(!s.pit, key + ': served while rolling'); }
  { const s = fresh(SANDBOX.trap); hurt(s.player); down(s, C.x - 4, C.deck, C.z + 40); const ev = sit(s, 1); say(!ev.includes('crew'), key + ': the crew got in the way of a landing that is the task'); }
  { const s = fresh(SANDBOX.duel); hurt(s.player); down(s, HOME.x, HOME.elev, HOME.z); sit(s, 5); say(!s.player.stores.aam, key + ': missiles in a duel with guns'); }
  for (const from of [1, 6, 11, 31]) { const s = fresh(SANDBOX.endless, { wave: from }), R = s.run; let n = 0; for (let t = 0; t < 12 && R.phase !== 'fight'; t += DT) { R.step(DT); if (R.offer) { n++; say(R.offer.length === 3, `${key} from ${from}: offers ${R.offer}`); R.take(R.offer[0]); } }
    say(R.n === from && R.phase === 'fight' && R.done === 0, `${key} from ${from}: in wave ${R.n}, ${R.phase}`); say(n === { 1: 0, 6: 3, 11: 5, 31: 6 }[from], `${key} from ${from}: ${n} things to take`); for (const a of R.foes) { a.alive = false; a.crashed = 'ground'; a.wreckDone = true; }
    for (let t = 0; t < 6 && !R.offer; t += DT) R.step(DT); say(R.done === from, `${key} from ${from}: ${R.done} done`); R.take(R.offer[0]); say(R.n === from + 1 && !R.offer, `${key} from ${from}: then wave ${R.n}`); }
}
console.log(bad ? bad + ' failed' : 'all passed');
