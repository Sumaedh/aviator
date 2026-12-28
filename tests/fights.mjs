import { Battle } from '../battle.js';
import { HOME } from '../terrain.js';
function fight(keysA, keysB, secs, skillA = 'veteran', skillB = 'veteran', label = '') {
  const B = new Battle(); B.era = keysA[0] === 'swift' || keysA[0] === 'marlin' ? 'prop' : 'jet';
  keysA.forEach((k, i) => B.addAircraft(k, 0, { skill: skillA }).place(i * 150, 3000, -8000, 0, B.era === 'jet' ? 240 : 120));
  keysB.forEach((k, i) => B.addAircraft(k, 1, { skill: skillB }).place(i * 150, 3200, -16000, Math.PI, B.era === 'jet' ? 240 : 120));
  const how = {}; let t0 = Date.now(), firstKill = 0, steps = 0;
  for (let t = 0; t < secs; t += 1 / 60) { B.step(1 / 60); steps++; for (const e of B.events) if (e.type === 'kill') { how[e.how] = (how[e.how] || 0) + 1; if (!firstKill) firstKill = t; } B.events.length = 0; if (!B.aircraft.some(a => a.alive && a.team === 0) || !B.aircraft.some(a => a.alive && a.team === 1)) break; }
  console.log(label.padEnd(26), 'kills A/B', B.kills.join('/'), 'first at', firstKill.toFixed(0), 's, ended', (steps / 60).toFixed(0), 's', JSON.stringify(how), 'ms/step', ((Date.now() - t0) / steps).toFixed(3), 'bullets', B.nb);
}
fight(['peregrine'], ['peregrine'], 300, 'veteran', 'veteran', 'jet 1v1 even');
fight(['peregrine'], ['condor'], 300, 'ace', 'rookie', 'jet ace v rookie');
fight(['swift'], ['swift'], 300, 'veteran', 'veteran', 'prop 1v1 even');
fight(['swift'], ['marlin'], 300, 'ace', 'rookie', 'prop ace v rookie');
fight(['peregrine', 'peregrine', 'condor', 'condor'], ['peregrine', 'condor', 'peregrine', 'condor'], 400, 'veteran', 'veteran', 'jet 4v4');
fight(['swift', 'swift', 'marlin', 'marlin'], ['swift', 'marlin', 'swift', 'marlin'], 400, 'veteran', 'veteran', 'prop 4v4');

