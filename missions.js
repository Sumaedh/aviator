// Levels: who is where at the start, and what counts as done. Every level works in either era;
// the player's aircraft decides whether the sky is full of jets or propeller fighters.
// Four events of seven levels and a flight school of seven drills, each with bronze (finish), silver and gold (beat the clock).
import { SPECS } from './sim.js';
import { ACES, christen } from './aces.js';
import { Run } from './endless.js';
import { WAY, NOTCH, DOOR } from './fjord.js';
import { Vector3 } from 'three';
import { HOME, ENEMY_BASE, CARRIER, BRIDGE, terrainHeight, surface, tilt, fresh } from './terrain.js';

const FLEET = { jet: { light: 'peregrine', heavy: 'condor', bomber: 'jetBomber', speed: 230 }, prop: { light: 'swift', heavy: 'marlin', bomber: 'propBomber', speed: 115 } };
export const NAMES = ['Rook', 'Sabre', 'Moose', 'Ghost', 'Dutch', 'Echo', 'Hawk', 'Lancer', 'Pike', 'Raven', 'Tango', 'Flint'];
function land(x, z) { let best = [x, z], least = 1e9; for (let r = 0; r < 4000 && least > 14; r += 150) for (let a = 0; a < 6.28; a += 0.5) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (terrainHeight(px, pz) < 5 || fresh(px, pz) < 50) continue; const t = tilt(px, pz, 90) + r / 100; if (t < least) { least = t; best = [px, pz]; } } return best; }   // the most level ground about, as near as may be: there is a whole site to build on it
const E = ENEMY_BASE, C = CARRIER, PI = Math.PI;
// Where an air battle is fought: the leader's place and heading. Everyone else stands where the level says, counted from him.
const PLACES = { peak: [10000, 1700, -13000, 0.55], west: [-9000, 1500, -12000, -0.7], fjord: [4000, 2200, -24500, 0], home: [0, 1500, -7000, PI], ship: [2200, 1500, -8500, 0.65] };
const drones = (m, n) => { for (let i = 0; i < n; i++) { const d = m.enemy('bomber', -6000 + i * 2500, 1500 + i * 300, -17000 - i * 1500, PI / 2, { mode: 'cruise', tag: 'drone' }); d.ai.waypoint = { x: 90000, y: 1500 + i * 300, z: -17000 - i * 1500 }; d.ai.noGuns = true; } };
const foes = (m, list) => list.forEach(([kind, skill], i) => m.enemy(kind, -1500 + i * 1100, 2600 + (i % 3) * 250, -20000 - (i % 2) * 900, PI, { skill, tag: 'foe' }));
const raid = (m, n, z0, target, alt = 3400, kind = 'bomber') => { for (let i = 0; i < n; i++) { const x = target.x - (n - 1) * 300 + i * 600, z = z0 - (i % 2) * 500 - (m.era === 'jet' ? 9000 : 0), b = m.enemy(kind, x, Math.max(alt, terrainHeight(x, z) + 400, terrainHeight(x, z + 2500) + 400), z, PI, { mode: 'cruise', tag: 'raid' }); b.ai.waypoint = { x: target.x, y: Math.max(300, alt - 800), z: target.z }; } };
const escorts = (m, list, z0, x0 = 0) => list.forEach((skill, i) => m.enemy(i % 2 ? 'heavy' : 'light', x0 - 1500 + i * 1500, 3800, z0, PI, { skill, tag: 'escort' }));
const guard = (m, why) => m.failIf(s => s.battle.aircraft.some(a => a.tag === 'raid' && a.alive && a.ai.wpDist < 2000), why);
const UNDER = [(BRIDGE.ax + BRIDGE.bx) / 2, BRIDGE.z, 32, 50]; // a gate under the bridge deck: 50 m wide, so flying over the top does not count

const school = [
  { id: 'd1', title: 'First Solo', time: 'day', start: 'runway', par: [95, 70], brief: 'Hold SHIFT for full power. At flying speed ease the stick back, press G to raise the gear, and fly through the two gates over the bay.', thumb: 'Tap Take off. Once you are up, push the stick toward the yellow mark: the aircraft flies through both gates.',
    setup(m) { m.course([[0, -7000, 260], [2500, -10500, 400]]); m.then('takeoff', 'Take off').then('gates', 'Fly through the gates'); } },
  { id: 'd2', title: 'Slalom', time: 'day', start: 'air', race: true, brief: 'Eight gates, low across the bay. Roll, pull, roll the other way. The clock is running.',
    setup(m) { m.course([[900, -9500, 200], [-900, -11500, 200], [900, -13500, 220], [-900, -15500, 220], [1200, -17500, 250], [-1200, -19500, 250], [900, -21500, 220], [0, -23500, 200]]); m.then('gates', 'Fly the slalom'); } },
  { id: 'd3', title: 'Landing', time: 'golden', start: 'approach', par: [170, 135], pk: 1.35, brief: 'You are lined up on the runway, 7 km out. Assisted: fly through the squares to the runway and the rest works by itself, or press L. Realistic: G gear, F flaps, Z and B to slow down and brake.', thumb: 'You are lined up on the runway, 7 km out. Keep your thumb off the stick and the aircraft lands itself; push left or right if you want to steer.',
    setup(m) { m.then('land', 'Land at home base', 'home'); } },
  { id: 'd4', title: 'Gunnery', time: 'golden', start: 'air', par: [170, 110], brief: 'Three old bombers are crossing the bay, painted orange and flown by radio. Nobody is aboard: they fly straight and do not shoot back. Put them in the water.',
    setup(m) { drones(m, 3); m.then('destroyAir', 'Shoot down the three target bombers', 'drone'); } },
  { id: 'd5', title: 'Weapons Range', time: 'day', start: 'air', par: [200, 140], brief: 'Five old trucks are parked on the range island. R switches to rockets or bombs; right click or ENTER lets them go.', thumb: 'Five old trucks are parked on the range island. Push the stick toward one and let go; tap Fire when the button lights up.',
    setup(m) { const [x, z] = land(18300, -18470); for (let i = 0; i < 5; i++) m.ground('truck', x - i * 45, z + i * 22 + (i % 2) * 15, 'range'); m.then('destroyGround', 'Destroy the five targets', 'range'); } },
  { id: 'd6', title: 'Carrier Qualification', time: 'golden', start: 'carrier', par: [260, 190], pk: 1.4, brief: 'Full power and the catapult throws you off the bow. Fly the gate ahead, come back around and trap: gear down, on speed, stern to bow.',
    setup(m) { m.course([[C.x, C.z - 6000, 400]]); m.then('takeoff', 'Launch from the carrier').then('gates', 'Fly the gate').then('land', 'Trap aboard the carrier', 'deck'); } },
  { id: 'd7', title: 'Check Ride', time: 'dusk', start: 'runway', par: [420, 320], brief: 'Everything at once: take off, run the gates, shoot down the orange target bomber, and bring it home.',
    setup(m) { m.course([[0, -7500, 260], [3800, -10500, 420], [0, -13500, 600]]); drones(m, 1); m.then('takeoff', 'Take off').then('gates', 'Fly through the gates').then('destroyAir', 'Shoot down the target bomber', 'drone').then('land', 'Land at home base', 'home'); } }
];
const dogfight = [
  { id: 'a1', title: 'Bounce', time: 'day', start: 'air', at: PLACES.peak, par: [65, 40], brief: 'One enemy fighter, flown by a beginner. Get behind him and finish it.',
    setup(m) { foes(m, [['light', 'rookie']]); m.then('destroyAir', 'Shoot him down', 'foe'); } },
  { id: 'a2', title: 'Duel', time: 'golden', start: 'air', at: PLACES.west, par: [55, 35], brief: 'One enemy fighter, one of you. He is a veteran and he has seen you.',
    setup(m) { foes(m, [['light', 'veteran']]); m.then('destroyAir', 'Win the dogfight', 'foe'); } },
  { id: 'a3', title: 'Two Bandits', time: 'day', start: 'air', at: PLACES.fjord, par: [75, 45], brief: 'Two of them, and they work as a pair. Never chase one in a straight line while the other is behind you.',
    setup(m) { foes(m, [['light', 'rookie'], ['light', 'veteran']]); m.then('destroyAir', 'Shoot down both', 'foe'); } },
  { id: 'a4', title: 'Guns Only', time: 'dusk', start: 'air', at: PLACES.home, par: [125, 50], pk: 1.2, brief: 'No missiles, no rockets. One heavy fighter, your cannon, and whoever turns better.',
    setup(m) { m.gunsOnly(); foes(m, [['heavy', 'veteran']]); m.then('destroyAir', 'Shoot him down with guns', 'foe'); } },
  { id: 'a5', title: 'Wing Pair', time: 'day', weather: 'rain', start: 'air', at: PLACES.ship, par: [145, 90], pk: 1.3, brief: 'Three bandits against you and your wingman. Call the fight and keep each other clear.',
    setup(m) { foes(m, [['light', 'veteran'], ['heavy', 'veteran'], ['light', 'rookie']]); m.wingmen(1); m.then('destroyAir', 'Clear the sky', 'foe'); } },
  { id: 'a6', title: 'Furball', time: 'day', start: 'air', par: [170, 115], brief: 'Six of theirs, six of ours, one piece of sky. Keep your speed up and check your tail.',
    setup(m) { foes(m, [['light', 'ace'], ['heavy', 'ace'], ['light', 'veteran'], ['heavy', 'veteran'], ['light', 'rookie'], ['heavy', 'rookie']]); m.wingmen(5); m.then('destroyAir', 'Clear the sky', 'foe'); } },
  { id: 'a7', title: 'The Ace', time: 'dusk', start: 'air', par: [130, 80], pk: 1.25, brief: 'Their best pilot is up at dusk with two wingmen. You have one. He does not make mistakes, so do not wait for one.',
    setup(m) { foes(m, [['light', 'ace'], ['heavy', 'veteran'], ['heavy', 'veteran']]); m.wingmen(1); m.then('destroyAir', 'Shoot down the ace and his wingmen', 'foe'); } }
];
const strike = [
  { id: 's1', title: 'Convoy', time: 'day', start: 'air', par: [210, 150], brief: 'Trucks are moving on the eastern islet with one flak gun for cover. Rockets and cannon will do it.',
    setup(m) { const [x, z] = land(18300, -18470); for (let i = 0; i < 5; i++) m.ground('truck', x - 130 - i * 40, z + 65 + i * 20, 'strike', { path: [[x - 620, z + 275], [x - 130, z + 65]] }); m.ground('aaa', x + 100, z - 50); m.then('destroyGround', 'Destroy the convoy', 'strike'); } },
  { id: 's2', title: 'Fuel Depot', time: 'day', start: 'air', par: [250, 180], brief: 'The convoy was feeding a fuel depot. Burn the tanks, the bunker and whatever is still driving. Come in low and fast.',
    setup(m) { const [x, z] = land(18300, -18470); m.ground('fuel', x, z, 'strike'); m.ground('fuel', x + 40, z + 30, 'strike'); m.ground('bunker', x - 60, z + 20, 'strike');
      for (let i = 0; i < 4; i++) m.ground('truck', x - 130 - i * 40, z + 65 + i * 20, 'strike', { path: [[x - 620, z + 275], [x - 130, z + 65]] }); m.ground('aaa', x + 100, z - 50); m.ground('aaa', x - 90, z + 70); m.then('destroyGround', 'Destroy the depot and convoy', 'strike'); } },
  { id: 's3', title: 'Radar Station', time: 'golden', start: 'air', par: [290, 210], brief: 'Their early-warning radar sits on the coast below the fjord. Take it and its bunker out and they are blind.',
    setup(m) { const [x, z] = land(E.x - 2600, E.z + 3200); m.ground('radar', x, z, 'target'); m.ground('bunker', x + 70, z + 40, 'target'); m.ground('aaa', x - 150, z + 120); m.ground('aaa', x + 160, z - 140); m.then('destroyGround', 'Destroy the radar and its bunker', 'target'); } },
  { id: 's4', title: 'Ship Strike', time: 'dusk', start: 'air', par: [260, 185], brief: 'A warship is steaming north of our carrier, throwing flak at anything that comes close. Bombs along the deck, or rockets from as far out as you can aim.',
    setup(m) { const ship = m.ground('ship', C.x + 3000, C.z - 9000, 'target'); for (const dz of [38, -38]) m.ground('aaa', ship.pos.x, ship.pos.z + dz, null, { parent: ship, hp: 9999 }); m.then('destroyGround', 'Sink the warship', 'target'); } },
  { id: 's5', title: 'Missile Sites', time: 'night', start: 'air', par: [330, 240], brief: 'Two missile batteries and their radar guard the approach to the fjord. Without the radar they are blind. Flares on X when the launch warning sounds. One wingman.', thumb: 'Two missile batteries and their radar guard the approach to the fjord. Without the radar they are blind. Tap Flares when the button turns red. One wingman.',
    setup(m) { m.ground('sam', E.x - 250, E.z + 900, 'target'); m.ground('sam', E.x + 505, E.z - 622, 'target'); m.ground('radar', E.x + 395, E.z + 655, 'target'); m.ground('aaa', E.x + 200, E.z + 1300); m.wingmen(1); m.then('destroyGround', 'Destroy both batteries and the radar', 'target'); } },
  { id: 's6', title: 'Airfield Strike', time: 'golden', start: 'air', par: [360, 260], brief: 'Hit their airfield while the fighters are still taxiing: both hangars and the fuel. Two of them are already airborne. Two wingmen.',
    setup(m) { m.ground('hangar', E.x + 360, E.z + 20, 'target'); m.ground('hangar', E.x + 360, E.z - 280, 'target'); m.ground('fuel', E.x + 350, E.z - 600, 'target'); m.ground('fuel', E.x + 394, E.z - 622, 'target');
      m.ground('aaa', E.x + 200, E.z + 1300); m.ground('aaa', E.x - 150, E.z - 600); m.ground('aaa', E.x + 568, E.z + 400); m.enemy('light', E.x, 2400, E.z + 3000, PI, { skill: 'veteran', tag: 'cap' }); m.enemy('heavy', E.x + 1500, 2800, E.z + 2000, PI, { skill: 'veteran', tag: 'cap' });
      m.wingmen(2); m.then('destroyGround', 'Destroy the hangars and the fuel', 'target'); } },
  { id: 's7', title: 'Fjord Raid', time: 'golden', start: 'air', par: [440, 320], brief: 'Their airfield sits at the head of a fjord behind a warship, missile sites and their best pilots. Knock out the radar, and the missile sites are blind; then the hangars and the ship.',
    setup(m) { m.ground('radar', E.x + 395, E.z + 655, 'target'); m.ground('hangar', E.x + 360, E.z + 20, 'target'); m.ground('hangar', E.x + 360, E.z - 280, 'target');
      m.ground('sam', E.x - 250, E.z + 900); m.ground('sam', E.x + 505, E.z - 622); m.ground('aaa', E.x + 200, E.z + 1300); m.ground('aaa', E.x - 150, E.z - 600); m.ground('aaa', E.x + 568, E.z + 400);
      const ship = m.ground('ship', E.x - 600, E.z + 4600, 'target'); for (const dz of [38, -38]) m.ground('aaa', ship.pos.x, ship.pos.z + dz, null, { parent: ship, hp: 9999 });
      m.enemy('light', E.x, 2400, E.z + 3000, PI, { skill: 'ace', tag: 'cap' }); m.enemy('heavy', E.x + 1500, 2800, E.z + 2000, PI, { skill: 'ace', tag: 'cap' }); m.enemy('light', E.x - 1500, 2000, E.z + 2500, PI, { skill: 'veteran', tag: 'cap' });
      m.wingmen(3); m.then('destroyGround', 'Destroy the radar, both hangars and the warship', 'target'); } }
];
const intercept = [
  { id: 'i1', title: 'Scramble', time: 'day', start: 'runway', par: [175, 145], brief: 'Two bombers are inbound and you are still on the runway. Get up, get north, and stop them before they reach the field.',
    setup(m) { raid(m, 2, -47000, HOME); m.then('destroyAir', 'Shoot down both bombers', 'raid'); guard(m, 'The bombers reached the base'); } },
  { id: 'i2', title: 'Escorted Raid', time: 'dusk', start: 'air', par: [200, 135], pk: 1.25, brief: 'Four bombers with escorts are inbound to our airfield. If one of them gets through, the base is gone. You have two wingmen.',
    setup(m) { raid(m, 4, -41000, HOME); escorts(m, ['veteran', 'rookie'], -40000); m.wingmen(2); m.then('destroyAir', 'Shoot down all four bombers', 'raid'); guard(m, 'The bombers reached the base'); } },
  { id: 'i3', title: 'Fleet Defence', time: 'golden', start: 'carrier', par: [160, 120], brief: 'Three bombers are running in on the carrier and you are sitting on its catapult. Launch and break them up before they get within range.',
    setup(m) { raid(m, 3, -50000, { x: C.x, z: C.z }); escorts(m, ['veteran'], -49000, C.x); m.then('destroyAir', 'Shoot down all three bombers', 'raid'); guard(m, 'The bombers reached the carrier'); } },
  { id: 'i4', title: 'Low Raiders', time: 'day', weather: 'snow', start: 'air', par: [160, 130], brief: 'Four fighter-bombers are coming in on the deck, under the radar. They are fast and they will not turn to fight. Catch them.',
    setup(m) { raid(m, 4, -40000, HOME, 450, 'heavy'); m.then('destroyAir', 'Shoot down all four raiders', 'raid'); guard(m, 'The raiders reached the base'); } },
  { id: 'i5', title: 'Storm Front', time: 'storm', start: 'air', par: [205, 160], pk: 1.1, brief: 'Three bombers are using the weather for cover, with two of their best flying escort. One wingman, bad light, rain on the canopy.',
    setup(m) { raid(m, 3, -42000, HOME); escorts(m, ['ace', 'ace'], -41000); m.wingmen(1); m.then('destroyAir', 'Shoot down all three bombers', 'raid'); guard(m, 'The bombers reached the base'); } },
  { id: 'i6', title: 'Two Waves', time: 'night', start: 'air', par: [185, 150], brief: 'Two bombers for the airfield and two for the carrier, at the same time. Send your wingmen one way and go the other.',
    setup(m) { raid(m, 2, -42000, HOME); raid(m, 2, -46000, { x: C.x, z: C.z }); escorts(m, ['veteran', 'veteran'], -43000, 3500); m.wingmen(2); m.then('destroyAir', 'Shoot down all four bombers', 'raid'); guard(m, 'The bombers got through'); } },
  { id: 'i7', title: 'Last Stand', time: 'dusk', weather: 'snow', start: 'air', par: [275, 210], pk: 1.35, brief: 'Everything they have left: six bombers and four escorts, two of them aces. Three wingmen. Nothing gets past.',
    setup(m) { raid(m, 6, -44000, HOME); escorts(m, ['ace', 'ace', 'veteran', 'veteran'], -43000); m.wingmen(3); m.then('destroyAir', 'Shoot down all six bombers', 'raid'); guard(m, 'The bombers reached the base'); } }
];
const race = [
  { id: 'r1', title: 'Bay Sprint', time: 'day', brief: 'Six gates in a ragged line up the bay. Flat out.', course: [[0, -9500, 200], [1500, -12000, 250], [-500, -14500, 200], [1500, -17000, 300], [0, -19500, 200], [0, -22000, 250]] },
  { id: 'r2', title: 'Island Hop', time: 'golden', brief: 'Out past the carrier, round the eastern islet and home again.', course: [[0, -7500, 260], [3800, -10500, 420], [7000, -13200, 300], [10500, -9000, 520], [6000, -4000, 480], [0, -9500, 330]] },
  { id: 'r3', title: 'Bridge Run', time: 'day', brief: 'One of the gates is under the bridge. Wings level, 30 metres off the water, and do not look at the towers.', course: [[-2500, -10200, 200], [-5400, -9800, 110], UNDER, [-5400, -5800, 160], [-2500, -5200, 250], [0, -8500, 250]] },
  { id: 'r4', title: 'Carrier Loop', time: 'golden', brief: 'Down to the carrier, once around it at deck height, and back. The deck crew will be watching.', course: [[3500, -12000, 150], [7000, -13000, 80], [7900, -15000, 60], [7000, -17000, 80], [5000, -16000, 120], [2500, -13000, 200], [0, -9000, 250]] },
  { id: 'r5', title: 'Fjord Dash', time: 'dusk', brief: 'Up the bay and into their fjord at low level, past the airfield and out over the top.', course: [[1000, -14000, 300], [2500, -20000, 300], [3400, -26000, 250], [3400, -29500, 200], [4000, -32000, 150], [4000, -35500, 300]] },
  { id: 'r6', title: 'Coast Run', time: 'day', weather: 'rain', brief: 'A lap of the home island, hugging the ground. The gates sit 150 metres above whatever is under them.', course: [[-3000, -9000, 200], [-6500, -4500, 200], [-9000, -500, 220], [-6000, 2500, 200], [-2000, 1500, 180], [1500, -1000, 200], [0, -7500, 250]] },
  { id: 'r7', title: 'Grand Tour', time: 'golden', brief: 'The long one: bay, bridge, carrier, islet and home. Thirteen gates. Save some concentration for the last one.',
    course: [[0, -9500, 220], [-2500, -10200, 200], [-5400, -9800, 110], UNDER, [-5400, -5800, 160], [-1500, -6500, 260], [3500, -11500, 200], [7000, -13000, 90], [7900, -15000, 70], [10500, -19000, 300], [6000, -22000, 350], [1500, -17000, 250], [0, -10500, 250]] }
].map(r => ({ ...r, start: 'air', race: true, setup(m) { m.course(r.course); m.then('gates', 'Fly every gate'); } }));

export const EVENTS = [
  { id: 'school', land: 'spring', name: 'Flight School', blurb: 'Seven drills. Everything you need before anyone shoots back.', levels: school },
  { id: 'dogfight', land: 'autumn', name: 'Dogfight', blurb: 'Air-to-air, from one beginner to their best.', levels: dogfight },
  { id: 'strike', land: 'desert', name: 'Strike', blurb: 'Trucks, fuel, radar, ships, and the flak that guards them.', levels: strike },
  { id: 'intercept', land: 'winter', name: 'Intercept', blurb: 'Bombers are coming. They must not arrive.', levels: intercept },
  { id: 'race', land: 'tropic', name: 'Air Race', blurb: 'Gates, a stopwatch and nothing else.', levels: race }
];
// Story: eleven chapters told over the levels above. A chapter takes a level's set-up and gives it a place in the tale: an opening read over a slow turn round your
// aircraft, radio lines as it unfolds (after a number of seconds, or 'o0' when the first objective is done: several with the same follow one another; 'Sabre to Pike' is a word between others, all else is to the player; 'hurt' leaves the speaker's aircraft smoking), and a closing line. {you} is the player's callsign (not in the radio lines: those are recorded, word for word, see tools/voices.py).
// Every name in it is invented.
const lv = id => EVENTS.flatMap(e => e.levels).find(l => l.id === id);
const ch = (id, from, title, place, when, intro, radio, outro, [land, time = lv(from).time] = when.split(' ')) => ({ ...lv(from), id, title, par: null, time, story: { place, land, intro, radio, outro } });   // no par: a chapter is told, not raced
// Chapter 9 has a set-up of its own: eight of the ten go for the airfield, you and Rook go up the fjord behind it (fjord.js) for the tunnel where their bombs are kept. Missile sites stand back from the rim: they see what flies above it.
const SITES = [[-1300, -43320], [-3420, -40920], [6290, -38370], [4420, -41560], [990, -40870], [2440, -35950]], HALF = 11;   // HALF: the point of the way from which a pilot who is lost further on starts again
const TEN = { start: 'air', at: [-11800, 90, -43200, PI / 2], from: HALF, throttle: 0.4, brief: 'Follow the fjord and stay below the ridges: whatever flies above them is seen and shot at. The bombs are for the doors at the foot of the last wall.',
  setup(m, o) { const [x, z] = DOOR; m.wingmen(1); m.valley(o.from || 0);
    for (const [sx, sz] of SITES) m.ground('sam', sx, sz, null, { ridge: 2.5, set: true }); m.ground('aaa', x + 170, z - 420, null, { ridge: 1.5, range: 2000, spread: 0.032 });
    const door = m.ground('tunnel', x, z, 'door', { heading: 0, set: true }); if (m.bombs < 2) door.hp = door.maxHp = 170;                                                                            // one bomb is all some aircraft carry
    const field = [['fuel', E.x + 350, E.z - 600], ['hangar', E.x + 360, E.z - 280], ['fuel', E.x + 394, E.z - 622], ['hangar', E.x + 360, E.z + 20]].map(([k, gx, gz]) => m.ground(k, gx, gz, null, { quiet: true }));
    m.then('way', 'Follow the fjord. Stay below the ridges', { list: WAY, leg: o.from || 0, label: 'WAY' }).then('destroyGround', 'Break the tunnel doors with your bombs', 'door').then('way', 'Pull up! Out over the wall', { list: NOTCH, leg: 0, label: 'OUT', up: 130, over: p => p.z > NOTCH[2][1] });
    m.cue(s => door.alive && door.hp < door.maxHp, 'crack');
    m.cue(s => door.alive && !s.player.stores.bomb && !s.battle.missiles.some(k => k.kind === 'bomb'), 'dry', 4, s => { const w = s.battle.aircraft[1]; if (door.alive) s.battle.hurtGround(door, 999, w); });   // he has seen it, and he has two of his own
    [[1.1, -9, 6, 14], [2.3, 13, 9, 4], [3.8, -2, 12, 24]].forEach(([wait, a, b, c]) => m.cue(() => !door.alive, null, wait, s => s.battle.events.push({ type: 'explosion', pos: new Vector3(x + a, door.pos.y + b, z + c), size: 42, ground: true })));   // what is stored in there goes up a piece at a time
    m.cue(s => !door.alive, 'gone', 5, s => field.forEach((g, i) => m.cue(() => true, null, i * 1.7, () => s.battle.hurtGround(g, 999, null)))); } };
// Chapter 10 is the story's fork. The Magpie cannot be brought down while he fights (`yield` in CHECK): hurt enough, he gives up and runs with whoever is left of his (`quit`: no friend goes after them), and then only the player can finish him.
// Shooting him or turning away is the choice (`fate`, s.mercy): main.js keeps it in save.tale.mercy, and the last scenes at home are told by it. `spare` is the result card's text when he was let go. Cues: `yield`, then `spare` or `down`.
const MAG = { spare: 'He goes north, low, trailing smoke, and he does not look back. You go round once more, to be sure, and then you go home.',
  setup(m) { foes(m, [['light', 'ace'], ['heavy', 'veteran'], ['heavy', 'veteran']]); m.wingmen(1); m.then('yield', 'Beat the Magpie').then('fate', 'He is beaten. Finish him, or turn away and let him go'); } };
// What the radio says about how you fly, in story chapters only: [what happened, who, words]. Each is said once a flight, at once or not at all, never over the chapter's own lines (`bark()` in main.js).
// `BARK_IN`: which chapter may say what; a chapter that is not here has none. Whoever flies with you says nothing while far off or badly hit. The words are the key of a recording (tools/lines.json, the `radio` book).
export const BARKS = [['kill', 'Rook', 'That one’s yours. I saw it go in.'],   /* two more for a kill wait in tools/lines.json (r_k2, r_k3) until they are recorded */ ['saved', 'Rook', 'He was on me. I owe you a pint for that.'], ['his', 'Rook', 'Got him. Don’t look so surprised.'],
  ['hit', 'Rook', 'You’re hit! Break off, I’ve got him!'], ['hurt', 'Lighthouse', 'You’re badly hit. Don’t be brave about it.'], ['warn', 'Rook', 'Missile! On you! Break, break!'], ['empty', 'Rook', 'Guns dry? Then stay on my wing.'], ['ground', 'Rook', 'Good hit. That one won’t trouble us.']];
const AIR = 'kill saved his hit hurt warn empty';
export const BARK_IN = { n2: 'kill', n3: AIR, n4: AIR, n5: AIR, n6: 'ground his hit hurt warn', n7: 'ground hit hurt warn', n8: AIR, n10: 'hit hurt warn empty' };
export const STORY = [
  ch('n1', 'd1', 'First Light', 'Kestrel Field, Calder Islands. 06:40', 'spring golden', ['You came in on the night ferry with a kit bag and a logbook. Seven Squadron has four aircraft that fly, and one of them is yours.', 'Wing Commander Hale wants to see you take it off the ground before breakfast.'],
    [[1.5, 'Tower', 'Kestrel Tower. The runway is yours. Full power.'], ['o0', 'Tower', 'Wheels up. Two gates over the bay, then tea.'], ['o1', 'Rook to Pike', 'Well, he can steer. That’s a shilling you owe me, Pike.']], 'Hale signs your logbook without looking up. "You will do. Briefing at noon." On the way out you came low over the house on Skerry Point. The lamp was dark, and somebody was standing by the wall.'),
  ch('n2', 'd4', 'Target Tugs', 'Over Calder Bay. 17:20', 'spring', ['Gunnery. Three radio-controlled tugs are crossing the bay, and Rook, who has been here longest, is flying your wing to watch.', 'Out past the north cape there are ships that were not there yesterday. Nobody says so.'],
    [[2, 'Rook', 'Shoot at where they will be, not where they are.'], [20, 'Sabre', 'You’re in too close. Break off. Break off!'], [32, 'Rook', 'Closer. Fill the windscreen, then fire.'], ['o0', 'Rook', 'Three for three. I’d clap, but I’m holding a stick.']], 'Rook buys the first round. Sabre, who has the best score on the board, does not. "You turn in too close," she says. "One day you will get somebody killed." The ships off the north cape have gone by morning.'),
  ch('n3', 'i1', 'Scramble', 'Kestrel Field. 11:02', 'temperate', ['The siren goes at two minutes past eleven. Radar has a formation coming down from the north: no flight plan, no answer on any channel.', 'You are strapped in before the second ring.'],
    [[1.5, 'Lighthouse', 'All Kestrels, scramble! Bombers inbound for the field.'], [16, 'Lighthouse', 'Vector north. Keep them off the runway.'], [32, 'Rook', 'I’m on your wing. Right where I said I’d be.'], ['o0', 'Rook', 'They’re down. They’re both down. That wasn’t a drill, was it?']], 'The Ostrand ambassador calls it an exercise that lost its way. Nobody at Kestrel Field believes him.'),
  ch('n4', 'a3', 'Two Bandits', 'North of the islands. 14:10', 'temperate', ['Their fighters come next, a pair at a time, feeling for the edge of the defence.', 'Hale sends one aircraft to meet them. He does not say why it is the new pilot.'],
    [[2, 'Lighthouse', 'Two contacts, high, coming south. Cleared to engage.'], [13, 'Lighthouse', 'They’ve seen you. They’re turning in.'], [26, 'Rook', 'I’m a minute behind you. Just stay alive until I get there.'], ['o0', 'Lighthouse', 'I heard all of that. Come home, Kestrel. Please.']], 'Two columns of smoke on the water. Seven went up tonight and seven came down. In the mess that night somebody has chalked a second tick beside your name.'),
  ch('n5', 'i3', 'Fleet Defence', 'Carrier Resolute, east of the islands. 18:05', 'autumn', ['The convoy that feeds the islands sails behind one carrier, and the bombers know it.', 'You are on the catapult with the shuttle taking the strain, and the deck officer is looking at you.'],
    [[1.5, 'Resolute', 'Deck is clear. The catapult will do the rest.'], [18, 'Resolute', 'Raid to the north, low. Keep them off the ship.'], [32, 'Pike to all', 'There’s so many of them. Is it always this many?'], [37, 'Rook to Pike', 'Breathe, Pike. One at a time. That’s all anybody ever does.'], ['o0', 'Resolute', 'That’s the last of them. There are four hundred men down here cheering, if you can hear it.']], 'Resolute signals by lamp as you pass down her side: THANK YOU. The convoy docks at dawn, with four hundred men aboard, and you count them down the gangway.'),
  ch('n6', 's1', 'The Coast Road', 'Sarn Islands, far to the south. 09:30', 'desert', ['Ostrand troops came ashore on the Sarn Islands in the night. Seven Squadron is sent south, to a strip of sand with a windsock.', 'Their supplies are moving up the coast road in daylight. They do not expect you.'],
    [[2, 'Lighthouse', 'Trucks on the coast road. Rockets or bombs, you choose.'], [9, 'Sabre', 'Kestrel. You asked where it goes wrong. It’s the last two hundred yards. Watch me, and then don’t.', 0, t => t.p1 === 1], [16, 'Pike to all', 'They’re shooting at me! They’re actually shooting at me!'], [20, 'Sabre to Pike', 'Then stop flying in a straight line.'], ['o0', 'Rook', 'Road’s shut. Nobody cheer. There were drivers in those.']], 'The road is closed. On the map in the operations tent somebody moves a pin one inch back.'),
  ch('n7', 's3', 'Blind Eye', 'Sarn Islands. 19:15', 'desert dusk', ['Word came at noon: Ostrand has bombed the harbour under Skerry Point. You asked Hale for an aircraft home. "You will go home when that radar is off the air," he said, "and not one hour before."', 'It sees every take-off you make. Go in low, with the sun behind you.'],
    [[2, 'Rook', 'Stay below the ridge. It cannot shoot what it cannot see.'], [20, 'Rook', 'They’ve got me bracketed. Good. That’s them not looking at you.'], [42, 'Rook', 'I’m hit. No. No, leave me, finish it! Finish it!', 'hurt'], ['o0', 'Lighthouse', 'Their screens have gone dark. Come home.'], ['o0', 'Rook to Lighthouse', 'I can’t, love. There’s nothing left in her. I’m putting down on the road.', 'hurt'], ['o0', 'Pike to all', 'Rook? Rook! Somebody answer him! Rook!']], 'Rook covers you in and takes the flak meant for you. He puts down on the coast road with two hundred holes in his wings. You land beside him on one good wheel and will not get out until they have carried him off. Pike goes into the sea north of the strait. Nobody sees a parachute. Sabre does not say that she told you so. It would have been easier if she had.'),
  ch('n8', 'i5', 'Storm Front', 'The northern approaches. 15:40', 'winter', ['You go to Hale to ask for your name back. "I never took it down," he says. North, into the weather. They are coming under the storm because they think nobody will fly in it.', 'Lighthouse cannot see them, and neither can you. Yet.'],
    [[2, 'Lighthouse', 'Nothing on the scope. They are in there somewhere.'], [16, 'Rook', 'Your hand’s on the throttle, then. Good. Leave it there.'], [42, 'Rook', 'Lightning is not flak. I keep telling myself.'], [64, 'Lighthouse', 'I’ve lost you off the scope. Say something. Say anything.'], ['o0', 'Rook', 'Look down. Low, to the north. Somebody’s lit a lamp.']], 'You land with ice on the leading edges. On the way in there was a light, low down in the north, turning: a flash, six seconds, and again. Tully has mended the lamp. Hale is waiting on the apron in the sleet, and he is nearly smiling.'),
  Object.assign(ch('n9', 's6', 'Ten Names', 'The fjord behind the Ostrand airfield. 17:50', 'winter dusk', ['Every raid has come from one airfield, and every bomb they drop is kept in the mountain behind it, in a tunnel, behind steel doors. Hale chalks ten names on the board: the ten best of the course, and nobody else. Sabre is the first.', '"Eight of you go for the field and make all the noise you can," he says. "Two go up the fjord, too low for their radar, and put their bombs through those doors." He looks at Rook. Then he writes the last name, and it is yours.'],
    [[1.5, 'Sabre to all', 'On my count, and nobody gets clever. Three. Two. One. Go!'], [9, 'Lighthouse', 'Stay under the ridges, both of you. The moment you’re above them, they can see you.'], ['w4', 'Rook', 'I’m right behind you. I can’t see a thing but you, so don’t hit anything.'], ['seen', 'Lighthouse', 'They’ve seen you! Get down! Get down!'], ['w13', 'Rook', 'There’s the saddle! Over the top, hard right, and it’s straight ahead!'], ['w16', 'Rook', 'There they are. The doors. Steady. Steady.'],
      ['crack', 'Rook', 'You’ve cracked it! Put the other one through the hole!'], ['dry', 'Rook', 'You’re dry! My turn. Keep going, keep climbing!'], ['gone', 'Rook', 'It’s gone! It’s gone! Now pull! Pull up!'], ['his', 'Rook to Sabre', 'He’s not behind you now. You’re welcome.'], ['mine', 'Sabre', 'I owe you one, Kestrel. Don’t make me say it twice.'],
      ['o3', 'Sabre to all', 'It’s burning. All of it. Count off. I want to hear ten.'], ['o3', 'Rook to Sabre', 'Two.'], ['o3', 'Kestrels to Sabre', 'Three. Four. Five. Six. Seven. Eight.'], ['o3', 'Pike to Sabre', 'Nine! Nine’s here! I’m here!'], ['o3', '{you} to Sabre', 'Ten…']], 'Ten names went out and ten came back, the last of them by the light on Skerry Point. The mountain burned for two days. Their bombers do not come the next day, or the day after.'), TEN),
  Object.assign(ch('n10', 'a7', 'The Magpie', 'Over Calder Bay. 20:10', 'spring', ['One of theirs has eleven kills and flies alone at dusk. Their radio calls him the Magpie.', 'This evening he asked the tower, on your own frequency, for you by name.'],
    [[2, 'Magpie', 'I have read about you. Let us find out how much is true.'], [22, 'Magpie', 'You turn like a man with somebody to go home to.'], [46, 'Rook', 'He turns better than you. Do not fight his fight.'], [66, 'Magpie', 'Yes. That was good. Again.'], ['yield', 'Magpie', 'Enough. I have nothing left. Do what you came to do.'], ['yield', 'Rook', 'He’s finished. He can’t fight. Your call, and I’ll back it either way.'], ['spare', 'Magpie', 'So there is somebody to go home to. Then go. I will do the same.'],
      ['down', 'Lighthouse', 'That was his frequency. There’s nobody on it now.']], 'He does not get out. You go round once more, in case, and then you go home.'), MAG),
  ch('n11', 'd3', 'Homecoming', 'Kestrel Field. 17:10', 'spring', ['The cease-fire came over the radio at ten past five.', 'There is one thing left to do, and it is the thing you learned first.'],
    [[2, 'Tower', 'Kestrel Tower. Welcome home. The lights are on.'], [15, 'Sabre', 'After you, Kestrel. We’ll hold. You’ve earned the first cup of tea.'], [25, 'Magpie', 'Kestrel. This is the other side. The guns are down. Go home.', 0, t => t.mercy === 1], [35, 'Rook', 'Gear down. Today of all days, gear down.'], ['o0', 'Lighthouse', 'That’s seven. That’s all of you. Goodnight, Kestrels.']], 'Hale meets you on the apron with your logbook. This time he looks up. "Seven went up," he says. "Go and tell her."')
];

export const SANDBOX = {
  free: { id: 'free', title: 'Free Flight', time: 'golden', start: 'runway', land: 'temperate', brief: 'No enemies. Fly where you like.', setup() {} },
  instant: { id: 'instant', title: 'Instant Dogfight', time: 'golden', start: 'air', land: 'temperate', at: PLACES.ship, brief: 'Pick the odds and fight.',
    setup(m, o) { for (let i = 0; i < o.enemies; i++) m.enemy(i % 3 === 2 ? 'heavy' : 'light', -1500 + i * 900, 2600 + (i % 3) * 250, -20000 - (i % 2) * 800, PI, { skill: o.skill, tag: 'foe' }); m.wingmen(o.wingmen); m.then('destroyAir', 'Shoot them all down', 'foe'); } },
  duel: { id: 'duel', title: 'Gun Duel', time: 'day', start: 'air', land: 'winter', at: PLACES.peak, guns: true, brief: 'One ace and no missiles for either of you. Get on his tail and stay there.',
    setup(m) { m.enemy('light', 0, 2600, -19000, PI, { skill: 'ace', tag: 'foe' }); m.then('destroyAir', 'Shoot him down with the cannon', 'foe'); } },
  furball: { id: 'furball', title: 'Furball', time: 'golden', start: 'air', land: 'autumn', at: PLACES.west, brief: 'Four against four. Stay with your wingmen and keep your head turning.',
    setup(m) { for (let i = 0; i < 4; i++) m.enemy(i === 3 ? 'heavy' : 'light', -1500 + i * 900, 2600 + (i % 3) * 250, -20000 - (i % 2) * 800, PI, { skill: 'veteran', tag: 'foe' }); m.wingmen(3); m.then('destroyAir', 'Win the fight', 'foe'); } },
  survival: { id: 'survival', title: 'Survival', time: 'night', start: 'air', land: 'desert', at: PLACES.fjord, brief: 'Five waves, each bigger and better flown than the last. Nobody is coming to help.',
    setup(m) { [[1, 'rookie'], [2, 'rookie'], [2, 'veteran'], [3, 'veteran'], [3, 'ace']].forEach(([n, skill], w) => { for (let i = 0; i < n; i++) m.enemy(i === 2 ? 'heavy' : 'light', -900 + i * 900, 2400 + i * 200, -20000 - w * 22000 - i * 400, PI, { skill, tag: 'w' + w }); m.then('destroyAir', `Wave ${w + 1} of 5`, 'w' + w); }); } },   // later waves start further out, so they arrive in turn
  endless: { id: 'endless', title: 'Endless', time: 'golden', start: 'air', land: 'temperate', at: PLACES.ship, endless: true, brief: 'Wave after wave, each with a rule of its own. Take one improvement after each. How far do you get?', setup() {} },
  circuit: { id: 'circuit', title: 'Bay Circuit', time: 'day', start: 'air', land: 'tropic', race: true, brief: 'Eight gates round the bay. Fly it clean, then fly it faster.',
    setup(m) { m.course([[0, -7000, 260], [2500, -10500, 320], [6500, -13500, 220], [10500, -11500, 300], [11500, -7000, 240], [8000, -3500, 280], [4000, -2500, 220], [1000, -4500, 200]]); m.then('gates', 'Fly through the gates'); } },
  halcyon: { id: 'halcyon', title: 'Halcyon', time: 'day', start: 'air', land: 'spring', race: true, brief: 'An island in the open sea, and on it a hill of temples older than anyone’s maps. Low over the quay, up the stairs, over the great temple, and once more along the shore.',
    setup(m) { m.course([[2600, -8600, 560], [4700, -8150, 75, 150], [6050, -8150, 85, 170], [7600, -9000, 160], [6700, -10700, 150], [4700, -10500, 110, 200], [5180, -7700, 60, 140], [5600, -7000, 120], [3600, -7300, 220]]); m.then('gates', 'Fly through the gates'); } },
  trap: { id: 'trap', title: 'Carrier Landing', time: 'dusk', start: 'air', land: 'temperate', weather: 'rain', brief: 'Find the carrier. Gear and flaps down, on speed, stern to bow. Catch a wire.',
    setup(m) { m.then('land', 'Trap aboard the carrier', 'deck'); } },
  range: { id: 'range', title: 'Bombing Range', time: 'golden', start: 'air', land: 'desert', brief: 'Eight trucks on the range island and all the rockets and bombs you carry. Nothing shoots back.',
    setup(m) { const [x, z] = land(18300, -18470); for (let i = 0; i < 8; i++) m.ground('truck', x + (i % 4) * 45, z + (i >> 2) * 60, 'range'); m.then('destroyGround', 'Destroy the eight targets', 'range'); } },
  arena: { id: 'arena', title: 'Online Dogfight', time: 'day', start: 'air', land: 'tropic', brief: 'Everyone in the room, one piece of sky.', setup() {} }
};
// Where player number n enters an online fight: on a ring around the middle of the bay, facing in.
export const spawnPoint = n => { const a = n * 2.4, cx = 2000, cz = -14000, r = 4500; return { x: cx + Math.sin(a) * r, y: 2400 + (n % 3) * 250, z: cz - Math.cos(a) * r, heading: a + PI }; };

// Times to beat, in seconds: [silver, gold]. Races are timed from the length of the course; propeller aircraft get longer.
export function pars(def, era, gates = []) {
  if (def.race) { let L = 0, p = { x: HOME.x, y: 1500, z: HOME.z - 5000 }; for (const g of gates) { L += Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z); p = g; } const v = era === 'jet' ? [170, 215] : [95, 116]; return [Math.round(L / v[0] + 8), Math.round(L / v[1] + 5)]; }
  if (!def.par) return null; const k = era === 'jet' ? 1 : def.pk || 1.6; return def.par.map(t => Math.round(t * k));
}
export const medalFor = (par, time) => !par ? 1 : time <= par[1] ? 3 : time <= par[0] ? 2 : 1;

// Levels that change on the way. `at` says when; after `wait` quiet seconds `says` is heard and `go` puts new things in the sky. Whoever it brings is in `cast`: built and drawn from the start, out of the way, so that nobody's
// arrival costs a frame. A level is not over while a turn is still to come. `par` is what it adds to silver and gold. Story chapters are the same set-ups under other ids and have none of this.
const left = (s, tag) => s.battle.aircraft.reduce((n, a) => n + (a.tag === tag && a.alive), 0) + s.battle.ground.reduce((n, g) => n + (g.tag === tag && g.alive), 0);
const LH = 'Lighthouse', V = { skill: 'veteran' }, any = names => names[Math.floor(Math.random() * names.length)];
const NAMED = { a4: ['foe', 'Red Kite'], a7: ['foe', 'Magpie'], n10: ['foe', 'Magpie'], survival: ['w4'], duel: ['foe'] };   // a named pilot from the start: the first with that tag. No name: somebody else every time
const TURNS = {
  a2: { at: s => !left(s, 'foe'), wait: 6, says: [LH, 'There was a second one, sitting up in the sun. Coming down now.'], cast: [['light', { ace: 'Heron' }]], par: [35, 25],
    go(m, [a]) { m.near(a, 7000, 0.5, 1500); m.then('destroyAir', 'Shoot down Heron', 'turn'); } },
  a3: { at: s => !left(s, 'foe'), wait: 4, says: [LH, 'Pike is limping home with a fighter on his tail. He’s close to you. Go!'], cast: [['light', { friend: 'Pike' }], ['light', V]], par: [30, 25],
    go(m, [pike, foe]) { m.near(pike, 5500, 0.4, 100, 1.3); m.behind(foe, pike, 1300); pike.hp *= 0.6; pike.spared = true; Object.assign(pike.ai, { mode: 'cruise', waypoint: { x: HOME.x, y: 1200, z: HOME.z } }); Object.assign(m.then('destroyAir', 'Get the fighter off Pike’s tail', 'turn'), { keep: pike, grace: 40 }); } },
  a5: { at: s => left(s, 'foe') < 2, wait: 4, says: ['Resolute', 'Two more, right down in the weeds. That’s Petrel. Help is off the deck!'], cast: [['light', { ace: 'Petrel' }], ['heavy', V], ['light', { friend: 'Moose' }]], par: [55, 45],
    go(m, [a, b, w]) { m.near(a, 8500, 0.3, -9999); m.near(b, 8900, 0.36, -9999); m.near(w, 1500, 2.6, 300); m.then('destroyAir', 'Shoot down Petrel and his wingman', 'turn'); } },
  a6: { at: s => left(s, 'foe') < 3, wait: 3, says: [LH, 'Two more, a long way out and already shooting. It’s Jackdaw!'], cast: [['light', { ace: 'Jackdaw' }], ['heavy', V]], par: [45, 40],
    go(m, [a, b]) { m.near(a, 9500, 0.2, 600); m.near(b, 9800, 0.27, 500); m.then('destroyAir', 'Shoot down Jackdaw and his wingman', 'turn'); } },
  s2: { at: s => !left(s, 'strike'), wait: 4, says: [LH, 'They can see that smoke for miles. Two fighters coming for you. Get out of there!'], cast: [['light', V], ['light', V]], par: [75, 60],
    go(m, [a, b]) { m.near(a, 6500, 2.7, 900); m.near(b, 7000, 2.85, 900); m.then('leave', 'Get 15 km clear, or fight your way out', { x: 18300, z: -18470, far: 15000, tag: 'turn' }); } },
  s4: { at: s => !left(s, 'target'), wait: 5, says: ['Resolute', 'That ship got a message off. Two bombers, heading straight for us!'], cast: [['bomber', { tag: 'raid' }], ['bomber', { tag: 'raid' }]], par: [150, 110],
    go(m, [a, b], s) { const k = s.era === 'jet' ? 1 : 0.62; m.raider(a, C.x + 900, C.z - 27000 * k, C, 1500); m.raider(b, C.x + 1700, C.z - 27600 * k, C, 1500); m.then('destroyAir', 'Stop the bombers before they reach the carrier', 'raid'); guard(m, 'The bombers reached the carrier'); } },
  s5: { at: s => !left(s, 'target'), wait: 7, says: [LH, 'Something’s up there with you, and it isn’t on my screen. Nightjar.'], cast: [['light', { ace: 'Nightjar' }]], par: [100, 75],
    go(m, [a]) { m.near(a, 4500, 2.9, 500); m.then('destroyAir', 'Shoot down Nightjar', 'turn'); } },
  s6: { at: s => left(s, 'target') < 3, wait: 2, says: [LH, 'A big one just got off the ground. That’s their general, running for it. Stop him!'], cast: [['bomber', { tag: 'vip' }]], par: [70, 50],
    go(m, [a]) { m.raider(a, E.x - 1500, E.z - 3500, { x: E.x - 40000, z: E.z - 12000 }, 1300); m.then('destroyAir', 'Stop the general’s aircraft', 'vip', true).lost = () => Math.hypot(a.pos.x - E.x, a.pos.z - E.z) > 34000; } },
  s7: { at: s => !left(s, 'target'), wait: 6, says: [LH, 'All of it’s burning. And you’ve made somebody very angry. Red Kite, coming straight at you!'], cast: [['heavy', { ace: 'Red Kite' }], ['light', V]], par: [110, 80],
    go(m, [a, b]) { m.near(a, 8000, 0, 300); m.near(b, 8600, 0.12, 500); m.then('destroyAir', 'Shoot down Red Kite and his wingman', 'turn'); } },
  i1: { at: s => !left(s, 'raid'), wait: 5, says: [LH, 'Those two were bait! Three fast ones, right down on the water, heading for the field!'], cast: [['heavy', { tag: 'raid' }], ['heavy', { tag: 'raid' }], ['heavy', { tag: 'raid' }]], par: [80, 70],
    go(m, list, s) { const p = s.player.pos, d = Math.max(s.era === 'jet' ? 39500 : 30000, Math.hypot(p.x - HOME.x, p.z - HOME.z) + 9000), a = Math.atan2(p.x - HOME.x, HOME.z - p.z) + 0.3; list.forEach((r, i) => m.raider(r, HOME.x + Math.sin(a) * (d + i * 500) + i * 350, HOME.z - Math.cos(a) * (d + i * 500), HOME, 260)); s.battle.aircraft.filter(w => w.team === 0 && w !== s.player).forEach((w, i) => w.ai.prey = list[2 - i]);   // your wingman takes the last of them
      m.then('destroyAir', 'Stop the three raiders', 'raid'); } },
  i2: { at: s => left(s, 'raid') < 3, wait: 2, says: [LH, 'There’s one hiding underneath the bombers. It’s Petrel!'], cast: [['light', { ace: 'Petrel' }]], par: [40, 35],
    go(m, [a]) { m.near(a, 7000, 0.3, -9999); m.then('destroyAir', 'Shoot down Petrel', 'turn'); } },
  i5: { at: s => left(s, 'raid') < 2, wait: 3, says: [LH, 'There’s somebody in that cloud who isn’t one of ours. Nightjar.'], cast: [['light', { ace: 'Nightjar' }]], par: [55, 50],
    go(m, [a]) { m.near(a, 5000, 2.6, 700); m.then('destroyAir', 'Shoot down Nightjar', 'turn'); } },
  i7: { at: s => left(s, 'raid') < 4, wait: 2, says: [LH, 'It’s Heron and the Magpie, both of them. But look behind you: every Kestrel we have is off the ground!'], cast: [['light', { ace: 'Magpie' }], ['light', { ace: 'Heron' }], ['light', { friend: 'Moose' }], ['heavy', { friend: 'Dutch' }]], par: [55, 50],
    go(m, [a, b, c, d]) { m.near(a, 8500, 0.2, 400); m.near(b, 9000, -0.2, 1800); m.near(c, 1400, 2.8, 200); m.near(d, 1500, -2.8, 200); m.then('destroyAir', 'Shoot down Magpie and Heron', 'turn'); } },
  n9: { at: s => s.objectives[2].done || s.objectives[2].arg.leg > 1, wait: 0.2, says: ['Sabre to all', 'There’s one behind me. I can’t shake him. Somebody!'], cast: [['light', { friend: 'Sabre' }], ['light', V], ['heavy', V]],
    go(m, [sabre, foe, other], s) { const w = s.battle.aircraft[1]; w.ai.trail = null; m.near(sabre, 4300, 0.35, 250, 1.2); m.behind(foe, sabre, 650); m.near(other, 6500, -0.5, 700); sabre.spared = true; sabre.hp *= 0.7; if (s.player.spec.stores.aam) s.player.weapon = 'aam'; s.player.target = foe;
      m.then('destroyAir', 'Get the fighter off Sabre’s tail', 'turn').keep = sabre; m.cue(() => !foe.alive && foe.downedBy === s.player, 'mine'); m.cue(() => !foe.alive && foe.downedBy !== s.player, 'his'); } },
  furball: { at: s => left(s, 'foe') < 2, wait: 4, says: [LH, 'One more coming, and this one has a name.'], cast: [['light', { ace: true }]],
    go(m, [a]) { m.near(a, 8000, 0.3, 600); m.then('destroyAir', `Shoot down ${a.name}`, 'turn'); } }
};

// The better he is, the more he brings. With full racks and forty flares for everyone, missiles decided nothing for the player and everything against him.
export const arm = (ac, skill) => { const k = ac.spec.bomber ? 0 : { rookie: 1, veteran: 2 }[skill || 'veteran'] || 4; if (ac.stores.aam) ac.stores.aam = Math.min(ac.stores.aam, k); ac.flares = Math.min(ac.flares, 4 + k * 4); };
const SOLO = ['instant', 'duel', 'survival', 'endless', 'arena', 'a4'];   // the odds are the player's choice, or being alone is the point
export function startMission(def, battle, playerKey, options = {}) {
  battle.reset();
  const era = SPECS[playerKey].era, F = FLEET[era]; battle.era = era;
  const s = { def, battle, era, objectives: [], current: 0, gates: [], gate: 0, fails: [], status: 'running', why: '', time: 0, held: 0, doneAt: 0, endTimer: 0, landing: null, pit: 0, offered: false, par: null, turn: null, api: null, cues: [], from: 0 };
  const player = s.player = battle.addAircraft(playerKey, 0, { player: true, name: options.name || 'You' }), start = options.start || def.start, sp = SPECS[playerKey], at = start === 'air' && !options.spawn && def.at, turn = at ? at[3] : start === 'approach' ? Math.PI : 0;
  if (start === 'runway') player.park(HOME.x, HOME.elev, HOME.z + 640, 0);   // abeam the shelters and the tower, with 1,900 m of runway ahead
  else if (start === 'carrier') { player.park(C.x + C.cat[0], C.deck, C.z + C.cat[1], C.cat[2]); player.cat = true; }
  else if (start === 'approach') { player.place(HOME.x, HOME.elev + 420, HOME.z - HOME.halfLen - 7000, Math.PI, sp.vStall * 1.7); player.input.throttle = 0.5; }   // in from the sea: over the hills to the south the last 7 km dropped 1,500 m
  else if (options.spawn) { const p = options.spawn; player.place(p.x, p.y, p.z, p.heading, F.speed); player.input.throttle = 0.85; }
  else { const [x, y, z, h] = at || [HOME.x, 1500, HOME.z - 5000, 0]; player.place(x, y, z, h, F.speed); player.input.throttle = era === 'jet' && def.throttle || 0.85; }
  let names = 0, wing = false;
  const api = { era,
    enemy(kind, x, y, z, heading, o = {}) { if (at) { const r = x - HOME.x, f = HOME.z - 5000 - z; x = at[0] + r * Math.cos(turn) + f * Math.sin(turn); z = at[2] + r * Math.sin(turn) - f * Math.cos(turn); y = Math.max(y, terrainHeight(x, z) + 700); heading += turn; }
      const ac = battle.addAircraft(F[kind], 1, { skill: o.skill || 'veteran', mode: o.mode || 'fighter', name: o.tag === 'drone' ? 'Target' : kind === 'bomber' ? 'Bomber' : 'Bandit' }); ac.tag = o.tag; ac.place(x, y, z, heading, SPECS[F[kind]].bomber ? F.speed * 0.8 : F.speed); ac.ai.patrol = { x, y, z };
      if (ac.spec.bomber || o.mode === 'cruise') ac.ai.pace = era === 'jet' ? 215 : 95;   // at full cruise they outran the fighters sent after them
      arm(ac, o.skill); return ac; },
    wingmen(n) { wing = true; const up = start === 'runway' || start === 'carrier' ? 500 : 0;   // the leader is still on the ground: the wingman waits overhead
      for (let i = 1; i <= n; i++) { const ac = battle.addAircraft(i % 3 === 0 ? F.heavy : playerKey, 0, { skill: 'veteran', name: NAMES[names++ % NAMES.length] }); const side = i % 2 ? 1 : -1, row = Math.ceil(i / 2); const r = side * 40 * row, b = 50 * row + up * 3; ac.place(player.pos.x + r * Math.cos(turn) - b * Math.sin(turn), player.pos.y - 5 * row + up, player.pos.z + r * Math.sin(turn) + b * Math.cos(turn), turn, F.speed); ac.ai.leader = player; ac.ai.slot = i; } },
    ground(kind, x, z, tag, o = {}) { if (kind === 'sam' && era === 'prop') kind = 'aaa'; const g = battle.addGround(kind, 1, x, z, o); g.tag = tag; return g; },
    course(list) { s.gates = list.map(([x, z, agl, r]) => ({ x, y: Math.max(0, terrainHeight(x, z)) + agl, z, r: r || 260 })); }, // heights are above whatever is underneath
    gunsOnly() { s.guns = true; player.stores.aam = player.stores.rocket = player.stores.bomb = 0; },
    then(type, text, arg, optional) { const o = { type, text, arg, optional: !!optional, done: false, then: api.then }; s.objectives.push(o); return o; },
    // The rest is for turns. `near`: d metres from the player, `side` radians off the nose, that much higher or lower, coming in (or flying `way` radians off that line).
    near(ac, d, side, up, way = 0) { const p = player.pos, h = player.heading + side, x = p.x + Math.sin(h) * d, z = p.z - Math.cos(h) * d; ac.place(x, Math.min(6500, Math.max(p.y + up, terrainHeight(x, z) + 350, 350)), z, h + PI + way, F.speed); ac.ai.patrol = { x: p.x, y: 1500, z: p.z }; },
    behind(ac, of, d) { const h = of.heading, x = of.pos.x - Math.sin(h) * d, z = of.pos.z + Math.cos(h) * d; ac.place(x, Math.max(of.pos.y + 80, terrainHeight(x, z) + 300), z, h, F.speed); ac.ai.prey = of; ac.target = of; },
    raider(ac, x, z, to, agl) { const h = Math.atan2(to.x - x, z - to.z), y = Math.max(0, terrainHeight(x, z), terrainHeight(x + Math.sin(h) * 2500, z - Math.cos(h) * 2500)) + agl; ac.place(x, y, z, h, F.speed * (ac.spec.bomber ? 0.8 : 1)); ac.ai.mode = 'cruise'; ac.flares = 2; ac.ai.pace = ac.spec.power ? 95 : 210; ac.ai.waypoint = { x: to.x, y: Math.max(260, agl), z: to.z }; },
    /** A way that is followed at low level: the first wingman comes along behind, and the bombs are in hand. From a point further on, everyone starts there. */
    valley(from) { const w = battle.aircraft[1]; if (from) { const [x, z, y] = WAY[from], [x2, z2] = WAY[from + 1], h = Math.atan2(x2 - x, z - z2); player.place(x, Math.max(y, 0) + 130, z, h, F.speed); w.place(x - Math.sin(h) * F.speed * 2.5, Math.max(y, 0) + 140, z + Math.cos(h) * F.speed * 2.5, h, F.speed); }
      else w.place(player.pos.x - Math.sin(player.heading) * F.speed * 2.5, player.pos.y + 8, player.pos.z + Math.cos(player.heading) * F.speed * 2.5, player.heading, F.speed);
      w.ai.lag = 10; w.ai.at = 47; w.ai.crumb = 0; w.ai.trail = Array.from({ length: 48 }, (_, i) => new Vector3().copy(player.pos).addScaledVector(player.vel, (i - 47) * 0.25)); player.weapon = 'bomb'; s.from = from; },
    get bombs() { return player.spec.stores.bomb; },
    /** Something that happens on the way: once `when` is true and `wait` seconds have passed, the radio lines under `key` are said and `go` is done. */
    cue(when, key, wait = 0, go) { s.cues.push({ when, key, wait, go }); },
    failIf(fn, why) { s.fails.push({ fn, why }); }
  };
  def.setup(api, options); if (!wing && !options.spawn && !SOLO.includes(def.id)) { api.wingmen(1); if (def.id === 'n4') { const w = battle.aircraft.at(-1); w.pos.z += 14000; w.pos.y += 300; } }   // nobody flies alone: a level that names no wingmen still gets one (in chapter 4 he is a minute behind)
  if (player.weapon === 'aam' && s.objectives[0]?.type === 'destroyGround' && !battle.aircraft.some(a => a.team !== player.team)) player.weapon = 'rocket';   // nothing in the air to fire a missile at
  if (def.story) for (const a of battle.aircraft) if (a.team === 0 && a !== player) a.spared = true;   // he still has lines to say: shot about, never shot down
  const who = NAMED[def.id], one = who && battle.aircraft.find(a => a.tag === who[0]); if (one) christen(one, who[1] || any(Object.keys(ACES)));
  if (def.id === 'instant' && options.skill === 'ace') christen(battle.aircraft.find(a => a.team === 1), any(Object.keys(ACES)));
  const T = TURNS[def.id]; if (T) { s.api = api; s.turn = { ...T, t: T.wait, cast: T.cast.map(([kind, o]) => { const ac = battle.reserve(F[kind], o.friend ? 0 : 1, { skill: o.ace ? 'ace' : o.skill, name: o.friend || (SPECS[F[kind]].bomber ? 'Bomber' : 'Bandit') }); ac.tag = o.tag || (o.friend ? null : 'turn'); if (!o.friend) arm(ac, o.ace ? 'ace' : o.skill); if (o.ace) christen(ac, o.ace === true ? any(Object.keys(ACES)) : o.ace); return ac; }) }; }
  if (def.endless) s.run = new Run(s, { ...api, hold: (kind, o) => { const ac = kind === 'wing' ? battle.reserve(playerKey, 0, { skill: 'veteran', name: NAMES[names++ % NAMES.length] }) : battle.reserve(F[kind], 1, { name: kind === 'bomber' ? 'Bomber' : 'Bandit' }); ac.tag = kind === 'wing' ? null : 'run'; return ac; } }, options.wave);
  if (s.guns || def.guns) for (const ac of battle.aircraft) ac.stores.aam = 0;   // a duel with guns: nobody carries missiles
  if (options.back) resume(s, options.back, F.speed);
  s.par = pars(def, era, s.gates); if (s.par && T?.par) s.par = s.par.map((t, i) => t + Math.round(T.par[i] * (era === 'jet' ? 1 : def.pk || 1.6)));
  return s;
}

// A level that has turned is not flown from the start again by whoever falls after that: who was where, what stood, what was done and when. `resume` puts a fresh level into that state, and the turn comes a second time.
const snap = s => ({ time: s.time, held: s.held, kills: s.player.kills, groundKills: s.player.groundKills, current: s.current, done: s.objectives.map(o => o.done), ground: s.battle.ground.map(g => g.alive), air: s.battle.aircraft.map(a => a.alive && { x: a.pos.x, y: Math.max(a.pos.y, terrainHeight(a.pos.x, a.pos.z) + 400, 400), z: a.pos.z, h: a.heading, hp: a.hp }) });
function resume(s, back, speed) {
  const B = s.battle; s.time = back.time; s.held = back.held; s.current = back.current; s.objectives.forEach((o, i) => o.done = back.done[i]); B.ground.forEach((g, i) => { if (!back.ground[i]) { g.alive = false; g.hp = 0; } });
  B.aircraft.forEach((a, i) => { const w = back.air[i]; if (!w) return Object.assign(a, { alive: false, crashed: 'gone', wreckDone: true }); a.place(w.x, w.y, w.z, w.h, a.spec.bomber ? speed * 0.8 : speed); if (a.team) a.hp = w.hp; });
  Object.assign(s.player, { gearDown: false, gear: 0, cat: false, airTime: 9, agl: 400, kills: back.kills, groundKills: back.groundKills }); s.player.input.throttle = s.player.thr = 0.85;
  Object.assign(s.turn, { on: true, t: 3 });
}

const CHECK = {
  yield: s => { const a = s.battle.aircraft.find(x => x.ace && x.team === 1); if (!a) return false; s.magpie = a; s.yielded = s.time; if (!a.alive) return true; a.spared = true; if (a.hp > a.spec.hp * 0.27) return false;
    for (const f of s.battle.aircraft) if (f.team === 1 && f.alive) { f.quit = true; f.ai.run = 1e9; f.target = s.player; } else if (f.target?.quit) f.target = null; for (const k of s.battle.missiles) if (k.target === a) k.target = null;   // he and his run, nobody of ours goes after them, and a missile already on its way loses him: that was no decision
    s.player.order = 'cover'; s.battle.events.push({ type: 'cue', key: 'yield', drop: true }); return true; },   // whatever was still to be said about the fight is not said
  fate: (s, o) => { const a = s.magpie, p = s.player, q = p.quat, t = s.time - s.yielded, n = p.ammo + (p.stores.aam || 0) + (p.stores.rocket || 0), dx = a.pos.x - p.pos.x, dy = a.pos.y - p.pos.y, dz = a.pos.z - p.pos.z, far = Math.hypot(dx, dy, dz);
    if (!a.alive) { s.mercy = false; s.battle.events.push({ type: 'cue', key: 'down' }); return true; } if (t > 6) a.yields = true;   // six seconds in which nothing can finish him: the player has to have heard him first
    if (o.n !== n || s.battle.missiles.some(k => k.alive && k.owner === p && k.target === a)) o.shot = s.time; o.n = n; if (far < 4000 && (dx * -2 * (q.x * q.z + q.w * q.y) + dy * 2 * (q.w * q.x - q.y * q.z) + dz * (2 * (q.x * q.x + q.y * q.y) - 1)) / far > 0.85) o.on = s.time;   // the nose is on him, within reach
    if (t < 12 || !(s.time - Math.max(o.shot, o.on ?? 0) > 5 || s.time - o.shot > 25)) return false; s.mercy = true; a.yields = false; s.battle.events.push({ type: 'cue', key: 'spare' }); return true; },   // turned away from him for five seconds without a shot, or followed for twenty-five without one: he has been let go
  endless: () => false,
  takeoff: s => s.player.agl > 50 && !s.player.onGround,
  gates: s => s.gate >= s.gates.length,
  destroyAir: (s, o) => !s.battle.aircraft.some(a => a.tag === o.arg && a.alive),
  leave: (s, o) => Math.hypot(s.player.pos.x - o.arg.x, s.player.pos.z - o.arg.z) > o.arg.far || !s.battle.aircraft.some(a => a.tag === o.arg.tag && a.alive),
  way: (s, o) => { const w = o.arg, L = w.list, p = s.player.pos; for (let i = L.length - 1; i >= w.leg; i--) if (Math.hypot(p.x - L[i][0], p.z - L[i][1]) < 620) { if (L === WAY) { if (i >= s.def.from) s.from = s.def.from; for (let k = w.leg; k <= i; k++) s.battle.events.push({ type: 'cue', key: 'w' + k }); } w.leg = i + 1; break; } return w.leg >= L.length || !!w.over?.(p); },
  destroyGround: (s, o) => !s.battle.ground.some(g => g.tag === o.arg && g.alive),
  land: (s, o) => { const p = s.player; if (!p.onGround || p.vel.length() > 6 || p.airTime > 5) return false; const k = surface(p.pos.x, p.pos.z).kind; return o.arg === 'any' ? k === 'runway' || k === 'deck' : o.arg === 'deck' ? k === 'deck' : k === 'runway' && Math.abs(p.pos.z - HOME.z) < HOME.halfLen + 800; }
};
// Stopped on your own runway, apron or carrier in the middle of a mission: the ground crew mends and arms the aircraft and puts it where it can take off again (the runway's start, the catapult).
const TURN = 4, want = (s, k) => k === 'aam' && (s.guns || s.def.guns) ? 0 : s.player.spec.stores[k];
export const worn = s => { const p = s.player, S = p.spec; return p.hp < S.hp * 0.98 || p.ammo < S.gun.ammo * 0.9 || p.flares < S.flares || (p.realistic && p.fuel < S.fuelMax * 0.7) || Object.keys(S.stores).some(k => p.stores[k] < want(s, k)); };
function crew(s, dt) {
  const p = s.player, L = s.landing; if (!p.alive || !L || L.served || s.objectives[s.current]?.type === 'land' || (s.objectives.length && s.current >= s.objectives.length) || p.vel.length() > 2 || !worn(s)) { s.pit = 0; return; }
  const k = surface(p.pos.x, p.pos.z, p.pos.y).kind; if (k !== 'deck' && (k !== 'runway' || Math.abs(p.pos.z - HOME.z) > HOME.halfLen)) return;
  if (!s.pit) s.battle.events.push({ type: 'crew' }); if ((s.pit += dt) < TURN) return;
  const S = p.spec; L.served = true; s.pit = 0; p.hp = S.hp; p.ammo = S.gun.ammo; p.flares = S.flares; p.torn = p.ice = p.rime = p.reload = p.rearm = p.rack = p.chaff = 0; p.fuel = Math.max(p.fuel, S.fuelMax * 0.8); for (const w in S.stores) p.stores[w] = want(s, w);
  if (s.run?.has('guns') && s.run.phase === 'fight') { s.run.kept = p.stores.aam || 0; p.stores.aam = 0; }
  if (k === 'deck') { p.park(C.x + C.cat[0], C.deck, C.z + C.cat[1], C.cat[2]); p.cat = true; } else p.park(HOME.x, HOME.elev, HOME.z + 640, 0);
  s.battle.events.push({ type: 'served' });
}
export function updateMission(s, dt) {
  if (s.status !== 'running') return;
  const p = s.player, g = s.gates[s.gate];
  if (s.held === s.time && p.onGround && p.vel.length() < 1) s.held += dt;   // the stopwatch starts when the wheels first roll
  s.time += dt;
  if (g && Math.hypot(p.pos.x - g.x, p.pos.y - g.y, p.pos.z - g.z) < g.r) { s.gate++; s.battle.events.push({ type: 'gate', last: s.gate >= s.gates.length }); }
  if (p.touchdown && !s.landing && p.onGround && s.time > 5) s.landing = p.touchdown;
  if (!p.onGround) s.landing = null;
  crew(s, dt); s.run?.step(dt);
  for (let i = s.cues.length; i--;) { const q = s.cues[i]; if (!q.on && q.when(s)) { q.on = true; if (q.key) s.battle.events.push({ type: 'cue', key: q.key }); } if (q.on && (q.wait -= dt) <= 0) { s.cues.splice(i, 1); q.go?.(s); } }
  const o = s.objectives[s.current];
  if (o?.keep?.spared && (o.grace -= dt) < 0) o.keep.spared = false;   // shot about, but not shot down before there was time to help
  if (o && o.lost?.()) { o.missed = true; s.current++; s.battle.events.push({ type: 'missed', text: o.text }); }
  else if (o && CHECK[o.type](s, o)) { o.done = true; s.current++; s.battle.events.push({ type: 'objective', text: o.text, kind: o.type, saved: o.keep?.alive ? o.keep.name : null }); }
  const T = s.turn; if (T && p.alive && (T.on ||= T.at(s)) && (T.t -= dt) <= 0) { s.turn = null; if (!s.def.from) s.back = snap(s); for (const ac of T.cast) s.battle.join(ac); T.go(s.api, T.cast, s); if (!p.realistic) { p.hp = Math.max(p.hp, p.spec.hp * 0.6); p.ammo = Math.max(p.ammo, p.spec.gun.ammo >> 1); if (p.spec.stores.aam && !s.guns) p.stores.aam = Math.max(p.stores.aam, 3); }   // nobody meets an ace with an empty gun and one wing
    s.battle.events.push({ type: 'turn', says: T.says, aces: T.cast.filter(a => a.ace) }); }   // the level changes
  const left = s.objectives.slice(s.current);
  if (!p.alive) { s.endTimer += dt; if (s.endTimer > 3.5) { s.status = left.every(x => x.optional) && s.objectives.length && p.crashed !== 'wall' ? 'won' : 'lost'; s.why = p.crashWhy ? 'You crashed: ' + p.crashWhy : 'You were shot down'; } return; }
  for (const f of s.fails) if (f.fn(s)) { s.status = 'lost'; s.why = f.why; return; }
  if (s.objectives.length && !left.length && !s.turn) { if (!s.doneAt) s.doneAt = s.time; s.endTimer += dt; if (s.endTimer > 2.5) s.status = 'won'; } // the clock stops when the last objective is done
}
/** Hit hard, or nothing left to shoot with and none coming: time to go and see the ground crew. */
export const spent = s => { const p = s.player; return p.alive && !p.onGround && s.time > 20 && s.objectives[s.current]?.type !== 'land' && (p.hp < p.spec.hp * 0.4 || (p.ammo <= 0 && !(p.reload > 0) && !(p.rearm > 0) && !(p.rack > 0) && !Object.values(p.stores).some(n => n > 0))); };
const DECK = { x: C.x + C.strip(100), y: C.deck, z: C.z + 100, label: 'CARRIER' }, FIELD = { x: HOME.x, y: HOME.elev, z: HOME.z, label: 'HOME' }, far = (p, m) => Math.hypot(p.x - m.x, p.z - m.z);
export function marker(s) { // where the HUD should point next
  const o = s.objectives[s.current], crew = spent(s) ? far(s.player.pos, DECK) < far(s.player.pos, FIELD) * 0.6 ? DECK : FIELD : null; if (!o) return crew;
  if (o.type === 'gates' && s.gates[s.gate]) return { ...s.gates[s.gate], label: `GATE ${s.gate + 1}/${s.gates.length}` };
  if (o.type === 'way') { const [x, z] = o.arg.list[Math.min(o.arg.leg, o.arg.list.length - 1)]; return { x, y: Math.max(0, terrainHeight(x, z)) + (o.arg.up || 90), z, label: o.arg.label }; }
  if (o.type === 'land') return o.arg === 'deck' ? DECK : FIELD;
  if (o.type === 'leave') return FIELD;
  return crew;
}
