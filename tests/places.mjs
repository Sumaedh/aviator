// Where every level puts its ground targets: ships afloat, everything else on dry land that a vehicle can stand on. (Ship Strike's warship stood on a mountain for months.)
import './relief.mjs';
import { Battle } from '../battle.js';
import { EVENTS, STORY, SANDBOX, startMission } from '../missions.js';
import { terrainHeight, HOME, ENEMY_BASE } from '../terrain.js';
let bad = 0, n = 0;
for (const ac of ['peregrine', 'swift']) for (const l of [...EVENTS.flatMap(e => e.levels), ...STORY, ...Object.values(SANDBOX)]) { if (!l.setup) continue;
  const B = new Battle(); B.era = ac === 'swift' ? 'prop' : 'jet'; startMission(l, B, ac, { start: l.start || 'air', enemies: 2, wingmen: 1, skill: 'veteran' });
  for (const g of B.ground) { n++; const h = terrainHeight(g.pos.x, g.pos.z), sea = g.kind === 'ship' || g.parent?.kind === 'ship';
    if (sea ? h > -8 : h < 1) { bad++; console.log('BAD', l.id || l.title, g.kind, g.pos.x, g.pos.z, 'land at', h.toFixed(0)); } } }
// Nothing stands in the way out of a runway: for 650 m past each end the land is as low as the field. (From release 50 to 65 a fin of rock 1200 m high stood behind the enemy's.)
for (const B of [HOME, ENEMY_BASE]) for (const s of [-1, 1]) for (let d = 0; d <= 650; d += 24) for (let x = -250; x <= 250; x += 24) { const h = terrainHeight(B.x + x, B.z + s * (B.halfLen + d)); if (h > B.elev + 30) { bad++; console.log('BAD land of', h.toFixed(0), 'm', d, 'm past the runway, at', B.x + x, B.z + s * (B.halfLen + d)); } }
console.log(n, 'targets.', bad ? bad + ' misplaced' : 'all passed'); process.exit(bad ? 1 : 0);
