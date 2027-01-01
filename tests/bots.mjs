// Computer pilots in an online room, without a network: the room is filled to four and they make way for people, each fights everybody else, one that is shot down
// is told of and comes back, what they fire at a person on another machine is sent there, and a person's hit on one of them counts here. Must print "all passed".
import { Battle } from '../battle.js';
import { createBots } from '../bots.js';
import { arm, spawnPoint } from '../missions.js';
let bad = 0; const ok = (name, yes, say = '') => { console.log(yes ? 'ok  ' : 'FAIL', name, say); if (!yes) bad++; };
for (const [era, mine, keys] of [['jet', 'peregrine', ['condor', 'peregrine']], ['prop', 'swift', ['marlin', 'swift']]]) {
  const B = new Battle(); B.era = era; const out = []; let people = 1, came = 0, went = 0;
  B.net = { hit: (ac, d, how, by) => out.push({ t: 'hit', f: by.netId, to: ac.netId, d, how }) };
  const s = spawnPoint(3), v = era === 'jet' ? 230 : 115, me = B.addAircraft(mine, 0, { player: true, name: 'Me' }).place(s.x, s.y, s.z, s.heading, v); me.ai.mode = 'remote';   // flies straight on
  const far = B.addAircraft(mine, 1, { mode: 'remote', name: 'Far' }).place(2000, 2400, -14000, 1, v); Object.assign(far, { remote: true, netId: 'far', step(dt) { this.pos.addScaledVector(this.vel, dt); const d = Math.hypot(this.pos.x - 2000, this.pos.z + 14000); if (d > 4000) this.place(2000, 2400, -14000, Math.random() * 6, v); } });
  const bots = createBots(B, { host: 'H', send: m => out.push(m), spawn: spawnPoint, arm, added: () => came++, gone: ac => { went++; ac.alive = false; ac.crashed = 'gone'; ac.wreckDone = true; } });
  const run = secs => { for (let t = 0; t < secs; t += 1 / 60) { bots.step(1 / 60, people, keys); B.step(1 / 60); me.hp = 100; if (!me.alive) { me.reset(); me.place(s.x, s.y, s.z, s.heading, v); }
    for (const e of B.events) { if (e.type === 'kill' && e.victim.bot) bots.down(e.victim, e.by?.netId || null, e.how); if (e.type === 'launch' && e.to && e.ac.bot) out.push({ t: 'msl', f: e.ac.netId, to: e.to.netId || 'H' }); } B.events.length = 0; } };
  run(5); ok(era + ': three keep one person company', bots.all.length === 3 && came === 3); ok(era + ': each on a side of its own', new Set([0, 1, ...bots.all.map(b => b.ac.team)]).size === 5);
  ok(era + ': everybody hears of them by name', bots.all.every(b => out.some(m => m.t === 'me' && m.f === b.id && / \(AI\)$/.test(m.n) && m.k)) && out.some(m => m.t === 's' && m.p.length === 3 && m.q.length === 4 && m.a.length === 5));
  let dead, hits, t = 0; do { const b = bots.all.find(x => x.ac.alive)?.ac; if (b) { b.place(far.pos.x, far.pos.y, far.pos.z, 0, v); b.quat.copy(far.quat); b.vel.copy(far.vel); b.pos.addScaledVector(far.vel, -200 / far.vel.length()); b.target = far; }   // one starts close behind him, or it is luck whether anybody meets him
    run(100); t += 100; dead = out.filter(m => m.t === 'dead'); hits = out.filter(m => m.t === 'hit'); } while (t < 2000 && !(dead.length && hits.length));
  ok(era + ': they fight', dead.length > 0, `${dead.length} went down in ${t} s, ${hits.length} hits on the far person, ${out.filter(m => m.t === 'msl').length} missiles`); ok(era + ': what they fire at somebody far away is sent there, in their name', hits.length > 0 && hits.every(m => m.to === 'far' && m.f.startsWith('H#')));
  run(10); const one = bots.all.find(b => b.ac.alive), was = one.deaths, net = B.net; B.net = null; B.hurt(one.ac, 1e4, far, 'guns'); B.net = net; run(1);
  ok(era + ': hit by the far person he goes down, and it is told whose it was', !one.ac.alive && one.deaths === was + 1 && out.findLast(m => m.t === 'dead' && m.f === one.id)?.by === 'far'); run(7); ok(era + ': and is back', one.ac.alive || one.deaths > was + 1);
  people = 3; run(4); ok(era + ': they make way for people', bots.all.length === 1 && went === 2 && out.filter(m => m.t === 'leave').length === 2); people = 6; run(3); ok(era + ': all of them', bots.all.length === 0); people = 2; run(4); ok(era + ': and come back', bots.all.length === 2);
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
