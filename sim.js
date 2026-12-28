// Flight model. One Aircraft class flies every plane in the game, player or AI, from the same stick inputs.
// Body axes: forward -z, up +y, right +x. SI units throughout.
import { Vector3, Quaternion, Euler } from 'three';

export const G = 9.81;
export const airDensity = y => 1.225 * Math.exp(-Math.max(0, y) / 8500);
export const soundSpeed = y => 340 - 0.0041 * Math.min(Math.max(y, 0), 11000);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const KT = 1.94384, FT = 3.28084;

// Numbers are in the range of real aircraft of each class; the designs themselves are made up.
export const SPECS = {
  peregrine: { name: 'KJ-7 Peregrine', role: 'Light fighter', era: 'jet', model: 'peregrine', mass: 9600, S: 28, cla: 3.9, alphaStall: 0.40, cd0: 0.020, k: 0.115,
    tMil: 78e3, tAb: 128e3, gMax: 9, rollRate: 4.4, wn: 5.5, fbw: true, gearH: 1.9, groundPitch: 0, sinkLimit: 6.5, radius: 7, hp: 100,
    gun: { rate: 60, speed: 1030, dmg: 7, ammo: 510, spread: 0.004, ports: [[0.9, 0.3, -3]] }, stores: { aam: 4, rocket: 14, bomb: 2 }, flares: 30 },
  condor: { name: 'KJ-12 Condor', role: 'Heavy fighter', era: 'jet', model: 'condor', mass: 20500, S: 58, cla: 3.7, alphaStall: 0.44, cd0: 0.021, k: 0.11,
    tMil: 150e3, tAb: 250e3, gMax: 8.5, rollRate: 3.4, wn: 4.6, fbw: true, gearH: 2.3, groundPitch: 0, sinkLimit: 6.5, radius: 9.5, hp: 140,
    gun: { rate: 28, speed: 880, dmg: 15, ammo: 300, spread: 0.004, ports: [[1.3, 0.5, -4]] }, stores: { aam: 6, rocket: 28, bomb: 4 }, flares: 48 },
  swift: { name: 'P-9 Swift', role: 'Turn fighter', era: 'prop', model: 'swift', mass: 3050, S: 22.5, cla: 4.7, alphaStall: 0.275, cd0: 0.0215, k: 0.062,
    power: 1150e3, tStatic: 15e3, eta: 0.8, gMax: 7.5, rollRate: 1.9, wn: 4.2, fbw: false, gearH: 1.55, groundPitch: 0.2, sinkLimit: 5, radius: 5.5, hp: 100,
    gun: { rate: 70, speed: 760, dmg: 3.2, ammo: 2400, spread: 0.006, ports: [[2.1, -0.2, -1], [-2.1, -0.2, -1], [2.6, -0.2, -1], [-2.6, -0.2, -1]] }, stores: { aam: 0, rocket: 6, bomb: 1 }, flares: 0 },
  marlin: { name: 'P-14 Marlin', role: 'Heavy fighter-bomber', era: 'prop', model: 'marlin', mass: 4700, S: 27.5, cla: 4.5, alphaStall: 0.265, cd0: 0.0205, k: 0.068,
    power: 1650e3, tStatic: 21e3, eta: 0.8, gMax: 7.5, rollRate: 2.5, wn: 3.8, fbw: false, gearH: 1.7, groundPitch: 0.2, sinkLimit: 5, radius: 6, hp: 135,
    gun: { rate: 40, speed: 850, dmg: 8.5, ammo: 720, spread: 0.005, ports: [[2.2, -0.2, -1], [-2.2, -0.2, -1]] }, stores: { aam: 0, rocket: 10, bomb: 2 }, flares: 0 }
};
// Bombers reuse a fighter's shape at a larger size, with gentler flying.
SPECS.jetBomber = { ...SPECS.condor, name: 'KB-30 Albatross', role: 'Bomber', bomber: true, scale: 1.9, mass: 62000, S: 165, tMil: 300e3, tAb: 300e3, gMax: 3, rollRate: 0.8, wn: 2, radius: 17, hp: 330,
  gun: { rate: 12, speed: 850, dmg: 5, ammo: 9999, spread: 0.02, ports: [[0, 0, 0]] }, stores: { aam: 0, rocket: 0, bomb: 0 }, flares: 20 };
SPECS.propBomber = { ...SPECS.marlin, name: 'B-21 Pelican', role: 'Bomber', bomber: true, scale: 2.1, mass: 21000, S: 125, power: 5200e3, tStatic: 70e3, gMax: 3, rollRate: 0.6, wn: 1.8, radius: 13, hp: 280,
  gun: { rate: 10, speed: 760, dmg: 3, ammo: 9999, spread: 0.022, ports: [[0, 0, 0]] }, stores: { aam: 0, rocket: 0, bomb: 0 }, flares: 0 };
for (const s of Object.values(SPECS)) s.vStall = Math.sqrt(2 * s.mass * G / (1.225 * s.S * s.cla * s.alphaStall));

const fwd = new Vector3(), up = new Vector3(), right = new Vector3(), vhat = new Vector3(), ldir = new Vector3(), acc = new Vector3();
const dq = new Quaternion(), qi = new Quaternion(), eul = new Euler(), d = new Vector3();

export class Aircraft {
  constructor(spec, team) {
    this.spec = spec; this.team = team;
    this.pos = new Vector3(); this.vel = new Vector3(); this.quat = new Quaternion(); this.omega = new Vector3();
    this.input = { pitch: 0, roll: 0, yaw: 0, throttle: 0.8, brake: 0 };
    this.stick = { pitch: 0, roll: 0, yaw: 0 };
    this.reset();
  }
  reset() {
    const s = this.spec;
    Object.assign(this, { thr: 0.8, gearDown: false, gear: 0, flaps: 0, flapsDown: false, hp: s.hp, alive: true, onGround: false, alpha: 0, beta: 0, g: 1, ias: 0, mach: 0,
      agl: 1000, ammo: s.gun.ammo, stores: { ...s.stores }, flares: s.flares, gunHeat: 0, airTime: 9, trapped: false, cat: false, crashed: null, touchdown: null, ab: 0 });
    this.omega.set(0, 0, 0);
  }
  place(x, y, z, heading, speed, pitch = 0) {
    this.pos.set(x, y, z);
    this.quat.setFromEuler(eul.set(pitch, -heading, 0, 'YXZ'));
    this.vel.set(0, 0, -speed).applyQuaternion(this.quat);
    return this;
  }
  get heading() { fwd.set(0, 0, -1).applyQuaternion(this.quat); return (Math.atan2(fwd.x, -fwd.z) + Math.PI * 2) % (Math.PI * 2); }
  forward(out) { return out.set(0, 0, -1).applyQuaternion(this.quat); }

  // env.surface(x, z) -> { h, kind } with kind runway | deck | ground | water
  step(dt, env) {
    const s = this.spec, q = this.quat, v = this.vel, inp = this.input;
    if (!this.alive) { // wreck: falls and tumbles until it hits
      if (this.crashed) return;
      v.y -= G * dt; v.multiplyScalar(1 - 0.15 * dt); this.pos.addScaledVector(v, dt);
      q.multiply(dq.setFromAxisAngle(d.set(0.3, 0.1, 0.94).normalize(), 2.2 * dt));
      const sf = env.surface(this.pos.x, this.pos.z);
      if (this.pos.y < sf.h + 1 && !this.crashed) { this.crashed = sf.kind; this.pos.y = sf.h + 1; v.set(0, 0, 0); }
      return;
    }
    fwd.set(0, 0, -1).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q); right.set(1, 0, 0).applyQuaternion(q);
    const V = v.length(), u = v.dot(fwd), w = v.dot(up), sd = v.dot(right);
    const rho = airDensity(this.pos.y), qbar = 0.5 * rho * V * V, a0 = soundSpeed(this.pos.y);
    const alpha = V > 2 ? Math.atan2(-w, u) : 0, beta = V > 2 ? Math.asin(clamp(sd / V, -1, 1)) : 0;
    const alphaDot = (alpha - this.alpha) / dt, betaDot = (beta - this.beta) / dt;
    this.alpha = alpha; this.beta = beta; this.mach = V / a0; this.ias = V * Math.sqrt(rho / 1.225);
    const dmg = this.hp < s.hp * 0.3 ? 0.6 : this.hp < s.hp * 0.6 ? 0.85 : 1; // battle damage costs performance

    // Controls move at a finite rate; gear and flaps take time.
    const k = Math.min(1, 7 * dt);
    this.stick.pitch += (clamp(inp.pitch, -1, 1) - this.stick.pitch) * k;
    this.stick.roll += (clamp(inp.roll, -1, 1) - this.stick.roll) * k;
    this.stick.yaw += (clamp(inp.yaw, -1, 1) - this.stick.yaw) * k;
    this.thr += clamp(clamp(inp.throttle, 0, 1) - this.thr, -dt * (s.power ? 1.2 : 0.55), dt * (s.power ? 1.2 : 0.55));
    this.gear = clamp(this.gear + (this.gearDown ? dt : -dt) / 2.5, 0, 1);
    this.flaps = clamp(this.flaps + (this.flapsDown ? dt : -dt) / 2, 0, 1);

    // Lift, drag, side force.
    const as = s.alphaStall, ae = alpha + this.flaps * 0.1, over = Math.abs(ae) - as;
    let CL = s.cla * ae, post = 0;
    if (over > 0) { post = clamp(over / 0.3, 0, 1); const peak = Math.sign(ae) * s.cla * as; CL = peak * (1 - 0.35 * post) * (1 - post) + 0.9 * Math.sin(2 * ae) * post; }
    const wave = clamp((this.mach - (s.power ? 0.68 : 0.9)) / 0.22, 0, 1);
    const CD = s.cd0 * (1 + wave * (s.power ? 9 : 1.6)) + s.k * CL * CL + this.gear * 0.022 + this.flaps * 0.035 + (this.onGround ? 0 : inp.brake * 0.07) + post * 1.2 * Math.sin(ae) ** 2 + (1 - dmg) * 0.03;
    acc.set(0, -G, 0);
    if (V > 1) {
      vhat.copy(v).divideScalar(V);
      ldir.crossVectors(right, vhat).normalize();
      const f = qbar * s.S / s.mass;
      acc.addScaledVector(ldir, f * CL).addScaledVector(vhat, -f * CD).addScaledVector(right, -f * 0.9 * beta);
    }
    // Thrust.
    let T;
    if (s.power) T = Math.min(s.tStatic * this.thr, s.eta * s.power * this.thr * Math.pow(rho / 1.225, 0.8) / Math.max(V, 1));
    else { this.ab = clamp((this.thr - 0.9) / 0.1, 0, 1); T = (s.tMil * Math.min(this.thr / 0.9, 1) + (s.tAb - s.tMil) * this.ab) * Math.pow(rho / 1.225, 0.75) * (1 + 0.25 * this.mach); }
    acc.addScaledVector(fwd, T * dmg / s.mass);
    this.g = (acc.dot(up) + G * up.y) / G;

    // Pitch: the stick asks for an angle of attack; neutral stick holds the flight path. Jets have a limiter, props can be stalled.
    const auth = clamp(qbar / (0.5 * 1.225 * (1.15 * s.vStall) ** 2), 0.04, 1);
    const gPerRad = qbar * s.S * s.cla / (s.mass * G);
    // Hands off, the aircraft holds 1 g and eases back toward level flight, so letting go of the stick is always safe.
    const easeLevel = V > 20 ? clamp(-v.y / V * 1.5, -0.5, 0.6) * clamp(up.y, 0, 1) * (1 - Math.min(1, Math.abs(this.stick.pitch) * 3)) : 0;
    const aTrim = clamp((up.y + easeLevel) / Math.max(gPerRad, 0.2), -0.03, as * 0.75) - this.flaps * 0.1;
    const aMax = Math.min(s.fbw ? as * 0.93 : as * 1.14, s.gMax / Math.max(gPerRad, 0.01));
    const aMin = -Math.min(as * 0.5, 3 / Math.max(gPerRad, 0.01));
    const aCmd = this.stick.pitch >= 0 ? aTrim + this.stick.pitch * (aMax - aTrim) : aTrim + this.stick.pitch * (aTrim - aMin);
    const o = this.omega, wn = s.wn;
    o.x += ((wn * wn * (aCmd - alpha) - 1.5 * wn * alphaDot) * auth - 0.4 * o.x) * dt;
    // Yaw: the fin points the nose into the airflow; rudder asks for a few degrees of slip.
    o.y += ((-10 * (beta + this.stick.yaw * 0.14) - 4.5 * betaDot) * auth - 0.6 * o.y) * dt;
    // Roll: rate command, weaker when slow, weak and unstable beyond the stall.
    const stall = !s.fbw && over > 0 ? clamp(over / 0.08, 0, 1) : 0;
    const rollCmd = -this.stick.roll * s.rollRate * Math.min(1, auth * 1.3) * (1 - 0.6 * stall) * dmg + 1.2 * beta + stall * Math.sign(beta + o.y * 0.2 + 1e-4) * 1.6;
    o.z += (rollCmd - o.z) * Math.min(1, 6 * dt);

    v.addScaledVector(acc, dt);
    this.pos.addScaledVector(v, dt);
    const om = o.length();
    if (om > 1e-6) q.multiply(dq.setFromAxisAngle(d.copy(o).divideScalar(om), om * dt)).normalize();
    this.ground(dt, env, fwd, V);
  }

  ground(dt, env, f, V) {
    const s = this.spec, v = this.vel, sf = env.surface(this.pos.x, this.pos.z), scale = s.scale || 1;
    this.agl = this.pos.y - sf.h;
    const wheels = this.gear > 0.95, clear = (wheels ? s.gearH : 0.9) * scale;
    if (this.agl > clear) { if (this.onGround) { this.onGround = false; this.cat = false; } this.airTime += dt; this.trapped = false; return; }
    f.set(0, 0, -1).applyQuaternion(this.quat); right.set(1, 0, 0).applyQuaternion(this.quat);
    if (!this.onGround) { // touchdown
      const sink = -v.y, hard = sf.kind === 'runway' || sf.kind === 'deck';
      const bad = !wheels ? 'gear up' : sf.kind === 'water' ? 'water' : sink > s.sinkLimit ? 'too hard' : Math.abs(right.y) > 0.3 ? 'wing strike' : f.y < -0.12 ? 'nose first' : (!hard && V > 75) ? 'rough ground' : null;
      if (bad) { this.crash(bad === 'water' ? 'water' : 'ground', bad); return; }
      this.touchdown = { sink, kind: sf.kind, speed: V, x: this.pos.x, z: this.pos.z };
      if (sf.kind === 'deck' && this.airTime > 3 && V > 25) this.trapped = true; // arrestor wire
      this.onGround = true; this.airTime = 0;
    }
    this.pos.y = sf.h + clear; if (v.y < 0) v.y = 0;
    // Wheels: rolling drag, brakes, no sideways slip; nosewheel steers; wings level, nose within gear limits.
    const fwdSpeed = v.dot(f), side = v.dot(right);
    v.addScaledVector(right, -side * Math.min(1, 9 * dt));
    const mu = (sf.kind === 'ground' ? 0.1 : 0.025) + this.input.brake * 0.45 + (this.trapped ? 3.2 : 0);
    const dec = Math.min(Math.abs(fwdSpeed), mu * G * dt); v.addScaledVector(f, -Math.sign(fwdSpeed) * dec);
    if (this.cat && this.thr > 0.9 && V < 85) v.addScaledVector(f, 30 * dt); // catapult
    if (this.trapped && V < 1) this.trapped = false;
    let pitch = Math.asin(clamp(f.y, -1, 1));
    const sit = s.groundPitch * clamp(1 - (V - 15) / 15, 0, 1);
    const head = Math.atan2(f.x, -f.z) + this.stick.yaw * 0.6 * clamp(V / 4, 0, 1) * clamp(30 / Math.max(V, 1), 0.15, 1) * dt;
    if (pitch < sit) { pitch = sit; if (this.omega.x < 0) this.omega.x = 0; } else if (pitch > 0.3) { pitch = 0.3; if (this.omega.x > 0) this.omega.x = 0; }
    this.quat.setFromEuler(eul.set(pitch, -head, 0, 'YXZ')); this.omega.y = 0; this.omega.z = 0;
  }
  crash(kind, why) { this.hp = 0; this.alive = false; this.crashed = kind; this.crashWhy = why; this.vel.multiplyScalar(0.2); }
  damage(n) { if (!this.alive) return false; this.hp -= n; if (this.hp <= 0) { this.hp = 0; this.alive = false; return true; } return false; }
}

// Fly toward a world direction: roll until it is over the canopy, then pull. Used by AI pilots and by mouse aim.
export function steer(ac, dir, pull = 1, out = ac.input) {
  d.copy(dir).applyQuaternion(qi.copy(ac.quat).invert()); // body frame: x right, y up, z back
  const off = Math.acos(clamp(-d.z, -1, 1));
  right.set(1, 0, 0).applyQuaternion(ac.quat);
  const fine = 1 - clamp((off - 0.12) / 0.2, 0, 1); // 1 = nearly on: small corrections with wings near level
  const rollErr = Math.atan2(d.x, d.y);
  const coarseRoll = clamp(rollErr * 2.4, -1, 1), coarsePitch = Math.abs(rollErr) < 1.1 ? clamp(off * 3.5, 0, 1) : 0.12;
  const fineRoll = clamp(d.x * 9 + right.y * 1.2, -1, 1), finePitch = clamp(d.y * 9, -1, 1);
  out.roll = coarseRoll + (fineRoll - coarseRoll) * fine;
  out.pitch = (coarsePitch + (finePitch - coarsePitch) * fine) * pull;
  out.yaw = clamp(d.x * 5, -1, 1) * fine;
  return off;
}
