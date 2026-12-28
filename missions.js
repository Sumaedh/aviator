// Missions: who is where at the start, and what counts as done. Every mission works in either era;
// the player's aircraft decides whether the sky is full of jets or propeller fighters.
import { SPECS } from './sim.js';
import { HOME, ENEMY_BASE, CARRIER, terrainHeight, surface } from './terrain.js';

const FLEET = { jet: { light: 'peregrine', heavy: 'condor', bomber: 'jetBomber', speed: 230 }, prop: { light: 'swift', heavy: 'marlin', bomber: 'propBomber', speed: 115 } };
const NAMES = ['Viper', 'Jester', 'Rook', 'Sabre', 'Moose', 'Ghost', 'Dutch', 'Echo', 'Hawk', 'Lancer', 'Pike', 'Raven'];
function land(x, z) { for (let r = 0; r < 4000; r += 150) for (let a = 0; a < 6.28; a += 0.5) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (terrainHeight(px, pz) > 6 && Math.abs(terrainHeight(px + 20, pz) - terrainHeight(px - 20, pz)) < 12) return [px, pz]; } return [x, z]; }

export const MISSIONS = [
  { id: 'first', title: 'First Flight', time: 'day', start: 'runway', brief: 'Take off, fly the gates out over the bay, and bring it back to the runway in one piece.',
    setup(m) { m.gates([[0, 260, -7500], [3800, 420, -10500], [7000, 300, -13200], [10500, 520, -9000], [6000, 480, -4000], [0, 330, -9500]]); m.then('takeoff', 'Take off').then('gates', 'Fly through the gates').then('land', 'Land at home base', 'home'); } },
  { id: 'gunnery', title: 'Target Practice', time: 'golden', start: 'air', brief: 'Three target tugs are crossing the bay. They fly straight and do not shoot back. Put them in the water.',
    setup(m) { for (let i = 0; i < 3; i++) { const d = m.enemy('bomber', -6000 + i * 2500, 1500 + i * 300, -17000 - i * 1500, Math.PI / 2, { mode: 'cruise', tag: 'drone' }); d.ai.waypoint = { x: 90000, y: 1500 + i * 300, z: -17000 - i * 1500 }; d.ai.noGuns = true; } m.then('destroyAir', 'Shoot down the three target aircraft', 'drone'); } },
  { id: 'duel', title: 'Duel', time: 'golden', start: 'air', brief: 'One enemy fighter, one of you. He is a veteran and he has seen you.',
    setup(m) { m.enemy('light', 800, 2600, -19000, Math.PI, { skill: 'veteran', tag: 'foe' }); m.then('destroyAir', 'Win the dogfight', 'foe'); } },
  { id: 'strike', title: 'Convoy Strike', time: 'day', start: 'air', brief: 'A fuel convoy is moving on the eastern islet, covered by flak. Burn the depot and the trucks. Come in low and fast.',
    setup(m) { const [dx, dz] = land(16000, -23000), [ex, ez] = land(dx + 900, dz + 500);
      m.ground('fuel', dx, dz, 'strike'); m.ground('fuel', dx + 40, dz + 30, 'strike'); m.ground('bunker', dx - 60, dz + 20, 'strike');
      for (let i = 0; i < 4; i++) m.ground('truck', dx + 150 + i * 40, dz + 80, 'strike', { path: [[ex, ez], [dx + 150, dz + 80]] });
      m.ground('aaa', dx + 120, dz - 150); m.ground('aaa', dx - 200, dz + 160);
      m.then('destroyGround', 'Destroy the depot and convoy', 'strike').then('land', 'Optional: return and land', 'any', true); } },
  { id: 'intercept', title: 'Intercept', time: 'dusk', start: 'air', brief: 'Four bombers with escorts are inbound to our airfield. If one of them gets through, the base is gone. You have two wingmen.',
    setup(m) { for (let i = 0; i < 4; i++) { const b = m.enemy('bomber', -900 + i * 600, 3400, -41000 - (i % 2) * 500, Math.PI, { mode: 'cruise', tag: 'raid' }); b.ai.waypoint = { x: HOME.x, y: 2600, z: HOME.z }; }
      m.enemy('light', -1500, 3800, -40000, Math.PI, { skill: 'veteran', tag: 'escort' }); m.enemy('heavy', 1500, 3800, -40000, Math.PI, { skill: 'rookie', tag: 'escort' });
      m.wingmen(2); m.then('destroyAir', 'Shoot down all four bombers', 'raid'); m.failIf(s => s.battle.aircraft.some(a => a.tag === 'raid' && a.alive && a.ai.wpDist < 2000), 'The bombers reached the base'); } },
  { id: 'carrier', title: 'Carrier Qualification', time: 'golden', start: 'carrier', brief: 'Launch from the carrier, clear the two bandits north of the fleet, then trap back aboard. Gear down, on speed, stern to bow.',
    setup(m) { m.enemy('light', 5000, 2500, -27000, Math.PI, { skill: 'rookie', tag: 'cap' }); m.enemy('light', 9000, 2800, -28000, Math.PI, { skill: 'veteran', tag: 'cap' });
      m.then('takeoff', 'Launch from the carrier').then('destroyAir', 'Shoot down both bandits', 'cap').then('land', 'Land on the carrier', 'deck'); } },
  { id: 'furball', title: 'Furball', time: 'day', start: 'air', brief: 'Six of theirs, six of ours, one piece of sky. Keep your speed up and check your tail.',
    setup(m) { for (let i = 0; i < 6; i++) m.enemy(i % 2 ? 'heavy' : 'light', -3000 + i * 1200, 2800 + (i % 3) * 300, -24000, Math.PI, { skill: i < 2 ? 'ace' : i < 4 ? 'veteran' : 'rookie', tag: 'foe' }); m.wingmen(5); m.then('destroyAir', 'Clear the sky', 'foe'); } },
  { id: 'raid', title: 'Fjord Raid', time: 'golden', start: 'air', brief: 'Their airfield sits at the head of a fjord behind a warship, missile sites and their best pilots. Knock out the radar, the hangars and the ship.',
    setup(m) { const E = ENEMY_BASE;
      m.ground('radar', E.x + 300, E.z - 330, 'target'); m.ground('hangar', E.x + 385, E.z, 'target'); m.ground('hangar', E.x + 385, E.z + 220, 'target');
      m.ground('sam', E.x - 250, E.z + 900); m.ground('sam', E.x + 500, E.z - 900); m.ground('aaa', E.x + 200, E.z + 1300); m.ground('aaa', E.x - 150, E.z - 600); m.ground('aaa', E.x + 430, E.z + 500);
      const ship = m.ground('ship', E.x - 600, E.z + 4600, 'target'); for (const dz of [38, -38]) m.ground('aaa', ship.pos.x, ship.pos.z + dz, null, { parent: ship, hp: 9999 });
      m.enemy('light', E.x, 2400, E.z + 3000, Math.PI, { skill: 'ace', tag: 'cap' }); m.enemy('heavy', E.x + 1500, 2800, E.z + 2000, Math.PI, { skill: 'ace', tag: 'cap' }); m.enemy('light', E.x - 1500, 2000, E.z + 2500, Math.PI, { skill: 'veteran', tag: 'cap' });
      m.wingmen(3); m.then('destroyGround', 'Destroy the radar, both hangars and the warship', 'target').then('land', 'Optional: return and land', 'any', true); } }
];
export const SANDBOX = {
  free: { id: 'free', title: 'Free Flight', time: 'golden', start: 'runway', brief: 'No enemies. Fly where you like.', setup() {} },
  instant: { id: 'instant', title: 'Instant Dogfight', time: 'golden', start: 'air', brief: 'Pick the odds and fight.',
    setup(m, o) { for (let i = 0; i < o.enemies; i++) m.enemy(i % 3 === 2 ? 'heavy' : 'light', -1500 + i * 900, 2600 + (i % 3) * 250, -20000 - (i % 2) * 800, Math.PI, { skill: o.skill, tag: 'foe' }); m.wingmen(o.wingmen); m.then('destroyAir', 'Shoot them all down', 'foe'); } }
};

export function startMission(def, battle, playerKey, options = {}) {
  battle.reset();
  const era = SPECS[playerKey].era, F = FLEET[era]; battle.era = era;
  const s = { def, battle, era, objectives: [], current: 0, gates: [], gate: 0, status: 'running', why: '', time: 0, fails: [], endTimer: 0, landing: null };
  const player = s.player = battle.addAircraft(playerKey, 0, { player: true, name: 'You' });
  const start = options.start || def.start;
  if (start === 'runway') { player.place(HOME.x, HOME.elev + player.spec.gearH, HOME.z + HOME.halfLen - 90, 0, 0, player.spec.groundPitch); player.gearDown = true; player.gear = 1; player.input.throttle = 0; player.thr = 0; player.onGround = true; }
  else if (start === 'carrier') { player.place(CARRIER.x + 9, CARRIER.deck + player.spec.gearH, CARRIER.z + 25, 0, 0, player.spec.groundPitch); player.gearDown = true; player.gear = 1; player.input.throttle = 0; player.thr = 0; player.onGround = true; player.cat = true; }
  else { player.place(HOME.x, 1500, HOME.z - 5000, 0, F.speed); player.input.throttle = 0.85; }
  let names = 0;
  const api = {
    enemy(kind, x, y, z, heading, o = {}) { const ac = battle.addAircraft(F[kind], 1, { skill: o.skill || 'veteran', mode: o.mode || 'fighter', name: kind === 'bomber' ? 'Bomber' : 'Bandit' }); ac.tag = o.tag; ac.place(x, y, z, heading, SPECS[F[kind]].bomber ? F.speed * 0.8 : F.speed); ac.ai.patrol = { x, y, z }; return ac; },
    wingmen(n) { for (let i = 1; i <= n; i++) { const ac = battle.addAircraft(i % 3 === 0 ? F.heavy : playerKey, 0, { skill: 'veteran', name: NAMES[names++ % NAMES.length] }); const side = i % 2 ? 1 : -1, row = Math.ceil(i / 2); ac.place(player.pos.x + side * 40 * row, player.pos.y - 5 * row, player.pos.z + 50 * row, 0, F.speed); ac.ai.leader = player; ac.ai.slot = i; } },
    ground(kind, x, z, tag, o = {}) { if (kind === 'sam' && era === 'prop') kind = 'aaa'; const g = battle.addGround(kind, 1, x, z, o); g.tag = tag; return g; },
    gates(list) { s.gates = list.map(([x, y, z]) => ({ x, y, z })); },
    then(type, text, arg, optional) { s.objectives.push({ type, text, arg, optional: !!optional, done: false }); return api; },
    failIf(fn, why) { s.fails.push({ fn, why }); }
  };
  def.setup(api, options);
  return s;
}

const CHECK = {
  takeoff: s => s.player.agl > 50 && !s.player.onGround,
  gates: s => s.gate >= s.gates.length,
  destroyAir: (s, o) => !s.battle.aircraft.some(a => a.tag === o.arg && a.alive),
  destroyGround: (s, o) => !s.battle.ground.some(g => g.tag === o.arg && g.alive),
  land: (s, o) => { const p = s.player; if (!p.onGround || p.vel.length() > 6 || p.airTime > 5) return false; const k = surface(p.pos.x, p.pos.z).kind; return o.arg === 'any' ? k === 'runway' || k === 'deck' : o.arg === 'deck' ? k === 'deck' : k === 'runway' && Math.abs(p.pos.z - HOME.z) < HOME.halfLen + 800; }
};
export function updateMission(s, dt) {
  if (s.status !== 'running') return;
  s.time += dt;
  const p = s.player, g = s.gates[s.gate];
  if (g && Math.hypot(p.pos.x - g.x, p.pos.y - g.y, p.pos.z - g.z) < 260) { s.gate++; s.battle.events.push({ type: 'gate', last: s.gate >= s.gates.length }); }
  if (p.touchdown && !s.landing && p.onGround && s.time > 5) s.landing = p.touchdown;
  if (!p.onGround) s.landing = null;
  const o = s.objectives[s.current];
  if (o && CHECK[o.type](s, o)) { o.done = true; s.current++; s.battle.events.push({ type: 'objective', text: o.text }); }
  const left = s.objectives.slice(s.current);
  if (!p.alive) { s.endTimer += dt; if (s.endTimer > 3.5) { s.status = left.every(x => x.optional) && s.objectives.length ? 'won' : 'lost'; s.why = p.crashWhy ? 'You crashed: ' + p.crashWhy : 'You were shot down'; } return; }
  for (const f of s.fails) if (f.fn(s)) { s.status = 'lost'; s.why = f.why; return; }
  if (s.objectives.length && !left.length) { s.endTimer += dt; if (s.endTimer > 2.5) s.status = 'won'; }
  else if (left.length && left.every(x => x.optional) && !s.offered) { s.offered = true; s.battle.events.push({ type: 'complete' }); } // main objectives done; the rest is the player's choice
}
export function marker(s) { // where the HUD should point next
  const o = s.objectives[s.current]; if (!o) return null;
  if (o.type === 'gates' && s.gates[s.gate]) return { ...s.gates[s.gate], label: `GATE ${s.gate + 1}/${s.gates.length}` };
  if (o.type === 'land') return o.arg === 'deck' ? { x: CARRIER.x - 9, y: CARRIER.deck, z: CARRIER.z + 90, label: 'CARRIER' } : { x: HOME.x, y: HOME.elev, z: HOME.z, label: 'HOME' };
  return null;
}
