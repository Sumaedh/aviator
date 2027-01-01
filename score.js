// Points for how well you fight and fly, not only for finishing: a gun kill is worth more than a missile, a head-on pass more than a tail chase, and daring things done one after
// another multiply each other. No drawing here: main.js hands over the battle's events and a step of time, hud.js draws `pops` and the chain.
import { BRIDGE } from './terrain.js';

const GROUND = { truck: 100, aaa: 150, sam: 200, bunker: 200, fuel: 200, radar: 200, hangar: 200, ship: 500, tunnel: 500 };
const air = ac => ac.tag === 'drone' ? 150 : ac.spec.bomber ? 400 : ac.ace ? 800 : 300;
export const GRADES = [['S', 4.5], ['A', 3.1], ['B', 1.8], ['C', 1], ['D', 0]];   // points against what the level is worth when everything is done one by one, with no style at all
const TOP = 5, SLOW = 1.4;   // propeller fighters kill with guns, close in, and their chain lasts longer. Both numbers were set from 1,500 flights of tests/player.mjs so that an average hand typically gets a B

export class Score {
  constructor() { this.points = 0; this.gain = 1; this.chain = 1; this.left = 0; this.top = 1; this.pops = []; this.worth = 0; this.streak = 0; this.streakT = 0; this.low = this.skim = 0; this.aimed = new Set(); this.near = new Map(); this.under = 0; this.hp = null; this.z = null; this.counts = {}; }
  /** What the level holds, added up once at the start (and again for whoever joins later). */
  size(mission) { this.worth = mission.gates.length * 60 + mission.objectives.length * 200; for (const a of mission.battle.aircraft) if (a.team === 1) this.worth += air(a); for (const g of mission.battle.ground) if (g.tag && !g.parent) this.worth += GROUND[g.kind] || 100; return this; }
  /** One thing done: `raise` is how far it lifts the chain; `join` adds it to the last call-out instead of starting another. */
  add(name, n, raise = 0.5, join = false) {
    const secs = this.slow ? 35 : 25; if (raise) { this.chain = Math.min(TOP, this.left > 0 ? this.chain + raise : 1 + raise / 2); this.top = Math.max(this.top, this.chain); this.left = this.span = secs; }
    const got = Math.round(n * this.chain * this.gain / 10) * 10; this.points += got; this.counts[name] = (this.counts[name] || 0) + 1;
    const last = this.pops[0]; if (join && last && last.age < 0.05) { last.extra.push(name); last.n += got; } else if (last && last.name === name && last.age < 2.6) { last.n += got; last.age = Math.min(last.age, 0.3); } else { this.pops.unshift({ name, n: got, age: 0, extra: [], big: raise >= 1 }); this.pops.length = Math.min(this.pops.length, 3); }
    return got;
  }
  /** A thing that happened in the battle. Returns 'kill' when it was the player's kill, so the front end can make a show of it. */
  event(e, p, battle) {
    if (e.type === 'groundkill' && e.by === p) { this.add({ aaa: 'Flak gun', sam: 'Missile site', truck: 'Truck', fuel: 'Fuel store', radar: 'Radar', hangar: 'Hangar', bunker: 'Bunker', ship: 'Ship', tunnel: 'Tunnel doors' }[e.g.kind] || 'Target', GROUND[e.g.kind] || 100, 0.5); if (p.agl < 60) this.add('low pass', 50, 0, true); return; }
    if (e.type === 'wave') { for (const a of e.foes) this.worth += air(a); this.add(`Wave ${e.n} cleared`, 200 + e.n * 50 + e.left * 10, 0.5); return; }
    if (e.type === 'served') { this.add('Back in the fight', 150, 0.5); return; }
    if (e.type === 'gate') { this.add('Gate', 60, 0.25); return; }
    if (e.type === 'objective') { this.points += 200; if (e.saved) this.add(`${e.saved} is safe`, 400, 1); const L = e.kind === 'land' && p.touchdown; if (L) { if (p.trapped) this.add('Caught the wire', 200); this.add(L.sink < 1.5 ? 'Greased landing' : L.sink < 3 ? 'Good landing' : 'Down in one piece', L.sink < 1.5 ? 300 : L.sink < 3 ? 200 : 50); } return; }
    if (e.type !== 'kill' || e.victim.player || e.victim.team === p.team) return;
    const v = e.victim, d = v.pos.distanceTo(p.pos);
    if (e.by !== p) { if (e.by || !p.alive || v !== p.target || d > 1800 || v.spec.bomber) return; p.kills++; this.add('Flew him into the ground', air(v) + 100, 1); return this.kill(); }   // he hit something while you were after him: that is yours
    const name = { guns: 'Gun kill', missile: 'Missile kill', rocket: 'Rocket kill', bomb: 'Bombed out of the sky' }[e.how] || 'Kill', more = (t, n) => this.add(t, n, 0, true);
    this.add(v.ace ? `${v.name} is down` : v.tag === 'drone' ? 'Target down' : name, air(v) + ({ guns: 150, rocket: 400, bomb: 800 }[e.how] || 0), 1);
    if (v.tag !== 'drone') {
      const nose = Math.cos(v.heading) * (v.pos.z - p.pos.z) - Math.sin(v.heading) * (v.pos.x - p.pos.x);                    // how squarely he was flying at you
      if (nose > d * 0.88 && Math.abs(v.pos.y - p.pos.y) < d * 0.5 && !v.spec.bomber) more('head-on', 150);
      if (e.how === 'guns' && d < 220) more('point blank', 100);
      if (e.how === 'missile' && d > 4000) more('long shot', 100);
      if (p.agl < 150) more('on the deck', 100);
      if (p.hp < p.spec.hp * 0.3) more('on your last legs', 150);
      const f = v.target; if (f && f !== p && f.alive && f.team === p.team && f.pos.distanceTo(v.pos) < 1500) { more(`saved ${f.name}`, 200); this.saved = f; }
    }
    return this.kill();
  }
  kill() { this.streak = this.streakT > 0 ? this.streak + 1 : 1; this.streakT = this.slow ? 20 : 12; if (this.streak > 1) this.add(['', '', 'double', 'triple', 'four in a row', 'five in a row'][Math.min(5, this.streak)], 150 * (this.streak - 1), 0, true); return 'kill'; }
  /** Things that are done by flying. Once per rules step. */
  step(p, battle, dt) {
    for (let i = this.pops.length - 1; i >= 0; i--) if ((this.pops[i].age += dt) > 3) this.pops.splice(i, 1);
    this.slow = !p.spec.jet; this.streakT -= dt; this.under -= dt; if (this.left > 0 && (this.left -= dt) <= 0) this.chain = 1;
    if (!p.alive) { this.left = 0; this.chain = 1; return; }
    const hurt = this.hp != null && p.hp < this.hp - 0.5; this.hp = p.hp; if (hurt && this.chain > 1) { this.chain = Math.max(1, this.chain - 0.5); }
    for (const m of this.aimed) if (m.target !== p || !m.alive) { this.aimed.delete(m); if (m.struck !== p) this.add('Missile evaded', 100, 0.5); }   // it was after you, and now it is not
    for (const m of battle.missiles) if (m.target === p && m.alive) this.aimed.add(m);
    if (p.onGround) { this.low = 0; this.z = null; return; }
    const V = p.vel.length();
    for (const o of battle.aircraft) { if (o === p || !o.alive) continue; const reach = 34 + (o.spec.radius || 8), dx = o.pos.x - p.pos.x, dy = o.pos.y - p.pos.y, dz = o.pos.z - p.pos.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > reach * reach || (this.near.get(o) || 0) > battle.time) continue;
      const vx = o.vel.x - p.vel.x, vy = o.vel.y - p.vel.y, vz = o.vel.z - p.vel.z; if (vx * vx + vy * vy + vz * vz < (this.slow ? 3600 : 14400) || dx * vx + dy * vy + dz * vz < 0) continue; this.near.set(o, battle.time + 6); this.add('Close pass', 100, 0.5); }   // past each other, not alongside
    const fast = V > (this.slow ? 85 : 190);
    if (fast && p.agl < (this.slow ? 25 : 40) && !p.gearDown) { if ((this.low += dt) >= 1.5) { this.low -= 1.5; if (!this.worth || this.skim < this.worth * 0.4) this.skim += this.add('Low level', 30, 0); } } else this.low = Math.max(0, this.low - dt);
    if (this.z != null && (this.z - BRIDGE.z) * (p.pos.z - BRIDGE.z) < 0 && p.pos.y < BRIDGE.deck && p.pos.x > BRIDGE.ax && p.pos.x < BRIDGE.bx && this.under <= 0) { this.under = 20; this.add('Under the bridge', 300, 1); }
    this.z = p.pos.z;
  }
  /** The mark for a finished level. `medal`: 3 gold, 2 silver by the clock. */
  grade(medal = 0) { if (!this.worth) return null; const bonus = medal === 3 ? 1 : medal === 2 ? 0.5 : 0; this.total = Math.round((this.points + bonus * this.worth) / 10) * 10; return GRADES.find(g => this.total / this.worth / (this.slow ? SLOW : 1) >= g[1])[0]; }
}
