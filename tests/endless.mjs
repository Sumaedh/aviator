// The endless run and the orders for wingmen: twenty-five waves in both eras (whoever comes is above ground, in reach and as new, each rule is on while its wave lasts and gone after it, three things to choose from), and wingmen do what they are told. Every word has its recording.
import { existsSync, readFileSync } from 'fs';
import { Battle } from '../battle.js';
import { SANDBOX, startMission, updateMission } from '../missions.js';
import { WAVES, TAKE, strength } from '../endless.js';
import { Score } from '../score.js';
import { terrainHeight } from '../terrain.js';
let bad = 0; const say = (ok, what) => { if (!ok) { bad++; console.log('FAILED', what); } }, DT = 1 / 60, book = new URL('../assets/home/calls.json', import.meta.url), spoken = existsSync(book) ? JSON.parse(readFileSync(book)) : {};
for (const W of Object.values(WAVES)) say(spoken[W.says], `no recording of "${W.says}"`);
for (const [, words] of readFileSync(new URL('../main.js', import.meta.url), 'utf8').match(/const ORDER = .*/)[0].matchAll(/, '([^']+)'\]/g)) say(spoken[words], `no recording of "${words}"`);
for (let n = 1; n < 40; n++) say(strength(n + 1).many >= strength(n).many && strength(n).tough > 0.3, 'strength ' + n);
const met = new Set(), took = new Set();
for (const key of ['peregrine', 'condor', 'swift', 'marlin']) {
  const battle = new Battle(), s = startMission(SANDBOX.endless, battle, key, {}), R = s.run, p = s.player, score = new Score(), all = battle.aircraft.length + battle.bench.filter(a => a.waiting).length;
  say(battle.aircraft.length === 2 && s.status === 'running', key + ': you and one wingman to begin with');
  for (let n = 1; n <= 25; n++) { const id = `${key} wave ${n} ${R.on.join('+')}`, air = { ...battle.air }; R.on.forEach(k => met.add(k)); battle.events.length = 0;
    for (let t = 0; t < 12 && R.phase !== 'fight'; t += DT) updateMission(s, DT); say(R.phase === 'fight' && R.n === n, id + ': never came'); say(battle.events.filter(e => e.type === 'turn').length === 1, id + ': announced once'); say(s.objectives[0].text.includes(`Wave ${n}`), id + ': ' + s.objectives[0].text);
    say(R.foes.length && R.foes.length === new Set(R.foes).size, id + ': nobody came'); say(!!R.has('ace') === R.foes.some(a => a.ace), id + ': ace');
    for (const a of R.foes) { const d = a.pos.distanceTo(p.pos), up = a.pos.y - Math.max(0, terrainHeight(a.pos.x, a.pos.z)); say(a.alive && !a.crashed && !a.wreckDone && a.hp === a.spec.hp && battle.aircraft[a.idx] === a, id + ': not as new'); say(up > 120 && d > 900 && d < 16000, `${id}: ${a.name} starts ${Math.round(up)} m up, ${Math.round(d)} m away`); }
    if (R.has('guns')) say(battle.aircraft.every(a => a.stores.aam === 0), id + ': somebody has a missile'); say((battle.harm > 1) === R.has('glass'), id + ': glass'); say((battle.air.gust > 1.2) === R.has('storm'), id + ': storm');
    if (R.has('low')) { p.agl = 2000; for (let t = 0; t < 14; t += DT) { R.step(DT); } say(battle.missiles.length || battle.nb, id + ': nobody shot'); battle.missiles.length = 0; battle.nb = 0; p.agl = 100; }
    for (const a of R.foes) { a.alive = false; a.crashed = 'ground'; a.wreckDone = true; }
    for (let t = 0; t < 6 && !R.offer; t += DT) { updateMission(s, DT); for (const e of battle.events) if (e.type === 'wave') score.event(e, p, battle); battle.events.length = 0; } say(R.offer?.length === 3 && new Set(R.offer).size === 3, `${id}: offers ${R.offer}`); say(R.done === n && battle.harm === 1 && battle.air.gust === air.gust && (!p.spec.jet || p.stores.aam > 0), id + ': its rule stayed');
    const k = R.offer[n % 3]; took.add(k); p.hp *= 0.6; p.ammo >>= 1; R.take(k); say(!R.offer && R.n === n + 1, id + ': took ' + k); if (k === 'wing' && n % 2) for (const a of R.wing) { a.alive = false; a.crashed = 'ground'; } }
  say(battle.aircraft.length + battle.bench.filter(a => a.waiting).length === all, key + ': somebody was built in flight'); say(score.points > 25 * 200, key + ': points'); say(s.status === 'running', key + ': over by itself');
  p.alive = false; for (let t = 0; t < 5; t += DT) updateMission(s, DT); say(s.status === 'lost', key + ': ends ' + s.status);
}
for (const k in WAVES) say(met.has(k), k + ' never came'); for (const k in TAKE) say(took.has(k), k + ' was never offered');
// Orders. Two enemies: one near and after the player, one near the wingman. Far away, a third.
{ const battle = new Battle(), s = startMission(SANDBOX.instant, battle, 'peregrine', { enemies: 3, wingmen: 1, skill: 'veteran' }), p = s.player, w = battle.aircraft.find(a => a.ai.leader === p), [near, his, far] = battle.aircraft.filter(a => a.team), at = (a, x) => a.pos.set(p.pos.x + x, p.pos.y, p.pos.z);
  const chosen = order => { p.order = order; w.target = null; battle.chooseTarget(w); return w.target; };
  at(w, 9000); at(near, -3000); at(his, 9800); at(far, 25000); near.target = p; p.target = far;
  say(chosen('') === his, 'left to himself he takes the one next to him'); say(chosen('attack') === far, 'attack: he goes for yours'); say(chosen('cover') === near, 'cover: he goes for whoever is after you'); at(near, -12000); near.target = null; say(chosen('cover') === null, 'cover: nobody near, he comes back to you'); p.target = null; say(chosen('attack') === his, 'attack with nothing chosen: as he likes'); }
console.log(met.size, 'kinds of wave,', took.size, 'things taken.', bad ? bad + ' failed' : 'all passed');
