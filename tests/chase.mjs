// An AI fighter does not fly away from a fight. Two of them, one behind the other, nobody can be hurt, two minutes: for how long does the one in front run straight away from the one behind?
// (The shortest way round to somebody behind is through the bottom of a loop: the ground sent him up and straight on, and nobody as fast as he ever caught him.) Must print "all passed". usage: node tests/chase.mjs [aircraft]
import { Vector3 } from 'three';
import { Battle } from '../battle.js';
import { HOME } from '../terrain.js';
let bad = 0; const f = new Vector3(), d = new Vector3();
for (const key of process.argv[2] ? [process.argv[2]] : ['peregrine', 'condor', 'swift', 'marlin']) for (const up of [900, 2500]) {
  const jet = key === 'peregrine' || key === 'condor', v = jet ? 380 : 150, secs = [];
  for (let run = 0; run < 6; run++) {
    const B = new Battle(); B.era = jet ? 'jet' : 'prop'; B.hurt = () => {};
    const me = B.addAircraft(key, 0, { skill: 'ace' }).place(HOME.x + 9000, up, HOME.z, 0, v), he = B.addAircraft(key, 1, { skill: 'veteran' }).place(HOME.x + 9000 + run * 40, up, HOME.z - (jet ? 2000 : 900), 0, v);
    let away = 0;
    for (let i = 0; i < 7200 && me.alive && he.alive; i++) { B.step(1 / 60); B.events.length = 0; d.copy(me.pos).sub(he.pos); const r = d.length(); if (r > 900 && he.forward(f).dot(d) < -0.7 * r && me.forward(f).dot(d) < -0.7 * r) away++; }
    secs.push(away / 60);
  }
  const mean = secs.reduce((a, b) => a + b, 0) / secs.length, is = mean < 30; if (!is) bad++;
  console.log(is ? 'ok  ' : 'FAIL', `${key} at ${up} m runs straight away for ${mean.toFixed(0)} s of 120 (${secs.map(s => s.toFixed(0)).join(' ')})`);
}
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
