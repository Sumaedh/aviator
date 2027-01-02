// Flying with two thumbs on glass (Assisted, touch): what the aircraft does by itself so that one thumb steers and the other only has to choose when to fire. Pure rules, no drawing; main.js and tests/player.mjs call it once a rules step.
//   course()  where the nose goes: push the stick toward the enemy, gate or runway and the aircraft flies onto it; let go and it keeps it, or comes round to it after a second; push any other way and it goes that way
//   power()   the throttle: full in a fight, matched to whoever is chased, slower for bends and landings
//   wheels()  gear and flaps
//   shot()    the guns are on him
import * as THREE from 'three'; import { HOME, CARRIER as C, terrainHeight } from './terrain.js';
const { clamp } = THREE.MathUtils, V = THREE.Vector3, f = new V(), q = new V(), w = new V(), at = { yaw: 0, pitch: 0 }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), DROP = { kind: '', pos: null, vel: new V() };
const KEEP = 0.75, AGREE = 0.55, FAR = 30000;   // radians off the nose within which a let-go stick keeps the mark; cosine between where the thumb points and where the mark is; metres

/** The mark: what the pilot is meant to fly to now. Fills `out` with the point to fly at and says what kind it is, or ''. */
export function mark(p, B, S, out) {
  const o = S.objectives[S.current], t = p.target?.alive && p.target.team !== p.team ? p.target : null;
  if (o?.type === 'land' || p.ez?.home) return approach(p, o?.type === 'land' ? o.arg === 'deck' : p.ez.home === 'deck', out) && 'land';
  if (o?.type === 'takeoff') return '';
  const g = S.gates[S.gate]; if (g && (o?.type === 'gates' || S.race)) { out.set(g.x, g.y, g.z); return 'gate'; }
  if (o?.type === 'way' && o.arg.list[o.arg.leg] && !(t && !t.spec)) { const n = o.arg.list[o.arg.leg]; out.set(n[0], Math.max(n[2] ?? 0, terrainHeight(n[0], n[1])) + 70, n[1]); return 'way'; }
  if (!t || t.pos.distanceTo(p.pos) > FAR) return '';
  out.copy(t.pos); return t.spec ? 'air' : 'ground';
}
/** How steeply to climb to clear what stands that way (dx, dz: one metre of it) by `gap` metres, no farther off than `far`. */
function over(p, dx, dz, gap, far = 1e9) { let up = -1; for (let s = 250; s <= 4200 && s < far; s += 330) up = Math.max(up, (terrainHeight(p.pos.x + dx * s, p.pos.z + dz * s) + gap - p.pos.y) / s); return up; }
/** The same along the way he would really fly to get onto heading `y`: round the turn first, then straight on. */
function bend(p, y, gap, far = 1e9) {
  const v = p.vel.length(), n = clamp((v / p.spec.vStall) ** 2 / 1.3, 1.2, 4.5), R = v * v / 9.8 / Math.sqrt(n * n - 1), from = Math.atan2(p.vel.x, -p.vel.z), a = wrap(y - from), s = Math.sign(a); let up = -1, x = p.pos.x, z = p.pos.z;
  for (let d = 250; d <= 4200 && d < far; d += 250) { const h = from + s * Math.min(Math.abs(a), (d - 125) / R); x += Math.sin(h) * 250; z -= Math.cos(h) * 250; up = Math.max(up, (terrainHeight(x, z) + gap - p.pos.y) / d); } return up;
}
/** The way nearest to `y` (a heading) that a climb he can manage takes over the hills; if there is none, the lowest. Looked for four times a second. */
function gap(p, B, y, far) {
  const E = p.ez; if (!(Math.abs(B.time - E.look) < 0.25)) {
    E.look = B.time; E.round = 0; let low = 1e9; const most = p.spec.power ? 0.14 : 0.35;
    for (let i = 0; i < 25; i++) { const a = (i + 1 >> 1) * (i & 1 ? 0.25 : -0.25), up = E.past || E.kind === 'air' ? bend(p, y + a, 150, far) : over(p, Math.sin(y + a), -Math.cos(y + a), 150, far); if (up < most) { E.round = a; break; } if (up < low - (i && E.past ? 0.08 : 0)) { low = up; E.round = a; } }
    if (E.past) { E.out = y += E.round; E.round = 0; } }   // a way out once chosen is kept while it lasts: two alike on either side had him turn to neither
  return y + E.round;
}
/** How far the land stands up into a level half circle to one side (s: 1 right, -1 left), 80 m to spare; below 0 there is room. */
function room(p, s) {
  p.forward(rf); const c = Math.hypot(rf.x, rf.z) || 1, x = rf.x / c, z = rf.z / c, v = p.vel.length(), n = clamp((v / p.spec.vStall) ** 2 / 1.3, 1.2, 4.5), R = v * v / 9.8 / Math.sqrt(n * n - 1) * 1.25; let worst = -1e9;
  for (let a = 0.5; a < 3.2; a += 0.5) { const on = R * Math.sin(a), out = R * (1 - Math.cos(a)) * s; worst = Math.max(worst, terrainHeight(p.pos.x + x * on - z * out, p.pos.z + z * on + x * out) + 80 - p.pos.y); }
  return worst;
}
/** The bank for a turn of `a` radians: as steep as there is lift for, and a long way round if there is a hill on the short one. `short`: gap() has looked along the short way already, and that is the one to fly. */
function lean(p, a, short) {
  const E = p.ez, most = Math.min(1.35, Math.acos(clamp(1.3 * (p.spec.vStall / Math.max(p.ias, 1)) ** 2, 0.2, 0.99))); if (Math.abs(a) < 0.8) { E.side = 0; return clamp(a * 1.8, -most, most); }
  if (short) E.side = Math.sign(a); if (!E.side) { const s = Math.sign(a), r = room(p, s); E.side = r > 0 && room(p, -s) < r ? -s : s; } return E.side * most;
}
/** A missile is nearly there and nobody has done anything about it: a pair of flares. */
export function flare(p, dt) { const E = p.ez; E.pop = (E.pop || 0) - dt; if (p.threat < 0.7 || p.onGround || E.pop > 0) return false; E.pop = 0.9; return true; }
/** Down to the runway or the deck: out to a point on the long straight, then along it on a slope of three and a half degrees, and level just above the ground. */
function approach(p, deck, out, E = p.ez) {
  p.forward(f); if (E.hand) E.d = deck || f.z < 0 ? -1 : 1; else if (!E.final || p.onGround) E.d = deck || (E.d !== 1 && !p.onGround && p.pos.z > HOME.z + 1200 && Math.abs(p.pos.x - HOME.x) < 900 && f.z < -0.7) || (p.onGround && f.z < 0) ? -1 : 1;   // onto the field from the sea, unless he is already lined up over the hills
  const d = E.d, half = deck ? 110 : HOME.halfLen - 250, X = z => deck ? C.x + C.strip(z - C.z) : HOME.x, Z = deck ? C.z + 125 : HOME.z - d * half, y = deck ? C.deck : HOME.elev, left = (Z - p.pos.z) * d, side = p.pos.x - X(p.pos.z), hill = !deck && d < 0;   // left: metres to the touchdown point. d: which way along z
  const path = m => (deck ? 1 : 1.5) + (deck ? 0.045 : 0.061) * Math.min(m, hill ? 2200 : 1e9) + (hill ? 0.31 * Math.max(0, m - 2200) : 0);   // the hills south of the field are 1400 m high
  if (p.onGround) { const z = p.pos.z + d * 200; out.set(X(z), p.pos.y, z); return true; }
  const far = p.spec.power ? 3800 : 6000, near = Math.hypot(p.pos.x - X(Z - d * far), left - far);   // near: to the point where the straight begins; from there the turn onto it is part of the final
  const was = E.final, high = p.pos.y - p.spec.restY - y; E.high = high - path(Math.max(0, left)); E.side_ = side; E.h = high; E.at_ = m => ({ x: X(Z - d * m), y: y + path(m), z: Z - d * m });
  E.final = E.hand ? left > (deck ? -60 : 300 - 2 * half) && left < 9500 && f.z * d > 0.6 && Math.abs(side) < 150 + Math.max(0, left) * 0.3 && E.high < 110 + Math.max(0, left) * 0.1 : !(was && left < 900 && p.ias > p.spec.vStall * (p.spec.power ? 1.75 : deck ? 2 : 9)) && !(was && deck && left > 60 && left < 400 && p.pos.y - p.spec.restY - y - path(left) > 5) && left > (E.final ? (deck ? (p.trapped ? -999 : p.vel.lengthSq() / 62 - 185) : -900) : 1500) && Math.abs(side) < (E.final ? 3000 : near < 1100 ? 1500 : Math.max(60, left * 0.18)) && p.pos.y - p.spec.restY - y - path(Math.max(0, left)) < (E.final ? 150 : 90) + Math.max(0, left) * (E.final ? 0.09 : 0.06) && left < 11000 && (E.final || near < 1100 || f.z * d > 0.6);
  if (was && !E.final && p.agl < 90 && !E.hand) { E.up = 14; E.head = null; }   // missed it, too fast, or too high over the ship to come down gently: straight on and up, then round again
  E.left = left; E.line = E.final && Math.abs(side) < 350 && f.z * d > 0.85; if (!E.final) { out.set(X(Z - d * far), y + path(far), Z - d * far); const r = Math.hypot(out.x - p.pos.x, out.z - p.pos.z), v = Math.hypot(p.vel.x, p.vel.z) || 1; let up = (out.y - p.pos.y) / r;   // over whatever stands on the way there, and on the way he is still going while he turns
    up = Math.max(up, over(p, (out.x - p.pos.x) / r, (out.z - p.pos.z) / r, 220, r), over(p, p.vel.x / v, p.vel.z / v, 180));
    E.steep = up > 0.05; out.y = p.pos.y + up * r; return true; }
  const on = clamp(left * 0.35, 120, 1500), z = p.pos.z + d * on, h = p.pos.y - p.spec.restY - y; out.set(X(z), y + path(Math.max(0, left - on)), z);
  out.y = Math.max(out.y, p.pos.y - on * (4 + Math.max(0, h) * 0.14) / Math.max(40, p.vel.length()));   // high and late: never down faster than can be caught again
  if (deck && left < 1800) out.y = p.pos.y - on * Math.min(h < 9 ? p.spec.sinkLimit * 0.8 : 99, 0.045 * p.vel.length() - clamp((path(left) - h) * 0.18, -4, 3)) / Math.max(40, p.vel.length());   // onto a deck there is no flare: the same slope until the hook takes a wire, and back onto it gently, for the way through the air follows about a second late
  if (!deck && h < 16) out.y = p.pos.y - on * (2 * clamp(0.5 + h * 0.25, 1, 3.4) + p.vel.y) / Math.max(40, p.vel.length());   // the flare: sinking less the nearer the ground is, and corrected by as much as it sinks too fast or too slowly
  return true;
}
/** Keys and a gamepad's stick get course() too, but only for the run at a target on the ground: nothing else there is as hard to hold on a key. Not while a way is to be followed: up the fjord it would lead him over the ridges. */
export const raid = (p, S) => !p.onGround && !p.gearDown && !p.ez?.home && !!p.target?.alive && !p.target.spec && p.target.team !== p.team && !S.race && !['land', 'takeoff', 'gates', 'way'].includes(S.objectives[S.current]?.type);
/** Mouse, keys and gamepad: near a target on the ground that lies ahead the aircraft slows down by itself, to where there is time to aim and to come round again close by. His throttle setting is left alone. */
export function slow(p, S) { const t = p.target; if (!raid(p, S)) return; q.copy(t.pos).sub(p.pos); const r = q.length(), k = p.ias / p.spec.vStall - (p.spec.power ? 2.6 : 3.4); if (r > 7000 || k < 0 || q.dot(p.forward(f)) < r * 0.3) return; p.idle = true; if (k > 0.6) p.input.brake = 1; }
/** The same three: another weapon is taken in hand by itself when this one is used up, or when somebody in the air is chosen after something on the ground (or the other way round) and this one is no use there. Says which, or ''. */
export function arm(p) { const t = p.target; if (!t?.alive || p.trigger.fire) return ''; const kind = t.spec ? 'air' : 'ground', k = fits(p), turn = p.armed !== kind && (p.weapon === 'aam') !== !!t.spec; p.armed = kind; return k !== p.weapon && p.stores[k] > 0 && (turn || !p.stores[p.weapon]) ? p.weapon = k : ''; }
/** The throttle in a fight, for somebody in Assisted who has not touched it since he took off (p.hand: he has): full after an enemy (a jet saves its afterburner for long ways: with it on it turns wider and wins less), his speed close behind him. Nobody who left it where it stood ever caught a bomber. */
export function urge(p, S, dt) {
  const t = p.target; p.urged = false; if (p.hand || p.onGround || p.gearDown || !t?.alive || !t.spec || t.team === p.team || S.race || ['land', 'takeoff', 'gates', 'way'].includes(S.objectives[S.current]?.type)) return;
  q.copy(t.pos).sub(p.pos); const r = q.length(); q.divideScalar(r || 1); p.urged = true;
  const want = r < 1100 && p.ias > p.spec.vStall * 1.5 && q.dot(p.forward(f)) > 0.8 ? clamp(0.75 + ((r - (t.spec.bomber ? 380 : p.spec.power ? 130 : 260)) * 0.22 - q.dot(w.copy(p.vel).sub(t.vel))) * 0.03, 0, 1) : p.spec.power || r > 5000 ? 1 : 0.9;
  p.input.throttle += clamp(want - p.input.throttle, -dt, dt);
}
/** Keys or a gamepad in a dogfight: an arrow held toward the enemy brings the nose round to him, up or down as well (course() flies it). A level turn went round and round above or below him for minutes. Not after a bomber: it would lead him in behind the tail guns. */
export function chase(p, sx, climb) {
  const t = p.target; if (!p.assist || p.onGround || p.gearDown || !t?.alive || !t.spec || t.team === p.team || t.spec.bomber || p.veil > 0.8 || Math.abs(sx) < 0.5 || Math.abs(climb) > 0.15) return p.after = false;
  w.copy(t.pos).sub(p.pos); const r = w.length(), y = wrap(Math.atan2(w.x, -w.z) - Math.atan2(p.vel.x, -p.vel.z)), off = Math.acos(clamp(w.dot(p.forward(f)) / r, -1, 1));
  return p.after = r < 4000 && off > 0.13 && (sx * y > 0 || (!!p.after && Math.abs(y) > 2.2));   // straight behind him "toward" is either side: the one he has begun
}
/** sx, climb: the thumb (right, up; -1 to 1). True when `out` is where the nose should go; false: fly the thumb as it is. */
export function course(p, B, S, sx, climb, dt, out) {
  const E = p.ez ??= { on: false, off: 0 }, landing = S.objectives[S.current]?.type === 'land' && !E.go; if (p.onGround && E.go) E.home = ''; if (p.onGround && !landing) { E.kind = 'start'; E.up = E.go ? 12 : 0; E.brake = !E.go; if (Math.abs(sx) > 0.3) E.head = null; E.head ??= Math.atan2(p.forward(f).x, -f.z); const e = p.ias > p.spec.vStall * 1.12 ? 0.2 : 0; out.set(Math.sin(E.head) * Math.cos(e), Math.sin(e), -Math.cos(E.head) * Math.cos(e)); return !!E.go && Math.abs(sx) <= 0.3; }   // the takeoff run: straight on, and off when it is fast enough
  if (E.up > 0) { E.up -= dt; if (Math.hypot(sx, climb) < 0.3 && p.agl < 90) { p.forward(f); const h = E.head ?? Math.atan2(f.x, -f.z); E.head = h; out.set(Math.sin(h) * 0.97, 0.24, -Math.cos(h) * 0.97); return true; } }   // and away from the ground by itself
  E.head = E.bank = null; E.brake = p.onGround || (E.kind === 'land' && p.ias > p.spec.vStall * (E.final ? 1.45 : 2)) || (E.kind === 'ground' && E.r < 7000 && !E.past && p.ias > p.spec.vStall * 4); const kind = E.kind = p.alive ? mark(p, B, S, w) : ''; if (!kind || (p.ias < p.spec.vStall * 1.1 && kind !== 'land') || (p.veil > 0.8 && kind === 'air')) return E.on = false;
  if (kind !== 'ground') E.past = false; const r = E.r = w.distanceTo(p.pos), t = p.target; E.at = (E.at ??= new V()).copy(w); p.forward(f);
  if (kind === 'air' && r < 1800) B.solve(p, q); else if (kind === 'air') lead(p, t, r, q); else q.copy(w).sub(p.pos).normalize();
  if (kind === 'ground' && !attack(p, B, t, r, q)) { const gy = wrap(Math.atan2(w.x - p.pos.x, p.pos.z - w.z) - Math.atan2(f.x, -f.z));
    if (Math.abs(sx) > 0.25 && sx * gy < 0) return E.on = false; E.on = true; E.bank = lean(p, wrap(E.way - Math.atan2(f.x, -f.z)), true); E.slope = Math.min(Math.asin(q.y), clamp(p.ias / p.spec.vStall - 1.6, 0.05, 0.6)); out.copy(q); return true; }   // pushing back toward him, or not at all, is fine: he comes round. Away from him, and the thumb flies
  let yaw = Math.atan2(q.x, -q.z), pitch = Math.asin(clamp(q.y, -1, 1));
  const gy = wrap(yaw - Math.atan2(f.x, -f.z)) * Math.cos(f.y), gp = pitch - Math.asin(clamp(f.y, -1, 1)), off = Math.acos(clamp(q.dot(f), -1, 1)), m = Math.hypot(sx, climb), side = Math.abs(gy) > 0.9; E.rest = m < 0.18 ? (E.rest || 0) + dt : 0;   // side: far round, and then only left or right counts. rest: how long the thumb has been off
  const c = m < 0.18 ? (kind === 'land' || kind === 'ground' || E.rest > 1 || off < KEEP || (E.on && off < 1.2) ? 1 : -1) : side ? (Math.abs(sx) > 0.25 ? Math.sign(sx * gy) : -1) : (sx * gy + climb * gp) / (m * Math.hypot(gy, gp) || 1);
  if (Math.abs(sx) > 0.25) p.round = Math.sign(sx);   // led(): somebody right behind him is turned to on the side the thumb says, not on the side of the last turn (the two took turns, and it flew straight on)
  E.off = c > AGREE ? 0 : E.off + dt; if (c > AGREE) E.on = true; else if (E.off > (kind === 'land' && E.final ? 1.2 : off < 0.3 ? 0.6 : 0.12)) E.on = false; if (!E.on) return false;   // a thumb slips: near the mark it has to mean it for half a second, and longer on the way down to the runway: a slip there cost the landing
  const vh = Math.hypot(p.vel.x, p.vel.z) || 1, wall = kind === 'air' && r <= 900 && over(p, p.vel.x / vh, p.vel.z / vh, 120, 2200) > (p.spec.power ? 0.2 : 0.45);   // right behind somebody who hugs a hillside steeper than this aircraft climbs: let him go and round it
  const among = kind === 'air' && (r > 900 || wall || E.side); if (among) { yaw = gap(p, B, yaw, Math.max(r, 2500)); pitch = Math.max(pitch, Math.atan(over(p, Math.sin(yaw), -Math.cos(yaw), 150, Math.max(r, 2500))), E.round && r > 3000 ? 0.4 : -1); }   // round or over the hills on the way
  if (kind === 'air') { if (r > 3000) pitch = clamp(pitch, -0.3, 0.6); if (p.agl < (p.spec.power ? 130 : 260)) pitch = Math.max(pitch, 0.02); const up = over(p, p.vel.x / vh, p.vel.z / vh, 120, p.spec.power ? 1300 : 2600); if (up > 0.05) pitch = Math.max(pitch, Math.min(0.6, Math.atan(up))); }   // and over what stands where he is still going, while he turns after somebody among the hills
  if (kind === 'land' && !E.final) pitch = clamp(pitch, -clamp(p.agl / 1500, 0.02, 0.3), 0.7);
  if (kind !== 'ground') pitch = Math.min(pitch, Math.asin(clamp((p.ias / p.spec.vStall - 1.25) * (p.spec.power ? 0.45 : 0.9), 0.06, 0.93)));   // no steeper than the speed can pay for
  if (among) { const a = wrap(yaw - Math.atan2(f.x, -f.z)); if ((E.round || E.side) && Math.abs(a) > 0.8) { E.bank = lean(p, a); E.slope = Math.min(pitch, clamp(p.ias / p.spec.vStall - 1.6, 0.05, 0.6)); out.copy(q); return true; } E.side = 0; }   // away from a wall somebody flies along: round to one side and not to both in turn, or it goes straight on into it
  if (kind === 'ground' && Math.abs(gy) > 0.5) { E.bank = lean(p, gy); E.slope = clamp(pitch, -0.1, clamp(p.ias / p.spec.vStall - 1.6, 0.05, 0.6)); out.copy(q); return true; }   // round toward him level, not nose first: that costs height, and there are hills
  if (kind === 'land' && !E.final && !p.onGround) { E.bank = clamp(gy * 1.8, -0.95, 0.95); E.slope = pitch; out.copy(q); return true; }
  if (kind === 'land' && E.final && !p.onGround) { const most = Math.min(E.left > 1800 ? 1.05 : 0.6, Math.acos(clamp(1.3 * (p.spec.vStall / Math.max(p.ias, 1)) ** 2, 0.5, 0.99)));   // as steep a bank as there is lift for
    E.bank = clamp(gy * 3, -most, most); E.slope = E.left < 1800 ? Math.asin(clamp(q.y, -1, 1)) : pitch; out.copy(q); return true; }   // flown by bank and by the way through the air (flyBank): here it does not matter where the nose points
  at.yaw = yaw; at.pitch = pitch; E.turn = off; B.led(p, at, out); E.aim = (E.aim ??= new V()).copy(out); return true;
}
/** Down by hand in Assisted, with a mouse, keys or a gamepad. From the moment he is lined up the aircraft holds the speed, lets down wheels and flaps and lands where he points: the mouse on the runway, or keys let go. E (p.app) says what to change (`say`) and, when this returns true, `bank` and `slope` are to be flown.
 *  aim: the mouse's point { yaw, pitch }, or null. push: he holds the throttle open himself. */
export function glide(p, S, sx, climb, aim, push, dt) {
  const E = p.app ??= { hand: true, mine: 0 }, o = S.objectives[S.current], goal = o?.type === 'land', deck = goal ? o.arg === 'deck' : nearest(p) === 'deck', sp = p.spec; E.say = ''; E.mine = push ? 5 : Math.max(0, E.mine - dt);
  if (!p.alive || (!goal && !E.roll && !(p.gearDown && (p.airTime > 20 || E.final)))) { E.final = E.roll = false; E.own = false; return false; }
  if (p.onGround) { if (push) E.flew = false; E.roll = (E.flew || E.final || E.roll) && !push && p.vel.length() > 0.5; E.final = false; if (E.roll) { p.input.throttle = 0; p.input.brake = 1; } return false; }
  E.roll = false; E.flew = goal; approach(p, deck, w, E); const where = deck ? 'the ship' : 'the runway'; if (!E.final) { if (goal || p.gearDown) E.say = f.z * E.d > 0.6 && E.left > 0 && E.left < 9500 && E.high > 0 && Math.abs(E.side_) < 150 + E.left * 0.3 ? 'Too high to land from here: fly past, turn round and come back lower' : `Line up with ${where} (yellow mark)`; return false; }
  const want = sp.vStall * (E.left > 5000 ? 2.1 : E.left > 2800 ? 1.6 : deck && E.left < 1500 ? 1.24 : 1.3); if (!E.mine) p.input.throttle = E.h < 12 && !deck || p.trapped ? 0 : clamp(0.45 + (want - p.ias) * 0.05, 0, 0.9); if (!E.mine && p.ias > want * 1.1) p.input.brake = 1;
  if (deck && !p.trapped && E.left < 60 && (E.h > 7 + Math.max(0, E.left) * 0.08 || -E.left + E.h / Math.max(2, -p.vel.y) * p.ias + p.ias * p.ias / 84 > 185)) E.over = 6;   // it would come down past the wires
  if (E.over > 0) { E.over -= dt; p.input.throttle = 1; p.input.brake = 0; E.bank = 0; E.slope = 0.12; E.say = 'Too high over the ship: climbing away, come round again'; return true; }
  if (!E.own && !E.mine) { if (E.left < 6000 && p.ias < sp.vStall * 2.7) p.gearDown = true; p.flapsDown = E.left < 2800 && p.ias < sp.vStall * (p.flapsDown ? 2 : 1.75); }
  q.copy(w).sub(p.pos).normalize(); const yaw = Math.atan2(q.x, -q.z), pitch = Math.asin(clamp(q.y, -1, 1)), head = Math.atan2(f.x, -f.z), most = Math.min(E.left > 1800 ? 1.05 : 0.6, Math.acos(clamp(1.3 * (sp.vStall / Math.max(p.ias, 1)) ** 2, 0.5, 0.99)));
  let gy = wrap(yaw - head), slope = pitch, on = true;
  if (aim) { const my = wrap(aim.yaw - yaw), mp = aim.pitch - pitch; on = Math.hypot(my, mp) < 0.17 || (E.left < 2500 && Math.abs(my) < 0.3 && Math.abs(mp) < 0.25); if (!on) { gy = wrap(aim.yaw - head); slope = clamp(aim.pitch, -0.3, 0.6); } }   // ten degrees round the right way down count as the right way
  else { if (Math.abs(sx) > 0.18) { gy = sx * 0.5; on = false; } if (Math.abs(climb) > 0.18) { slope = climb * 0.3; on = false; } }
  E.bank = clamp(gy * 3, -most, most); E.slope = slope;
  const off = E.high > 12 + E.left * 0.03 ? 'Too high: ' + (aim ? 'point lower' : 'push down a little') : E.high < -8 - E.left * 0.02 ? 'Too low: ' + (aim ? 'point higher' : 'pull up a little') : Math.abs(E.side_) > 25 + E.left * 0.06 ? `Too far ${E.side_ * E.d < 0 ? 'right: steer left' : 'left: steer right'}` : '';
  E.say = E.mine && p.ias > want * 1.15 ? 'Too fast to land: let go of the throttle' : !on && off ? off : aim ? `Good: stay like this, and it comes down on ${where}` : 'Good: let go, and it comes down by itself'; return true;
}
/** L on the computer: the aircraft goes to the field or the ship and lands by itself, as on a phone. Again: his own hands. */
export function homing(p) { p.ez = p.ez?.auto ? null : { on: false, off: 0, auto: true, home: nearest(p), held: 0 }; return !!p.ez; }
function lead(p, t, r, out) { const s = r / Math.max(150, p.vel.length() + 60); return out.copy(t.pos).addScaledVector(t.vel, Math.min(s, 8) * 0.6).sub(p.pos).normalize(); }   // far off: toward where he is going
/** Rockets, bombs or guns on something on the ground. False: on the way out for another go. */
function attack(p, B, t, r, out) {
  const E = p.ez, k = p.weapon, flat = Math.hypot(out.x, out.z) * r, h = p.pos.y - t.pos.y, jet = !p.spec.power; p.forward(f); const ahead = (out.x * f.x + out.z * f.z) / (Math.hypot(out.x, out.z) * Math.hypot(f.x, f.z) || 1);
  if (E.past && ((flat > (jet ? 3300 : 2300) && (flat > 7000 || Math.min(room(p, 1), room(p, -1)) < 0)) || (ahead > 0.9 && flat > (jet ? 1900 : 1300)))) E.past = false;   // back only where there is room to turn round
  if (!E.past && (flat < (k === 'bomb' && p.stores.bomb > 0 ? 60 : (jet ? 700 : 420) + h * 0.3) || (ahead < 0.2 && flat < (jet ? 1900 : 1300)))) { E.past = true; E.out = null; }
  if (E.past) { E.way = gap(p, B, E.out ??= Math.atan2(p.vel.x, -p.vel.z)); const dx = Math.sin(E.way), dz = -Math.cos(E.way), v = Math.hypot(p.vel.x, p.vel.z) || 1; out.set(dx, clamp(Math.max(over(p, dx, dz, 200), over(p, p.vel.x / v, p.vel.z / v, 150), (t.pos.y + 450 - p.pos.y) / 1500), -0.2, 0.6), dz).normalize(); return false; }   // past him: out of reach of his guns first, a little to the side, and round again from there
  const y = gap(p, B, Math.atan2(out.x, -out.z), flat - 900); let e;
  if (k === 'bomb' && p.stores.bomb > 0) e = clamp((t.pos.y + 330 - p.pos.y) / Math.max(700, flat * 0.5), -0.3, 0.3);   // level over him, high enough to be clear of the burst
  else if (flat > 2600 || (flat > 1500 && h < 150)) e = clamp((t.pos.y + 450 - p.pos.y) / 1500, -0.3, 0.3);            // in at 450 m, then down at him
  else { e = Math.asin(clamp(out.y, -1, 1)); DROP.kind = 'rocket'; DROP.pos = p.pos; if (k === 'rocket' && p.stores.rocket > 0) { DROP.vel.copy(p.vel).addScaledVector(f, 25); const s = B.fall(DROP, q2); e += clamp(Math.asin(clamp(out.y, -1, 1)) - Math.atan2(q2.y - p.pos.y, Math.hypot(q2.x - p.pos.x, q2.z - p.pos.z)) - (Math.asin(clamp(out.y, -1, 1)) - Math.asin(clamp(f.y, -1, 1))), 0, 0.06) * (s > 0 ? 1 : 0); } }
  e = Math.max(e, Math.atan(over(p, Math.sin(y), -Math.cos(y), 120, flat - 900)));   // over the hills between here and there
  out.set(Math.sin(y) * Math.cos(e), Math.sin(e), -Math.cos(y) * Math.cos(e)); return true;
}
const q2 = new V(), rf = new V();
/** The throttle, 0 to 1. */
export function power(p, B, S) {
  const E = p.ez ??= { on: false, off: 0 }, sp = p.spec, v = p.vel.length(), t = p.target, trim = want => clamp(0.45 + (want - p.ias) * 0.05, 0, 0.9);
  if (p.trapped) return 0; if (p.onGround) return E.go ? 1 : 0; if (E.up > 0 && p.agl < 90) return 1;
  if (E.kind === 'land' && E.on) return E.final && p.agl < 12 ? 0 : !E.final && E.steep ? 1 : trim(E.final ? sp.vStall * (p.gearDown ? 1.3 : E.line ? 1.5 : 1.9) : sp.vStall * 1.75);
  if (E.kind === 'ground' && E.r < 7000 && !E.past) return trim(sp.vStall * (sp.power ? 2.6 : 3.4));   // slow enough to aim and to come round again close by
  if (E.kind === 'way') return trim(sp.power ? 400 : 235);
  if (E.kind === 'gate' && E.on && E.aim && E.aim.angleTo(p.forward(f)) > 0.5 && p.ias > sp.vStall * Math.sqrt(sp.gMax) * 1.05) return 0.2;
  if (E.kind === 'air' && E.on && !E.rest) B.tight(p, E.turn);   // only for a thumb that pushes after him: let go and he comes round too, but wide. Here and not in course(): late(), which comes between the two, opens the throttle again
  if (E.kind === 'air' && t?.alive && E.r < 1100 && E.on && p.ias > sp.vStall * 1.5) { const gap = E.r - (t.spec.bomber ? 380 : sp.power ? 130 : 260), shut = f.copy(t.pos).sub(p.pos).normalize().dot(q.copy(p.vel).sub(t.vel)); return clamp(0.75 + (gap * 0.22 - shut) * 0.03, 0, 1); }   // close behind him: the same speed, not past him
  return B.aircraft.some(a => a.alive && !a.waiting && a.team !== p.team) || S.race || E.past || E.kind === 'gate' || p.agl < 250 ? 1 : 0.85;
}
/** Wheels and flaps. Says what it has moved: 'up', 'down' or ''. */
export function wheels(p, S) {
  const E = p.ez ??= { on: false, off: 0 }; if (p.onGround) { E.air = 0; return ''; } if ((E.air = (E.air || 0) + 1 / 60) > 5) E.go = false;
  const down = E.kind === 'land' && E.final && E.left < 5200 && E.line && p.ias < p.spec.vStall * 2.7; if (E.final) p.flapsDown = E.left < 2600 && p.ias < p.spec.vStall * (p.flapsDown ? 2 : 1.75);   // let down faster than that they lift it off the slope and it climbs; with flaps down it cannot come down the hillside steeply enough
  if (down && !p.gearDown) { p.gearDown = true; return 'down'; }
  if (!down && p.gearDown && E.air > 1.5 && p.agl > 12 && p.vel.y > 1 && !(E.kind === 'land' && E.final)) { p.gearDown = p.flapsDown = false; return 'up'; } return '';
}
/** The guns would strike what is chosen now. `pushed`: the stick is off its middle. They fire by themselves only for a pilot who flies: IDLE seconds after his last push they keep quiet and the display asks for it (`mute`), or a level is won by nobody. Nor at a fighter who comes straight at him (`nose`): two aces went down in 36 s to a thumb that only lay there. */
const IDLE = 10, met = (p, B) => { const t = p.target; if (!t?.alive || t.team === p.team || p.onGround || p.ammo <= 0) return false; const d = t.pos.distanceTo(p.pos); if (!t.spec) return d < 1000 && f.copy(t.pos).sub(p.pos).angleTo(p.forward(q)) < 0.012 + 3 / d;
  return d < 1100 && !(p.veil > 0.8) && B.solve(p, f).angleTo(p.forward(q)) < (p.aimHelp || 0) + t.spec.radius * 0.6 / d; };
export function shot(p, B, pushed, dt) { const E = p.ez, on = met(p, B); E.away = pushed ? 0 : (E.away ?? 99) + dt; const idle = E.away > IDLE, t = p.target; E.nose = !!t?.alive && !!t.spec && !t.spec.bomber && t.forward(w).dot(p.forward(q)) < -0.5; E.mute = idle && !!p.target?.alive && !!p.target.spec && p.target.pos.distanceTo(p.pos) < 1600; return on && !idle && !E.nose; }
/** The weapon that fits the mark: missiles for aircraft, rockets and then bombs for the ground (bombs first for whatever is large). */
export function fits(p) { const t = p.target; if (!t?.alive) return p.weapon; if (t.spec) return p.spec.stores.aam ? 'aam' : p.weapon; const s = p.stores, big = (t.hp || 0) > 120; return (big ? ['bomb', 'rocket'] : ['rocket', 'bomb']).find(k => s[k] > 0) || p.weapon; }
/** Who is chosen when nobody is, and once more when the orders change: whoever they name, the nearest to the nose first; anybody else only when none of those is left. An ace who comes at him after the last hangar is not to be looked for behind a missile site. Call it every step. */
export function pick(p, B, S) {
  const E = p.ez ??= { on: false, off: 0 }, lost = !p.target?.alive; if (!lost && E.order === S.current) return;
  const o = S.objectives[S.current], tag = o?.type === 'destroyAir' || o?.type === 'destroyGround' ? o.arg : null; let best = null, least = 1e9; p.forward(f);
  // the radar early: without it their missile sites are blind
  if (tag) for (const list of [B.aircraft, B.ground]) for (const t of list) if (t.alive && t.tag === tag && !t.waiting && !t.parent) { q.copy(t.pos).sub(p.pos); const d = q.length(), k = q.angleTo(f) + d / 20000 - (t.kind === 'radar' ? 0.15 : 0);  if (k < least) { least = k; best = t; } }
  if (o && (!tag || best)) E.order = S.current; if (best) p.target = best; else if (lost) B.cycleTarget(p, false);
}
/** In how many seconds a rocket or bomb let go now would strike something; 0: it would not. */
function strikes(p, B) { DROP.kind = p.weapon; DROP.pos = p.pos; DROP.vel.copy(p.vel); if (p.weapon === 'rocket') DROP.vel.addScaledVector(p.forward(f), 25); else DROP.vel.addScaledVector(w.set(0, -1, 0).applyQuaternion(p.quat), 4); const s = B.fall(DROP, q2); return B.under(q2, p.weapon, p.team, s) ? s : 0; }
/** On the way in to something on the ground with something to drop on it. far: metres. */
const run = (p, far) => { const E = p.ez; return !!E && E.on && E.kind === 'ground' && !E.past && E.r < far; }, LOAD = { rocket: 95, bomb: 280 };
/** Too close to a target for a bomb: one let go now would come down behind him. */
export function late(p, B) { if (p.weapon !== 'bomb' || !p.target?.alive || p.target.spec || strikes(p, B)) return false; const t = p.target.pos; return Math.hypot(q2.x - p.pos.x, q2.z - p.pos.z) > Math.hypot(t.x - p.pos.x, t.z - p.pos.z); }
/** Fire would do some good now: a missile is locked, or a rocket or bomb would strike, now or by itself in a few seconds. The button lights up. */
export function ready(p, B) {
  if (p.onGround || !p.alive || !(p.stores[p.weapon] > 0)) return false; if (p.weapon === 'aam') return p.lock >= 1 && !B.missiles.some(m => m.owner === p && m.target === p.target);
  const E = p.ez; if (E?.sent > 0 && E.goal === p.target) return false; return E?.on && E.kind === 'ground' ? run(p, p.weapon === 'bomb' ? 3600 : 2600) && !late(p, B) : strikes(p, B) > 0;   // enough for him is on its way
}
/** What Fire does. Asked for too early, a missile waits for its lock and a rocket or bomb for the moment it would strike, and then goes by itself: a bomb from a jet has half a second in which it hits, and no thumb finds that. Asked for too late, it goes on the next pass. One press lets go as many as the target needs. asked: Fire was pressed this step. */
export function fire(p, asked, dt, B) { const E = p.ez, t = p.target, seek = p.weapon === 'aam' && p.stores.aam > 0 && !!t?.spec; if (E.sent > 0) E.sent -= dt;
  if (LOAD[p.weapon] && p.stores[p.weapon] > 0 && E.kind === 'ground' && t?.alive) { 
    if (asked && E.sent > 0 && E.goal === t) return false;   // enough for him is on its way: a second tap would only waste the next load
    if (asked) { if (!E.past && !run(p, 7000)) return true; E.wait = 1; E.sent = 0; E.goal = t; E.need = Math.ceil(t.hp / LOAD[p.weapon]) + (p.weapon === 'rocket' ? 1 : 0); } if (!(E.wait > 0) || E.goal !== t) { E.wait = 0; return false; }
    const secs = E.past || p.fireT > dt ? 0 : strikes(p, B); const was = E.miss ?? 1e9, miss = E.miss = secs ? Math.hypot(q2.x - t.pos.x, q2.z - t.pos.z) : undefined; if (!secs || (p.weapon === 'bomb' && E.need < 2 && miss > 20 && miss < was)) return false;   // a single bomb not at the first moment it would do some harm, but at the best
    if (--E.need <= 0) { E.wait = 0; E.sent = secs + 1.5; } return true; }
  if (!seek) { E.wait = 0; return asked; }
  if (asked) E.wait = 2.5; else if (E.wait > 0) E.wait -= dt; if (!(E.wait > 0) || p.lock < 1) return false; E.wait = 0; return true; }
/** Fire on a mouse button, a key or a gamepad: no finger finds a bomb's half second either, so what was asked for too early or too late waits here as well. Nobody says what the run is where course() does not fly, so it is judged by where the target lies. */
export function drop(p, asked, dt, B) { const E = p.ez ??= { on: false, off: 0 }, t = p.target, { kind, on, past, r } = E; E.kind = t?.alive && !t.spec && t.team !== p.team && !p.onGround ? 'ground' : ''; E.on = E.tell = true; if (E.kind) { q.copy(t.pos).sub(p.pos); E.r = q.length(); E.past = q.dot(p.forward(f)) < 0; } let go = fire(p, asked, dt, B); E.next = !!E.kind && (E.past || late(p, B)); if (E.next && t.kind === 'tunnel' && (E.wait > 0 || asked) && (E.past || E.r < 600)) go = true;   // the doors in the fjord have no next pass: what was asked for goes, and if it misses his wingman breaks them
  E.kind = kind; E.on = on; E.past = past; E.r = r; return go; }
/** The field or the ship, whichever is nearer: where the Land button sends him. */
export const nearest = p => Math.hypot(p.pos.x - C.x, p.pos.z - C.z) < Math.hypot(p.pos.x - HOME.x, p.pos.z - HOME.z) ? 'deck' : 'field';
