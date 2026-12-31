// Levels that change halfway, and the enemy pilots with names (missions.js, aces.js): every turn comes, brings whom it promises above ground and in reach, and the level can be won after it; story chapters have none; every word on the radio has its recording.
import { readFileSync } from 'fs';
import { Battle } from '../battle.js';
import { EVENTS, STORY, SANDBOX, startMission, updateMission } from '../missions.js';
import { ACES } from '../aces.js';
import { terrainHeight } from '../terrain.js';
let bad = 0, turns = 0; const say = (ok, what) => { if (!ok) { bad++; console.log('FAILED', what); } };
const spoken = JSON.parse(readFileSync(new URL('../assets/home/aces.json', import.meta.url)));
for (const [n, A] of Object.entries(ACES)) for (const k of ['in', 'hit', 'hurt', 'out', 'won', ...(A.way.flee ? ['flee'] : [])]) say(spoken[A[k]], `${n} ${k}: no recording of "${A[k]}"`);
const met = new Set();
for (const def of [...EVENTS.flatMap(e => e.levels), ...Object.values(SANDBOX)]) for (const key of ['peregrine', 'condor', 'swift', 'marlin']) {
  const battle = new Battle(), s = startMission(def, battle, key, { enemies: 2, wingmen: 0, skill: 'ace' }), id = `${def.id} ${key}`, p = s.player; for (const a of battle.aircraft) if (a.ace) met.add(a.name);
  if (!s.turn) continue; turns++; const T = s.turn, before = battle.aircraft.length; say(battle.bench.length === T.cast.length && before === battle.aircraft.length, id + ': the bench'); say(spoken[T.says[1]], `${id}: no recording of "${T.says[1]}"`);
  p.pos.y = 1500; let said = null, clock = 0;
  const fell = () => { for (const a of battle.aircraft) if (a.team === 1) a.alive = false; for (const g of battle.ground) g.alive = false; };
  fell(); for (; clock < 60 && s.status === 'running'; clock += 1 / 60) { updateMission(s, 1 / 60); for (const e of battle.events) if (e.type === 'turn') said = e; battle.events.length = 0; if (said) break; }
  say(said, id + ': the turn never came'); if (!said) continue; say(s.status === 'running' && !s.doneAt, id + ': over before the turn'); say(battle.aircraft.length === before + T.cast.length, id + ': who joined');
  for (const a of T.cast) { if (a.ace) met.add(a.name); const d = a.pos.distanceTo(p.pos), up = a.pos.y - Math.max(0, terrainHeight(a.pos.x, a.pos.z)); say(up > 120 && up < 7000, `${id}: ${a.name} starts ${Math.round(up)} m above ground`); say(d > 1000 && d < 40000, `${id}: ${a.name} starts ${Math.round(d)} m away`); say(a.vel.length() > a.spec.vStall * 1.2, `${id}: ${a.name} is too slow`); }
  updateMission(s, 1 / 60); say(s.status === 'running', id + ': lost at once: ' + s.why);
  fell(); for (clock = 0; clock < 20 && s.status === 'running'; clock += 1 / 60) updateMission(s, 1 / 60); say(s.status === 'won', `${id}: ends ${s.status} ${s.why}`);
}
for (const n of Object.keys(ACES)) say(met.has(n), n + ' never turns up');
for (const def of STORY) say(!startMission(def, new Battle(), 'peregrine').turn === (def.id !== 'n9'), def.id + ': a story chapter must not change, but for the strike of chapter 9 (tests/strike.mjs)');
console.log(turns, 'turns.', bad ? bad + ' failed' : 'all passed');
