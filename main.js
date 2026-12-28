// Aviator: ties the flight and combat core to the picture, the controls, the menus and the sound.
// Rules run in fixed 1/60 s steps (control -> battle -> mission); drawing happens once per screen frame.
import * as THREE from 'three';
import { createStage } from './gfx.js';
import { createWorld, buildGroundUnit, burnOut } from './world.js';
import { buildAircraft, animateAircraft, buildCockpit } from './models.js';
import { createFx } from './fx.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { Battle } from './battle.js';
import { SPECS, steer, clamp, KT, FT } from './sim.js';
import { MISSIONS, SANDBOX, startMission, updateMission } from './missions.js';
import { HOME, terrainHeight } from './terrain.js';

const $ = id => document.getElementById(id), params = new URLSearchParams(location.search), TEST = params.has('test'), STEP = 1 / 60;
const view = $('view'), stage = createStage(view), { scene, camera, lens } = stage;
if (params.has('quality')) { stage.quality = +params.get('quality'); stage.lockQuality = true; }
const world = createWorld(scene), fx = createFx(scene, camera, stage.renderer), hud = createHud($('hud'), camera, lens), audio = createAudio(), battle = new Battle();
const ease = (dt, rate) => 1 - Math.exp(-rate * dt);
const store = { get() { try { return JSON.parse(localStorage.getItem('aviator.done')) || []; } catch { return []; } }, set(v) { try { localStorage.setItem('aviator.done', JSON.stringify(v)); } catch { /* private mode: progress lasts for this visit only */ } } };

const ui = { tab: 'campaign', mission: 0, aircraft: 'peregrine', enemies: 2, wingmen: 1, skill: 'veteran', start: 'runway', time: 'golden', done: store.get() };
let net = null, mode = 'menu', mission = null, player = null, paused = false, acc = 0, clock = 0, viewMode = 'chase', mouseAim = false, shake = 0, gLoc = 0, hintT = 0;
const crafts = [], groundMeshes = new Map(), gateMeshes = [], objects = new THREE.Group(); scene.add(objects);
const cockpits = { jet: buildCockpit(true), prop: buildCockpit(false) }; scene.add(camera); camera.add(cockpits.jet, cockpits.prop);
let slowmo = 0, killCam = null, radioT = 0;
const radio = (who, text, color = '#7cc4ff') => { if (radioT > 0) return; radioT = 2.2; hud.say(`${who}: ${text}`, color, 4); };
stage.onThunder = () => audio.thunder();
const aim = { yaw: 0, pitch: 0 }, aimDir = new THREE.Vector3(0, 0, -1), camDir = new THREE.Vector3(0, 0, -1), camUp = new THREE.Vector3(0, 1, 0);
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), rp = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- scene contents for the current battle
function populate() {
  objects.clear(); crafts.length = 0; groundMeshes.clear(); gateMeshes.length = 0; fx.clear(); hud.clear();
  for (const ac of battle.aircraft) { const group = buildAircraft(ac.spec.model, ac.team, ac.spec.scale || 1); objects.add(group); crafts.push({ ac, group }); }
  for (const g of battle.ground) { if (g.parent) continue; const m = buildGroundUnit(g.kind, g.team); m.position.copy(g.pos); m.position.y -= g.kind === 'ship' ? 0 : 2; objects.add(m); groundMeshes.set(g, m); }
  if (mission) mission.gates.forEach((g, i) => { // gates: glowing rings facing along the course
    const ring = new THREE.Mesh(new THREE.TorusGeometry(230, 5, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3, 0.6), fog: false, transparent: true, opacity: 0.9 }));
    ring.position.set(g.x, g.y, g.z); const prev = i ? mission.gates[i - 1] : { x: HOME.x, y: g.y, z: HOME.z }; ring.lookAt(prev.x, g.y, prev.z); objects.add(ring); gateMeshes.push(ring); });
}
function attract() { // behind the menu: the chosen aircraft and two wingmen circling the bay
  battle.reset(); mission = null; battle.era = SPECS[ui.aircraft].era;
  const sp = battle.era === 'jet' ? 190 : 105, lead = battle.addAircraft(ui.aircraft, 0, { mode: 'fighter' }).place(HOME.x + 2600, 520, HOME.z - 6500, 1.2, sp);
  lead.ai.patrol = { x: HOME.x + 1500, y: 520, z: HOME.z - 7500 };
  for (let i = 1; i <= 2; i++) { const w = battle.addAircraft(ui.aircraft, 0, { mode: 'fighter' }).place(lead.pos.x - 40 * i, 515, lead.pos.z + (i % 2 ? 35 : -35) * i, 1.2, sp); w.ai.leader = lead; w.ai.slot = i; }
  player = lead; stage.setTime(ui.tab === 'campaign' ? MISSIONS[ui.mission].time : ui.time); populate();
}
function fly() {
  const def = ui.tab === 'campaign' ? MISSIONS[ui.mission] : SANDBOX[ui.tab];
  mission = startMission(def, battle, ui.aircraft, { enemies: ui.enemies, wingmen: ui.wingmen, skill: ui.skill, start: ui.tab === 'free' ? ui.start : undefined });
  player = mission.player; stage.setTime(ui.tab === 'campaign' ? def.time : ui.time); populate();
  player.forward(a); aim.yaw = Math.atan2(a.x, -a.z); aim.pitch = 0; camDir.copy(a); viewMode = 'chase'; acc = 0; gLoc = 0; hintT = 0; paused = false;
  mode = 'fly'; $('menu').hidden = true; $('panel').hidden = true; $('hud').hidden = false;
  hud.say(def.title.toUpperCase(), '#ffb238', 6); hud.say(def.brief, '#fff', 9);
}
function toMenu() { mode = 'menu'; paused = false; $('panel').hidden = true; $('menu').hidden = false; $('hud').hidden = true; hud.clear(); document.exitPointerLock?.(); attract(); drawMenu(); }

// ---------------------------------------------------------------- input
const keys = new Set(), pressed = new Set(), mouse = { l: false, r: false, wheel: 0 }; let padWas = [];
addEventListener('keydown', e => { if (!e.repeat) { keys.add(e.code); pressed.add(e.code); } if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'].includes(e.code) && mode === 'fly') e.preventDefault(); audio.wake(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; });
view.addEventListener('mousedown', e => { if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; if (mode === 'fly' && !paused && !mouseAim) lockPointer(); });
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { mouse.wheel -= Math.sign(e.deltaY) * 0.08; }, { passive: true });
addEventListener('mousemove', e => { if (!mouseAim || paused) return; aim.yaw += e.movementX * 0.0019; aim.pitch = clamp(aim.pitch - e.movementY * 0.0019, -1.5, 1.5); });
function lockPointer() { try { const r = view.requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* refused: keyboard flying still works */ } }
document.addEventListener('pointerlockchange', () => { const was = mouseAim; mouseAim = document.pointerLockElement === view; if (was && !mouseAim && mode === 'fly' && !paused) pause(true); });

const down = (...k) => k.some(x => keys.has(x)) ? 1 : 0, hit = (...k) => k.some(x => pressed.has(x));
function control(dt) { // the player's hands on the aircraft, once per rules step
  const p = player; if (!p.alive || p.ai.mode !== 'player') return;
  const pad = [...(navigator.getGamepads?.() ?? [])].find(g => g), ax = i => { const v = pad?.axes[i] ?? 0; return Math.abs(v) > 0.12 ? v : 0; }, btn = i => pad?.buttons[i]?.pressed ?? false;
  const pitchK = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp') + ax(1), rollK = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + ax(0), yawK = down('KeyE') - down('KeyQ') + ax(2);
  if (mouseAim && !pitchK && !rollK) { aimDir.set(Math.sin(aim.yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), -Math.cos(aim.yaw) * Math.cos(aim.pitch)); steer(p, aimDir, 1); }
  else { p.input.pitch = clamp(pitchK, -1, 1); p.input.roll = clamp(rollK, -1, 1); p.input.yaw = 0; p.forward(aimDir); aim.yaw = Math.atan2(aimDir.x, -aimDir.z); aim.pitch = Math.asin(clamp(aimDir.y, -1, 1)); }
  p.input.yaw = clamp(p.input.yaw + yawK, -1, 1);
  p.input.throttle = clamp(p.input.throttle + (down('ShiftLeft', 'ShiftRight') - down('KeyZ') + (pad ? (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0) : 0)) * 0.7 * dt + mouse.wheel, 0, 1); mouse.wheel = 0;
  p.input.brake = down('KeyB') || btn(10) ? 1 : 0;
  p.trigger.gun = !!(down('Space') || (mouse.l && mouseAim) || btn(0)); p.trigger.fire = !!(down('Enter') || (mouse.r && mouseAim) || btn(1) || btn(2)); p.trigger.flare = !!(down('KeyX') || btn(4));
  if (!p.target || !p.target.alive) { if ((hintT += dt) > 0.5) { hintT = 0; battle.cycleTarget(p, false); } }
}
function switches() { // key and button presses that toggle something: handled once per frame, not once per rules step
  const p = player, pad = [...(navigator.getGamepads?.() ?? [])].find(g => g), tap = i => (pad?.buttons[i]?.pressed ?? false) && !padWas[i];
  if (p.alive && p.ai.mode === 'player') {
    if (hit('KeyG') || tap(13)) { p.gearDown = !p.gearDown; audio.gear(); } if (hit('KeyF') || tap(12)) p.flapsDown = !p.flapsDown;
    if (hit('KeyR') || tap(5)) { const list = ['aam', 'rocket', 'bomb'].filter(k => p.spec.stores[k]); p.weapon = list[(list.indexOf(p.weapon) + 1) % list.length]; }
    if (hit('KeyT', 'Tab') || tap(3)) battle.cycleTarget(p, true);
    if (hit('KeyC')) viewMode = viewMode === 'chase' ? 'cockpit' : 'chase';
  }
  if ((hit('KeyP', 'Escape') || tap(9)) && !paused) pause(true);
  if (hit('KeyM')) hud.say(audio.toggle() ? 'SOUND OFF' : 'SOUND ON');
  if (mission.offered && (hit('Enter') || tap(9))) mission.status = 'won';
  padWas = pad ? pad.buttons.map(x => x.pressed) : [];
}

// ---------------------------------------------------------------- per-frame: events, camera, effects
function events() {
  for (const e of battle.events) {
    const d = e.pos ? e.pos.distanceTo(camera.position) : 0;
    if (e.type === 'explosion') { fx.explosion(e.pos, e.size, e.water); audio.explosion(d); if (d < 600) shake = Math.max(shake, 1.2 * (1 - d / 600)); if (e.burn) fx.burn(e.pos, e.size, battle.time + 80); }
    else if (e.type === 'gun') { if (e.ac.pos.distanceTo(camera.position) < 2500) for (const port of e.ac.spec.gun.ports) fx.muzzle(a.set(port[0], port[1], port[2] - 1).multiplyScalar(e.ac.spec.scale || 1).applyQuaternion(e.ac.quat).add(e.ac.pos), e.ac.vel); if (e.ac === player) shake = Math.max(shake, 0.12); }
    else if (e.type === 'spark') { fx.spark(e.pos); if (e.on && e.on !== player && mode === 'fly' && d < 1500) audio.hit(); }
    else if (e.type === 'puff') fx.puff(e.pos, e.water);
    else if (e.type === 'hit') { lens.uFlash.value = 0.5; shake = Math.max(shake, 0.7); audio.hit(); }
    else if (e.type === 'launch') { if (d < 3000) audio.launch(); if (mode === 'fly' && e.kind === 'aam' && e.ac && e.ac !== player && e.ac.team === player.team) radio(e.ac.name, 'Fox two!'); }
    else if (e.type === 'flare') audio.flare();
    else if (e.type === 'flak') { if (d < 2500) audio.flak(); }
    else if (e.type === 'warn') hud.say('MISSILE LAUNCH', '#ff5a4a', 3);
    else if (e.type === 'gate') { audio.gate(e.last); gateMeshes[mission.gate - 1].visible = false; }
    else if (e.type === 'objective') { hud.say('✓ ' + e.text, '#7dff9c', 5); audio.good(); }
    else if (e.type === 'complete') hud.say('MISSION COMPLETE: ENTER TO FINISH, OR FLY HOME AND LAND', '#ffb238', 12);
    else if (e.type === 'kill' && mode === 'fly') { const v = e.victim, who = e.by ? (e.by.player ? 'You' : e.by.name) : null;
      if (v.player) hud.say(e.by ? `Shot down by ${e.by.name}` : 'You crashed', '#ff5a4a', 6);
      if (e.by === player && !v.player && v.spec && !net) { slowmo = 1.3; killCam = v; const w = battle.aircraft.find(o => o.alive && o.team === player.team && o !== player); if (w && Math.random() < 0.6) { radioT = 0; radio(w.name, ['Good kill, lead!', 'Splash one!', 'Nice shooting!'][Math.floor(Math.random() * 3)]); } }
      if (v.player) {} else if (who) hud.say(v.team === player.team ? `${v.name} is down` : `${who === 'You' ? 'Splash one!' : who + ':'} ${v.spec.name} destroyed${e.how === 'missile' ? ' by missile' : ''}`, v.team === player.team ? '#ff9a4a' : who === 'You' ? '#ffe14a' : '#7cc4ff');
      else hud.say(`${v.name || v.spec.name} crashed`, '#ccc'); }
    else if (e.type === 'groundkill') { const m = groundMeshes.get(e.g); if (m) burnOut(m); if (mode === 'fly' && e.by === player) hud.say(`${e.g.kind.toUpperCase()} destroyed`, '#ffe14a'); }
  }
  battle.events.length = 0;
}
function sync(alpha, dt) {
  for (const { ac, group } of crafts) { group.visible = !(ac.crashed && !ac.alive) && !(ac === player && viewMode === 'cockpit' && mode === 'fly' && ac.alive); group.position.copy(ac.pos).addScaledVector(ac.vel, ac.alive || !ac.crashed ? alpha : 0); group.quaternion.copy(ac.quat); animateAircraft(group, ac, dt); }
  for (const [g, m] of groundMeshes) { if (g.kind === 'truck' && g.alive) { m.position.copy(g.pos); m.position.y -= 2; m.rotation.y = -g.heading; } if (g.kind === 'aaa' && g.aim && g.alive) m.lookAt(g.aim.pos.x, m.position.y, g.aim.pos.z), m.rotateY(Math.PI); if (g.kind === 'radar' && g.alive) m.getObjectByName('dish').rotation.z += dt; }
  for (const r of gateMeshes) r.material.opacity = 0.65 + 0.3 * Math.sin(clock * 4);
}
function updateCamera(dt, alpha) {
  const p = player, entry = crafts.find(x => x.ac === p), len = (entry?.group.userData.len ?? 12) * (p.spec.scale || 1), speed = p.vel.length();
  rp.copy(p.pos).addScaledVector(p.vel, p.alive ? alpha : 0); p.forward(a);
  let fov = 58;
  if (mode === 'menu') { const ang = clock * 0.11 + 2.4; b.set(Math.sin(ang) * len * 1.9, len * (0.32 + 0.12 * Math.sin(clock * 0.07)), Math.cos(ang) * len * 1.9); camera.position.copy(rp).add(b.applyQuaternion(p.quat)); camera.up.copy(UP); camera.lookAt(rp); fov = 42; }
  else if (!p.alive) { camera.up.copy(UP); if (camera.position.distanceTo(rp) < 60) camera.position.addScaledVector(b.copy(camera.position).sub(rp).setY(0.4).normalize(), 20 * dt); camera.position.y = Math.max(camera.position.y, Math.max(0, terrainHeight(camera.position.x, camera.position.z)) + 6); camera.lookAt(rp); }
  else if (viewMode === 'cockpit') { const eye = entry.group.userData.eye; camera.position.copy(b.copy(eye).setY(eye.y - clamp((p.g - 1) * 0.012, -0.03, 0.09)).multiplyScalar(p.spec.scale || 1).applyQuaternion(p.quat)).add(rp); camera.quaternion.copy(p.quat); camera.rotateZ(clamp(p.omega.z * 0.03, -0.08, 0.08)); fov = 76; } // the head sinks under g and lags the roll
  else {
    const kc = slowmo > 0 && killCam, watch = kc || (keys.has('KeyV') && p.target && p.target.alive);
    if (watch) b.copy((kc || p.target).pos).sub(rp).normalize(); else if (mouseAim) b.copy(aimDir); else b.copy(a);
    camDir.lerp(b, ease(dt, mouseAim || watch ? 14 : 4.5)).normalize();
    camUp.copy(UP).lerp(c.set(0, 1, 0).applyQuaternion(p.quat), 0.14).normalize();
    const dist = len * 1.15 + 7 + speed * 0.012, h = len * 0.18 + 1.3;
    camera.position.copy(rp).addScaledVector(camDir, -dist).addScaledVector(UP, h);
    camera.position.y = Math.max(camera.position.y, Math.max(0, terrainHeight(camera.position.x, camera.position.z)) + 2.5);
    camera.up.copy(camUp); camera.lookAt(c.copy(rp).addScaledVector(camDir, 400).addScaledVector(UP, h));
    fov = 58 + clamp(speed / 380, 0, 1) * 12 + p.ab * 5;
  }
  shake = Math.max(0, shake - dt * 2.2); const s = shake + (mode === 'fly' && p.alive ? clamp((speed - 150) / 900, 0, 0.12) * (p.agl < 150 ? 2 : 1) + p.ab * 0.05 + Math.max(0, p.g - 6) * 0.04 : 0);
  if (s > 0) { camera.rotateX((Math.random() - 0.5) * 0.012 * s); camera.rotateY((Math.random() - 0.5) * 0.012 * s); camera.rotateZ((Math.random() - 0.5) * 0.02 * s); }
  const inPit = mode === 'fly' && viewMode === 'cockpit' && p.alive; cockpits.jet.visible = inPit && !p.spec.power; cockpits.prop.visible = inPit && !!p.spec.power;
  camera.fov += (fov - camera.fov) * ease(dt, 3); camera.near = viewMode === 'cockpit' && mode === 'fly' ? 1.2 : clamp(p.agl * 0.03, 2, 9); camera.updateProjectionMatrix();
  // The lens reacts: streaks at speed down low, grey-out under sustained g, red-out pushing over.
  const fly = mode === 'fly' && p.alive;
  lens.uBlur.value += ((fly ? clamp((speed - 70) / 330, 0, 1) * (0.45 + 0.55 * clamp(1 - p.agl / 900, 0, 1)) : 0.1) - lens.uBlur.value) * ease(dt, 2);
  gLoc = clamp(gLoc + (fly ? (p.g > 8 ? (p.g - 8) * 0.14 : -0.6) : -1) * dt, 0, 1); lens.uG.value = gLoc;
  lens.uRed.value += ((fly && p.g < -1.6 ? clamp((-p.g - 1.6) / 2, 0, 1) : 0) - lens.uRed.value) * ease(dt, 3); lens.uFlash.value = Math.max(0, lens.uFlash.value - dt * 2.5);
}

// ---------------------------------------------------------------- flow: pause, results, menu
function pause(on) { paused = on; if (on) { document.exitPointerLock?.(); card('PAUSED', mission.def.brief, '', [['RESUME', () => { pause(false); lockPointer(); }, true], ['RESTART', fly], ['MENU', toMenu]]); } else $('panel').hidden = true; }
function card(title, text, stats, buttons, bad) {
  $('cardTitle').textContent = title; $('cardTitle').className = bad ? 'bad' : ''; $('cardText').textContent = text; $('cardStats').textContent = stats;
  const row = $('cardRow'); row.textContent = ''; for (const [label, fn, main] of buttons) { const bt = document.createElement('button'); bt.className = 'btn' + (main ? ' main' : ''); bt.textContent = label; bt.onclick = () => { audio.wake(); fn(); }; row.append(bt); }
  $('panel').hidden = false; row.firstElementChild?.focus();
}
function finish() {
  mode = 'result'; document.exitPointerLock?.(); const won = mission.status === 'won', p = player, L = mission.landing;
  const stats = [`Time ${Math.floor(mission.time / 60)}:${String(Math.floor(mission.time % 60)).padStart(2, '0')}`, `Air kills ${p.kills}   Ground kills ${p.groundKills || 0}`, L ? `Touchdown ${(L.sink * FT * 60).toFixed(0)} ft/min at ${(L.speed * KT).toFixed(0)} kts: ${L.sink < 1.5 ? 'greased it' : L.sink < 3 ? 'good' : 'firm'}` : ''].filter(Boolean).join('\n');
  const campaign = ui.tab === 'campaign', next = campaign && won && ui.mission + 1 < MISSIONS.length;
  if (campaign && won && !ui.done.includes(mission.def.id)) { ui.done.push(mission.def.id); store.set(ui.done); }
  won ? audio.good() : audio.bad();
  card(won ? 'MISSION COMPLETE' : 'MISSION FAILED', won ? (campaign && !next ? 'Campaign complete. The sky is yours.' : 'Good work.') : mission.why, stats,
    [...(next ? [['NEXT MISSION', () => { ui.mission++; fly(); lockPointer(); }, true]] : []), [won ? 'FLY AGAIN' : 'RETRY', () => { fly(); lockPointer(); }, !next], ['MENU', toMenu]], !won);
}

// ---------------------------------------------------------------- menu (DOM)
const bar = v => `<u style="width:${Math.round(clamp(v, 0.08, 1) * 100)}%"></u>`;
function drawMenu() {
  document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', t.dataset.tab === ui.tab));
  const list = $('missions'); list.textContent = ''; list.hidden = ui.tab !== 'campaign';
  MISSIONS.forEach((m, i) => { const bt = document.createElement('button'); bt.className = 'item'; bt.setAttribute('aria-pressed', i === ui.mission);
    bt.innerHTML = `<b>${String(i + 1).padStart(2, '0')}</b><span>${m.title}</span><i>${ui.done.includes(m.id) ? '✓ DONE' : ''}</i>`; bt.onclick = () => { ui.mission = i; attract(); drawMenu(); }; list.append(bt); });
  const o = $('options'); o.textContent = '';
  const chips = (label, key, vals) => { const s = document.createElement('span'); s.className = 'label'; s.textContent = label; o.append(s); for (const [val, text] of vals) { const bt = document.createElement('button'); bt.className = 'chip'; bt.textContent = text; bt.setAttribute('aria-pressed', ui[key] === val); bt.onclick = () => { ui[key] = val; if (key === 'time') attract(); drawMenu(); }; o.append(bt); } };
  const stepper = (label, key, lo, hi) => { const s = document.createElement('span'); s.className = 'step'; s.innerHTML = `<span class="label">${label}</span><button aria-label="fewer ${label}">−</button><b>${ui[key]}</b><button aria-label="more ${label}">+</button>`; const [m, pl] = s.querySelectorAll('button'); m.onclick = () => { ui[key] = Math.max(lo, ui[key] - 1); drawMenu(); }; pl.onclick = () => { ui[key] = Math.min(hi, ui[key] + 1); drawMenu(); }; o.append(s); };
  if (ui.tab === 'instant') { stepper('Enemies', 'enemies', 1, 8); stepper('Wingmen', 'wingmen', 0, 7); chips('Skill', 'skill', [['rookie', 'Rookie'], ['veteran', 'Veteran'], ['ace', 'Ace']]); }
  if (ui.tab === 'free') chips('Start', 'start', [['runway', 'Runway'], ['carrier', 'Carrier'], ['air', 'In the air']]);
  if (ui.tab !== 'campaign') chips('Sky', 'time', [['golden', 'Golden hour'], ['day', 'Midday'], ['dusk', 'Dusk'], ['storm', 'Overcast']]);
  const pl = $('planes'); pl.textContent = '';
  for (const key of ['peregrine', 'condor', 'swift', 'marlin']) { const s = SPECS[key], bt = document.createElement('button'); bt.className = 'plane'; bt.setAttribute('aria-pressed', key === ui.aircraft);
    const top = s.power ? 0.36 : 0.62 + (s.tAb / s.mass - 12) * 0.08;
    bt.innerHTML = `<strong>${s.name}</strong><span>${s.era === 'jet' ? 'Jet' : 'Propeller'} · ${s.role}</span><div class="bars">SPEED${bar(top)}TURN${bar(s.rollRate / 5 + (s.power ? 0.3 : 0))}ARMOUR${bar(s.hp / 150)}GUNS${bar(s.gun.rate * s.gun.dmg / 450)}</div>`;
    bt.onclick = () => { ui.aircraft = key; attract(); drawMenu(); }; pl.append(bt); }
  const def = ui.tab === 'campaign' ? MISSIONS[ui.mission] : SANDBOX[ui.tab]; $('briefTitle').textContent = def.title; $('brief').textContent = def.brief;
}
document.querySelectorAll('.tab').forEach(t => t.onclick = () => { ui.tab = t.dataset.tab; attract(); drawMenu(); });
$('fly').onclick = () => { audio.wake(); fly(); lockPointer(); };

// ---------------------------------------------------------------- the loop
function advance(dt) {
  clock += dt; radioT -= dt; if (slowmo > 0) { slowmo -= dt; dt *= 0.3; } // the kill camera runs the world at a third speed
  if (mode === 'fly' && !paused) switches();
  const running = (mode === 'fly' && !paused) || mode === 'menu' || mode === 'result';
  if (running) { acc += Math.min(dt, 0.1); while (acc >= STEP) { if (mode === 'fly') control(STEP); battle.step(STEP); if (mission && mode === 'fly') updateMission(mission, STEP); acc -= STEP; } }
  if (mode === 'fly' && mission.status !== 'running') finish();
  pressed.clear();
  const alpha = running ? acc : 0, p = player;
  events(); sync(alpha, dt); updateCamera(dt, alpha); world.update(camera.position, camera.position.y - Math.max(0, terrainHeight(camera.position.x, camera.position.z)), clock); fx.update(running ? dt : 0, battle, crafts);
  if (mode === 'fly' || mode === 'result') {
    const pullUp = p.alive && !p.onGround && !p.gearDown && p.pos.y + p.vel.y * 4 < Math.max(0, terrainHeight(p.pos.x + p.vel.x * 4, p.pos.z + p.vel.z * 4)) + 25;
    const stall = p.alive && !p.onGround && (p.ias < p.spec.vStall * 1.08 || (!p.spec.fbw && p.alpha > p.spec.alphaStall * 0.93));
    let hint = ''; const o = mission.objectives[mission.current];
    if (p.alive && p.onGround && p.vel.length() < 3 && mission.time < 40 && p.airTime > 5) hint = `Hold SHIFT for full power${p.cat ? ': the catapult does the rest' : ''}. Ease the nose up at ${(p.spec.vStall * 1.2 * KT).toFixed(0)} knots.`;
    else if (p.alive && !p.onGround && p.gearDown && p.agl > 120 && mission.time < 90) hint = 'G: gear up';
    else if (o && o.type === 'land' && p.alive && !p.onGround && p.agl < 600) hint = `Gear ${p.gearDown ? 'down ✓' : 'UP: press G'}   flaps ${p.flapsDown ? '✓' : ': press F'}   aim for ${(p.spec.vStall * 1.3 * KT).toFixed(0)} knots, sink under ${(p.spec.sinkLimit * 0.5 * FT * 60).toFixed(0)} ft/min`;
    else if (o && o.type === 'land' && p.onGround && p.vel.length() > 6) hint = 'Hold B to brake';
    hud.draw(dt, { player: p, battle, mission, aimDir, view: viewMode, mouseAim, pullUp, stall, hint, clock });
    audio.update(p, { paused: paused || mode !== 'fly', cockpit: viewMode === 'cockpit', g: p.g, firing: p.trigger.gun && p.ammo > 0, missile: p.threat > 0, pullUp, stall, lock: p.weapon === 'aam' ? p.lock : 0 });
  } else audio.update(null, { paused: true });
  if (drawing) stage.render(dt, p.pos);
}
let last = performance.now(), drawing = true;
function frame(now) { requestAnimationFrame(frame); const dt = Math.min((now - last) / 1000, 0.1); last = now; advance(dt); }

attract(); drawMenu(); $('menu').hidden = false; $('hud').hidden = true;
document.fonts?.ready.then(() => {}); $('loading').classList.add('done'); setTimeout(() => $('loading').remove(), 700);
if (TEST) { // test hook: no draw loop. __fly starts a mission, __adv steps it (auto = an AI flies your aircraft), __jpg draws one frame.
  Object.assign(window, { __ui: ui, __battle: battle, __fly: (o = {}) => { Object.assign(ui, o); fly(); return mission.def.title; }, __menu: toMenu, __view: v => { viewMode = v; }, __three: { stage, scene, camera },
    __adv: (sec, auto = true) => { player.ai.mode = auto ? 'fighter' : 'player'; drawing = false; for (let t = 0; t < sec; t += STEP) advance(STEP); drawing = true; const p = player; return { mode, status: mission?.status, why: mission?.why, alive: p.alive, kt: +(p.ias * KT).toFixed(0), alt: +p.pos.y.toFixed(0), agl: +p.agl.toFixed(0), onGround: p.onGround, kills: battle.kills, obj: mission?.current, crash: p.crashWhy }; },
    __player: () => player, __jpg: () => { advance(0); return view.toDataURL('image/jpeg', 0.9); }, __ready: true });
} else requestAnimationFrame(frame);
