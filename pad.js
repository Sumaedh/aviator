// A gamepad in the menus, on cards and in scenes: D-pad or left stick moves from button to button, A presses, B goes back, the bumpers change the page, Start goes on with the flight.
// main.js calls step() once a drawn frame; flying itself reads the pad in control() and switches(), and leaves out what is in `off`.
export const PAD = { on: false, off: new Set() };   // on: the gamepad was the last thing touched. off: buttons still held from a menu, which must not fire a gun until they have been let go
const NAMES = { 'Hold SHIFT': 'Hold the right trigger', 'hold Z': 'hold the left trigger', 'hold B': 'hold the left stick pressed in', 'Hold B': 'Hold the left stick pressed in', 'press G': 'press D-pad down', 'press F': 'press D-pad up', 'press L': 'press D-pad right', 'press H': 'press D-pad left', 'G: gear up': 'D-pad down: gear up', 'L: it lands': 'D-pad right: it lands', 'L to fly': 'D-pad right to fly', 'L again': 'D-pad right again',
  'Press C to': 'Press Back to', 'flares (X)': 'flares (left bumper)', 'R changes': 'the right bumper changes', 'Right mouse button or Enter': 'B', 'Space is the cannon': 'A is the cannon', 'Space to go on': 'A to go on', 'Space goes on, Esc leaves': 'A goes on, B leaves', 'G gear, F flaps, Z and B to slow down and brake': 'D-pad down for the gear, D-pad up for the flaps, left trigger to slow down, left stick pressed in to brake', 'Press any key, or click,': 'Press any button' };
const ALL = new RegExp(`(?<![A-Za-z])(?:${Object.keys(NAMES).sort((a, b) => b.length - a.length).join('|')})(?![A-Za-z])`, 'g');
/** The same words with the names of a gamepad's buttons in place of keys. */
export const inPad = s => s && s.replace(ALL, k => NAMES[k]);
/** Which of `boxes` ({ left, right, top, bottom }) lies next to `from` in the direction dx, dy. -1: none. */
export function nearest(from, boxes, dx, dy) {
  const mid = b => [(b.left + b.right) / 2, (b.top + b.bottom) / 2], [fx, fy] = mid(from), gap = (a0, a1, b0, b1) => Math.max(0, b0 - a1, a0 - b1); let best = -1, least = Infinity;
  boxes.forEach((b, i) => { const [x, y] = mid(b), go = (x - fx) * dx + (y - fy) * dy; if (go < 4) return; const side = dx ? gap(from.top, from.bottom, b.top, b.bottom) : gap(from.left, from.right, b.left, b.right), on = dx ? gap(from.left, from.right, b.left, b.right) : gap(from.top, from.bottom, b.top, b.bottom);
    if (dx && side > 24) return; const d = on + side * 2 + go * 0.1 + Math.abs(dx ? y - fy : x - fx) * 0.05; if (d < least) { least = d; best = i; } });
  return best;
}
const key = code => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true })); };
const LAYERS = ['#trailer[open]', '#book:not([hidden])', '#sheet:not([hidden])', '#enlist:not([hidden])', '#panel:not([hidden])', '#nav2.open', '#menu:not([hidden])'], seen = e => e.checkVisibility?.({ visibilityProperty: true }) ?? !!e.offsetParent;
const scroller = e => { while ((e = e.parentElement)) if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e; return null; };
let was = [], way = '', again = 0, box = null, title = '', quiet = 0;
for (const t of ['keydown', 'mousedown', 'touchstart']) globalThis.addEventListener?.(t, e => { if (e.isTrusted) { PAD.on = false; document.documentElement.classList.remove('pad'); } }, true);
/** pad: a standard gamepad or null. where: 'fly' (hands on the aircraft), 'pick' (somebody else reads the pad), 'scene' (A goes on), 'menu'. */
export function step(dt, pad, where, { resume, page } = {}) {
  if (!pad) { was = []; return; }
  const now = pad.buttons.map(b => b.pressed), hit = i => now[i] && !was[i], ax = i => Math.abs(pad.axes[i] || 0) > 0.55 ? Math.sign(pad.axes[i]) : 0;
  if (now.some(Boolean) || ax(0) || ax(1)) { PAD.on = true; document.documentElement.classList.add('pad'); }
  for (const i of PAD.off) if (!now[i]) PAD.off.delete(i);
  const press = i => hit(i) && quiet <= 0 && !PAD.off.has(i);
  const done = () => { was = now; if (where !== 'fly') now.forEach((d, i) => { if (d) PAD.off.add(i); }); };
  if (where === 'scene') { box = null; if (press(0)) key('Space'); else if (press(1)) key('Escape'); return done(); }
  if (where !== 'menu') { box = null; return done(); }
  const top = LAYERS.map(s => document.querySelector(s)).find(e => e && seen(e)), name = top?.querySelector('#cardTitle')?.textContent || ''; quiet -= dt; if (!top) return done();
  if (top !== box || name !== title) { if (top.id === 'panel') quiet = 0.5; box = top; title = name; }   // a card that comes up under a thumb on the trigger is not answered by it
  const list = [...top.querySelectorAll('button, a[href], input, summary')].filter(e => !e.disabled && seen(e)), first = list.find(e => e.id === 'fly') || list.find(e => e.matches('.go')) || list[0]; if (!first) return done();
  let at = top.contains(document.activeElement) && document.activeElement !== top ? document.activeElement : null; const to = e => { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  if (PAD.on && !at) { to(first); at = first; }
  const dx = (now[15] ? 1 : now[14] ? -1 : 0) || ax(0), dy = (now[13] ? 1 : now[12] ? -1 : 0) || ax(1), dir = dx || dy ? `${dy ? 0 : dx},${dy}` : ''; let go = false;
  if (dir !== way) { way = dir; again = 0.4; go = !!dir; } else if (dir && (again -= dt) <= 0) { again = 0.13; go = true; }
  if (go && at && quiet <= 0) { const [x, y] = dir.split(',').map(Number);
    if (x && at.type === 'range') { x > 0 ? at.stepUp() : at.stepDown(); for (const t of ['input', 'change']) at.dispatchEvent(new Event(t, { bubbles: true })); }
    else for (const own = scroller(at), sets = [own ? list.filter(e => e !== at && scroller(e) === own) : [], list.filter(e => { const s = scroller(e); if (e === at || (own && s === own)) return false; if (!s) return true; const a = e.getBoundingClientRect(), b = s.getBoundingClientRect(), m = (a.top + a.bottom) / 2; return m > b.top && m < b.bottom; })]; sets.length;) {   // first in the list he is in, also what is scrolled out of sight; from there to whatever else is seen
      const set = sets.shift(), i = nearest(at.getBoundingClientRect(), set.map(e => e.getBoundingClientRect()), x, y); if (i >= 0) { to(set[i]); break; } } }
  if (press(0)) at?.click(); else if (press(1)) { if (top.id === 'panel' && resume) resume(); else key('Escape'); } else if (press(9) && resume) resume();
  else if (hit(4) || hit(5)) { const tabs = [...(top.querySelector('#sheetTabs')?.children || [])], d = hit(5) ? 1 : -1, i = tabs.findIndex(t => t.matches('.on, [aria-selected="true"], [aria-pressed="true"], [aria-current]')); if (tabs.length) tabs[(i + d + tabs.length) % tabs.length].click(); else if (top.id === 'menu') page?.(d); }
  done();
}
