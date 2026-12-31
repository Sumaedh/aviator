// Points: what a kill is worth and why, the chain that multiplies, missiles shaken off, passes at arm's length, low flying, the bridge, and the mark at the end.
import { Battle } from '../battle.js';
import { Score, GRADES } from '../score.js';
import { BRIDGE } from '../terrain.js';
let bad = 0; const ok = (what, yes, got = '') => { if (!yes) bad++; console.log(yes ? 'ok ' : 'BAD', what, got); };
const set = (key = 'peregrine') => { const B = new Battle(), p = B.addAircraft(key, 0, { player: true }), v = B.addAircraft('condor', 1, { name: 'Bandit' }); p.place(0, 2000, 0, 0, 220); v.place(0, 2000, -800, 0, 200); p.agl = 2000; return { B, p, v, s: new Score() }; };
const kill = (s, p, B, v, how) => s.event({ type: 'kill', victim: v, by: p, how }, p, B);

{ const { B, p, v, s } = set(); ok('a kill says so', kill(s, p, B, v, 'missile') === 'kill'); ok('missile kill from behind: 300 at half again', s.points === 450, s.points); ok('nothing more is claimed for it', s.pops[0].extra.length === 0, s.pops[0].extra); }
{ const { B, p, v, s } = set(); v.place(0, 2000, -800, Math.PI, 200); kill(s, p, B, v, 'guns'); ok('head-on is seen', s.pops[0].extra.includes('head-on')); const beam = set(); beam.v.place(0, 2000, -800, Math.PI / 2, 200); kill(beam.s, beam.p, beam.B, beam.v, 'guns'); ok('a crossing shot is not head-on', !beam.s.pops[0].extra.includes('head-on')); ok('head-on pays more', s.points > beam.s.points, [s.points, beam.s.points]); }
{ const { B, p, v, s } = set(); for (let i = 0; i < 20; i++) kill(s, p, B, v, 'guns'); ok('the chain stops at 5', s.chain === 5, s.chain); for (let i = 0; i < 60 * 26; i++) s.step(p, B, 1 / 60); ok('and is gone after a quiet spell', s.chain === 1, s.chain); }
{ const { B, p, v, s } = set(); v.team = 0; ok('no points for a friend', kill(s, p, B, v, 'guns') === undefined && s.points === 0); }
{ const { B, p, v, s } = set(); B.aircraft[1].place(5000, 2000, 0, 0, 200); const m = { alive: true, target: p }; B.missiles.push(m); s.step(p, B, 1 / 60); m.target = null; s.step(p, B, 1 / 60); ok('a missile shaken off', s.counts['Missile evaded'] === 1); const n = { alive: true, target: p }; B.missiles.push(n); s.step(p, B, 1 / 60); n.alive = false; n.struck = p; B.missiles.length = 0; s.step(p, B, 1 / 60); ok('one that struck is not', s.counts['Missile evaded'] === 1); }
{ const { B, p, v, s } = set(); v.place(20, 2000, 5, Math.PI, 200); s.step(p, B, 1 / 60); s.step(p, B, 1 / 60); ok('a close pass counts once', s.counts['Close pass'] === 1, s.counts['Close pass']); const w = set(); w.v.place(20, 2000, 5, 0, 220); w.s.step(w.p, w.B, 1 / 60); ok('formation is not a close pass', !w.s.counts['Close pass']); }
{ const { B, p, s } = set(); s.worth = 1000; p.agl = 20; for (let i = 0; i < 60 * 300; i++) s.step(p, B, 1 / 60); ok('low flying pays, but not for ever', s.points > 300 && s.points < 600, s.points); }
{ const { B, p, s } = set(); const x = (BRIDGE.ax + BRIDGE.bx) / 2; p.agl = 100; p.pos.set(x, 40, BRIDGE.z + 5); s.step(p, B, 1 / 60); p.pos.z -= 10; s.step(p, B, 1 / 60); ok('under the bridge', s.counts['Under the bridge'] === 1); p.pos.y = 200; s.under = 0; p.pos.z += 10; s.step(p, B, 1 / 60); ok('over it is nothing', s.counts['Under the bridge'] === 1); }
{ const s = new Score(); ok('no mark where there is nothing to win', s.grade() === null); s.worth = 1000; s.points = 1e6; ok('S at the top', s.grade() === 'S'); s.points = 0; ok('D at the bottom', s.grade() === 'D'); ok('five marks', GRADES.length === 5); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
