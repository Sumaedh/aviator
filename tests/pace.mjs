// Auto quality (`pacer` in gfx.js) against a graphics chip that needs a given time for the full picture: it ends at a size that runs smoothly, and changes size seldom, because each change costs a frame or two. Prints the changes of size.
import { readFileSync } from 'fs';
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok  ' : '  BAD ', what); if (!ok) bad++; };
const src = readFileSync(new URL('../gfx.js', import.meta.url), 'utf8'), at = src.indexOf('export function pacer'), pacer = new Function(src.slice(at, src.indexOf('export function createStage')).replace('export ', '') + 'return pacer;')();   // on its own: the rest of the file wants a browser
function fly(full, secs, timed = true, slot = 1 / 60) {   // full(t): seconds the chip needs for the whole picture at that moment
  const judge = pacer(); let was = 0.75, gpu = 0, changes = 0, late = 0; for (let t = 0; t < secs;) { const need = full(t) * was * was + 0.002, dt = Math.min(0.1, Math.max(slot, need));   // no frame counts for more than a tenth of a second (`frame()` in main.js)
    t += dt; if (t > 15 && dt > 1 / 45) late += dt; gpu = timed ? (gpu ? gpu + (need - gpu) * 0.2 : need) : 0; const want = judge(dt, gpu, was); if (want !== was) { was = want; gpu = 0; changes++; } }
  return { was, changes, late: late / secs }; }
const say = r => `(${r.changes} changes, ends at ${r.was.toFixed(2)}, late ${(r.late * 100).toFixed(0)}% of the time)`;
for (const timed of [true, false]) { const how = timed ? 'timed: ' : 'not timed: ';
  let r = fly(() => 0.006, 120, timed); check(r.was > 0.98 && r.changes <= 4, how + 'a strong chip gets the whole picture ' + say(r));
  r = fly(() => 0.04, 120, timed); check(r.was < 0.72 && r.was > 0.35 && r.changes <= 12 && r.late < 0.05, how + 'a weak one a size it can keep up ' + say(r));
  r = fly(t => 0.024 * Math.max(0.4, 1 + 0.27 * (Math.sin(t / 3 + 4) + Math.sin(t / 11 + 2) + Math.sin(t / 29 + 7))), 300, timed); check(r.changes <= (timed ? 11 : 18) && r.late < 0.02, how + 'five minutes of a view that costs now more, now less ' + say(r)); }
{ const r = fly(() => 0.006, 120, false, 1 / 30); check(r.was === 0.75 && r.changes <= 8, 'a phone held at 30 pictures a second to save its battery keeps the size it had ' + say(r)); }
{ const r = fly(() => 1.2, 60, false); check(r.was <= 0.31 && r.changes <= 5, 'a chip so slow that every frame counts as a tenth of a second gets the smallest picture at once, not its old one back in between ' + say(r)); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
