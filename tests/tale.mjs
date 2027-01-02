// The story that is not one line (acts.js: ask, pick, when; missions.js: yield, fate): every scene can be played to its end under every story so far, one answer's lines and no others, exactly one of each pair of lines that stand for one another,
// every word that can be said has its recording; chapter 10: the Magpie cannot be brought down while he fights, gives up, is finished only by the player and only after he has been heard, and is let go by turning away: node tests/tale.mjs
import { readFileSync } from 'fs';
import { Battle } from '../battle.js';
import { STORY, BARKS, BARK_IN, startMission, updateMission } from '../missions.js';
import { ACTS } from '../acts.js';
let bad = 0; const say = (ok, what) => { if (!ok) { bad++; console.log('FAILED', what); } };
const book = n => JSON.parse(readFileSync(new URL(`../assets/home/${n}.json`, import.meta.url))), spoken = { ...book('voice'), ...book('pub') }, radio = book('radio');
// 1. the scenes
const FLAGS = ['h1', 'h2', 'h4', 'p1', 'owed', 'dry', 'mercy'], keys = new Set(), unsaid = new Set(); let stories = 0;
const played = (A, tale) => { const beats = [...A.beats], out = []; for (let i = 0; i < beats.length; i++) { const o = beats[i][2] || {}; if (o.when && !o.when(tale)) continue; out.push(beats[i]); if (o.ask) beats.splice(i + 1, 0, ...o.ask[tale[o.pick] || 0][1]); } return out; };   // as next() and beat() in home.js go through a scene
for (const A of ACTS) {
  for (const [who, words, o] of A.beats) if (o?.ask) { say(!who && !words, `${A.id}: a question is a silence of its own`); say(o.pick && !keys.has(o.pick), `${A.id}: a question needs a key of its own`); keys.add(o.pick); say(FLAGS.includes(o.pick), `${A.id}: ${o.pick} is not in this test's list`); say(A.before, `${A.id}: a question in a scene that no chapter brings back`);
    say(o.ask.length >= 2 && o.ask.length <= 3 && o.ask.every(a => a[0] && a[0].length <= 26 && a[1].length && a[1].every(b => b[0] && b[1] && !b[2]?.ask && !b[2]?.when && !b[2]?.act)), `${A.id}: two or three answers, each short, each with lines of its own, nobody walks in one (tests/home.mjs does not look there)`); }
  const pairs = []; A.beats.forEach((b, i) => { if (!b[2]?.when) return; const last = pairs.at(-1); if (last && last.at(-1) === i - 1 && A.beats[i - 1][0] === b[0]) last.push(i); else pairs.push([i]); });   // lines that stand for one another are written one after the other, for the same speaker
  for (let m = 0; m < 1 << FLAGS.length; m++) { const tale = {}; FLAGS.forEach((k, i) => { if (m >> i & 1) tale[k] = 1; }); const P = played(A, tale); stories++; say(P.length && !P.some(b => b[2]?.when && !b[2].when(tale)), `${A.id}: cannot be played`);
    for (const g of pairs) if (g.length > 1) say(g.filter(i => P.includes(A.beats[i])).length === 1, `${A.id}: "${A.beats[g[0]][1].slice(0, 30)}" and the lines beside it: exactly one of them, ${JSON.stringify(tale)}`);
    for (const [who, words] of P) if (who && words && !spoken[words]) unsaid.add(`${A.id} ${who}: ${words}`); }
  say(played(A, { h1: 0, h2: 0, h4: 0, p1: 0 }).map(b => b[1]).join() === played(A, {}).map(b => b[1]).join(), `${A.id}: answer 0 and no answer are the same story`); }
for (const def of STORY) for (const r of def.story.radio) { say(!r[4] || typeof r[4] === 'function', `${def.id}: a radio line's fifth entry says when`); if (!radio[r[2]]) unsaid.add(`${def.id} ${r[1]}: ${r[2]}`); }
{ const KINDS = ['kill', 'saved', 'his', 'hit', 'hurt', 'warn', 'empty', 'ground'], own = new Set(STORY.flatMap(d => d.story.radio.map(r => r[2])));   // what the radio says about how you fly
  for (const [kind, who, words] of BARKS) { say(KINDS.includes(kind) && ['Rook', 'Lighthouse'].includes(who), `a call about your flying: ${kind}, ${who}`); say(!own.has(words), `"${words}" is a chapter's own line as well`); if (!radio[words]) unsaid.add(`call, ${who}: ${words}`); }
  for (const [id, on] of Object.entries(BARK_IN)) say(STORY.some(d => d.id === id) && on.split(' ').every(k => BARKS.some(b => b[0] === k)), `${id}: calls for a chapter that is there, of kinds that are there`); }
for (const u of unsaid) say(false, 'not recorded: ' + u);
// 2. chapter 10
const n10 = STORY.find(d => d.id === 'n10'), BIG = 1e9;
const open = key => { const B = new Battle(), s = startMission(n10, B, key), p = s.player, cues = []; const run = (secs, each) => { for (let t = 0; t < secs && s.status === 'running'; t += 1 / 60) { each?.(); updateMission(s, 1 / 60); for (const e of B.events) if (e.type === 'cue') cues.push(e.key); B.events.length = 0; } };
  run(0.1); const mag = B.aircraft.find(a => a.ace), look = on => { p.quat.set(0, on ? 0 : 1, 0, on ? 1 : 0); mag.pos.copy(p.pos); mag.pos.z -= 800; }; look(true); return { B, s, p, mag, cues, run, look, wing: B.aircraft.find(a => a.team === 0 && a !== p) }; };
const beaten = (T, id) => { const { B, s, p, mag, cues, run } = T; B.hurt(mag, BIG, p); say(mag.alive && mag.hp > 0, id + ': he cannot be brought down while he fights'); say(s.current === 0, id + ': beaten too early'); run(0.1); say(s.current === 1 && cues.includes('yield'), id + ': he gives up');
  say(B.aircraft.every(a => a.team !== 1 || !a.alive || a.quit && a.ai.run > 1e6), id + ': he and his run'); say(p.order === 'cover' && B.aircraft.every(a => a.team !== 0 || !a.target?.quit), id + ': nobody of ours goes after them'); };
for (const key of ['peregrine', 'condor', 'swift', 'marlin']) {
  { const T = open(key), { B, s, p, mag, cues, run, wing } = T, id = key + ', finished'; say(mag?.name === 'Magpie' && wing, id + ': who is there'); say(s.objectives.length === 2, id + ': two things to do'); beaten(T, id);
    B.hurt(mag, BIG, p); say(mag.alive, id + ': rounds already on their way do not finish him'); run(6.2); say(mag.alive && s.current === 1, id + ': nothing is decided while the nose is on him'); B.hurt(mag, BIG, wing); say(mag.alive, id + ': a wingman cannot finish him');
    B.hurt(mag, BIG, p); say(!mag.alive, id + ': the player can'); run(0.1); say(s.mercy === false && cues.includes('down') && !cues.includes('spare'), id + ': and it is told so'); run(3); say(s.status === 'won', id + ': ends ' + s.status); }
  { const T = open(key), { B, s, p, mag, cues, run, look } = T, id = key + ', let go'; beaten(T, id); look(false); run(11.5); say(s.current === 1, id + ': let go before he has been heard'); run(1); say(s.current === 2 && s.mercy === true && cues.includes('spare') && !cues.includes('down'), id + ': turning away lets him go');
    B.hurt(mag, BIG, p); say(mag.alive, id + ': and then he is safe'); run(3); say(s.status === 'won', id + ': ends ' + s.status); }
  { const T = open(key), { s, p, run, look } = T, id = key + ', a shot'; beaten(T, id); look(false); run(10); p.ammo -= 1; run(4.5); say(s.current === 1, id + ': a shot while turned away starts the wait again'); run(1); say(s.mercy === true, id + ': and then it ends'); }
  { const T = open(key), { s, run } = T, id = key + ', followed'; beaten(T, id); run(24.5); say(s.current === 1, id + ': following him is not yet letting him go'); run(1); say(s.mercy === true, id + ': but nobody follows for ever'); }
  { const T = open(key), { B, s, p, mag } = T, id = key + ', flown'; beaten(T, id); mag.pos.x += 250;   /* beside the way, not dead ahead: one run in thirty flew into him */ const foes = B.aircraft.filter(a => a.team === 1), had = foes.map(a => a.ammo + (a.stores.aam || 0)); let chased = 0;   // with everybody flying for a quarter of a minute: none of them fires, none of ours turns on them
    for (let t = 0; t < 15 && p.alive; t += 1 / 60) { B.step(1 / 60); updateMission(s, 1 / 60); B.events.length = 0; if (B.aircraft.some(a => a.team === 0 && a !== p && a.target?.quit)) chased++; }
    say(foes.every((a, i) => a.ammo + (a.stores.aam || 0) === had[i]), id + ': somebody who gave up fired'); say(!chased, id + ': a wingman went after them'); say(mag.alive, id + ': he did not get away alive'); }
}
console.log(stories, 'stories through', ACTS.length, 'scenes.', bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
