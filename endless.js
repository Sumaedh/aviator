// The endless run: wave after wave, each with a rule of its own, and after each you choose one thing to take with you. No drawing and no menus here: main.js shows the choice (`offer`) and hands
// it back with take(), missions.js calls step() once a rules step. Everyone who will ever fly is built at the start and used again and again, so no wave costs a frame when it comes.
// What the controller says is a recording (tools/lines_calls.json): change the words and it has to be made again.
import { terrainHeight } from './terrain.js';
import { ACES, christen } from './aces.js';
import { SKILL } from './battle.js';

const CEILING = { jet: 900, prop: 500 };   // metres above the ground, for `low`
// `shape` is who comes and from where, `rule` is what is different while they are here. From the seventh wave on there is one of each.
export const WAVES = {
  open: { shape: true, name: 'Open sky', says: 'Two of them, straight ahead. Nothing clever. Off you go.' },
  swarm: { shape: true, name: 'A swarm', says: 'Lots of them this time, and none of them any good.' },
  ambush: { shape: true, name: 'Ambush', says: 'Behind you. They’re already behind you!' },
  bombers: { shape: true, name: 'Bombers', says: 'Bombers, with an escort. Get past the escort.' },
  guns: { jet: true, name: 'Guns only', says: 'Guns only. Nobody has a missile, and that means you too.' },
  glass: { name: 'Made of glass', says: 'Everybody breaks easily today. So do you.' },
  low: { name: 'Keep low', says: 'They can see everything up high. Stay down, or you’ll be shot at from the ground.' },
  storm: { name: 'Rough air', says: 'There’s bad air coming through. Hold on to something.' },
  clock: { name: 'Beat the clock', says: 'Be quick about this one. I’m counting.' },
  ace: { name: 'An ace', says: 'Careful. The next one has a name.' }
};
// What can be taken after a wave. `if` says when it is any use; what is taken more than once adds up.
export const TAKE = {
  repair: { name: 'Repairs', text: 'the whole aircraft made good', if: r => r.p.hp < r.p.spec.hp * 0.95, take: r => { r.p.hp = r.p.spec.hp; } },
  rearm: { name: 'Rearm', text: 'every round, missile, bomb and flare', if: r => r.p.ammo < r.p.spec.gun.ammo * 0.8 || r.p.flares < r.p.spec.flares * 0.6 || Object.keys(r.p.spec.stores).some(k => r.p.stores[k] < r.p.spec.stores[k] * 0.6), take: r => r.fill(1) },
  plate: { name: 'Armour', text: 'every hit does a fifth less', take: r => { r.p.tough = (r.p.tough || 1) * 0.8; } },
  rounds: { name: 'Hot rounds', text: 'the guns hit a quarter harder', take: r => { r.p.hot = (r.p.hot || 1) * 1.25; } },
  seeker: { name: 'Sharp seekers', text: 'missiles lock on half as fast again', most: 3, if: r => r.era === 'jet', take: r => { r.p.seek = (r.p.seek || 1) * 1.5; } },
  wing: { name: 'A wingman', text: 'one more friend beside you', if: r => r.wing.some(a => r.idle(a)), take: r => r.friend() },
  bounty: { name: 'Bounty', text: 'a quarter more points for everything', take: r => { r.gain *= 1.25; } }
};
const pick = list => list.splice(Math.floor(Math.random() * list.length), 1)[0];
/** Who comes in wave n: how many and how well they fly. */
export const strength = n => ({ many: Math.min(5, 1 + Math.ceil(n * 0.45)), skill: n < 4 ? 'rookie' : n < 9 ? 'veteran' : 'ace', tough: n < 10 ? Math.max(1, 1.9 - n * 0.15) : Math.max(0.35, 1 - (n - 9) * 0.06) });
const TIRED = { pull: 0.4, aim: 0.04, react: 2, burst: 0.4 };   // whoever has fought for minutes: an even duel must not circle for ever

export class Run {
  constructor(s, api, from = 1) {
    Object.assign(this, { s, api, p: s.player, battle: s.battle, era: s.era, n: from - 1, done: 0, due: from > 1 ? Math.min(6, 1 + 2 * Math.floor(from / 5)) : 0, gain: 1, had: {}, bag: [[], []], on: [], foes: [], phase: 'calm', t: 5, offer: null, left: 0, high: 0 });
    const hold = (kind, many, o) => Array.from({ length: many }, () => api.hold(kind, o)), names = Object.keys(ACES);
    this.pool = { light: hold('light', 6), heavy: hold('heavy', 2), bomber: hold('bomber', 2), ace: hold('light', 2).map(a => christen(a, pick(names))) };
    this.p.tough = 0.75; this.wing = hold('wing', 2); this.wing.forEach((a, i) => { a.ai.leader = this.p; a.ai.slot = i + 1; });
    this.o = api.then('endless', ''); this.air = null; this.next(); this.friend(); if (this.due) { this.phase = 'rest'; this.t = 1; }
  }
  idle(a) { return a.waiting || (!a.alive && !!a.crashed); }
  /** One of the pool, as new. */
  up(kind, skill, tough = 1) {
    const a = (kind === 'wing' ? this.wing : this.pool[kind]).find(x => this.idle(x)); if (!a) return null; if (a.waiting) this.battle.join(a);
    a.reset(); a.wreckDone = false; a.told = a.gloat = false; a.target = null; a.lock = 0; a.tough = tough; a.engines?.fill(0); a.dead = 0; a.weapon = a.spec.stores.aam ? 'aam' : 'rocket';
    Object.assign(a.ai, { mode: 'fighter', skill: SKILL[skill], prey: null, run: 0, fled: false, breakT: 0, avoid: 0, burstT: 0, aamT: 4 + Math.random() * 5, pace: undefined }); if (a.ace) christen(a, a.name); return a;
  }
  friend() { const a = this.up('wing', 'veteran'); if (a) { this.api.behind(a, this.p, 160); a.ai.prey = null; a.target = null; } }
  fill(k) { const p = this.p, s = p.spec; p.ammo = Math.max(p.ammo, Math.round(s.gun.ammo * k)); p.flares = Math.max(p.flares, Math.round(s.flares * k)); for (const w in s.stores) p.stores[w] = Math.max(p.stores[w], Math.ceil(s.stores[w] * k)); if (p.realistic) p.fuel = s.fuelMax; }
  draw(i) { const B = this.bag[i]; if (!B.length) B.push(...Object.keys(WAVES).filter(k => k !== 'open' && k !== 'ace' && !!WAVES[k].shape === !i && (this.era === 'jet' || !WAVES[k].jet))); return pick(B); }
  /** Settles what the next wave is and says so; it comes when the calm is over. */
  next() { const n = ++this.n; this.on = n === 1 ? ['open'] : n % 5 === 0 ? n < 10 ? ['ace'] : ['ace', this.draw(1)] : n < 7 ? [this.draw(n % 2)] : [this.draw(0), this.draw(1)]; this.label(); }
  label() { const h = CEILING[this.era]; this.o.text = `Wave ${this.n}: ${this.on.map(k => WAVES[k].name + (k === 'low' ? `, under ${h} m (${Math.round(h * 3.28 / 100) * 100} ft)` : k === 'clock' && this.phase === 'fight' ? `, ${Math.max(0, Math.ceil(this.left))} s` : '')).join('. ')}`; }
  has(k) { return this.on.includes(k); }
  start() {
    const { battle, api, p, n } = this, K = this.era === 'jet' ? 1 : 0.5, q = strength(n), foes = this.foes = [], add = (kind, skill = q.skill) => { const a = this.up(kind, skill, q.tough); if (a) { a.tag = 'run'; if (n < 6) { if (a.stores.aam) a.stores.aam = foes.length < n ? 1 : 0; if (this.era === 'jet') a.flares = 2; } foes.push(a); } return a; };
    let many = q.many; const far = 9500 * K, bearing = (Math.random() - 0.5) * 1.6;
    if (this.has('bombers')) { const h = p.heading + bearing, x = p.pos.x + Math.sin(h) * far, z = p.pos.z - Math.cos(h) * far, across = h + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
      for (let i = 0; i < (n < 7 ? 1 : 2); i++) { const a = add('bomber'), bx = x + i * 160, bz = z + i * 160, up = Math.max(900, p.pos.y - Math.max(0, terrainHeight(bx, bz))); if (a) api.raider(a, bx, bz, { x: bx + Math.sin(across) * 60000, z: bz - Math.cos(across) * 60000 }, Math.min(up, 3000)); } many = Math.max(1, many - 2); }
    if (this.has('ace')) { for (let i = 0; i < (n < 15 ? 1 : 2); i++) { const a = add('ace', 'ace'); if (a) api.near(a, far + i * 900, bearing + i * 0.4, 500); } many = Math.min(3, Math.floor(n / 5) - 1); }
    if (this.has('swarm')) many = Math.min(8, many + (n < 5 ? 1 : 3));
    if (this.has('guns')) many = Math.max(2, Math.ceil(many * 0.6));   // with guns alone each takes three times as long: a swarm of eight was six minutes
    for (let i = 0; i < many; i++) { const weak = this.has('swarm') ? n < 8 ? 'rookie' : 'veteran' : undefined, a = (i % 3 === 2 && add('heavy', weak)) || add('light', weak); if (!a) break;
      if (this.has('ambush')) { api.behind(a, p, (2600 + i * 450) * K); a.pos.x += (i % 2 ? 1 : -1) * 140 * i; } else api.near(a, far + (i % 2) * 700, bearing + (i - many / 2) * 0.09, this.has('low') ? 0 : (i % 3) * 220); }
    if (this.has('guns')) { this.kept = p.stores.aam || (p.rearm > 0 ? 2 : 0); p.rearm = 0; for (const a of battle.aircraft) a.stores.aam = 0; }
    if (this.has('glass')) battle.harm = 2.5;
    if (this.has('storm')) { this.air = { ...battle.air }; Object.assign(battle.air, { x: 9, z: 4, gust: 1.5 }); }
    this.left = this.has('clock') ? Math.round((45 + foes.length * 25) / Math.sqrt(K)) : 0; this.high = this.since = 0; this.phase = 'fight'; this.label();
  }
  /** Seen from the ground: a missile from below for a jet, flak for a propeller fighter. */
  seen(dt) {
    const { p, battle } = this; if (p.agl < CEILING[this.era]) { this.high = Math.max(0, this.high - dt); return; } const was = this.high; this.high += dt; if (was < 3 && this.high >= 3) battle.events.push({ type: 'seen' }); if (this.high < 3) return;
    const every = this.era === 'jet' ? 9 : 0.16; if (this.high < 3 + every) return; this.high = 3;
    const h = p.heading + (Math.random() - 0.5) * 2, x = p.pos.x + Math.sin(h) * 3200, z = p.pos.z - Math.cos(h) * 3200; battle.fromBelow(p, x, Math.max(0, terrainHeight(x, z)) + 4, z);
  }
  step(dt) {
    const { p, battle } = this; if (!p.alive || this.offer) return;
    if (this.phase === 'calm') { const was = this.t; this.t -= dt; if (was > 3.5 && this.t <= 3.5) this.tell(); if (this.t <= 0) this.start(); return; }
    if (this.phase === 'fight') {
      for (const a of this.foes) if (a.alive && a.spec.bomber && a.pos.distanceTo(p.pos) > 22000) { a.alive = false; a.crashed = 'gone'; a.wreckDone = true; battle.events.push({ type: 'missed', text: 'A bomber got away' }); }
      const s = this.since; this.since += dt; if (Math.floor(s / 80) !== Math.floor(this.since / 80)) for (const a of this.foes) if (a.alive && !a.spec.bomber) a.ai.skill = s > 100 ? TIRED : SKILL.rookie;
      if (this.has('low')) this.seen(dt);
      if (this.has('clock') && Math.ceil(this.left) !== Math.ceil(this.left -= dt)) this.label();
      if (this.foes.some(a => a.alive)) return;
      if (this.has('guns')) p.stores.aam = this.kept; battle.harm = 1; if (this.air) { Object.assign(battle.air, this.air); this.air = null; }
      for (const a of this.wing) if (a.alive) { a.hp = a.spec.hp; a.ammo = a.spec.gun.ammo; a.flares = a.spec.flares; Object.assign(a.stores, a.spec.stores); }
      this.done = this.n; battle.events.push({ type: 'wave', n: this.n, foes: this.foes, left: this.has('clock') ? Math.max(0, Math.floor(this.left)) : 0 }); this.phase = 'rest'; this.t = 2.6;
      this.fill(0.5); p.hp = Math.min(p.spec.hp, p.hp + p.spec.hp * 0.25); return;
    }
    if ((this.t -= dt) <= 0) this.offer = this.choices();
  }
  tell() { this.battle.events.push({ type: 'turn', run: true, says: ['Lighthouse', WAVES[this.on[0]].says], also: this.on[1] && ['Lighthouse', WAVES[this.on[1]].says], aces: this.has('ace') ? this.pool.ace.filter(a => this.idle(a)).slice(0, this.n < 15 ? 1 : 2) : [] }); }
  choices() { const can = Object.keys(TAKE).filter(k => (!TAKE[k].if || TAKE[k].if(this)) && (this.had[k] || 0) < (TAKE[k].most || 99)), out = []; if (this.p.hp < this.p.spec.hp * 0.6) out.push(...can.splice(can.indexOf('repair'), 1)); while (out.length < 3 && can.length) out.push(pick(can)); return out; }
  take(k) { if (!this.offer?.includes(k)) return; TAKE[k].take(this); this.had[k] = (this.had[k] || 0) + 1; this.offer = null; if (this.due && --this.due) { this.offer = this.choices(); return; } this.phase = 'calm'; this.t = 5; if (this.done) this.next(); }
}
