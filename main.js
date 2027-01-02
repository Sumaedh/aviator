// Aviator: ties the flight and combat core to the picture, the controls, the menus, the save file, the network and the sound.
// Rules run in fixed 1/60 s steps (control -> battle -> mission); drawing happens once per screen frame.
import * as THREE from 'three';
import { AIR, createStage, loadRelief, loadSkylight, air } from './gfx.js';
import { SKY } from './cloud.js';
import { createWorld, loadGround, loadStock, hands, handed, loadCrowd, loadTrees, holed, capped } from './world.js';
import { watch as radar, chart } from './mfd.js';
import { buildAircraft, buildParked, enter, holdfast, animateAircraft, SCHEMES, loadSkins, reskin, repaint, retag, dress, detail, hull } from './models.js';
import { busy, loadPit } from './pit.js';
import { portrait, loadPilot, look, unmask, bare, bareLook, HELMETS, ARTS, VISORS, SUITS, HEADS, HAIRS } from './pilot.js';
import { createFx } from './fx.js';
import { loadBillows } from './billow.js';
import { loadBombers, buildBomber, shape } from './bombers.js';
import { createSolid } from './solid.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { person, dim } from './people.js';
import { Battle } from './battle.js';
import { SPECS, Aircraft, steer, aimAt, flyBank, clamp, KT, FT } from './sim.js';
import { ACTS, LOOK } from './acts.js';
import { SITE as SKERRY } from './skerry.js';
import { EVENTS, SANDBOX, STORY, NAMES, BARKS, BARK_IN, startMission, updateMission, medalFor, spawnPoint, arm, spent, worn, marker } from './missions.js';
import { createBots } from './bots.js';
import { HOME, CARRIER, ENEMY_BASE, terrainHeight } from './terrain.js';
import { STANDS } from './field.js';
import { SPOTS } from './carrier.js';
import { joinRoom } from './net.js';
import { Score, GRADES } from './score.js';
import { Record, replay, shade, advice } from './debrief.js';
import { film, trailer, CUES, REEL } from './film.js';
import { SHOW, cast as showCast, step as showOn, frame as showCam } from './show.js';
import { TAKE } from './endless.js';
import * as EZ from './easy.js';
import { POCKET } from './pocket.js';
import { ACES } from './aces.js';

const $ = id => document.getElementById(id), params = new URLSearchParams(location.search), TEST = params.has('test'), STEP = 1 / 60, SITE = 'sumaedh.github.io/aviator', PHONE = POCKET;
const view = $('view'), stage = createStage(view), { scene, camera, lens } = stage; hands(stage.renderer, PHONE ? 512 : 1024);
const world = createWorld(scene, stage.renderer), fx = createFx(scene, camera, stage), hud = createHud($('hud'), camera, lens), audio = createAudio(), battle = new Battle(), solid = battle.solid = createSolid(world, battle, fx);
radar(battle);   // the jets' screens show who is up there
const breaks = (o, what, stuff, fell) => solid.add(o, what, (p, d, r) => { const cut = fell?.(p); fx.debris(p, d, cut ? 90 : 44, 0.8, stuff); if (cut) p.y -= r * 0.3; fx.burn(p, r, battle.time + 75); p.addScaledVector(d, r * 0.3); if (cut) p.y += r * 0.9; holed(p, cut ? -r : r); });
world.bridge.ready.then(() => breaks(world.bridge.body, 'the bridge', 'metal')); world.skerry.ready.then(() => breaks(world.skerry.house, 'the lighthouse', 'brick', world.skerry.fell));
for (const w of [400, 700]) document.fonts?.load(`${w} 16px "B612 Mono"`);   // the flight display is drawn on a canvas, which only uses a typeface that has already been fetched
const ease = (dt, rate) => 1 - Math.exp(-rate * dt), clockText = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// What is kept between visits: medals, best times, coins, paint, settings. Stored in this browser only.
const SAVE = 'aviator.save.v2', PRIZE = [0, 100, 200, 350], MEDAL = ['', 'Bronze', 'Silver', 'Gold'];
const save = Object.assign({ medals: {}, best: {}, coins: 0, owned: ['standard'], scheme: 'standard', aircraft: 'peregrine', name: '', quality: 'auto', sens: 1, invert: false, volume: 6, model: 'assisted', controls: 'auto', buttons: 'auto', seen: false, owner: false, skins: {}, pilot: {}, tops: {}, grades: {}, aces: {}, stats: { sorties: 0, kills: 0, ground: 0, secs: 0 }, stick: { kind: 'auto', twist: 'auto', lever: 'auto', flip: false } }, (() => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } })());
let dirty = false;
const keep = () => { dirty = true; try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* private mode: progress lasts for this visit only */ } };
if (!SPECS[save.aircraft] || SPECS[save.aircraft].bomber) save.aircraft = 'peregrine';
stage.onPace = (k, s, l) => { try { localStorage.setItem('aviator.pace', JSON.stringify([k, s, l])); } catch { } const b = $('foot').querySelector('button b'); if (b) b.textContent = graphics(); };   // what Auto has settled on for this computer, so the next visit starts there instead of stuttering its way down again
if (save.quality === 'ultra' && !save.ultra) save.quality = 'auto';   // Ultra saved before release 48 does not say whether anyone meant it, and it is far too much for most computers: ask again. save.ultra is set when it is chosen by hand
function settle() { try { stage.quality = PHONE ? 0 : 1; stage.lite = PHONE; if (PHONE) stage.scale = 0.76; const [k, s, l] = JSON.parse(localStorage.getItem('aviator.pace')); if ([0, 1, 2].includes(k) && s >= (PHONE ? 0.3 : 0.5) && s <= 1.2) { stage.quality = k; stage.scale = s; stage.lite = !!l; } } catch { } }   // a first visit starts in the middle, on a phone at the bottom, and works its way up
if (!TEST) settle();
function applySettings() { if (params.has('quality')) { const q = +params.get('quality'); stage.quality = Math.max(0, q); stage.lite = q < 0; stage.lockQuality = true; } else if (save.quality === 'auto') { if (stage.lockQuality) settle(); stage.lockQuality = false; } else { stage.quality = { performance: 0, low: 0, medium: 1, high: 2, ultra: 3 }[save.quality]; stage.lockQuality = true; stage.lite = save.quality === 'performance'; } audio.volume(save.volume / 12); audio.mute(!!save.mute); audio.voice(save.voice || 'all'); audio.music(save.music); $('fps').hidden = !save.fps; $('hud').style.opacity = save.hudA ?? 1; $('cap').dataset.size = save.cap || 'm'; $('cap').classList.toggle('bare', save.capBg === false); }

const ui = { tab: save.seen ? (save.tab || 'campaign') : 'help', set: 'controls', dev: '', event: 0, level: 0, chapter: Math.min(save.story || 0, STORY.length - 1), sub: 'free', enemies: 2, wingmen: 1, skill: 'veteran', start: 'runway', time: 'golden', room: (params.get('room') || '').toUpperCase(), status: '' };
let mode = 'menu', mission = null, player = null, paused = false, acc = 0, clock = 0, viewMode = 'chase', mouseAim = false, shake = 0, gLoc = 0, hintT = 0, gen = 0, noLock = -9, keyed = false;
const crafts = [], parked = [], objects = new THREE.Group(); scene.add(objects);
// What the world is made of comes in side by side; the loading screen's bar counts it in megabytes. Whatever fails is left out and said in the console.
let here = 0, all = 0, closed = null; const loads = [], part = (mb, what, p) => { all += mb; loads.push(p = p.catch(e => console.warn(what + ' did not load:', e)).then(() => { here += mb; if (closed) stage.warm(); })); return p; };   // what has come is handed to the graphics driver while the rest is still on its way
stage.eager = !TEST;
part(4, 'relief (flying over the plain formula)', params.get('relief') !== '0' ? loadRelief(handed('relief')) : Promise.reject('not wanted')).then(() => world.pour()).finally(chart);   // the jets' map is drawn from the land as it is then
part(1, 'the light among the buildings', loadSkylight(handed('skylight')));
part(4, 'the people', loadCrowd(stage.renderer).then(({ pictures }) => pictures).then(() => { window.__crowd = world.crowd; }));
part(4, 'fire and smoke', loadBillows(stage.renderer).then(() => { window.__billows = true; }).catch(e => console.warn('fire and smoke did not load:', e)));
part(26, 'the town', loadStock(stage.renderer).then(({ pictures }) => { world.furnish(); return pictures; }).then(() => AIR.uVol.value.made).then(() => { window.__stock = true; }));   // and the clouds' pattern
part(1, 'the trees', loadTrees(stage.renderer).then(() => { world.forest(); window.__trees = true; }));
part(4, 'the ground', loadGround(handed('ground')));
const large = loadBombers(); part(8, 'the aircraft', loadSkins().then(() => { reskin(crafts.map(c => c.group)); flightLine(); return large; }).then(() => { for (const c of crafts) if (c.ac.spec.frame) { objects.remove(c.group); objects.add(c.group = drawn(c.ac)); } window.__bombers = true; }));
part(2, 'the cockpit', loadPit(save.aircraft)); part(1, 'the sounds', audio.tape);
let headYaw = 0, headPitch = 0;
let slowmo = 0, slow = 0.3, killCam = null, radioT = 0, score = null, tape = null;
const rumble = (ms, s) => { const pad = getPad(); if (pad) pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s })?.catch?.(() => {}); else if (touchOn) navigator.vibrate?.(ms); };   // felt in the hands, where there is something to feel it with
const radio = (who, text, color = '#7cc4ff') => { if (radioT > 0) return; radioT = 2.2; if (mode === 'fly' && !cine && capT <= 0) caption(who, text, 2.6); else hud.say(`${who}: ${text}`, color, 4); };
stage.onThunder = (loud, far) => { if (mode === 'fly') audio.thunder(loud, far); };
const aim = { yaw: 0, pitch: 0 }, aimDir = new THREE.Vector3(0, 0, -1), sent = new THREE.Vector3(), point = (t = 0) => { const C = t && player.carry, y = aim.yaw + (C ? C.vy * t : 0), p = aim.pitch + (C ? C.vp * t : 0); return aimDir.set(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)); }, camDir = new THREE.Vector3(0, 0, -1), camUp = new THREE.Vector3(0, 1, 0);
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), rp = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), q0 = new THREE.Quaternion();
const AIRS = { golden: { x: 1.5, z: 1, gust: 0.13 }, day: { x: 4.2, z: 1.8, gust: 0.28 }, dusk: { x: 2.5, z: -1, gust: 0.16 }, night: { x: 1, z: 1, gust: 0.08 }, storm: { x: 9, z: 4, gust: 1 } };   // wind (m/s, the way the air moves) and rough air for each sky
if (save.scheme && save.scheme !== 'standard' && !Object.keys(save.skins).length) for (const k of ['peregrine', 'condor', 'swift', 'marlin']) save.skins[k] = save.scheme;   // saves from before each aircraft had its own paint
const skin = () => (SCHEMES[save.skins[save.aircraft]] ? save.skins[save.aircraft] : 'standard');
save.pilot = look(save.pilot); dress(SUITS[save.pilot.suit][1]); bareLook(save.pilot);
const level = () => ui.tab === 'story' ? STORY[ui.chapter] : ui.tab === 'campaign' ? EVENTS[ui.event].levels[ui.level] : ui.tab === 'online' ? SANDBOX.arena : SANDBOX[ui.sub], fixed = () => ui.tab === 'campaign' || ui.tab === 'story', tell = s => s.replaceAll('{you}', save.name || 'Pilot');   // fixed: the level sets its own sky. tell: a story line with the player's callsign in it
const sky = () => (fixed() || ui.tab === 'online' ? level().weather : save.weather) || 'clear', land = () => (ui.tab === 'story' ? level().story.land : ui.tab === 'campaign' ? EVENTS[ui.event].land : ui.tab === 'online' ? level().land : save.land) || 'temperate';   // the same landforms, each event in its own season or climate; Free flight as chosen

// ---------------------------------------------------------------- who is holding what: a mouse, a touchpad, thumbs on glass, keys, a gamepad
// mouse = locked pointer, fly to where you point. pointer = no lock: the cursor's distance from the middle of the screen is the stick (good on touchpads). touch = on-screen stick. keys = keyboard only.
let touchOn = false; const thumb = { x: 0, y: 0, thr: null }, cur = { x: 0, y: 0 }, JERSEY = { school: '#e9eef2', dogfight: '#e5483b', strike: '#a678e2', intercept: '#4a9be8', race: '#3fc27f' };
const scheme = () => save.controls === 'auto' ? (touchOn ? 'touch' : 'mouse') : save.controls, onScreen = () => scheme() === 'touch' || scheme() === 'pointer';
// Easy thumbs (easy.js), what a phone gets unless Settings say Full: one thumb steers, the aircraft does the rest, and only the buttons of this moment are shown. Assisted only.
const simple = () => scheme() === 'touch' && save.thumbs !== 'full' && save.model === 'assisted', briefing = def => simple() && def.thumb || def.brief;
let padLift = 0;
function showPad() { const s = scheme(), flying = mode === 'fly'; document.body.classList.toggle('flying', flying); $('pad').hidden = !(flying && !act && !cine?.show && (save.buttons === 'on' || (save.buttons === 'auto' && onScreen()))); $('pad').classList.toggle('easy', simple()); $('pad').classList.remove('more'); $('zone').hidden = $('stick').hidden = s !== 'touch'; $('ring').hidden = !(flying && !act && !cine?.show && s === 'pointer');
  padLift = $('pad').hidden ? 0 : clamp((simple() ? 222 : innerHeight - Math.min(...['btns', 'thr'].map(k => $(k).getBoundingClientRect().top))) / innerHeight, 0, 0.6); }   // 222: the top of the easy Land button. Nothing is measured there: the stick goes wherever the thumb is, and not all buttons are shown
addEventListener('resize', () => showPad());

// ---------------------------------------------------------------- scene contents for the current battle
const tag = () => ({ name: save.name });   // what is lettered on your aircraft: the callsign under the canopy
let pilotOK = false; const faces = new Map();   // pilotOK: the modelled pilot has loaded and can be drawn
function face(shot = 'bust', turn = shot === 'full' ? -0.5 : -0.3) { if (!pilotOK) return ''; const k = JSON.stringify([save.pilot, save.name, !!scene.environment, shot, Math.round(turn * 25)]);   // the pilot's picture, drawn again only for a new look, callsign or angle
  if (!faces.has(k)) { if (faces.size > 48) faces.clear(); try { faces.set(k, shot === 'bare' ? bare(stage.renderer, save.pilot, turn) : portrait(stage.renderer, scene.environment, save.pilot, save.name, shot, turn)); } catch { return ''; } } return faces.get(k); }
loadPilot().then(f => { pilotOK = !!f; if (!f) return; if (stage.eager) { f.scene.environment = scene.environment; stage.warm(f.scene, f.cam, f.scene); } if (mode === 'menu' && ui.tab === 'hangar') drawMenu(); });
const LINES = [[HOME, HOME.elev, [...STANDS.filter(z => z !== 95).map(z => [200, z, 4.71]), ...[380, 464, 548].map(z => [178, z, 4.71])]], [CARRIER, CARRIER.deck, SPOTS]];   // the flight line at home, and aircraft on the carrier's deck: [east, south, heading] of each; the place at 95 is the player's own
function drawn(ac) { const [key] = shape(ac.spec); if (key === ac.spec.frame) return buildBomber(key, ac.team, ac.tag === 'drone'); detail.lite = stage.lite; return buildAircraft(ac.spec.model, Math.min(ac.team, 1), ac.spec.scale || 1, ac.scheme || (ac === player || (mode === 'menu' && ac.team === 0) ? skin() : 'standard'), ac === player, ac === player ? tag() : (ac.remote || ac.bot || ac.show) && ac.name ? { name: ac.name } : null); }
function addCraft(ac) { const group = drawn(ac); objects.add(group); crafts.push({ ac, group }); }
const own = new Map(), ownMat = m => { let c = own.get(m); if (!c) { c = m.clone(); c.onBeforeCompile = sh => { m.onBeforeCompile(sh); capped(sh, 0.97); }; c.customProgramCacheKey = () => 'stood' + m.customProgramCacheKey(); own.set(m, c); } return c; };   // a material shared by single and instanced meshes is looked up again at every switch
const lined = [];   // every parked aircraft, for the collisions
function flightLine() { objects.remove(...parked); parked.length = lined.length = 0; const size = new THREE.Vector3(1, 1, 1); for (const [O, y, line] of LINES) (battle.era === 'jet' ? ['peregrine', 'condor'] : ['swift', 'marlin']).forEach((key, n) => {
  const at = line.filter((_, i) => i % 2 === n).map(([x, z, h]) => { const ac = new Aircraft(SPECS[key], 0).park(O.x + x, y, O.z + z, h); return Object.assign(ac, { ship: O === CARRIER, at: new THREE.Matrix4().compose(ac.pos, ac.quat, size) }); }); lined.push(...at);
  const row = (o, at, far) => { const many = new THREE.InstancedMesh(o.geometry, ownMat(o.material), at.length); at.forEach((ac, i) => many.setMatrixAt(i, ac.at)); many.computeBoundingSphere(); many.castShadow = !far; many.receiveShadow = true; many.userData = { at, far, set: -1 }; objects.add(many); parked.push(many); };
  for (const far of [false, true]) for (const o of buildParked(key, at[0], far).children.slice()) if (o.isMesh) row(o, at, far);
  for (const ship of [false, true]) { const some = at.filter(ac => ac.ship === ship); if (some.length) row(holdfast(key, ship, at[0].spec.stop / 2.1 * (at[0].wow || 0)), some, false); } }); }
function lineUp() { const c = camera.position; for (const m of parked) { const { at, far } = m.userData; let n = 0, set = 0; for (let i = 0; i < at.length; i++) { const d = at[i].dead ? 1e9 : at[i].pos.distanceToSquared(c); if (far ? d > 14400 && d < 5e7 : d <= 14400) set |= 1 << i; } if (set === m.userData.set) continue; m.userData.set = set; for (let i = 0; i < at.length; i++) if (set >> i & 1) m.setMatrixAt(n++, at[i].at); m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; } }   // each parked aircraft in the weight its distance asks for
function populate() {
  objects.clear(); crafts.length = 0; fx.clear(); hud.clear();
  for (const ac of battle.aircraft) addCraft(ac); for (const ac of battle.bench) if (ac.waiting) addCraft(ac);   // the bench: whoever joins later is drawn from the start, out of sight
  flightLine(); fx.ready(new Set([...battle.aircraft, ...battle.bench].map(ac => shape(ac.spec)[0])));
  world.targets(battle.ground, [mission?.gates || [], player?.pos, battle.air]); world.trees.regrow(); holed(); world.skerry.down = false; solid.set(lined, hull); world.crowd.reset(world.chill, stage.time === 'night' ? 0.4 : sky() === 'clear' ? 1 : 0.6);
}
let duel = null, duelEnd = 0, sceneKey = '';
function attract() { // behind the menu: two fighters of the same era flying a guns-only duel over the bay, filmed over each one's shoulder. In the hangar: your aircraft and two wingmen, flying steady so you can look at the paint
  const hangar = ui.tab === 'hangar', key = [hangar, save.aircraft, skin(), fixed() ? level().time : ui.time, land(), sky()].join(); if (key === sceneKey && mode === 'menu' && player?.alive && battle.aircraft.includes(player) && !duelEnd) return; sceneKey = key; duelEnd = 0;   // nothing to rebuild: the fight goes on while you change page
  battle.reset(); battle.net = null; mission = null; gen++; battle.era = SPECS[save.aircraft].era;
  const sp = battle.era === 'jet' ? 190 : 105, alt = hangar ? 520 : 1100, lead = battle.addAircraft(save.aircraft, 0, { mode: 'fighter', skill: hangar ? 'veteran' : 'ace' }).place(HOME.x + 2600, alt, HOME.z - 6500, 1.2, sp);
  lead.ai.patrol = { x: HOME.x + 1500, y: alt, z: HOME.z - 7500 }; duel = null;
  if (hangar) for (let i = 1; i <= 2; i++) { const w = battle.addAircraft(save.aircraft, 0, { mode: 'fighter' }).place(lead.pos.x - 40 * i, 515, lead.pos.z + (i % 2 ? 35 : -35) * i, 1.2, sp); w.ai.leader = lead; w.ai.slot = i; }
  else { duel = battle.addAircraft({ peregrine: 'condor', condor: 'peregrine', swift: 'marlin', marlin: 'swift' }[save.aircraft], 1, { mode: 'fighter', skill: 'ace' }).place(lead.pos.x + Math.sin(1.2) * 1700, alt + 120, lead.pos.z - Math.cos(1.2) * 1700, 1.2 + Math.PI, sp);
    for (const a of [lead, duel]) a.stores.aam = a.stores.rocket = a.stores.bomb = 0; }                       // guns only: the fight stays close and lasts
  player = lead; stage.setTime(fixed() ? level().time : ui.time, land(), sky()); world.climate(land()); populate();
}
const irisOpen = () => { const ir = $('iris'); ir.classList.remove('opening'); void ir.offsetWidth; ir.classList.add('opening'); };   // the view opens through a growing circle
function fly(o = {}) {
  sceneKey = ''; start = null;
  const first = !save.walked && !TEST_SKIP && ui.tab !== 'online'; if (first) { ui.tab = 'campaign'; ui.event = 0; ui.level = 0; }   // nobody flies before the walk-round: the very first flight is flight school, and it starts on foot
  const def = level(); gen++;
  mission = startMission(def, battle, save.aircraft, { enemies: ui.enemies, wingmen: ui.wingmen, skill: ui.skill, start: ui.tab === 'free' && ui.sub === 'free' ? ui.start : undefined, spawn: o.spawn || (ui.tab === 'free' && ui.sub === 'free' ? AREA[ui.start] : undefined), name: save.name || 'You', wave: def.endless ? Math.min(ui.wave || 1, waves().at(-1)) : 1, from: !o.anew && mission?.def.id === def.id && mission.status === 'lost' ? mission.from : 0, back: o.back });
  if (mission.turn || mission.run || battle.aircraft.some(a => a.ace)) audio.bring('aces'); if (mission.run) audio.bring('calls');
  score = new Score().size(mission); if (o.back) score.points = o.back.points; player = mission.player; tape = new Record(player); player.realistic = save.model === 'realistic'; player.assist = !player.realistic; if (player.realistic) player.fuel = player.spec.fuelMax;   // 'pilot' (hands-on) keeps the protections and takes the stick straight to the fly-by-wire: see control()
  const hour = ui.tab === 'free' ? ui.time : def.time; if (!net) SKY.late = 0; stage.setTime(hour, land(), sky()); world.climate(land()); Object.assign(battle.air, AIRS[hour] || AIRS.day); const S = !net && (o.show || (!first && def.story && !TEST_SKIP && def.id === SHOW.before && !((save.acts || 0) >> SHOW.bit & 1))) ? showCast(battle) : null; /* the two who fly the morning's show wait out of sight with everybody else */ populate();
  player.forward(a); aim.yaw = Math.atan2(a.x, -a.z); aim.pitch = 0; camDir.copy(a); viewMode = save.view || 'chase'; acc = 0; gLoc = 0; hintT = 0; paused = false; slowmo = 0;
  mode = 'fly'; $('menu').hidden = true; $('panel').hidden = true; $('hud').hidden = false; $('top').hidden = false; showPad(); if (!save.seen) { save.seen = true; keep(); }
  duel = null; capOff(); lines = def.story ? def.story.radio.filter(r => (!mission.from || isNaN(r[0])) && (!r[4] || r[4](save.tale || {}))).map(r => [...r]) : []; barks = BARK_IN[def.id] ? BARKS.map((b, i, a) => a[(i + +def.id.slice(1) + (save.stats?.sorties || 0)) % a.length]) : []; lineT = 0; photo = null; cine = null; const due = first || !def.story || TEST_SKIP ? [] : ACTS.filter((a, i) => a.before === def.id && (!((save.acts || 0) >> i & 1) || a.beats.some(b => b[2]?.pick && save.tale?.[b[2].pick] == null))).sort((a, b) => !!b.set - !!a.set);   // the evening at the pub first, then home
  if (due.length || S) { if (stage.eager) stage.warm(); const on = () => { if (due.length) { const A = due.shift(); return atHome(A, on, !!((save.acts || 0) >> ACTS.indexOf(A) & 1)); }   /* seen before, and back for a question nobody has answered: it can be hurried */ if (S && !S.seen) return atShow(S, on); stage.setTime(hour, land(), sky()); world.climate(land()); if (def.story && !TEST_SKIP) opening(def); else irisOpen(); }; on(); }   // while he is at home the flight gets ready
  else curtain('Getting your aircraft ready', () => { irisOpen(); if (first) walkround(false); else if (def.story && !TEST_SKIP) opening(def); }, { ready: () => !busy() });
  if (!save.view && !(simple() && !battle.aircraft.some(a => a.team !== player.team))) hud.say(simple() ? 'Push toward an enemy and the aircraft goes after him. The guns fire by themselves' : onScreen() ? 'Tap View to fly from the cockpit' : 'Press C to fly from the cockpit', '#9fe0ff', 12); hud.say(net ? `Room ${ui.room}: share the code. Everyone else is a target.` : o.back ? 'The first half is done and stays done. More of them are on their way.' : briefing(def), '#fff', 9);
}
// Story: a chapter opens on a slow turn round the aircraft with the world held still, the tale read over it between two black bars. Any key, click or tap begins.
let cine = null, lines = [], lineT = 0, photo = null, barks = []; const TEST_SKIP = TEST && !params.has('cine');
function opening(def) { cine = { t: 0 }; toStand(); $('hud').hidden = true; $('top').hidden = true; showPad(); const S = def.story, n = STORY.indexOf(def) + 1;
  $('cineText').innerHTML = `<span class="label">Chapter ${n}. ${esc(S.place)}</span><h2>${esc(def.title)}</h2>${S.intro.map((p, i) => `<p style="animation-delay:${0.5 + i * 1.1}s">${esc(tell(p))}</p>`).join('')}${def.id === 'n9' ? `<ol class="board" style="animation-delay:${0.5 + S.intro.length * 1.1}s">${['Sabre', 'Rook', ...NAMES.slice(2, 9), save.name || 'You'].map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}<button class="go" id="cineGo" style="animation-delay:${0.6 + S.intro.length * 1.1}s">Begin</button><small>or press any key</small>`;
  $('cine').hidden = false; $('cine').onclick = begin; $('cineGo').focus({ preventScroll: true }); }
// A walk-round or a story opening at home happens on your place in the flight line, among the crew and their gear; the flight itself starts on the runway as the level says.
let start = null; function toStand() { const p = player; if (!p.onGround || Math.abs(p.pos.x - HOME.x) > 90 || Math.abs(p.pos.z - HOME.z) > 1500) return; start = { pos: p.pos.clone(), quat: p.quat.clone() }; p.park(HOME.x + 200, HOME.elev, HOME.z + 95, 4.71); }
function fromStand() { if (!start) return; player.pos.copy(start.pos); player.quat.copy(start.quat); start = null; irisOpen(); }
function begin() { if (!cine || cine.act || cine.show || cine.t < 0.4) return; cine = null; fromStand(); mouse.l = mouse.r = false; tapped.clear(); $('cine').hidden = true; $('hud').hidden = false; $('top').hidden = false; showPad(); lockPointer(); }
addEventListener('pointerup', introGo);
addEventListener('keydown', e => { if (intro) { introGo(); e.preventDefault(); if (intro.again && (e.code === 'Escape' || e.code === 'Space')) introEnd(); return; }
  if (paused) return;   // the pause card has the keys
  if (cine?.act) { e.preventDefault(); const k = asked && !e.repeat && /^(?:Digit|Numpad)([1-3])$/.exec(e.code); if (k) answer(k[1] - 1); else if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) homeNext(); else if (e.code === 'Escape' && act.free) homeEnd(); return; }
  if (cine?.walk) { if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); walkNext(); } else if (e.code === 'Escape' && cine.walk.replay) walkEnd(); return; }
  if (cine?.show) { e.preventDefault(); return; }   // the morning's show is watched: only the pause key does anything (advance())
  if (cine && !e.repeat && !typing(e)) { e.preventDefault(); begin(); keys.delete(e.code); pressed.delete(e.code); tapped.delete(e.code); } });
// The walk-round: before the first flight the wing commander walks out to the aircraft and takes the new pilot round it, station by station, the camera cutting to each. The world is held still
// (`cine`). He shows a part of the aircraft first, seen from where the part is, and then turns to you and is seen close: `show` is what his hand goes to (metres right, up and aft of the middle), `as` how he feels while showing it and while looking at you, `do` the movement for each. The throttle is live, so the engine answers when he asks for the afterburner. Each line stays until it has been read; nothing skips it the first time (a replay ends on Esc).
const WALK = [ // cam: [yaw (0 = from behind, pi/2 = from the right), pitch, distance in aircraft lengths]. at: where he stands, metres right and aft of the middle of a 15 m aircraft (low: beside a propeller fighter, whose wing is at the height of his head; and what he says there, which has no missiles, no flares and no warning). how: the line of How to fly shown with it. need: what the pilot must do
  { cam: [2.3, 0.08, 1.2], go: [[11, -3.8], [4.4, -5.6]], as: ['hard', 'wry'], do: ['cross', 'talk2'], say: 'So you’re the new one. Wing Commander Hale. Welcome to Kestrel Field. Nobody here flies an aircraft they haven’t walked round, so walk with me.' },
  { cam: [2.75, 0.06, 0.6], at: [2.3, -7.4], show: [0.2, 1.75, -6.4], as: ['calm', 'warm'], do: ['talk2', 'talk'], say: 'Start at the nose. Whatever you point this at is where you’re going. She flies to where you look, and levels herself when you let go.', how: 'Steer' },
  { cam: [1.95, 0.08, 0.72], at: [5.6, -1.2], show: [3.9, 1.5, 0.6], low: { at: [5.4, -6], show: [4.4, 1.6, -3.4], say: 'The wing. The guns are inside it, the rockets and bombs hang under it. Get in close, aim ahead of him, and don’t waste a round.' }, as: ['calm', 'hard'], do: ['talk2', 'talk_keen'], say: 'The wing. Missiles on the rails, rockets and bombs underneath, the gun in the root. Keep him in front of you until the tone goes steady, then fire.', how: 'Missile, rocket, bomb' },
  { cam: [0.42, 0.11, 0.72], low: { cam: [0.5, 0.11, 0.85] }, at: [4.7, 4.4], ears: true, show: [0.8, 1.8, 7.6], as: ['calm', 'glad'], do: ['talk2', 'talk_keen'], say: 'The engine. Speed is life, and this is where it comes from. Open the throttle all the way now and watch what the nozzle does.', prop: 'The engine. Speed is life, and this is where it comes from. Open the throttle all the way now and feel her pull against the brakes.', how: 'Throttle', need: 'full' },
  { cam: [0.42, 0.11, 0.72], low: { cam: [0.5, 0.11, 0.85] }, at: [4.7, 4.4], ears: true, as: ['glad', 'hard'], do: ['laugh', 'talk'], say: 'That’s the afterburner. It wins fights, and it drinks the tank dry. Bring her back to idle.', prop: 'That’s every horse she has. Use them to climb, and never waste height you paid for. Bring her back to idle.', how: 'Throttle', need: 'idle' },
  { cam: [1.2, 0.09, 0.75], at: [4.4, 4.2], show: [1.2, 1.6, 4.6], low: { say: 'Nothing in this one warns you but your own eyes. Keep looking behind you, and when he’s there, turn hard. Wheels up after take-off. Wheels and flaps down to land.', how: 'Gear, flaps, brakes' }, as: ['afraid', 'hard'], do: ['talk_nerves', 'cross'], say: 'When the missile warning sounds, drop flares and turn hard across it. Wheels up after take-off. Wheels and flaps down to land.', how: 'Flares' },
  { cam: [2.6, 0.12, 0.8], at: [3.4, -4.4], show: [1.0, 1.9, -4.4], low: { at: [3.6, -6.6], show: [1.0, 2.2, -4.4] }, as: ['sad', 'warm'], do: ['sad', 'talk'], say: 'That’s all of her. I’ve walked a lot of pilots round this aircraft, and I’ve stood out here and counted them back. I’d like to go on being right. Climb aboard.' }];
const outside = m => { m.envMapIntensity = 0.5; air(m); };   // under an open sky the light from all round would wash the shape out of a face
function defenders() { const g = new THREE.Group(), put = (geo, color, rough, x, y, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough })); air(m.material); m.position.set(x, y, 0); m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m); }; const ball = new THREE.SphereGeometry(1, 20, 14);   // worn by the engine
  for (const s of [-1, 1]) { put(ball, 0x1c1e20, 0.9, s * 0.083, 0, 0.014, 0.041, 0.034); put(ball, 0x4a5a34, 0.45, s * 0.096, 0, 0.022, 0.038, 0.031); } put(new THREE.TorusGeometry(0.1, 0.006, 8, 28, Math.PI), 0x1c1e20, 0.6, 0, 0.02, 1, 1.12, 2.2); return g; }
let hale = null; const wq = new THREE.Quaternion(), wq2 = new THREE.Quaternion(), wv = new THREE.Vector3(), wv2 = new THREE.Vector3(), wAt = new THREE.Vector3();
const device = () => { const pad = getPad(), s = scheme(); return pad ? (isStick(pad) ? 'stick' : 'gamepad') : { mouse: 'kbm', pointer: 'pad', touch: 'touch', keys: 'keys' }[s] || 'kbm'; };
const station = i => player.spec.jet ? WALK[i] : { ...WALK[i], ...WALK[i].low };
function walkround(replay) { toStand(); cine = { t: 0, walk: { i: -1, t: 0, replay }, shot: { yaw: 2.3, pitch: 0.1, far: 1.7, at: wAt.copy(player.pos) } }; $('hud').hidden = true; $('top').hidden = true; $('cine').hidden = true; document.body.classList.add('walk'); showPad();
  person('hale', { dress: outside }).then(P => { if (!cine?.walk || hale) return; hale = P; hale.ears = hale.crown(defenders(), 0.075, 0.012); hale.root.scale.setScalar(1.02); scene.add(hale.root); dim.value.setRGB(0.05, 0.045, 0.04); }).catch(e => console.warn('hale:', e)); walkNext(true); }
const ITSELF = { Steer: 'Left thumb on the glass. Push toward something and the aircraft flies there.', 'Missile, rocket, bomb': 'The Fire button, when it lights up. The guns fire by themselves.', Throttle: 'It works by itself. Watch.', 'Gear, flaps, brakes': 'They work by themselves.', Flares: 'The Flares button turns red: tap it.' };   // what the walk-round says under its lines to somebody who flies with two thumbs (easy.js)
function walkNext(force) { const W = cine?.walk; if (!W) return; const S = WALK[W.i]; if (!force && (W.t < 1.6 || (S.go && W.t < 5) || (S.need && !W.met))) return;   // not before the line has been read, he has arrived, and the thing asked for is done
  if (++W.i >= WALK.length) return walkEnd(); W.t = 0; W.met = false; const N = station(W.i), say = !player.spec.jet && N.prop || N.say, how = N.how && (simple() ? [N.how, ITSELF[N.how]] : howTo()[device()].find(r => r[0] === N.how) || (onScreen() ? null : howTo().kbm.find(r => r[0] === N.how)));
  const secs = subtitle('Wing Commander Hale', tell(say), how ? `<em>${how[0]}: ${how[1]}</em>` : ''); W.secs = secs; W.close = false; $('capGo').textContent = ''; audio.click?.(); }
function walkStep(dt) { const W = cine.walk, p = player, S = station(W.i), k = (crafts.find(x => x.ac === p)?.group.userData.len ?? 15) / 15, gy = p.pos.y - p.spec.restY; W.t += dt;
  control(dt); if (S.need && simple()) p.input.throttle = S.need === 'full' && W.t > 4 ? 1 : 0; tapped.clear(); p.engine(dt, 0); if (S.need) W.met ||= S.need === 'full' ? (p.spec.jet ? p.ab > 0.6 : p.thr > 0.9) : p.thr < 0.25;                                  // the throttle is live: the engine answers
  const put = ([x, z], out) => out.set(x * k, 0, z * k).applyQuaternion(wq.setFromAxisAngle(UP, -p.heading)).add(p.pos).setY(gy), u = S.go ? Math.min(1, W.t / 5) : 1;
  put(S.go ? S.go[0] : S.at, wv); if (S.go) wv.lerp(put(S.go[1], wv2), u); wAt.copy(wv).lerp(p.pos, 0.5).setY(gy + 1.5); Object.assign(cine.shot, { yaw: S.cam[0] + 0.04 * Math.sin(clock * 0.3), pitch: S.cam[1], far: S.cam[2], at: wAt, spot: null });
  const close = u >= 1 && W.t > (S.go ? 5 : S.show ? Math.max(2.8, W.secs * 0.45) : 1.2) && !(S.need && W.t > W.secs + 0.4); let there = null;   // what he shows, then his face; and while the engine answers you, the engine
  if (hale) { hale.ears.visible = !!S.ears; const R = hale.root, walking = S.go && u < 1, to = walking ? put(S.go[1], wv2) : S.show && !close ? put([S.show[0], S.show[2]], wv2) : wv2.copy(camera.position), d = Math.atan2(to.x - wv.x, to.z - wv.z) - R.rotation.y; R.position.copy(wv); R.rotation.y += walking || W.t < 0.05 ? d : Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 5);
    if (S.show && !close && W.t > 0.5) { there = put([S.show[0], S.show[2]], wv2).setY(gy + S.show[1] * k); hale.reach(there, 'R'); } else hale.reach(null); hale.look(walking ? null : there || camera.position); hale.feel(S.as[+close]); const move = walking ? 'walk' : S.do[+close]; if (hale.base !== move) hale.play(move, 0.6, { speed: walking ? k * Math.hypot(S.go[1][0] - S.go[0][0], S.go[1][1] - S.go[0][1]) / 5 : 0 });
    hale.heard = audio.lips(); hale.talk(W.t < W.secs); hale.tick(dt, 0);
    if (close && !W.close) W.side = wv.clone().sub(p.pos).setY(0).normalize().applyAxisAngle(UP, 0.45); W.close = close; if (close) cine.shot = { spot: wv2.copy(wv).addScaledVector(W.side, 1.75 - 0.25 * Math.min(1, (W.t - 3) / 8)).setY(gy + 1.62), at: wAt.copy(wv).setY(gy + 1.6) }; }
  $('capGo').textContent = W.t < 1.6 || (S.go && u < 1) ? '' : S.need && !W.met ? (simple() ? '' : S.need === 'full' ? 'Open the throttle all the way' : 'Close the throttle') : onScreen() ? 'Tap here to go on' : 'Space to go on'; }
function walkEnd(quiet) { if (hale) { scene.remove(hale.root); hale = null; } document.body.classList.remove('walk'); audio.hush(); $('cap').hidden = true; if (!cine?.walk) return; const p = player; p.input.throttle = 0; p.thr = p.ab = 0; p.trigger.gun = p.trigger.flare = false;
  cine.walk = null; cine.t = 1; if (!quiet) { if (!save.walked) { save.walked = true; keep(); } begin(); } }   // left for the menu half way: it starts again next time
$('cap').onclick = () => act ? homeNext() : walkNext();
let capT = 0;   // radio in flight goes on the caption strip, high on the screen where no instrument is, and clears itself
// Every spoken line goes through here: the strip opens, the words come in as they are said, and the bars beside the name move for as long as he is talking. `rest` is markup shown once he has finished.
function subtitle(who, text, rest = '', wireless) { const said = audio.say(text, wireless), secs = said || 0.5 + text.length * 0.052; const c = $('cap'); let at = 0; $('capWho').innerHTML = who ? `${esc(who)}<i><u></u><u></u><u></u><u></u><u></u></i>` : '';
  $('capText').innerHTML = text.split(' ').map(w => { const t = at / Math.max(1, text.length) * secs; at += w.length + 1; return `<span style="--t:${t.toFixed(2)}s">${esc(w)}</span>`; }).join(' ') + rest; $('capText').style.setProperty('--end', secs.toFixed(2) + 's');
  c.style.setProperty('--end', secs.toFixed(2) + 's'); c.classList.add('in'); c.hidden = false; void c.offsetWidth; c.classList.remove('in'); return secs; }
function caption(who, text, secs) { $('cap').classList.add('radio'); capT = Math.max(secs, subtitle(who, text) + 1); }
const capOff = () => { audio.hush(); capT = 0; $('cap').hidden = true; $('cap').classList.remove('radio'); };
const cue = (key, now) => { for (const l of lines) if (l[0] === key) { l[0] = 0; if (now) lineT = 0; } };   // `now`: whoever is talking is cut short
// What the radio says about how you fly (BARKS in missions.js): at once or not at all, each once a flight, with a rest between two, and never while somebody talks or the chapter's own line is nearly due.
function bark(key) { const on = mission && BARK_IN[mission.def.id]; if (mode !== 'fly' || !on || !on.split(' ').includes(key) || capT > 0 || cine || mission.status !== 'running' || mission.time < (mission.hush || 8) || lines.some(l => l[0] <= mission.time + 6) || battle.events.some(e => e.type === 'objective')) return;   // (the chapter's own words follow an objective at once)
  const by = n => battle.aircraft.some(a => a.name === n && a.team === 0 && a.alive && a.hp > a.spec.hp * 0.5 && a.pos.distanceTo(player.pos) < 6000), i = barks.findIndex(b => b[0] === key && (b[1] === 'Lighthouse' || by(b[1]))); if (i < 0) return;
  const [, who, text] = barks.splice(i, 1)[0]; caption(tell(who + ' to {you}'), text, 3.5 + text.length * 0.055); lineT = capT - 0.5; mission.hush = mission.time + 14; return true; }
function script(dt) { // the chapter's radio: whatever is due, one line at a time ('o0' and the like become due when that objective is done)
  if ((lineT -= dt) > 0) return; const i = lines.findIndex(l => l[0] <= mission.time); if (i < 0) return; const [, who, text, hurt] = lines.splice(i, 1)[0], w = battle.aircraft.find(a => a !== player && a.name === who.split(' ')[0]); if (w && !w.alive && (mission.def.story || !w.ace)) return; if (w && hurt) w.hp = Math.min(w.hp, w.spec.hp * 0.3);   // the dead say nothing
  caption(tell(/ to /.test(who) ? who : who + ' to {you}'), text, text.length < 8 ? 1.2 : 3.5 + text.length * 0.055); lineT = capT - 0.5; }
// At home (acts.js holds the scenes, home.js plays them): before a chapter the first time it is flown, once more after the last, and from the story page to see one again or look round the house.
// The first time a scene runs to its end; Space only hurries a line that has nearly been said. If the house cannot be loaded, the story goes on without it.
let act = null, home = null; const WHOSE = { nell: 'Nell', rook: 'Rook', hale: 'Wing Commander Hale', sabre: 'Sabre', pike: 'Pike', tully: 'Tully', corrie: 'Corrie', ines: 'Ines', irena: 'Irena Sollen', father: 'His father', bess: 'Bess', crowd: 'Everybody' };
function atHome(A, done, free) { const me = act = { A, done, free, on: false, ready: false, t: 0 }; cine = { t: 0, act: me }; $('hud').hidden = $('top').hidden = $('cine').hidden = true; showPad(); document.exitPointerLock?.(); document.body.classList.add('walk'); $('capGo').textContent = '';
  $('dip').innerHTML = `<b>${esc(A.title)}</b><span>${esc(A.place)}</span>`; $('dip').classList.remove('gone'); $('dip').hidden = false; audio.wake(); const heard = Promise.race([audio.atHome(true, A.set), new Promise(ok => setTimeout(ok, 9000))]);
  const line = (who, text, o) => { if (text) return subtitle(who === 'pilot' ? save.name || 'You' : WHOSE[who] || '', text, '', o.fx?.sound === 'set'); $('cap').hidden = true; return 0; };
  const slow = new Promise((_, no) => setTimeout(no, 40000, new Error('too slow')));
  Promise.race([slow, (async () => { home = await (await import('./home.js')).loadHome(stage.renderer, A.set); if (act !== me) return; const [where, hour, weather, sun] = A.sky; stage.setTime(hour, where, weather, sun && SKERRY.sun); stage.lens.uWarm.value *= 0.3; world.climate(where);
    await home.open(A, { exposure: stage.lens.uExposure.value, line, sound: n => audio.effect(n), tune: (n, fade = 0.8) => audio.tune(n, fade), me: save.name || 'You', talking: () => audio.talking(), lips: () => audio.lips(), done: homeEnd, tale: save.tale ||= {}, ask }, free); if (act !== me) return; stage.room = home; stage.warm(home.scene, home.camera, home.scene); while (stage.pending && act === me) await new Promise(ok => setTimeout(ok, 50)); await heard; me.ready = true; })()]).catch(e => { console.warn('home:', e); if (act === me && !me.on) homeEnd(); }); }
function homeStep(dt) { act.t += dt; if (!act.on) { if (act.ready && act.t > 2.8) { act.on = stage.whole = true; home.begin(); } return; }   // the first picture shows everything in the house once, still behind the title
  $('dip').classList.add('gone');   home.camera.aspect = camera.aspect; home.lean.copy(lean); audio.hearth(dt, act.A.light.fire); const go = asked ? (onScreen() ? 'Tap your answer' : `Your answer: ${asked.n > 2 ? '1, 2 or 3' : '1 or 2'}${getPad() ? asked.n > 2 ? ', or D-pad left, up, right' : ', or D-pad left or right' : ''}`) : act.free ? (onScreen() ? 'Tap to go on' : 'Space goes on, Esc leaves') : ''; if (asked) { const pad = getPad(); (asked.n > 2 ? [14, 12, 15] : [14, 15]).forEach((b, i) => { if (pad?.buttons[b]?.pressed && !padWas[b]) answer(i); }); padWas = pad ? pad.buttons.map(x => x.pressed) : []; } if ($('capGo').textContent !== go) $('capGo').textContent = go; home.step(dt); }
function homeNext() { if (act?.on) home.next(true); }
// A question at home or in the pub (`ask` in acts.js): the player's own answer is waited for, however long. Keys 1 to 3, a click or tap, or a gamepad's D-pad; nothing is lit, and the first half second is deaf, so a key still held cannot answer.
let asked = null;
function ask(labels, take) { asked = { take, n: labels.length, t: performance.now() + 500 }; $('capWho').textContent = save.name || 'You'; $('capText').textContent = ''; const box = $('capPick'); box.replaceChildren(...labels.map((t, i) => { const b = el('button', 'chip', `<kbd>${i + 1}</kbd>${esc(t)}`); b.onclick = e => { e.stopPropagation(); answer(i); }; return b; })); box.hidden = false; const c = $('cap'); c.classList.remove('radio'); c.hidden = false; }
function answer(i) { const a = asked; if (!a || i >= a.n || performance.now() < a.t || paused) return; asked = null; $('capPick').hidden = true; a.take(i); keep(); }
function homeOff() { act = cine = null; asked = null; $('capPick').hidden = true; home?.leave(); stage.room = null; audio.atHome(false); capOff(); document.body.classList.remove('walk'); $('dip').hidden = true; showPad(); }
function homeEnd() { const { A, done } = act, i = ACTS.indexOf(A); for (const b of A.beats) { const k = b[2]?.pick; if (k && save.tale?.[k] == null) (save.tale ||= {})[k] = 0; }   /* left before the question: the answer the story was first written with */ homeOff(); if (i >= 0) { save.acts = (save.acts || 0) | 1 << i; keep(); } done(); }
// The show (show.js): two of the squadron fight through the morning cloud, before chapter 3 the first time it is flown. The mission waits as it does for a scene at home; only these two move, played back from a record.
function atShow(S, done) { S.done = done; cine = { t: 0, show: S }; for (const c of crafts) { const P = c.group.userData; if (c.ac.show && !c.ac.spec.jet && P.racks?.visible) { P.racks.visible = false; P.fine = P.fine.filter(f => f !== P.racks); } }   // a morning's sparring with guns: bare rocket stubs under a propeller fighter's dark wing catch the low sun as rows of white dots
  $('hud').hidden = $('top').hidden = $('cine').hidden = true; showPad(); document.exitPointerLock?.(); document.body.classList.add('walk'); $('capGo').textContent = '';
  $('dip').innerHTML = `<b>${esc(SHOW.title)}</b><span>${esc(SHOW.place)}</span>`; $('dip').classList.remove('gone'); $('dip').hidden = false; audio.wake(); audio.bring('show'); stage.setTime(...SHOW.sky); world.climate(SHOW.sky[1]);
  S.ready.catch(e => { console.warn('show:', e); if (cine?.show === S) showEnd(); }); }
function showStep(dt) { const S = cine.show; if (!S.on) { if (S.rec && cine.t > 2.8 && !busy() && !stage.pending) { showOn(S, 0); stage.whole = true; } return; }   // the first picture shows both of them once, still behind the title
  $('dip').classList.toggle('gone', S.t < S.end - 1.2); const line = showOn(S, dt, capT < 1.1); if (line) capT = subtitle(line[0], line[1]) + 1.2; if (S.t >= S.end) showEnd(); }
function showOff() { const S = cine.show; for (const ac of S.crafts) { ac.waiting = true; ac.pos.set(0, -9000, 0); } S.on = null; if (!net) SKY.late = 0; capOff(); document.body.classList.remove('walk'); $('dip').hidden = true; cine = null; showPad(); }
function showEnd() { const S = cine.show; S.seen = true; showOff(); save.acts = (save.acts || 0) | 1 << SHOW.bit; keep(); S.done(); }
const visit = (A, free) => { capOff(); duel = null; mode = 'home'; $('menu').hidden = $('panel').hidden = true; atHome(A, toMenu, free); };
function lookRound() { const n = save.owner ? STORY.length : save.story || 0, B = ACTS[n >= 11 ? 11 : n >= 7 && n < 10 ? 8 : 1]; return { title: 'Skerry Point', place: 'Home', sky: B.sky, light: B.light, lay: B.lay, wait: true, cast: { nell: [-0.86, -1.42, 90, 'sit'] }, beats: LOOK.map(([cam, says]) => ['pilot', says.filter(s => s[0] <= n).pop()[1], { cam, off: true }]) }; }
$('view').addEventListener('click', homeNext);
// Photo mode, from the pause card: the flight stays frozen, the camera goes where you drag it, and S saves the picture.
function shoot(on) { photo = on ? { yaw: 2.4, pitch: 0.18, far: 1.9 } : null; $('panel').hidden = on; $('hud').hidden = on; $('top').hidden = on; $('photo').hidden = !on; if (!on) pause(true); }
addEventListener('pointermove', e => { if (photo && e.buttons) { photo.yaw -= e.movementX * 0.006; photo.pitch = clamp(photo.pitch + e.movementY * 0.005, -1.2, 1.3); } });
addEventListener('wheel', e => { if (photo) photo.far = clamp(photo.far * (e.deltaY > 0 ? 1.1 : 0.9), 0.7, 8); }, { passive: true });
addEventListener('keydown', e => { if (!photo) return; if (e.code === 'Escape') shoot(false); if (e.code === 'KeyS') { advance(0); const a = el('a'); a.href = view.toDataURL('image/png'); a.download = `aviator-${Date.now()}.png`; a.click(); } });
// The opening: the first time the game is opened, a film (film.js, made by tools/film/) sets the story, with nothing else on screen. If it does not come or stops, the duel behind the menu carries on
// under the lines still to come. It cannot be skipped that once; watched again from Settings it ends on Esc or Space.
const INTRO = [['', 'The north coast. Forty miles of rock, cold water and weather, and one airfield holding all of it.'], ['', 'For three winters the raiders have come down the strait at first light. For three winters the pilots of Kestrel Field have gone up to meet them.'],
  ['', 'The best of those pilots are taught here, by the ones who came back. Most who start the course don’t finish it.'], ['', 'At the end of it ten names go on a board in the briefing room. Those ten fly the one sortie that can end this.'], ['Aviator: Air Combat', 'Operation Northlight. Your name is not on the board yet.']];
let intro = null;
function prologue(again) { const early = window.__film, f = early || (REEL ? film(REEL + new URL(import.meta.url).search, save.cap) : null); window.__film = null;   // early: on a first visit index.html has it run already, while all this was loading
  intro = { i: -1, t: 2.2, again, wait: !again && !TEST && !early?.went, film: f }; document.body.classList.add('intro'); $('capGo').textContent = ''; if (early?.went) audio.wake();
  if (!f) { document.body.classList.add('walk'); audio.tune('north'); } else f.done.then(end => { if (intro?.film !== f) return; if (end.whole) return introEnd(); intro.film = null; intro.i = INTRO.filter(l => CUES.find(c => l[1].startsWith(c[2]))[0] < end.at).length - 1; document.body.classList.add('walk'); audio.tune('north'); });   // no film, or no more of it: the lines still to come are said over the duel
  if (intro.wait) { document.body.classList.add('walk'); $('capWho').textContent = ''; $('capText').textContent = onScreen() ? 'Tap to begin.' : 'Press any key, or click, to begin.'; $('cap').hidden = false; } else if (!early) roll(); }   // a browser plays no sound before the first click: without it the opening was silent
function introGo() { audio.wake(); if (intro?.wait) { intro.wait = false; $('cap').hidden = true; roll(); } }
function roll() { const f = intro.film; if (!f) return; loud(f.video); f.play(); }
const loud = v => { v.volume = Math.min(1, save.volume / 6); v.muted = !!save.mute; };
function introStep(dt) { const I = intro; if (I.wait) return; if (I.film) return loud(I.film.video);
  if ((I.t += dt) < 5.2 || (audio.talking() && I.t < 14)) return; I.t = 0; if (++I.i >= INTRO.length) return introEnd();
  subtitle(...INTRO[I.i]); }
function introEnd() { const f = intro.film; intro = null; f?.stop(); audio.hush(); audio.tune(null, 4); document.body.classList.remove('intro', 'walk'); $('cap').hidden = true; if (!save.opened) { save.opened = true; keep(); } }
function toMenu() { if (act) homeOff(); if (cine?.walk) walkEnd(true); if (cine?.show) showOff(); capOff(); cine = null; photo = null; $('cine').hidden = true; $('photo').hidden = true; leaveOnline(); mode = 'menu'; showPad(); paused = false; $('panel').hidden = true; $('menu').hidden = false; $('hud').hidden = true; $('top').hidden = true; hud.clear(); document.exitPointerLock?.(); attract(); drawMenu(); }

// ---------------------------------------------------------------- online: everyone flies their own aircraft and decides what their own weapons hit
let net = null, bots = null, netT = 0, meT = 0, deaths = 0, respawnT = 0, spawnN = 0, netThreat = 0;
const peers = new Map(), tgt = new THREE.Vector3(), r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;
function remoteStep(dt, env) { // another player's aircraft: follow what they last told us, carried forward along its velocity
  if (!this.alive) return Aircraft.prototype.step.call(this, dt, env);
  const n = this.netS; n.age += dt; this.pos.addScaledVector(this.vel, dt); tgt.copy(n.p).addScaledVector(n.v, Math.min(n.age, 1));
  this.pos.lerp(tgt, Math.min(1, dt * 8)); this.quat.slerp(n.q, Math.min(1, dt * 10)); this.vel.lerp(n.v, Math.min(1, dt * 8)); this.ias = this.vel.length(); this.agl = this.pos.y - Math.max(0, terrainHeight(this.pos.x, this.pos.z)); this.ammo = 999;
}
function addRemote(P) {
  const ac = battle.addAircraft(SPECS[P.key] && !SPECS[P.key].bomber ? P.key : 'peregrine', 1, { mode: 'remote', name: P.name });
  Object.assign(ac, { remote: true, netId: P.id, scheme: SCHEMES[P.scheme] ? P.scheme : 'standard', netS: { p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), age: 0, got: false }, step: remoteStep });
  ac.pos.set(0, -9000, 0); addCraft(ac); P.gen = gen; return ac;
}
const retire = ac => { ac.alive = false; ac.crashed = 'gone'; ac.wreckDone = true; };
const blow = d => clamp(+d || 0, 0, 300);   // a hit another player reports: never more than a weapon can do, never a repair
function netMsg(m) {
  if (!net || !m || m.f === net.id) return; let P = peers.get(m.f);
  if (m.t === 'me') { if (!P) { peers.set(m.f, P = { id: m.f }); hud.say(`${String(m.n).slice(0, 16)} joined`, '#7cc4ff', 4); }
    Object.assign(P, { name: String(m.n).slice(0, 16), key: m.k, scheme: m.sc, kills: m.kills | 0, deaths: m.deaths | 0 });
    if (mode === 'fly' && (!P.ac || P.gen !== gen || P.ac.key !== P.key)) { if (P.ac && P.gen === gen) retire(P.ac); P.ac = addRemote(P); } else if (P.ac) P.ac.name = P.name; }
  else if (m.t === 's' && P?.ac && P.gen === gen) { const ac = P.ac, n = ac.netS; n.p.fromArray(m.p); n.q.fromArray(m.q); n.v.fromArray(m.v); n.age = 0; if (!n.got) { n.got = true; ac.pos.copy(n.p); ac.quat.copy(n.q); ac.vel.copy(n.v); }
    ac.thr = m.a[0]; ac.ab = m.a[1]; ac.gear = m.a[2]; ac.g = m.a[3]; ac.trigger.gun = !!(m.a[4] & 2); ac.trigger.flare = !!(m.a[4] & 4);
    if ((m.a[4] & 1) && !ac.alive) { ac.alive = true; ac.hp = ac.spec.hp; ac.crashed = null; ac.wreckDone = false; ac.flares = ac.spec.flares; ac.pos.copy(n.p); } }
  else if (m.t === 'hit' && m.to === net.id && player.alive && mode === 'fly') { const hold = battle.net; battle.net = null; battle.hurt(player, blow(m.d), P?.ac || null, m.how); battle.net = hold; }
  else if (m.t === 'hit' && bots?.find(m.to)) { const B = bots.find(m.to); if (B.ac.alive) { const hold = battle.net; battle.net = null; battle.hurt(B.ac, blow(m.d), P?.ac || null, m.how); battle.net = hold; } }
  else if (m.t === 'msl' && P?.ac && P.gen === gen) { const at = m.to === net.id ? player : bots?.find(m.to)?.ac || peers.get(m.to)?.ac; if (at?.alive) battle.incoming(P.ac, at); if (at === player) { netThreat = 7; hud.say('MISSILE LAUNCH', '#ff5a4a', 3); } }
  else if (m.t === 'dead' && P) { if (P.ac && P.gen === gen) P.ac.alive = false; const killer = m.by === net.id ? 'You' : (peers.get(m.by) || bots?.find(m.by))?.name; const B = bots?.find(m.by); if (B) B.ac.kills++;
    if (m.by === net.id) { player.kills++; save.coins += 15; keep(); } hud.say(killer ? `${killer} shot down ${P.name}` : `${P.name} crashed`, m.by === net.id ? '#ffe14a' : '#ccc', 5); }
  else if (m.t === 'leave' && P) { if (P.ac && P.gen === gen) retire(P.ac); peers.delete(m.f); hud.say(`${P.name} left`, '#ccc', 4); }
  else if (m.t === 'closed') { ui.status = 'The host closed the room.'; toMenu(); }
}
async function goOnline(host) {
  const tidy = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8), code = tidy(ui.room) || (host ? Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('') : '');
  if (!code) { ui.status = 'Type the room code the host gave you.'; return drawMenu(); }
  if (net) leaveOnline(); ui.room = code; ui.status = host ? 'Opening the room…' : 'Joining…'; drawMenu();
  try { net = await joinRoom(code, { host, local: params.get('net') === 'local', on: netMsg }); } catch (e) { ui.status = e.message; net = null; return drawMenu(); }
  ui.status = ''; ui.tab = 'online'; peers.clear(); deaths = 0; netT = meT = 0; spawnN = Math.floor(Math.random() * 12); fly({ spawn: spawnPoint(spawnN) });
  battle.net = { hit: (ac, d, how, by) => net.send({ ...(by.bot && { f: by.netId }), t: 'hit', to: ac.netId, d: r1(d), how }) };
  bots = host && save.bots !== 'off' ? createBots(battle, { host: net.id, send: m => net.send(m), spawn: spawnPoint, arm, added: addCraft, gone: retire }) : null; $('scores').hidden = false;
}
function leaveOnline() { if (!net) return; try { net.send({ t: 'leave' }); net.close(); } catch { /* already closed */ } net = bots = null; battle.net = null; peers.clear(); $('scores').hidden = true; }
addEventListener('pagehide', leaveOnline);
let iced = false;   // told once a cloud
function netStep(dt) {
  const p = player, late = Date.now() / 1000 % 86400 - AIR.uTime.value; if (Math.abs(late - SKY.late) > 0.3) SKY.late = late;   // everyone in a room flies through the same clouds: they drift by the clock on the wall
  netT -= dt; meT -= dt; netThreat -= dt; bots?.step(dt, 1 + peers.size, p.spec.jet ? ['condor', 'peregrine'] : ['marlin', 'swift']);
  if (netT <= 0) { netT = 1 / 15; net.send({ t: 's', p: p.pos.toArray().map(r1), q: p.quat.toArray().map(r3), v: p.vel.toArray().map(r1), a: [r1(p.thr), r1(p.ab), r1(p.gear), r1(p.g), (p.alive ? 1 : 0) | (p.trigger.gun && p.ammo > 0 ? 2 : 0) | (p.trigger.flare ? 4 : 0)] }); }
  if (meT <= 0) { meT = 1; net.send({ t: 'me', n: save.name || 'Pilot', k: save.aircraft, sc: skin(), kills: p.kills, deaths });
    const rows = [{ name: save.name || 'You', kills: p.kills, deaths }, ...peers.values(), ...(bots?.all || []).map(B => ({ name: B.name, kills: B.ac.kills, deaths: B.deaths }))].sort((x, y) => y.kills - x.kills);
    $('scores').textContent = `Room ${ui.room}\n` + rows.map(x => `${x.name}  ${x.kills} / ${x.deaths}`).join('\n') + (peers.size ? '' : '\nno other player yet'); }
  if (p.alive) respawnT = 4; else if ((respawnT -= dt) <= 0) { const s = spawnPoint(++spawnN); p.reset(); p.wreckDone = false; p.place(s.x, s.y, s.z, s.heading, p.spec.jet ? 230 : 115); p.input.throttle = 0.85; if (p.realistic) p.fuel = p.spec.fuelMax; p.forward(a); aim.yaw = Math.atan2(a.x, -a.z); aim.pitch = 0; camDir.copy(a); hud.say('Back in the fight', '#7dff9c', 3); }
}

// ---------------------------------------------------------------- input
const keys = new Set(), pressed = new Set(), tapped = new Set(), mouse = { l: false, r: false, wheel: 0 }; let padWas = [], stickLever = null;
const typing = e => e.target instanceof HTMLInputElement;
addEventListener('keydown', e => { if (typing(e)) return; if (!e.repeat) { keys.add(e.code); pressed.add(e.code); tapped.add(e.code); } if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'].includes(e.code) && mode === 'fly' && !paused) e.preventDefault(); audio.wake(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; if (!TEST && !net && !paused && !closed && $('panel').hidden && (act ? act.on : mode === 'fly' && (!cine || cine.walk || cine.show?.on))) pause(true); });   // another window in front: the flight waits, and is silent
view.addEventListener('mousedown', e => { if (e.button === 0) { mouse.l = true; tapped.add('Mouse0'); } if (e.button === 2) { mouse.r = true; tapped.add('Mouse2'); } if (mode === 'fly' && !paused && !mouseAim && scheme() === 'mouse') lockPointer(); });
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
addEventListener('contextmenu', e => e.preventDefault()); addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (mode === 'fly' && !paused) e.preventDefault(); }, { passive: false });   // a thumb on the glass flies the aircraft: it never scrolls or zooms the page
addEventListener('wheel', e => { mouse.wheel -= Math.sign(e.deltaY) * 0.08; }, { passive: true });
addEventListener('pointerdown', e => { const t = e.pointerType === 'touch'; if (t !== touchOn && (t || e.pointerType === 'mouse')) { touchOn = t; showPad(); } }, true); // Auto follows whichever you used last: finger or mouse
addEventListener('mousemove', e => { const R = Math.min(innerWidth, innerHeight) * 0.4; cur.x = clamp((e.clientX - innerWidth / 2) / R, -1, 1); cur.y = clamp((e.clientY - innerHeight / 2) / R, -1, 1); if (!mouseAim || paused) return; const k = 0.0019 * save.sens; aim.yaw += e.movementX * k; aim.pitch = clamp(aim.pitch - e.movementY * k * (save.invert ? -1 : 1), -1.5, 1.5); });
function lockPointer() { if (cine || scheme() !== 'mouse') return;   // not under a story opening: its Begin button needs the pointer
  try { const r = view.requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* refused: keyboard flying still works */ } }
document.addEventListener('pointerlockchange', () => { const was = mouseAim; mouseAim = document.pointerLockElement === view; if (was && !mouseAim && mode === 'fly' && !paused && $('panel').hidden) pause(true); });

const down = (...k) => k.some(x => keys.has(x) || tapped.has(x)) ? 1 : 0,   // tapped: a click or key press that began and ended between two frames still counts once (a quick right-click used to launch nothing)
  hit = (...k) => k.some(x => pressed.has(x));
// On-screen buttons press the same keys the keyboard does, so everything behind them is one code path.
for (const bt of document.querySelectorAll('#pad [data-key], #hold')) { const code = bt.dataset.key, hold = bt.hasAttribute('data-hold'), up = () => { keys.delete(code); bt.classList.remove('on'); };
  bt.addEventListener('pointerdown', e => { e.preventDefault(); audio.wake(); pressed.add(code); tapped.add(code); if (hold) { keys.add(code); bt.classList.add('on'); try { bt.setPointerCapture(e.pointerId); } catch { /* a synthetic press has no pointer to capture */ } } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) bt.addEventListener(t, up); }
const drag = (box, move, end) => { box.addEventListener('pointerdown', e => { e.preventDefault(); audio.wake(); box.setPointerCapture(e.pointerId); move(e); }); box.addEventListener('pointermove', e => { if (box.hasPointerCapture(e.pointerId)) move(e); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(t, end); };
let hold = null; // where the thumb came down: the stick appears under it, anywhere on the left side of the screen
drag($('zone'), e => { const st = $('stick'), R = st.offsetWidth / 2, far = R * (simple() ? 0.65 : 0.85); if (hold && e.pointerId !== hold.id) return;
  if (!hold) { hold = { id: e.pointerId, x: clamp(e.clientX, R + 6, innerWidth - R - 6), y: clamp(e.clientY, R + 6, innerHeight - R - 6) }; Object.assign(st.style, { left: hold.x - R + 'px', top: hold.y - R + 'px', bottom: 'auto' }); }
  let x = (e.clientX - hold.x) / far, y = (e.clientY - hold.y) / far; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; hold.x = e.clientX - x * far; hold.y = e.clientY - y * far; Object.assign(st.style, { left: hold.x - R + 'px', top: hold.y - R + 'px' }); }   // past its rim the stick comes along, so turning back answers at once. Easy thumbs are all the way out sooner: nine tenths of the bank is less than half of the turn
  const soft = 0.55 + 0.45 * Math.min(l, 1); thumb.x = x * soft; thumb.y = y * soft; $('knob').style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`; },
  e => { if (hold && e.pointerId !== hold.id) return; hold = null; thumb.x = thumb.y = 0; $('knob').style.transform = ''; Object.assign($('stick').style, { left: '', top: '', bottom: '' }); });
drag($('thr'), e => { const r = $('thr').getBoundingClientRect(); thumb.thr = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); }, () => { thumb.thr = null; });
const wingV = new THREE.Vector3(), kb = { p: 0, r: 0, y: 0 };
function wingGuard(p) { // Assisted, close to the ground: no more bank than keeps the low wingtip clear of it. (Flying toward a point, the aircraft would otherwise roll 50 degrees for a turn of 6.)
  if (!p.assist || p.onGround || p.agl > 60) return; const bank = -wingV.set(1, 0, 0).applyQuaternion(p.quat).y, cap = clamp((p.agl - 3) / 45, 0.06, 1.2);
  if (bank > cap) p.input.roll = Math.min(p.input.roll, (cap - bank) * 4); else if (bank < -cap) p.input.roll = Math.max(p.input.roll, (-cap - bank) * 4); }
// A flight stick (a Logitech Extreme 3D Pro or any other stick the browser does not lay out as a standard gamepad): stick, twist rudder, throttle lever, trigger.
// Axis numbers differ between browsers, so the twist and the throttle are looked for where each browser puts them.
const getPad = () => [...(navigator.getGamepads?.() ?? [])].find(g => g) || null, padPause = () => { const pad = getPad(); return !!pad?.buttons[BTN[isStick(pad) ? 'stick' : 'pad'].pause]?.pressed; };
const isStick = pad => !!pad && (save.stick.kind === 'stick' || (save.stick.kind === 'auto' && (pad.mapping !== 'standard' || /stick|extreme 3d|hotas|flight|t\.16000|x5[26]/i.test(pad.id))));
const stickAxes = pad => ({ twist: save.stick.twist === 'auto' ? (pad.axes.length > 5 ? 5 : 2) : save.stick.twist, lever: save.stick.lever === 'auto' ? (pad.axes.length > 6 ? 6 : 3) : save.stick.lever });   // Settings can name the axes when a browser numbers them differently
const curve = v => { const a = Math.abs(v); return a < 0.04 ? 0 : Math.sign(v) * (a - 0.04) / 0.96 * (0.4 + 0.6 * a * a); };   // fine near the middle, full travel at the stops
const BTN = { pad: { gun: [0], fire: [1, 2], flare: [4], weapon: 5, target: 3, gear: 13, flaps: 12, brake: 10, pause: 9, order: 14, land: 15 }, stick: { gun: [0], fire: [1], flare: [2], weapon: 3, target: 4, view: 5, gear: 6, flaps: 7, brake: 8, pause: 11, order: 9, land: 10 } };
const toward = new THREE.Vector3();
function control(dt) { // the player's hands on the aircraft, once per rules step
  const p = player; if (!p.alive || p.ai.mode !== 'player') return;
  const pad = getPad(), stick = isStick(pad), SA = stick ? stickAxes(pad) : null, B = BTN[stick ? 'stick' : 'pad'], ax = i => { const v = pad?.axes[i] ?? 0; return stick ? curve(v) : Math.abs(v) > 0.12 ? v : 0; }, btn = i => [].concat(i).some(k => pad?.buttons[k]?.pressed);
  const kp = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp'), kr = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), ky = down('KeyE') - down('KeyQ');
  kb.p += (kp - kb.p) * Math.min(1, dt * (kp ? 4.5 : 10)); kb.r += (kr - kb.r) * Math.min(1, dt * (kr ? 6 : 12)); kb.y += (ky - kb.y) * Math.min(1, dt * (ky ? 5 : 10));   // a key is all or nothing, a hand is not: a tap is a nudge, a held key builds to full travel in a quarter of a second
  let pitchK = (Math.abs(kb.p) > 0.02 ? kb.p : 0) + ax(1) * (save.invert ? -1 : 1), rollK = (Math.abs(kb.r) > 0.02 ? kb.r : 0) + ax(0), yawK = kb.y + ax(stick ? SA.twist : 2);
  keyed = !!(pitchK || rollK); const hands = save.model === 'pilot', easy = p.assist && !stick && !hands && (keyed || (!mouseAim && !onScreen()));   // Assisted, on keys or a gamepad: you point, the aircraft banks, pulls and levels itself. A flight stick always flies the controls directly
  const sch = scheme(), up = save.invert ? -1 : 1, dz = v => Math.abs(v) < 0.08 ? 0 : (v - Math.sign(v) * 0.08) / 0.92;
  const sx = easy ? clamp(rollK, -1, 1) : sch === 'touch' ? thumb.x : sch === 'pointer' ? dz(cur.x) : 0, sy = easy ? clamp(-pitchK * up, -1, 1) : sch === 'touch' ? thumb.y : sch === 'pointer' ? dz(cur.y) : 0;
  let home = p.assist && !simple() && !cine?.walk && p.ez?.auto;   // L: it lands by itself. Somebody who moves the mouse or the stick and means it has it back
  if (home) { const E = p.ez; E.held = Math.max(Math.abs(rollK), Math.abs(pitchK), Math.abs(thumb.x), Math.abs(thumb.y)) > 0.5 ? E.held + dt : 0; if (mouseAim && E.yaw != null) E.push = Math.max(0, (E.push || 0) - dt * 0.3) + Math.hypot(Math.atan2(Math.sin(aim.yaw - E.yaw), Math.cos(aim.yaw - E.yaw)), aim.pitch - E.pitch); E.yaw = null;
    if (E.held > 0.4 || E.push > 0.35) { home = false; EZ.homing(p); hud.say('You have the aircraft', '#9fe0ff', 3); } else if (p.onGround && p.vel.length() < 1) { home = false; EZ.homing(p); } }
  const ez = simple() && !stick && !pitchK && !rollK && !cine?.walk, go = (ez || home) && EZ.course(p, battle, mission, home ? 0 : sx, home ? 0 : -sy * up, dt, toward); if (ez && tapped.has('Launch')) p.ez.go = true;
  if (p.assist && !net) battle.front(p, dt); if (p.assist && mouseAim && !home && !pitchK && !rollK) battle.follow(p, aim, dt); else p.carry = null;   // the point of the mouse is carried along with whoever it is laid on
  p.soft = p.assist; p.input.brake = down('KeyB') || btn(B.brake) ? 1 : 0;
  const help = p.assist && !stick && !hands, gl = help && !simple() && !home && !cine?.walk && EZ.glide(p, mission, sx, -sy * up, mouseAim && !keyed ? aim : null, !!down('ShiftLeft', 'ShiftRight') || mouse.wheel > 0 || thumb.thr != null || (pad?.buttons[7]?.value ?? 0) > 0.3, dt), flat = aimDir.copy(p.vel).setY(0).normalize(); if (!help) battle.ahead(p); else if (mouseAim && !pitchK && !rollK) point();   // where he asks to go: where the mouse points, or what stick and keys ask for
  else { const y = Math.atan2(flat.x, -flat.z) + sx * 0.9, e = clamp(-sy * up * 0.95, -1.2, 0.93); aimDir.set(Math.sin(y) * Math.cos(e), Math.sin(e), -Math.cos(y) * Math.cos(e)); } if (go) aimDir.copy(toward);
  if (help && battle.late(p, aimDir)) { aimAt(p, battle.haul(p, aimDir), dt);   // the ground is next and nobody has pulled: the aircraft does
    if (mouseAim) { aim.pitch = Math.max(aim.pitch, Math.min(0, aim.pitch + dt)); point(); } }   // the view stays with the mouse, whose point is lifted to the horizon without a jump
  else if (help && !net && battle.swerve(p, aimDir)) aimAt(p, aimDir, dt);   // somebody is in the way: past him
  else if (go) { if (p.onGround) steer(p, aimDir, 1); else if (p.ez.bank != null) flyBank(p, p.ez.bank, p.ez.slope, dt); else aimAt(p, aimDir, dt); aim.yaw = Math.atan2(aimDir.x, -aimDir.z); aim.pitch = Math.asin(clamp(aimDir.y, -1, 1)); wingGuard(p); if (home) { p.ez.yaw = aim.yaw; p.ez.pitch = aim.pitch; } }   // easy thumbs: onto what he pushed toward
  else if (gl) { flyBank(p, p.app.bank, p.app.slope, dt); if (!mouseAim || keyed) { p.forward(aimDir); aim.yaw = Math.atan2(aimDir.x, -aimDir.z); aim.pitch = Math.asin(clamp(aimDir.y, -1, 1)); } else point(); wingGuard(p); }   // down to the runway or the ship by hand
  else if (mouseAim && !pitchK && !rollK) { point(); if (help && !net) battle.tight(p, aimDir.angleTo(p.forward(sent))); aimAt(p, battle.led(p, aim, sent), dt); wingGuard(p); }
  else if ((easy || (!hands && onScreen() && !pitchK && !rollK)) && p.assist && battle.sight(p, sx, -sy * up, dt, aimDir)) { aimAt(p, aimDir, dt); aim.yaw = Math.atan2(aimDir.x, -aimDir.z); aim.pitch = Math.asin(clamp(aimDir.y, -1, 1)); wingGuard(p); }   // close behind somebody: the nose is held on him
  else if (easy || (!hands && onScreen() && !pitchK && !rollK)) { // thumb stick or free pointer: the aircraft is flown toward where the stick points
    p.forward(aimDir); const cap = p.assist ? Math.asin(clamp((p.ias / p.spec.vStall - 1.25) * (p.spec.power ? 0.45 : 0.9), 0.06, 0.93)) : 1.2;                     // Assisted: no steeper a climb than the speed can pay for
    const low = p.assist && !p.onGround ? clamp(p.agl / 160, 0.2, 1) : 1;                                                                                             // Assisted: no steep dives while close to the ground
    aim.yaw = Math.atan2(aimDir.x, -aimDir.z) + sx * 0.9; aim.pitch = clamp(-sy * up * 0.95, low < 1 ? -0.25 * low : -1.2, cap);                                                           // sideways: turn that way. Up and down: climb or dive that steeply. Centred: straight and level
    point();
    if (help && !net) battle.tight(p, Math.abs(sx) * 0.9);
    if (p.onGround || p.ias < p.spec.vStall * 0.7) steer(p, aimDir, 1); else flyBank(p, sx, p.gearDown && p.agl < 40 && p.input.throttle > 0.7 ? Math.max(aim.pitch, 0.05) : aim.pitch, dt);   // in the air: a bank and a climb angle, flown by the fly-by-wire. Just off the runway at full power it climbs away, stick centred or not
    wingGuard(p);
    if (p.onGround && Math.abs(sx) > 0.3) p.input.yaw = sx * Math.min(1, 15 / (p.ias * p.ias + 1)); }                                                              // on the wheels a firm push steers: full lock at a walk, less with speed (a tight turn at 30 kt rolls it over), nothing on the takeoff run
  else { const tx = sch === 'touch' ? thumb.x : sch === 'pointer' && hands ? dz(cur.x) : 0, ty = sch === 'touch' ? thumb.y : sch === 'pointer' && hands ? dz(cur.y) : 0;   // hands-on: a thumb or the pointer is the stick itself
    p.input.pitch = clamp(pitchK - (hands ? ty * up : 0), -1, 1); p.input.roll = clamp(rollK + (hands ? tx : 0), -1, 1); p.input.yaw = 0; p.forward(aimDir); aim.yaw = Math.atan2(aimDir.x, -aimDir.z); aim.pitch = Math.asin(clamp(aimDir.y, -1, 1)); }
  p.input.yaw = clamp(p.input.yaw + yawK, -1, 1);
  p.input.throttle = clamp(p.input.throttle + (down('ShiftLeft', 'ShiftRight') - down('KeyZ') + (pad && !stick ? (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0) : 0)) * 0.7 * dt + mouse.wheel, 0, 1); mouse.wheel = 0; if (thumb.thr != null) p.input.throttle = thumb.thr;
  if (stick) { const lv = (1 - (save.stick.flip ? -1 : 1) * (pad.axes[SA.lever] ?? 1)) / 2; if (stickLever == null || Math.abs(lv - stickLever) > 0.015) { if (stickLever != null) p.input.throttle = lv; stickLever = lv; } }   // the lever sets the throttle outright, once it has been moved
  if (home) { p.input.throttle = EZ.power(p, battle, mission); p.input.brake = p.ez.brake ? 1 : 0; if (EZ.wheels(p, mission)) audio.gear(); }
  p.slow = (p.slow || 0) + ((p.assist && !p.onGround && !simple() && p.input.throttle < 0.05 ? clamp((p.ias / p.spec.vStall - 1.3) * 3, 0, 1) : 0) - (p.slow || 0)) * Math.min(1, dt * 2); if (p.slow > 0.5) p.input.brake = 1;   // Assisted: with the throttle closed everything that slows an aircraft comes out by itself
  p.aimHelp = p.assist ? (sch === 'touch' ? 0.04 : mouseAim ? 0.014 : 0.03) : 0;                                   // Assisted: the guns are laid on the firing solution once the nose is nearly on it. More help where the controls are coarser
  const click = sch !== 'touch';                                                                                       // the mouse buttons shoot in every scheme but touch, pointer locked or not
  p.trigger.gun = !!(down('Space') || (click && (mouse.l || tapped.has('Mouse0'))) || btn(B.gun)); p.trigger.fire = !!(down('Enter') || (click && (mouse.r || tapped.has('Mouse2'))) || btn(B.fire)); p.trigger.flare = !!(down('KeyX') || btn(B.flare));
  if (ez) { const E = p.ez; p.input.throttle = EZ.power(p, battle, mission); p.input.brake = E.brake ? 1 : 0; if (EZ.wheels(p, mission)) audio.gear(); if (!p.target?.alive) EZ.pick(p, battle, mission);
    if (E.own !== p.target) { E.own = null; p.weapon = EZ.fits(p); } p.trigger.gun ||= EZ.shot(p, battle); p.trigger.fire = EZ.fire(p, p.trigger.fire, dt); p.trigger.flare ||= EZ.flare(p, dt); E.ready = EZ.ready(p, battle); }
  else if (!p.target || !p.target.alive) { if ((hintT += dt) > 0.5) { hintT = 0; battle.cycleTarget(p, false); } }
}
const BUILD = (v => v ? `Version of ${new Date(v * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.` : '')(+new URL(import.meta.url).searchParams.get('v'));   // deploy.sh stamps the release time into the address this file is loaded from
const WEAPON = { aam: 'Missiles', rocket: 'Rockets', bomb: 'Bombs' }, OBEY = { '': 'Wingmen', attack: 'Attack', cover: 'Cover me' }, weaponBtn = document.querySelector('#pad [data-key="KeyR"]'), orderBtn = document.querySelector('#pad [data-key="KeyH"]');
// What your wingmen are told: go for whatever aircraft you have chosen, stay with you and keep others off you, or fight as they like. battle.js (chooseTarget) does it.
const ORDER = { '': ['Wingmen: fight as you like', 'Free hunting. My favourite.'], attack: ['Wingmen: attack my target', 'Your target. I’m on him.'], cover: ['Wingmen: cover me', 'Right beside you. Nobody gets near.'] };
function orders() { const p = player, w = battle.aircraft.find(a => a.alive && a.ai.leader === p); if (!w) return hud.say('Nobody is flying with you', '#9fe0ff', 2.5);
  p.order = { '': 'attack', attack: 'cover', cover: '' }[p.order || '']; for (const a of battle.aircraft) if (a.ai.leader === p) a.ai.think = 0; hud.say(ORDER[p.order][0], '#9fe0ff', 3); audio.click?.(); if (!mission.def.story) { audio.bring('calls'); radioT = 0; radio(w.name, ORDER[p.order][1]); } }
// An endless run stops after each wave until one of three things has been chosen: with the mouse or a finger, the keys 1 to 3, or left, up and right on a gamepad.
let offerT = 0;
const waves = () => Array.from({ length: 1 + Math.floor((save.tops[`waves${SPECS[save.aircraft].era}`] || 0) / 5) }, (_, i) => i * 5 + 1);   // where a run may begin: after every fifth wave you have ever cleared in an aircraft of this era
function offer() { const R = mission.run, take = k => { R.take(k); score.gain = R.gain; pause(false); lockPointer(); }; paused = true; offerT = 0.5; audio.hold(true); document.exitPointerLock?.();
  card(R.done ? `Wave ${R.done} cleared` : `Before wave ${R.n}`, R.done ? 'Choose one thing to take with you.' : `Choose what you would have brought this far: ${R.due} to go.`, R.offer.map((k, i) => `${i + 1}. ${TAKE[k].name}${R.had[k] ? ` (you have ${R.had[k]})` : ''}: ${TAKE[k].text}`).join('\n'), R.offer.map(k => [TAKE[k].name, () => take(k)])); document.activeElement?.blur(); offer.take = i => R.offer[i] && take(R.offer[i]); }   // nothing is lit: a finger still on the trigger must not choose
function choosing(dt) { const pad = getPad(); if ((offerT -= dt) < 0) [['Digit1', 14], ['Digit2', 12], ['Digit3', 15]].forEach(([k, b], i) => { if (mission.run.offer && (hit(k) || (pad?.buttons[b]?.pressed && !padWas[b]))) offer.take(i); }); padWas = pad ? pad.buttons.map(x => x.pressed) : []; }
// Easy thumbs: Take off on the ground, Fire in the air (lit when it would strike), Flares where you can carry them (large and red with a missile on its way), Land when there is reason to.
function thumbs(p) { const E = p.ez; if (!E) return; if (hit('More')) $('pad').classList.toggle('more');
  if (hit('Land')) { $('pad').classList.remove('more'); E.home = E.home ? '' : EZ.nearest(p); hud.say(E.home ? `Going ${E.home === 'deck' ? 'to the carrier' : 'home'} to land` : 'Landing called off', '#9fe0ff', 4); }
  const ground = p.onGround && !E.go, land = mission.objectives[mission.current]?.type === 'land', left = p.stores[p.weapon] || 0, set = (k, key, v) => { const d = $(k).dataset; if (d[key] !== v) d[key] = v; }, say = (k, v) => { const t = $(k); if (t.textContent !== v) t.textContent = v; };
  set('ez', 'on', ground ? land ? 'wait' : 'ground' : 'air'); set('ezFire', 'lit', E.ready ? '1' : ''); set('ezFire', 'out', left ? '' : '1'); say('ezArm', `${WEAPON[p.weapon]} ${left}`); set('ezFlare', 'lit', p.threat > 0 || netThreat > 0 ? '1' : ''); set('ezFlare', 'out', p.spec.flares ? '' : '1'); say('ezLeft', String(p.flares)); set('ezLand', 'lit', E.home || (!net && spent(mission)) ? '1' : ''); say('ezLand', E.home ? 'Fly on' : 'Land'); }
// Assisted: wheels left down a quarter of a minute after takeoff come up by themselves. They cost a third of the speed, and the help with aiming waits for them.
function switches() { // key and button presses that toggle something: handled once per frame, not once per rules step
  const p = player, pad = getPad(), B = BTN[isStick(pad) ? 'stick' : 'pad'], tap = i => i != null && (pad?.buttons[i]?.pressed ?? false) && !padWas[i];
  if (p.alive && p.ai.mode === 'player') {
    if (hit('KeyG') || tap(B.gear) || (!simple() && battle.forgot(p, mission.objectives[mission.current]?.type === 'land' || p.app?.final || p.ez?.auto))) { p.gearDown = !p.gearDown; audio.gear(); if (p.app) p.app.own = true; } if (hit('KeyF') || tap(B.flaps)) { p.flapsDown = !p.flapsDown; if (p.app) p.app.own = true; }   // own: his hand on the wheels or the flaps, and they stay as he puts them
    if (hit('KeyL') || tap(B.land) || (!simple() && hit('Land'))) { if (!p.assist) hud.say('In Realistic you land it yourself', '#9fe0ff', 3); else if (!p.onGround) hud.say(EZ.homing(p) ? `Landing ${p.ez.home === 'deck' ? 'on the carrier' : 'at home'} by itself. L again, or a firm move, and you have it back` : 'You have the aircraft', '#9fe0ff', 5); }
    const list = ['aam', 'rocket', 'bomb'].filter(k => p.spec.stores[k]); let pick = hit('KeyR') || tap(B.weapon) ? list[(list.indexOf(p.weapon) + 1) % list.length] : null;
    list.forEach((k, i) => { if (hit('Digit' + (i + 1))) pick = k; });                                // R steps through the weapons, the number keys pick one outright
    if (pick) { p.weapon = pick; if (p.ez) p.ez.own = p.target; hud.say(`${WEAPON[pick]}: ${p.stores[pick]} left. ${scheme() === 'touch' ? 'Fire' : 'Right mouse button or Enter'} launches${simple() ? '' : `, ${onScreen() ? 'Guns' : 'Space'} is the cannon`}`, '#9fe0ff', 3.5); }
    if (simple()) thumbs(p);
    if (orderBtn.textContent !== OBEY[p.order || '']) orderBtn.textContent = OBEY[p.order || ''];   // and this one what the wingmen have been told
    if (weaponBtn.textContent !== WEAPON[p.weapon]) weaponBtn.textContent = WEAPON[p.weapon];           // the on-screen button always names what Fire will launch
    if (hit('KeyT', 'Tab') || tap(B.target)) battle.cycleTarget(p, true);
    if (hit('KeyC') || tap(B.view)) { viewMode = { chase: 'cockpit', cockpit: 'flyby', flyby: 'chase' }[viewMode] || 'chase'; if (viewMode !== 'flyby') { save.view = viewMode; keep(); }   // the fly-by camera is for watching: a flight never starts in it
      hud.say({ chase: 'Chase view', cockpit: 'Cockpit', flyby: 'Fly-by camera' }[viewMode], '#9fe0ff', 2); }   // the view you last flew in is the view the next flight starts in
  }
  if (p.alive && !net && (hit('KeyH') || tap(B.order))) orders();
  if ((hit('KeyP', 'Escape') || tap(B.pause)) && $('panel').hidden) pause(true);
  if (hit('KeyM')) { save.mute = !save.mute; keep(); audio.mute(save.mute); hud.say(save.mute ? 'SOUND OFF' : 'SOUND ON'); }
  padWas = pad ? pad.buttons.map(x => x.pressed) : [];
}

// ---------------------------------------------------------------- per-frame: events, camera, effects
function events() { const loud = mode === 'fly';   // a flight is heard while it is flown: the duel behind the menu and whoever fights on behind the result card are only seen
  for (const e of battle.events) { const feat = mode === 'fly' && score && !net ? score.event(e, player, battle) : null; if (mode === 'fly' && !net) tape.note(e);
    const d = e.pos ? e.pos.distanceTo(camera.position) : 0;
    if (e.type === 'explosion') { fx.explosion(e.pos, e.size, e.water, e.ground, e.vel); if (loud) audio.explosion(d); solid.blast(e.pos, e.size); world.crowd.blast(e.pos, e.size); const w = e.wreck; if (w && !e.water) fx.shatter(...shape(w.spec), w.pos, w.quat, w.fling || w.vel.multiplyScalar(2), !!w.inside); if (d < 600) shake = Math.max(shake, 1.2 * (1 - d / 600)); if (e.burn) fx.burn(e.pos, e.size, battle.time + 80); }
    else if (e.type === 'gun') { const far = e.ac.pos.distanceTo(camera.position); if (far < 2500) fx.guns(e.ac, e.n || 1, far, e.turret); if (e.ac === player) shake = Math.max(shake, 0.12); }
    else if (e.type === 'spark') { fx.spark(e.pos, e.on); }
    else if (e.type === 'mark') { if (mode === 'fly') { audio.mark(); hud.hit(); } }
    else if (e.type === 'puff') fx.puff(e.pos, e.water);
    else if (e.type === 'engine') { fx.engine(e.ac, e.i); if (loud) audio.explosion(e.ac.pos.distanceTo(camera.position) * 2); }
    else if (e.type === 'hit') { bark(player.hp < player.spec.hp * 0.45 ? 'hurt' : 'hit'); lens.uFlash.value = 0.5; shake = Math.max(shake, 0.7); if (loud) { audio.hit(); rumble(90, 0.6); } }
    else if (e.type === 'launch') { if (loud && d < 3000) audio.launch(); if (net && e.to && !e.ac.remote) net.send({ ...(e.ac.bot && { f: e.ac.netId }), t: 'msl', to: e.to === player ? net.id : e.to.netId });
      if (mode === 'fly' && e.kind === 'aam' && e.ac && e.ac !== player && e.ac.team === player.team) radio(e.ac.name, 'Fox two!'); }
    else if (e.type === 'flare') { if (loud) audio.flare(); }
    else if (e.type === 'flak') { if (loud && d < 2500) audio.flak(); }
    else if (e.type === 'taunt') { if (mode === 'fly' && !mission.def.story && e.ac.alive) lines.push([0, e.ac.name, ACES[e.ac.name][e.what]]); }   // the named ones talk (in the story they have their own words)
    else if (e.type === 'turn') { if (mission.back) mission.back.points = score.points; if (!e.run) score?.size(mission); else hud.say(mission.objectives[0].text, '#ffe14a', 5); lineT = 0; lines.push([0, ...e.says], ...(e.also ? [[0, ...e.also]] : []), ...e.aces.map(a => [mission.time + 5, a.name, ACES[a.name].in])); audio.notice(); }
    else if (e.type === 'seen') { hud.say('They can see you: get lower', '#ff9a4a', 3); cue('seen', true); }
    else if (e.type === 'wave') audio.good();
    else if (e.type === 'missed') { hud.say('✗ ' + e.text, '#ff9a4a', 5); audio.bad(); }
    else if (e.type === 'nolock') { if (clock - noLock > 2.5) { noLock = clock; hud.say(e.ground ? `Missiles only find aircraft: ${onScreen() ? 'the Weapon button' : 'R'} changes to rockets or bombs` : e.veil ? 'No lock through cloud: wait until he comes out' : e.past ? 'Too close, head-on: use the guns or come round behind him' : 'No lock yet: keep him near the middle until it says SHOOT', '#ffd24a', 2.5); } }
    else if (e.type === 'empty') bark('empty'), hud.say(`Guns empty: reloading, ${e.secs} s`, '#ff9a4a', 4);
    else if (e.type === 'crew') hud.say('Ground crew at work: stay where you are', '#9fe0ff', 4);
    else if (e.type === 'served') { irisOpen(); hud.say('Repaired and armed: off you go', '#7dff9c', 5); audio.good(); }
    else if (e.type === 'loaded') hud.say('Guns ready', '#7dff9c', 3);
    else if (e.type === 'spent') hud.say(e.what ? `Last ${e.what} gone: more in ${e.secs} s` : `Last missile gone: two more in ${e.secs} s`, '#ff9a4a', 4);
    else if (e.type === 'armed') hud.say(e.what === 'aam' ? 'Two missiles ready' : 'Rockets and bombs ready', '#7dff9c', 3);
    else if (e.type === 'warn') bark('warn'), hud.say('MISSILE LAUNCH', '#ff5a4a', 3);
    else if (e.type === 'cue') { if (e.drop) lines = lines.filter(l => isNaN(l[0]) || l[0] <= mission.time); cue(e.key, true); (mission.heard ||= {})[e.key] = 1; }
    else if (e.type === 'shaken') { if (mode === 'fly' && (e.ac === player || e.by === player)) hud.say(e.ac === player ? 'The missile lost you in the cloud' : 'Your missile lost its target in the cloud', e.ac === player ? '#7dff9c' : '#ffd24a', 4); }
    else if (e.type === 'gate') audio.gate(e.last);
    else if (e.type === 'objective') { hud.say('✓ ' + e.text, '#7dff9c', 5); audio.good(); cue('o' + mission.objectives.findIndex(o => o.text === e.text)); }
    else if (e.type === 'kill' && mode === 'fly') { const v = e.victim, who = e.by ? (e.by.player ? 'You' : e.by.name) : null, told = v.team === 1 && (e.by === player || e.by?.name === 'Rook') && bark(e.by !== player ? 'his' : v.target && v.target !== player && v.target.team === 0 && v.target.alive ? 'saved' : 'kill');
      if (v.ace && !mission.def.story && ACES[v.name]) { for (let i = lines.length; i--;) if (lines[i][1] === v.name) lines.splice(i, 1); lines.push([0, v.name, ACES[v.name].out]); lineT = 0; if (e.by === player || feat) (mission.aces ||= []).push(v.name); }
      if (v.player && e.by?.ace && !mission.def.story) lines.push([0, e.by.name, ACES[e.by.name].won]);
      if (v.player) { hud.say(e.by ? `Shot down by ${e.by.name || 'a battery on the ground'}` : `You crashed${v.crashWhy ? ': ' + v.crashWhy : ''}`, '#ff5a4a', 6); if (net) { deaths++; net.send({ t: 'dead', by: e.by?.netId || null, how: e.how }); } }
      else if (v.bot) { const by = e.by ? e.by === player ? net.id : e.by.netId : null; bots?.down(v, by, e.how); if (e.by === player) { save.coins += 15; keep(); } hud.say(who ? `${who} shot down ${v.name}` : `${v.name} crashed`, who === 'You' ? '#ffe14a' : '#ccc', 5); }
      else if (v.remote) { /* the other player announces their own end */ }
      else if (feat) { /* the line under the gunsight says it */ }
      else if (who) hud.say(v.team === player.team ? `${v.name} is down` : `${who === 'You' ? 'Splash one!' : who + ':'} ${v.spec.name} destroyed${e.how === 'missile' ? ' by missile' : ''}`, v.team === player.team ? '#ff9a4a' : who === 'You' ? '#ffe14a' : '#7cc4ff');
      else hud.say(`${v.name || v.spec.name} crashed`, '#ccc');
      if (e.by === player && !v.player && net) hud.hit(true);
      if (feat) { const last = !battle.aircraft.some(o => o.alive && o.team !== player.team && (v.tag === 'drone' || o.tag !== 'drone')), show = save.killcam !== 'off' && (last || v.ace); if (show || !(slowmo > 0 && killCam)) { killCam = show ? v : null; slowmo = show ? 1.3 : save.killcam === 'off' ? 0 : 0.09; slow = show ? 0.3 : 0.12; }   // the world catches its breath at every kill; the camera turns to look only at an ace, or the last of them
        hud.hit(true); audio.kill(show); rumble(show ? 420 : 220, 1); shake = Math.max(shake, 0.6); camera.fov -= 5 * (save.shake ?? 1); const w = battle.aircraft.find(o => o.alive && o.team === player.team && o !== player); if (w && !told && Math.random() < 0.6) { radioT = 0; radio(w.name, ['Good kill, lead!', 'Splash one!', 'Nice shooting!'][Math.floor(Math.random() * 3)]); } } }
    else if (e.type === 'groundkill') { if (mode === 'fly' && e.by === player) { if (e.g.kind === 'aaa' || e.g.kind === 'sam') bark('ground'); hud.hit(true); audio.kill(); rumble(160, 0.8); } }
  }
  battle.events.length = 0;
}
function sync(dt) {
  lineUp();
  for (const { ac, group } of crafts) { group.visible = !ac.waiting && !(ac.crashed && !ac.alive); group.position.copy(ac.pos); group.quaternion.copy(ac.quat); const d = group.position.distanceToSquared(camera.position); if (group.userData.bomber) group.userData.tick(group, ac, dt, d); else animateAircraft(group, ac, dt, d > 1e5, d < 200); }
  world.strike(dt); solid.update(dt); world.deflect(!!player?.cat && player.onGround);
  world.gates.tick(dt, AIR.uTime.value, mission?.gate ?? 0, AIR.uLamps.value);
}
const lean = { x: 0, y: 0, tx: 0, ty: 0 }, camOff = new THREE.Vector3(0, 0, 1), dA = new THREE.Vector3(), dB = new THREE.Vector3(); let shotWas = -1, heroAt = 0, heroKey = '', lastTitle = '';
const RELEASE = 83, NEWS = ['Explosions burn like fuel: yellow and orange torn by black soot, burning wreckage that falls on long trails of smoke, and firelight on the ground at night', 'Fly into the sun and the picture stops down like an eye: ridges and aircraft stand out dark against it', 'The people of the story from close by: hair in single strands, skin with pores, lines that come with a feeling, lashes, and eyes that hold the light of the room', 'There is a trailer: press "Watch the trailer" beside Fly', 'A waterfall 450 metres high falls into the fjord, with mist at its foot, wet rock round it and a rainbow when the sun is behind you', 'Storms have lightning: clouds light up from inside, bolts reach the sea, and thunder comes as late as it is far', 'Nights after the moon: cold light, deep shade, water that shines, and leaves and stones that glint when it rains', 'The picture is taken by a real lens: soft background behind whoever speaks, dust that shows against the sun, and an outside camera that follows a little late', 'The people of the story are alive between their lines: they breathe, glance about and use their hands, with clean hair edges and teeth in the shade of the mouth', 'Your story is your own: four questions at home and in the pub, and what you do in chapters 9 and 10, change what is said afterwards and how it ends', 'The radio answers what you do: your wingman calls your kills, a missile on your tail and your empty guns', 'All fifteen scenes are directed anew, through a camera held in the hand'];
const RANKS = [[0, 'Cadet'], [6, 'Pilot'], [18, 'Flight Leader'], [36, 'Squadron Leader'], [60, 'Wing Commander'], [90, 'Ace'], [105, 'Ace of Aces']], medals = () => Object.values(save.medals).reduce((n, v) => n + v, 0);
const rank = (n = medals()) => { const i = RANKS.reduce((b, r, j) => n >= r[0] ? j : b, 0); return { name: RANKS[i][1], next: RANKS[i + 1] }; };   // rank is earned with medals: 105 in all
addEventListener('pointermove', e => { lean.tx = e.clientX / innerWidth * 2 - 1; lean.ty = e.clientY / innerHeight * 2 - 1; });
const flyby = { t: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };
// A camera somebody holds. hand(k): never quite still, k in shares of the picture's height. trail: outside your aircraft the camera flies behind it like a wingman who reacts late: it falls back when you light the reheat and swings wide when you pull.
const hand = k => { k *= camera.fov / 57.3 * (save.shake ?? 1); camera.rotateX((Math.sin(clock * 1.1) + 0.6 * Math.sin(clock * 2.3 + 1)) * k); camera.rotateY((Math.sin(clock * 0.8 + 2) + 0.6 * Math.sin(clock * 1.9 + 4)) * k); };
const trail = { v: new THREE.Vector3(), o: new THREE.Vector3(), step(p, dt) { if (this.v.distanceTo(p.vel) > 90) { this.v.copy(p.vel); this.o.set(0, 0, 0); } this.v.lerp(p.vel, ease(dt, 4)); this.o.addScaledVector(this.v, dt).addScaledVector(p.vel, -dt).multiplyScalar(1 - ease(dt, 3)); } };
const focus = (m, f) => lens.uFocus.value.set(m, m > 0 && !(stage.lite || POCKET) ? Math.min(0.01, (0.012 / Math.tan(camera.fov * Math.PI / 360)) ** 2 / (f * m * 0.024)) : 0);   // a real lens: metres it is set to, and its f-number; what it smears at the horizon, in shares of the picture's height
function updateCamera(dt) {
  const p = player, entry = crafts.find(x => x.ac === p), len = (entry?.group.userData.len ?? 12) * (p.spec.scale || 1), speed = p.vel.length();
  rp.copy(p.pos); p.forward(a); lens.uFocus.value.y = 0;   // sharp, unless the view below sets a focus: a view that returns early once kept the room's
  if (window.__spot) { const s = window.__spot; camera.position.set(s[0], s[1], s[2]); camera.up.copy(UP); camera.lookAt(s[3], s[4], s[5]); camera.fov = s[6] || 50; camera.near = 0.5; camera.updateProjectionMatrix(); return; }   // tests only: a camera anywhere
  if (act?.on) { camera.up.copy(UP); home.lead(camera, home.site.y); camera.near = 2; camera.clearViewOffset(); camera.updateProjectionMatrix(); focus(home.focus || 0, 2.8); return; }   // indoors: the world is seen from where the room's camera stands
  if (cine?.show?.on) { const S = cine.show; for (const c of crafts) if (!c.ac.show) c.group.visible = false; showCam(S, camera, paused ? 0 : dt); if (!net) SKY.late = S.t - SKY.t - dt; camera.clearViewOffset(); camera.updateProjectionMatrix(); stage.pit.enabled = false; lens.uBlur.value = save.blur ?? 1; lens.uHeat.value = lens.uG.value = lens.uRed.value = 0; return; }   // the show: only its two are seen, from its own camera, under the clouds of the moment it was flown in (gfx.js adds dt to SKY.t before it draws)
  let fov = 58, far = 0, stop = 2;
  const wide = mode === 'menu' && innerWidth > 900, vw = innerWidth, vh = innerHeight;                                       // in the menu the aircraft is framed to the right of the panel
  const off = wide ? 0.03 : cine?.walk ? 0.11 : 0;                                                          // and in the walk-round it is lifted clear of what is being said
  if (off) { if (!camera.view?.enabled || camera.view.fullWidth !== vw || camera.view.fullHeight !== vh || camera.view.offsetY !== off * vh) camera.setViewOffset(vw, vh, wide ? -240 : 0, off * vh, vw, vh); } else if (camera.view?.enabled) camera.clearViewOffset();   // -240: half the 480-wide panel
  if (mode === 'fly' && cine?.shot?.spot) { camera.position.copy(cine.shot.spot); camera.up.copy(UP); camera.lookAt(cine.shot.at); hand(0.0016); far = camera.position.distanceTo(cine.shot.at); stop = 4; fov = 26; }
  else if (mode === 'fly' && (cine || photo)) { const P = photo || cine.shot || { yaw: clock * 0.14 + 2.4, pitch: 0.16 + 0.06 * Math.sin(clock * 0.2), far: 1.85 };                 // a story opening, or photo mode: round the aircraft, wherever it is
    b.set(Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), Math.cos(P.yaw) * Math.cos(P.pitch)).multiplyScalar(len * P.far).applyQuaternion(q0.setFromAxisAngle(UP, -p.heading));
    camera.position.copy(P.at || rp).add(b); camera.position.y = Math.max(camera.position.y, Math.max(0, terrainHeight(camera.position.x, camera.position.z)) + 1.2); camera.up.copy(UP); camera.lookAt(P.at || rp); if (!photo) hand(0.0016); far = camera.position.distanceTo(P.at || rp); stop = 1.6; fov = photo ? 46 : 38; }
  else if (mode === 'menu') { lean.x += (lean.tx - lean.x) * Math.min(1, dt * 3); lean.y += (lean.ty - lean.y) * Math.min(1, dt * 3); const hero = Math.max(0, 1 - (performance.now() - heroAt) / 1300);
    const foe = duel && duel.alive && p.alive ? duel : null, shot = foe ? Math.floor(clock / 9) % 3 : 1;                 // the duel is cut every nine seconds: over your shoulder, round your aircraft, over the other pilot's shoulder
    if (shot === 1) { const ang = clock * 0.11 + 2.4 + lean.x * 0.22, far = 1.75 * (1 + 0.45 * hero * hero); b.set(Math.sin(ang) * len * far, len * (0.3 + 0.12 * Math.sin(clock * 0.07) + lean.y * 0.16), Math.cos(ang) * len * far); camera.position.copy(rp).add(b.applyQuaternion(p.quat)); camera.up.copy(UP); camera.lookAt(rp); }
    else { dB.copy(foe.pos); const A = shot ? dB : rp, B = shot ? rp : dB; dA.copy(A).sub(B).normalize(); if (shot !== shotWas) camOff.copy(dA); else camOff.lerp(dA, ease(dt, 2.2)).normalize();
      b.crossVectors(UP, camOff).normalize(); camera.position.copy(A).addScaledVector(camOff, len * 2.3).addScaledVector(b, len * (0.7 + lean.x * 0.5)); camera.position.y += len * (0.5 + lean.y * 0.2); camera.position.y = Math.max(camera.position.y, Math.max(0, terrainHeight(camera.position.x, camera.position.z)) + 4);
      camera.up.copy(UP); camera.lookAt(b.copy(A).lerp(B, 0.06)); }
    shotWas = shot; fov = 42; }
  else if (!p.alive) { camera.up.copy(UP); if (camera.position.distanceTo(rp) < 60) camera.position.addScaledVector(b.copy(camera.position).sub(rp).setY(0.4).normalize(), 20 * dt); camera.position.y = Math.max(camera.position.y, Math.max(0, terrainHeight(camera.position.x, camera.position.z)) + 6); camera.lookAt(rp); }
  else if (viewMode === 'cockpit') { // the pilot's head: it looks where the aircraft is being flown, leads the turn, sinks under g, and can lock onto the target
    const eye = entry.group.userData.eye, watch = keys.has('KeyV') && p.target && p.target.alive, k = watch ? 1 : mouseAim ? 0.6 : 0;
    (watch ? b.copy(p.target.pos).sub(rp).normalize() : b.copy(aimDir)).applyQuaternion(q0.copy(p.quat).invert());                                          // where to look, in the aircraft's own axes
    const yaw = clamp(Math.atan2(-b.x, -b.z) * k, watch ? -2.5 : -1, watch ? 2.5 : 1) + clamp(p.omega.y * 0.25, -0.5, 0.5), pitch = clamp(Math.asin(clamp(b.y, -1, 1)) * k, -0.5, watch ? 1.35 : 0.8) + clamp(p.omega.x * 0.22, -0.15, 0.45);
    headYaw += (yaw - headYaw) * ease(dt, 6); headPitch += (pitch - headPitch) * ease(dt, 6);
    camera.position.copy(b.set(-Math.sin(headYaw) * 0.16, eye.y - clamp((p.g - 1) * 0.012, -0.03, 0.09), eye.z).multiplyScalar(p.spec.scale || 1).applyQuaternion(p.quat)).add(rp);
    camera.quaternion.copy(p.quat); camera.rotateY(headYaw); camera.rotateX(headPitch); camera.rotateZ(clamp(p.omega.z * 0.03, -0.08, 0.08)); fov = 72 + (save.fov || 0); }
  else if (viewMode === 'flyby' && !(slowmo > 0 && killCam)) { // a camera standing ahead of the aircraft that watches it come, pass and go, then moves on
    if (!flyby.t || (flyby.t -= dt) <= 0 || flyby.pos.distanceTo(rp) > Math.max(900, speed * 5)) { flyby.t = 6; flyby.pos.copy(rp).addScaledVector(p.vel, 2.3).addScaledVector(c.set(1, 0, 0).applyQuaternion(p.quat).setY(0).normalize(), (Math.random() < 0.5 ? -1 : 1) * len * (1.2 + Math.random()));
      flyby.pos.y += len * (Math.random() * 0.9 - 0.35); flyby.pos.y = Math.max(flyby.pos.y, Math.max(0, terrainHeight(flyby.pos.x, flyby.pos.z)) + 2); }
    camera.position.copy(flyby.pos); camera.up.copy(UP); far = camera.position.distanceTo(rp); stop = 1.6; fov = clamp(2 * Math.atan(len * 1.25 / far) * 57.3, 4, 62); dA.copy(rp).sub(flyby.pos).normalize();
    if (flyby.t === 6) { camera.fov = fov; flyby.look.copy(dA); } else flyby.look.lerp(dA, ease(dt, 7)).normalize(); const late = flyby.look.angleTo(dA), most = camera.fov / 57.3 * 0.26; if (late > most) flyby.look.lerp(dA, 1 - most / late).normalize();   // whoever holds it is a moment late as the aircraft goes by, and never loses it
    camera.lookAt(c.copy(flyby.pos).add(flyby.look)); hand(0.003); }   // a long lens that keeps the aircraft about a quarter of the frame wide; a new position cuts, it does not zoom
  else {
    const kc = slowmo > 0 && killCam, watch = kc || (keys.has('KeyV') && p.target && p.target.alive);
    if (watch) b.copy((kc || p.target).pos).sub(rp).normalize(); else if (mouseAim) b.copy(aimDir); else b.copy(a);
    camDir.lerp(b, ease(dt, mouseAim || watch ? 14 : 4.5)).normalize();
    camUp.copy(UP).lerp(c.set(0, 1, 0).applyQuaternion(p.quat), 0.14).normalize();
    const dist = len * 0.95 + 5.5 + speed * 0.009, h = len * 0.2 + 1.3;
    trail.step(p, dt); dB.copy(rp).addScaledVector(trail.o, 0.25 * (save.shake ?? 1)).addScaledVector(a, clamp(trail.o.dot(a) * 1.6, -3, 1) * (save.shake ?? 1));
    camera.position.copy(dB).addScaledVector(camDir, -dist).addScaledVector(UP, h);
    camera.position.y = Math.max(camera.position.y, Math.max(0, terrainHeight(camera.position.x, camera.position.z)) + 2.5);
    camera.up.copy(camUp); camera.lookAt(c.copy(dB).addScaledVector(camDir, 400).addScaledVector(UP, h));
    fov = 58 + (save.fov || 0) + clamp(speed / 380, 0, 1) * 12 + p.ab * 5;
  }
  shake = Math.max(0, shake - dt * 2.2); const s = (shake + (mode === 'fly' && p.alive ? clamp((speed - 150) / 900, 0, 0.12) * (p.agl < 150 ? 2 : 1) + p.ab * 0.05 + Math.max(0, p.g - 6) * 0.04 + (p.onGround ? 0 : p.sep > 0.25 ? 0.5 : p.buffet * 0.16 + Math.min(0.25, Math.abs(p.airRoll) * 0.6 + Math.abs(p.airUp) * 0.05)) : 0)) * (save.shake ?? 1); // the airframe shakes when the wing stalls
  if (s > 0) { const w = k => (Math.sin(clock * 53 + k) + Math.sin(clock * 81 + k * 2.3) + Math.sin(clock * 29 + k * 4.1)) * 0.22; camera.rotateX(w(0) * 0.012 * s); camera.rotateY(w(1.7) * 0.012 * s); camera.rotateZ(w(4) * 0.02 * s); }   // a shake of 5 to 13 swings a second: a new random place every frame was a tremble, the worse the faster the screen
  const inPit = mode === 'fly' && viewMode === 'cockpit' && p.alive, P = entry?.group.userData; stage.pit.enabled = inPit; stage.pit.cabin = P?.kit?.mirrors ? P.cabin : null;
  if (P && !!P.inPit !== inPit) enter(entry.group, inPit);
  camera.fov += (fov - camera.fov) * ease(dt, 3); if (cine?.walk && cine.walk.close !== cine.walk.was) { cine.walk.was = cine.walk.close; camera.fov = fov; } camera.near = cine?.shot?.spot ? 0.3 : cine?.walk ? 0.8 : mode === 'fly' && viewMode === 'cockpit' && p.alive && !cine && !photo ? clamp(p.agl * 0.03, 2, 9) : Math.max(0.5, Math.min(clamp(p.agl * 0.03, 2, 9), camera.position.distanceTo(rp) - len * 0.72));   // never through your own aircraft: above 300 m it used to cut the propeller fighters' tails off. The walk-round's camera stands on the apron: the ground at its feet must not be cut away
  camera.updateProjectionMatrix(); focus(far, stop);
  // The lens reacts: streaks at speed down low, grey-out under sustained g, red-out pushing over.
  const fly = mode === 'fly' && p.alive;
  lens.uBlur.value = save.blur ?? 1;
  gLoc = clamp(gLoc + (fly ? (p.g > 8 ? (p.g - 8) * 0.14 : -0.6) : -1) * dt, 0, 1); lens.uG.value = gLoc;
  let heat = 0; const B = P?.burners;                                                                                          // heat haze behind your own jet pipe, seen from outside
  if (fly && !inPit && B?.length) { dA.set(0, 0, 0); for (const k of B) dA.add(k.position); dA.multiplyScalar(1 / B.length).setZ(B[0].userData.z); dB.copy(dA).setZ(dA.z + B[0].userData.len * 1.2); entry.group.localToWorld(dA); entry.group.localToWorld(dB);
    const far = camera.position.distanceTo(dA); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); dA.project(camera); dB.project(camera);
    if (dA.z < 1 && dB.z < 1) { heat = clamp(0.3 * p.thr + p.ab, 0, 1); lens.uHeatA.value.set(dA.x * 0.5 + 0.5, dA.y * 0.5 + 0.5); lens.uHeatB.value.set(dB.x * 0.5 + 0.5, dB.y * 0.5 + 0.5); lens.uHeatR.value = B[0].userData.wide * 0.6 / (far * 2 * Math.tan(camera.fov * Math.PI / 360)); } }
  lens.uHeat.value = heat;
  lens.uRed.value += ((fly && p.g < -1.6 ? clamp((-p.g - 1.6) / 2, 0, 1) : 0) - lens.uRed.value) * ease(dt, 3); lens.uFlash.value = Math.max(0, lens.uFlash.value - dt * 2.5);
}

// ---------------------------------------------------------------- flow: pause, results
function pause(on) { paused = on && !net; audio.hold(paused); if (on) { document.exitPointerLock?.(); card(net ? 'Room ' + ui.room : 'Paused', net ? 'The fight goes on while this is open.' : act ? act.A.title : cine?.show ? SHOW.title : mission.def.brief, settingsNow(), [['Resume', () => { pause(false); if (!cine) lockPointer(); }, true], ...(net || cine ? [] : [['Restart', () => { fly(); lockPointer(); }]]), ['Settings', () => openSheet('controls')], ['Graphics', () => openSheet('display')], ['Sound', () => openSheet('sound')], ['Controllers', () => openSheet('devices')], ...(net || cine ? [] : [['Photo', () => shoot(true)]]), [net ? 'Leave room' : 'Menu', () => net || cine || mission.time < 15 || mission.status !== 'running' ? toMenu() : mission.run ? card('End the run here?', 'What you have scored counts.', '', [['Keep flying', () => pause(true), true], ['End the run', () => { mission.why = 'You called it a day.'; finish(); }]]) : card('Leave this flight?', 'The sortie ends here and nothing from it is kept.', '', [['Keep flying', () => pause(true), true], ['Leave', toMenu]])]]); } else { $('panel').hidden = true; $('sheet').hidden = true; } }
const quality = () => stage.lite ? 'Performance' : QUAL[stage.quality], graphics = () => (save.quality === 'auto' ? 'Auto, now ' : '') + quality();
const MODELS = { assisted: 'Assisted', pilot: 'Hands-on', realistic: 'Realistic' }, QUAL = ['Low', 'Medium', 'High', 'Ultra'];
const settingsNow = () => `Controls: ${{ auto: 'Auto', mouse: 'Mouse aim', pointer: 'Point to fly', keys: 'Keyboard', touch: 'Touch' }[save.controls]} · Flight model: ${MODELS[save.model] || 'Assisted'}\nGraphics: ${graphics()} · Sound: ${save.mute ? 'muted' : save.volume + ' of 12'} · Push forward: ${save.invert ? 'nose down' : 'nose up'}`;   // what the pause card shows of your settings
let sheetSub = 'controls';
function openSheet(sub) { if (sub) sheetSub = sub; const tabs = $('sheetTabs'), body = $('sheetBody'); tabs.textContent = body.textContent = '';   // Settings, Sound and Controllers over whatever is on screen: the menu or a paused flight
  for (const [k, t] of SETS.slice(0, 4)) { const bt = el('button', 'chip', t); bt.setAttribute('aria-pressed', k === sheetSub); bt.onclick = () => openSheet(k); tabs.append(bt); }
  prefs(body, sheetSub, () => openSheet(), mode !== 'menu'); $('sheet').hidden = false; }
const closeSheet = () => { $('sheet').hidden = true; if (mode === 'menu') drawMenu(); else if (paused) $('cardStats').textContent = settingsNow(); };
$('ack').hidden = !!save.ack || TEST; $('ackOk').onclick = () => { save.ack = true; keep(); $('ack').hidden = true; };
$('sheetBack').onclick = closeSheet; $('snd').onclick = () => openSheet('sound'); $('dev').onclick = () => openSheet('devices'); addEventListener('keydown', e => { if (e.code === 'Escape' && !$('sheet').hidden) closeSheet(); });
function card(title, text, stats, buttons, bad, medal = 0, mark = '', flown = null) { $('card').classList.toggle('mapped', !!flown); $('cardMap').textContent = ''; $('cardMap').hidden = !flown; const G = $('cardGrade'); G.textContent = mark || ''; G.className = 'g' + mark; G.hidden = !mark;
  $('cardTitle').textContent = title; $('cardTitle').className = bad ? 'bad' : ''; $('cardText').textContent = text; $('cardStats').textContent = stats;
  $('cardMedal').textContent = medal ? MEDAL[medal] + ' medal' : ''; $('cardMedal').style.color = ['', '#c98a58', '#e4e8ea', '#e6c88c'][medal];
  const row = $('cardRow'); row.textContent = ''; for (const [label, fn, main] of buttons) { const bt = document.createElement('button'); bt.className = 'btn' + (main ? ' main' : ''); bt.textContent = label; bt.onclick = () => { audio.wake(); fn(); }; row.append(bt); }
  $('panel').hidden = false; row.firstElementChild?.focus(); if (flown) replay($('cardMap'), flown, land());
}
function finish() {
  mode = 'result'; showPad(); document.exitPointerLock?.(); $('top').hidden = true; const won = mission.status === 'won', p = player, L = mission.landing, campaign = ui.tab === 'campaign', tale = ui.tab === 'story' && mission.def.story, t = mission.doneAt || mission.time;
  let medal = 0, prize = p.kills * 15 + (p.groundKills || 0) * 8, note = ''; const was = rank().name, S = save.stats; S.sorties++; S.kills += p.kills; S.ground += p.groundKills || 0; S.secs += mission.time;
  if (campaign && won) { const id = mission.def.id, before = save.medals[id] || 0, k = id + mission.era; medal = medalFor(mission.par, t); prize += Math.max(0, PRIZE[medal] - PRIZE[before]); save.medals[id] = Math.max(before, medal);
    if (!save.best[k] || t < save.best[k]) { if (save.best[k]) note = 'New best time. '; save.best[k] = t; }
    if (mission.par && medal < 3) note += `${MEDAL[medal + 1]} needs ${clockText(mission.par[medal === 1 ? 0 : 1])}.`; }
  if (tale && won) { if (ui.chapter >= (save.story || 0)) prize += 200; save.story = Math.max(save.story || 0, ui.chapter + 1); const T = save.tale ||= {}, id = mission.def.id; if (id === 'n9') { T.owed = mission.heard?.mine ? 1 : 0; T.dry = mission.heard?.dry ? 1 : 0; } if (id === 'n10') T.mercy = mission.mercy ? 1 : 0; note = tell(mission.mercy && mission.def.spare || tale.outro); }   // 200 coins the first time a chapter is finished
  if (rank().name !== was) note = `Promoted to ${rank().name}. ` + note;
  const mark = won && !tale ? score.grade(campaign ? medal : 0) : null, key = mission.def.id + mission.era; let top = '';
  if (mark) { prize += Math.round(score.total / 25); const before = save.tops[key] || 0; save.grades[key] = Math.max(save.grades[key] || 0, GRADES.length - GRADES.findIndex(g => g[0] === mark)); if (score.total > before) { save.tops[key] = score.total; top = before ? `   Best before ${before.toLocaleString('en')}` : ''; if (before) note = 'New best score. ' + note; } else top = `   Best ${before.toLocaleString('en')}`; }
  if (!tale) for (const n of mission.aces || []) { if (!save.aces[n]) { prize += 150; note = `${n} is down: ${Object.keys(save.aces).length + 1} of the ${Object.keys(ACES).length} aces. ` + note; } save.aces[n] = (save.aces[n] || 0) + 1; }
  const R = mission.run; if (R) { const pts = `endless${mission.era}`, far = `waves${mission.era}`, before = save.tops[pts] || 0, was = save.tops[far] || 0; prize += Math.round(score.points / 60); top = before ? `   Best ${Math.max(before, score.points).toLocaleString('en')}` : '';   // the two bests of a run are kept with the best scores: they are merged the same way between devices
    note = `${mission.why.replace(/\.$/, '')}, ${R.done ? `after ${R.done} ${R.done === 1 ? 'wave' : 'waves'}` : 'in the first wave'}. ` + (score.points > before && before ? 'That is your best score. ' : '') + (R.done > was && was ? 'You have never got further.' : was ? `Your furthest is ${was}.` : '') + note; save.tops[pts] = Math.max(before, score.points); save.tops[far] = Math.max(was, R.done); }
  save.coins += prize; save.pat = Date.now(); keep(); push();
  const feats = Object.entries(score.counts).filter(([k]) => k !== 'Gate').sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, n]) => k[0].toUpperCase() + k.slice(1) + (n > 1 ? ' ×' + n : ''));
  const stats = [R ? `Score ${score.points.toLocaleString('en')}${score.top > 1 ? `   Longest chain ×${+score.top.toFixed(1)}` : ''}${top}` : '', R && Object.keys(R.had).length ? 'Taken along: ' + Object.entries(R.had).map(([k, n]) => TAKE[k].name.toLowerCase() + (n > 1 ? ' ×' + n : '')).join(', ') : '', mark ? `Score ${score.total.toLocaleString('en')}${score.top > 1 ? `   Longest chain ×${+score.top.toFixed(1)}` : ''}${top}` : '', (mark || R) && feats.length ? feats.join(', ') : '', `Time ${clockText(t)}${mission.par ? `   Silver ${clockText(mission.par[0])}   Gold ${clockText(mission.par[1])}` : ''}`, `Air kills ${p.kills}   Ground kills ${p.groundKills || 0}`,
    L ? `Touchdown ${(L.sink * FT * 60).toFixed(0)} ft/min at ${(L.speed * KT).toFixed(0)} kts: ${L.sink < 1.5 ? 'greased it' : L.sink < 3 ? 'good' : 'firm'}` : '', prize ? `+${prize} coins` : ''].filter(Boolean).join('\n');
  const ev = EVENTS[ui.event], next = won && (tale ? ui.chapter + 1 < STORY.length : campaign && (ui.level + 1 < ev.levels.length || ui.event + 1 < EVENTS.length));
  won ? tale ? audio.good() : audio.won() : R?.done > 2 ? audio.won() : audio.bad();
  if (R && !p.alive) note += ' ' + advice(tape, mission, onScreen());
  card(R ? 'Run over' : won ? (tale ? (next ? `Chapter ${ui.chapter + 1} complete` : 'Northlight is over') : 'Mission complete') : 'Mission failed', R ? note : won ? note || `Good work${save.name ? ', ' + save.name : ''}.` : `${mission.why.replace(/\.$/, '')}. ${advice(tape, mission, onScreen())}`, stats,
    [...(tale && won && !next ? [['Go home', () => visit(ACTS[11]), true]] : next ? [[tale ? 'Next chapter' : 'Next level', () => { if (tale) ui.chapter++; else if (++ui.level >= ev.levels.length) { ui.level = 0; ui.event++; } fly(); lockPointer(); }, true]] : []), ...(!won && (mission.back || mission.from) ? [['Go on from halfway', () => { fly({ back: mission.back }); lockPointer(); }, true], ['From the start', () => { fly({ anew: true }); lockPointer(); }]] : [...(R && waves().at(-1) > (ui.wave || 1) ? [[`From wave ${waves().at(-1)}`, () => { ui.wave = waves().at(-1); fly(); lockPointer(); }]] : []), [won || R ? 'Fly again' : 'Try again', () => { fly(); lockPointer(); }, !next && !(tale && won)]]), ['Menu', toMenu]], !won && !R, medal, mark, !net && tape.worth ? tape : null);
}

// ---------------------------------------------------------------- menu (DOM)
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }, esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const bar = v => `<u style="width:${Math.round(clamp(v, 0.08, 1) * 100)}%"></u>`;
const MAP = { x0: -16000, x1: 22000, z0: -54000, z1: 6000 }; let mapBg = null; const scratch = new Battle();
function drawMap(def) { // the level from above: north is up, sea dark, land by height; gates amber, targets and bandits red, you green
  const cv = $('map'), x = cv.getContext('2d'), W = cv.width, H = cv.height, X = wx => (wx - MAP.x0) / (MAP.x1 - MAP.x0) * W, Y = wz => (wz - MAP.z0) / (MAP.z1 - MAP.z0) * H;
  const L = land();
  if (mapBg?.land !== L) { mapBg = x.createImageData(W, H); mapBg.land = L; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const h = terrainHeight(MAP.x0 + (i + 0.5) / W * (MAP.x1 - MAP.x0), MAP.z0 + (j + 0.5) / H * (MAP.z1 - MAP.z0));
    mapBg.data.set([...shade(h, L), 255], (j * W + i) * 4); } }
  x.putImageData(mapBg, 0, 0);
  x.fillStyle = 'rgba(134, 239, 176, 0.75)'; x.strokeStyle = 'rgba(134, 239, 176, 0.13)'; x.lineWidth = 1; x.beginPath(); for (let k = MAP.x0 + 6000; k < MAP.x1; k += 10000) { x.moveTo(X(k), 0); x.lineTo(X(k), H); } for (let k = MAP.z0 + 4000; k < MAP.z1; k += 10000) { x.moveTo(0, Y(k)); x.lineTo(W, Y(k)); } x.stroke();   // a line every 10 km
  x.font = '700 11px "B612 Mono", monospace'; x.fillText('N', W - 14, 24); x.fillRect(W - 11, 5, 1.5, 8);
  const dot = (wx, wz, col, r = 2.5, sq) => { x.fillStyle = col; x.beginPath(); sq ? x.rect(X(wx) - r, Y(wz) - r, r * 2, r * 2) : x.arc(X(wx), Y(wz), r, 0, 7); x.fill(); };
  dot(HOME.x, HOME.z, '#fff', 2.5, true); dot(CARRIER.x, CARRIER.z, '#7cc4ff', 2.5, true); dot(ENEMY_BASE.x, ENEMY_BASE.z, '#ff9a8a', 2, true);
  const s = startMission(def, scratch, save.aircraft, { enemies: ui.enemies, wingmen: ui.wingmen, skill: ui.skill, start: ui.tab === 'free' && ui.sub === 'free' ? ui.start : undefined });
  if (s.gates.length) { x.strokeStyle = '#ffb238'; x.lineWidth = 1; x.beginPath(); x.moveTo(X(s.player.pos.x), Y(s.player.pos.z)); for (const g of s.gates) x.lineTo(X(g.x), Y(g.z)); x.stroke(); for (const g of s.gates) dot(g.x, g.z, '#ffb238', 2); }
  for (const g of scratch.ground) if (g.tag) dot(g.pos.x, g.pos.z, '#ff4a3a', 2.5, true); for (const e of scratch.aircraft) if (e.team === 1) dot(e.pos.x, e.pos.z, '#ff4a3a', 2);
  const px = X(s.player.pos.x), py = Y(s.player.pos.z), a = s.player.heading; x.strokeStyle = 'rgba(134, 239, 176, 0.5)'; for (const km of [5, 10]) { x.beginPath(); x.arc(px, py, km * 1000 / (MAP.x1 - MAP.x0) * W, 0, 7); x.stroke(); }   // you, pointing the way you will face, with rings at 5 and 10 km
  x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = '#86efb0'; x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 5); x.lineTo(0, 2.5); x.lineTo(-5, 5); x.fill(); x.restore(); return s;
}
// ---------------------------------------------------------------- settings pages: the same pages serve the menu's Settings tab, the Sound and Controllers buttons in the top bar, and the pause card
const SETS = [['controls', 'Controls'], ['sound', 'Sound'], ['devices', 'Controllers'], ['display', 'Graphics'], ['game', 'Game']], HUDC = { auto: '', amber: '#ffc24a', white: '#eef2f4', cyan: '#7fe8ff' }; let resetArmed = false;
function prefs(page, sub, redraw, flying) {
  const done = () => { keep(); applySettings(); redraw(); }, note = html => page.append(el('p', 'note', html)), press = (row, text, fn) => { const bt = el('button', 'chip', text); bt.onclick = fn; row.append(bt); return bt; }, group = label => { const row = el('div', 'opts'); row.append(el('span', 'label', label)); page.append(row); return row; };
  const chips = (label, get, set, vals) => { const row = group(label); for (const [val, text] of vals) press(row, text, () => { set(val); done(); }).setAttribute('aria-pressed', get() === val); };
  const stepper = (label, get, set, lo, hi, by = 1, show = v => v) => { const s = el('span', 'step', `<span class="label">${label}</span><button aria-label="less ${label}">−</button><b>${show(get())}</b><button aria-label="more ${label}">+</button>`), [a, b] = s.querySelectorAll('button'); a.onclick = () => { set(Math.max(lo, +(get() - by).toFixed(2))); done(); }; b.onclick = () => { set(Math.min(hi, +(get() + by).toFixed(2))); done(); }; page.append(s); };
  const field = (label, value, set, max, hint) => { const f = el('label', 'field', `<span class="label">${label}</span>`), i = el('input'); i.value = value; i.maxLength = max; i.placeholder = hint; i.spellcheck = false; i.oninput = () => { set(i.value); keep(); }; f.append(i); page.append(f); return i; };
  if (sub === 'controls') {
    chips('Controls', () => save.controls, v => { save.controls = v; }, [['auto', 'Auto'], ['mouse', 'Mouse aim'], ['pointer', 'Point to fly'], ['keys', 'Keyboard'], ['touch', 'Touch']]);
    page.append(el('p', 'note', { auto: 'Auto: mouse aim, switching to the on-screen stick the moment you touch the screen.', mouse: 'Mouse aim: click the view to lock the pointer, then point where you want to fly.', pointer: 'Point to fly: for touchpads, or a mouse with no keyboard. The pointer stays free; how far it sits from the middle of the screen is how hard you turn.', keys: 'Keyboard: W A S D or the arrows, nothing else needed.', touch: 'Touch: a stick under your left thumb, buttons under your right.' }[save.controls]));
    chips('Touch flying', () => save.thumbs === 'full' ? 'full' : 'easy', v => { save.thumbs = v; }, [['easy', 'Easy'], ['full', 'Full controls']]);
    page.append(el('p', 'note', save.thumbs === 'full' ? 'Full controls: you work the throttle, guns, gear, flaps and brakes yourself.' : 'Easy: push toward an enemy, a gate or the runway and the aircraft flies there. It works the throttle, the wheels and the guns; you choose when to fire the rest. Needs the Assisted flight model.'));
    chips('Buttons', () => save.buttons, v => { save.buttons = v; }, [['auto', 'When needed'], ['on', 'Always on screen'], ['off', 'Never']]);
    if (flying) note(`Flight model: <b>${MODELS[save.model] || 'Assisted'}</b>. It is set for the whole flight: change it from the menu.`); else { chips('Flight model', () => save.model, v => { save.model = v; }, Object.entries(MODELS));
      page.append(el('p', 'note', save.model === 'assisted' ? 'Assisted: the same physics, with a flight computer between you and the surfaces. Hold a direction and it banks into a level turn; let go and it rolls out. It will not let the wing stall, and keeps you straight on the runway.' : save.model === 'pilot' ? 'Hands-on: you fly the stick, as in the real aircraft. Left and right roll, and the bank stays where you leave it; back pulls g, so a turn is a roll and then a pull. The flight computer still stops the stall and keeps the ball centred.' : 'Realistic: fuel burns and the airframe breaks if you overload it. Propeller aircraft have direct controls: they stall, spin, swing on takeoff and need trimming by hand. Jets keep their fly-by-wire, as the real ones do.')); }
    stepper('Mouse', () => save.sens, v => { save.sens = v; }, 0.4, 2.5, 0.1, v => v.toFixed(1) + '×');
    chips('Pushing up', () => save.invert, v => { save.invert = v; }, [[false, 'Nose up'], [true, 'Nose down, like a real stick']]);
  } else if (sub === 'sound') {
    stepper('Volume', () => save.volume, v => { save.volume = v; }, 0, 12); chips('Sound', () => !!save.mute, v => { save.mute = v; }, [[false, 'On'], [true, 'Muted']]);
    chips('Voices', () => save.voice === 'off' ? 'off' : 'all', v => { save.voice = v; }, [['all', 'Spoken'], ['off', 'Subtitles only']]);
    chips('Music in flight', () => save.music || 'on', v => { save.music = v; }, [['on', 'On'], ['quiet', 'Quiet'], ['off', 'Off']]);
    press(group('Check'), 'Play a test sound', () => { audio.wake(); audio.launch(); setTimeout(() => audio.say('Splash one!'), 900); });
    note('Sound comes out of whatever your device is using. For Bluetooth headphones or a speaker, connect them in the device\'s own Bluetooth settings and the game follows. <b>M</b> mutes at any time.');
  } else if (sub === 'devices') {
    const pads = [...(navigator.getGamepads?.() ?? [])].filter(Boolean), rows = [['Keyboard and mouse', matchMedia('(pointer: fine)').matches ? 'Ready' : 'Not found'], ['Touch screen', navigator.maxTouchPoints ? 'Ready' : 'Not found'], ...pads.map(g => [esc(g.id.replace(/\s*\(.*$/, '').slice(0, 40)), `${isStick(g) ? 'Flight stick' : 'Gamepad'}, ${g.axes.length} axes, ${g.buttons.length} buttons`])];
    page.append(el('div', 'label', 'Connected now')); page.append(el('dl', 'kv', rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')));
    note('<b>Bluetooth controller or flight stick:</b> put it in pairing mode, add it in your device\'s Bluetooth settings, then press any button on it with this page open. A browser cannot pair a controller itself, and only shows one after a button has been pressed.');
    if (pads[0]?.vibrationActuator) press(group('Check'), 'Shake the controller', () => pads[0].vibrationActuator.playEffect?.('dual-rumble', { duration: 300, strongMagnitude: 0.8, weakMagnitude: 0.6 })?.catch?.(() => {}));
    { const pad = getPad(); page.append(el('div', 'label', 'Flight stick or gamepad'));                                    // which device, which axis does what, and every axis moving live
    page.append(el('p', 'note', pad ? `<b>${esc(pad.id.replace(/\s*\(.*$/, '').slice(0, 48))}</b> is connected and is being read as a ${isStick(pad) ? 'flight stick: it moves the controls directly' : 'gamepad'}.` : 'None found yet. Plug it in and press any button on it: a browser only shows a controller once a button has been pressed.'));
    chips('Read it as', () => save.stick.kind, v => { save.stick.kind = v; }, [['auto', 'Auto'], ['stick', 'Flight stick'], ['pad', 'Gamepad']]);
    if (pad && isStick(pad)) { const ax = [['auto', 'Auto'], ...Array.from({ length: Math.max(0, pad.axes.length - 2) }, (_, i) => [i + 2, 'Axis ' + (i + 3)])];
    chips('Twist for the rudder', () => save.stick.twist, v => { save.stick.twist = v; }, ax); chips('Throttle lever', () => save.stick.lever, v => { save.stick.lever = v; }, ax);
    chips('Lever pushed forward', () => save.stick.flip, v => { save.stick.flip = v; }, [[false, 'More power'], [true, 'Less power']]); }
    if (pad) { const live = el('div', 'axes'); live.id = 'axes'; page.append(live); } }
  } else if (sub === 'display') {
    chips('Graphics', () => save.quality, v => { save.quality = v; save.ultra = v === 'ultra'; }, [['auto', 'Auto'], ['performance', 'Performance'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]);
    note(`Drawing now at <b>${quality()}</b>. Low, Medium and High have the same light, clouds, shadows and glow, and differ in how many pixels they draw before the picture is sharpened up to your screen. <b>Performance</b> is for an old or low-end computer: it also leaves out reflections, contact shade and sunbeams. Auto finds the finest picture that stays smooth on this computer and remembers it. Ultra draws more pixels than the screen has and is for a strong graphics card. The game sets no frame-rate limit: it draws as fast as your display refreshes, 60, 144 or 240 times a second.`);
    chips('Frame rate', () => save.rate || 'display', v => { save.rate = v; }, [['display', 'Match the display'], ['max', 'Unlimited']]);
    note('Unlimited draws every frame the device can make, past what the screen can show. It lowers the delay between your hand and the picture on a fast machine, and uses more power. Turn on the counter to see the figure.');
    chips('Caption size', () => save.cap || 'm', v => { save.cap = v; }, [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['xl', 'Extra large']]); chips('Caption backing', () => save.capBg !== false, v => { save.capBg = v; }, [[true, 'Dark panel'], [false, 'None']]);
    chips('Frame rate counter', () => !!save.fps, v => { save.fps = v; }, [[false, 'Hidden'], [true, 'Shown']]);
    chips('Speed and height', () => save.units || 'kt', v => { save.units = v; }, [['kt', 'Knots and feet'], ['metric', 'km/h and metres']]);
    stepper('Instrument brightness', () => save.hudA ?? 1, v => { save.hudA = v; }, 0.3, 1, 0.1, v => Math.round(v * 100) + '%');
    stepper('Field of view', () => save.fov || 0, v => { save.fov = v; }, -10, 15, 5, v => (v > 0 ? '+' : '') + v + '°');
    chips('Camera shake', () => save.shake ?? 1, v => { save.shake = v; }, [[1, 'Full'], [0.5, 'Half'], [0, 'Off']]);
    chips('Motion blur', () => save.blur ?? 1, v => { save.blur = v; }, [[1, 'Full'], [0.5, 'Half'], [0, 'Off']]);
    chips('Kill camera', () => save.killcam || 'on', v => { save.killcam = v; }, [['on', 'On'], ['off', 'Off']]);
    chips('Head-up display colour', () => save.hud || 'auto', v => { save.hud = v; }, [['auto', 'Standard'], ['amber', 'Amber'], ['white', 'White'], ['cyan', 'Cyan']]);
  } else {
    field('Callsign', save.name, v => { save.name = v.slice(0, 16); }, 16, 'Pilot');
    { const row = group('Your progress'); press(row, 'Save to a file', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(save)], { type: 'application/json' })); a.download = 'aviator-save.json'; a.click(); URL.revokeObjectURL(a.href); });
      press(row, 'Load from a file', () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text(), (k, v) => (typeof v === 'string' ? v.replace(/[<>&"]/g, '') : v)); if (!d || typeof d !== 'object' || typeof d.medals !== 'object') throw 0; delete d.owner; Object.assign(save, d); keep(); location.reload(); } catch { ui.status = 'That file is not an Aviator save.'; redraw(); } }; i.click(); });   // a file cannot switch owner mode on, and its text cannot carry markup into the menus
      if (!flying) press(row, 'Watch the opening', () => { closeSheet?.(); prologue(true); });
      if (!flying) press(row, 'Replay the walk-round', () => { save.walked = false; audio.wake(); fly(); });
      press(row, resetArmed === true ? 'Press again to erase medals, coins and paint' : 'Reset progress', () => { if (resetArmed !== true) { resetArmed = true; return redraw(); } localStorage.removeItem(SAVE); location.reload(); }); if (ui.status) note(`<b>${esc(ui.status)}</b>`); }
    if (user) { note(`Signed in as <b>${esc(user.email)}</b>${user.admin ? '. <b>Owner</b>: everything is unlocked.' : '.'}`); const row = group('Account'); press(row, 'Sign out', () => acct.out());
      press(row, resetArmed === 'acct' ? 'Press again to delete your account for good' : 'Delete account', async () => { if (resetArmed !== 'acct') { resetArmed = 'acct'; return redraw(); } try { await acct.remove(); } catch (e) { ui.status = WHY[e.code] ?? 'The account could not be deleted. Try again.'; redraw(); } }); }
    else if (acct === false) note('Sign-in is not available here, so your pilot record is kept on this device only.');
    page.append(el('p', 'note', `${esc(BUILD)} Jet models: "F-16 Fighting Falcon" by k.botond431 and the shape of "Boeing F/A-18E/F Super Hornet" by andertan. Propeller fighters: the shapes of "WWII Soviet Plane (with interior)" by Gonzalo Sánchez and "Corsair F4U-1 Airplane" by Alec Huxley. Propeller bomber: the shape of "Avro683" by manilov.ap. Missile: the body and fins of "AIM-120C AMRAAM" by Jeyhun1985. All six from Sketchfab, CC BY 4.0, changed for the game. Town, cars, airbase, ships, targets and trees: 70 models by Daniel Zhabotinsky, AleixoAlonso, LOLIPOP, Dari, Muhamad Mirza Arrafi, xFORTUNAx and 37 others, all from Sketchfab, CC BY 4.0, changed for the game; each is named with a link under Credits. Cockpit of the propeller fighters: "The Spitfire Cockpit experience" by Alexios Apokaukos; pilot in the seat: "Fighter Pilot Character" by SoftNote; ejection seat by k.botond431; container ship by LavaWave; harbour tug by Sircher; all from Sketchfab, CC BY 4.0, changed for the game. The pilot in the menus: generated with PicoBerry (Tripo), CC BY 4.0. Ground and grass photographs: Poly Haven and ambientCG (CC0) and generated with Higgsfield. Nothing you do here is sent anywhere: progress is kept in this browser only. Online rooms connect the players' browsers directly through PeerJS, so that service and the players in your room can see your network address.`));
    note('<a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a> · <a href="credits.html">Credits</a> · © 2026 Sumaedh');
  }
}
function howTo() { const k = s => `<kbd>${s}</kbd>`;   // what does what, for each way of playing: the How to fly page and the walk-round read from it
    const rest = [['Next weapon, next target', `${k('R')} and ${k('T')}`], ['Flares', `${k('X')} when the missile warning sounds`], ['Orders for your wingmen', `${k('H')}: attack my target, cover me, fight as you like`], ['Land', `Point at the runway: the speed, wheels and flaps look after themselves. Or press ${k('L')} and it lands by itself`], ['Gear, flaps, brakes', `${k('G')}, ${k('F')}, hold ${k('B')}`], ['Cockpit, fly-by camera, watch target', `${k('C')}, ${k('C')} again, hold ${k('V')}`], ['Pause, sound', `${k('P')}, ${k('M')}`]];
    const sets = { kbm: [['Steer', 'Click the view once, then move the mouse. The aircraft flies to where you point.'], ['Throttle', `${k('Shift')} more, ${k('Z')} less, or the mouse wheel`], ['Guns', `Left click or ${k('Space')}`], ['Missile, rocket, bomb', `Right click or ${k('Enter')}`], ['Rudder', `${k('Q')} and ${k('E')}`], ...rest],
      pad: [['Set it up', 'Settings, then Controls: <b>Point to fly</b>'], ['Steer', 'Move the pointer away from the middle of the screen. The further out, the harder the turn. No clicking, no holding.'], ['Throttle', 'Drag the yellow bar at the left edge, or scroll with two fingers'], ['Guns', `Click the view, tap ${k('Space')}, or hold the Guns button`], ['Everything else', 'Fire, Flares, Gear, Flaps, Brake, Weapon, Target, Wingmen, View and Pause are buttons on the screen. The keyboard keys still work if you have them.']],
      touch: save.thumbs === 'full' || save.model !== 'assisted' ? [['Steer', 'Left thumb on the round stick. Push it toward where you want to go: sideways turns, up climbs.'], ['Throttle', 'Slide the yellow bar at the left edge. The orange part at the top is the afterburner.'], ['Shoot', 'Right thumb: hold Guns, tap Fire for a missile, rocket or bomb'], ['Everything else', 'Flares, Gear, Flaps, Brake, Weapon, Target, Wingmen, View and Pause are buttons on the screen'], ['Tip', 'Hold the device sideways and tap ⛶ at the top right for full screen']]
        : [['Steer', 'Left thumb anywhere on the left. Push toward an enemy, a gate or the runway and the aircraft flies there; let go and it stays on him. Push any other way to go that way.'], ['Shoot', 'The guns fire by themselves when they would strike. Tap Fire when it lights up: a missile, rocket or bomb.'], ['Missile coming', 'Flares turns red: tap it, and turn'], ['Take off and land', 'Tap Take off. To land, let go of the stick. The throttle, wheels and brakes work by themselves.'], ['Everything else', 'Target picks another enemy. More opens the weapon, your wingmen, the view and landing.'], ['All the controls', 'Settings, Controls, Touch flying: <b>Full controls</b> gives you throttle, guns, gear, flaps and brakes'], ['Tip', 'Hold the device sideways and tap ⛶ at the top right for full screen']],
      keys: [['Set it up', 'Settings, then Controls: <b>Keyboard</b>'], ['Steer', `${k('W')} ${k('A')} ${k('S')} ${k('D')} or the arrow keys. ${k('S')} pulls the nose up.`], ['Throttle', `${k('Shift')} more, ${k('Z')} less`], ['Guns', k('Space')], ['Missile, rocket, bomb', k('Enter')], ['Rudder', `${k('Q')} and ${k('E')}`], ...rest],
      stick: [['Steer', 'The stick flies the aircraft directly: back to climb, sideways to roll. Twist it for the rudder.'], ['Throttle', 'The lever on the base'], ['Guns', 'Trigger'], ['Missile, rocket, bomb', 'Thumb button (2)'], ['Flares', 'Button 3'], ['Next weapon, next target', 'Buttons 4 and 5'], ['Orders for your wingmen', 'Button 10'], ['Land by itself (Assisted)', 'Button 11'], ['View, gear, flaps, brakes', 'Buttons 6, 7, 8 and 9'], ['Pause', 'Button 12'], ['If an axis is wrong', 'Browsers number a stick’s axes differently. Settings shows every axis moving live and lets you pick which one is the twist and which the throttle.']],
      gamepad: [['Steer', 'Left stick. Right stick left and right is the rudder.'], ['Throttle', 'Right trigger more, left trigger less'], ['Guns', 'A'], ['Missile, rocket, bomb', 'B or X'], ['Flares', 'Left bumper'], ['Next weapon, next target', 'Right bumper, Y'], ['Orders for your wingmen', 'D-pad left'], ['Land by itself (Assisted)', 'D-pad right'], ['Gear, flaps, brakes', 'D-pad down, D-pad up, press the left stick'], ['Pause', 'Start']] };
  return sets; }
function drawMenu() {
  const page = $('page'); page.textContent = ''; document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', t.dataset.tab === ui.tab));
  $('fly').hidden = ui.tab !== 'campaign' && ui.tab !== 'free' && ui.tab !== 'story'; $('side').hidden = ui.tab === 'help' || ui.tab === 'settings'; $('wallet').innerHTML = `◆ ${save.coins} coins`;
  $('chap').innerHTML = `<b>${esc(save.name) || 'Pilot'}</b>${rank().name}${save.owner ? ', owner' : ''}<span>${medals()} of 105 medals</span>`; gate();
  $('fly').textContent = ui.tab === 'story' ? `Fly chapter ${ui.chapter + 1}` : ui.tab === 'campaign' ? 'Fly ' + level().title : 'Fly';
  if (heroKey !== ui.tab + save.aircraft) { heroKey = ui.tab + save.aircraft; heroAt = performance.now(); }                              // a new page or aircraft: the camera starts wide and pushes in
  const heading = (a, b = '') => { const key = ui.tab + a + b, h = el('h2', key !== lastTitle ? 'ttl play' : 'ttl', `<span class="l"><span>${a}</span></span>${b ? `<span class="l" style="--i:1"><span><em>${b}</em></span></span>` : ''}`); lastTitle = key; page.append(h); }, split = name => { const w = name.split(' '); return w.length > 1 ? [w.slice(0, -1).join(' '), w.at(-1)] : [name]; };
  const reads = rows => `<dl class="read">${rows.map(([k, v, u = '']) => `<dt>${k}</dt><dd>${v}${u ? `<small>${u}</small>` : ''}</dd>`).join('')}</dl>`, flown = key => reads([['Top speed', FLOWN[key][0].toLocaleString('en'), 'kt'], ['Turn', FLOWN[key][1].toFixed(1), '°/s'], ['Roll', FLOWN[key][2], '°/s']]);
  const again = () => { attract(); drawMenu(); }, parHtml = s => s.par ? reads([['Bronze', 'Finish'], ['Silver', clockText(s.par[0])], ['Gold', clockText(s.par[1])], ...(save.tops[s.def.id + s.era] ? [['Best score', save.tops[s.def.id + s.era].toLocaleString('en')]] : [])]) : '';
  const chips = (label, get, set, vals) => { const row = el('div', 'opts'); row.append(el('span', 'label', label)); for (const [val, text] of vals) { const bt = el('button', 'chip', text); bt.setAttribute('aria-pressed', get() === val); bt.onclick = () => { set(val); keep(); applySettings(); again(); }; row.append(bt); } page.append(row); };
  const stepper = (label, get, set, lo, hi, by = 1, show = v => v) => { const s = el('span', 'step', `<span class="label">${label}</span><button aria-label="less ${label}">−</button><b>${show(get())}</b><button aria-label="more ${label}">+</button>`); const [m, pl] = s.querySelectorAll('button'); m.onclick = () => { set(Math.max(lo, +(get() - by).toFixed(2))); keep(); applySettings(); drawMenu(); }; pl.onclick = () => { set(Math.min(hi, +(get() + by).toFixed(2))); keep(); applySettings(); drawMenu(); }; page.append(s); };
  const field = (label, value, set, max, hint) => { const f = el('label', 'field', `<span class="label">${label}</span>`), i = el('input'); i.value = value; i.maxLength = max; i.placeholder = hint; i.spellcheck = false; i.oninput = () => { set(i.value); keep(); }; f.append(i); page.append(f); return i; };
  const planes = big => { const pl = el('div', big ? 'planes' : 'planes small'); for (const key of ['peregrine', 'condor', 'swift', 'marlin']) { const s = SPECS[key], bt = el('button', 'plane'); bt.setAttribute('aria-pressed', key === save.aircraft);
    bt.innerHTML = `<strong>${s.name}</strong><span>${s.role}</span>${flown(key)}<div class="bars">Speed${bar(s.power ? 0.3 + s.power / 6e6 : 0.55 + s.tAb / s.mass / 30)}Turn${bar(s.pMax / 6 + (s.power ? 0.35 : 0.1))}Armour${bar(s.hp / 150)}Guns${bar(s.gun.rate * s.gun.dmg / 450)}</div>`;
    bt.onclick = () => { save.aircraft = key; keep(); again(); }; pl.append(bt); } const w = el('div'); w.append(el('div', 'label', big ? 'Measured in flight' : 'Aircraft'), pl); page.append(w); };
  let title = '', brief = '', parText = '', kick = 'Briefing';
  if (ui.tab === 'story') { const done = save.owner ? STORY.length : Math.min(save.story || 0, STORY.length); ui.chapter = Math.min(ui.chapter, done, STORY.length - 1);
    heading('Operation', 'Northlight'); page.append(el('p', 'note', 'Eleven chapters. A pilot comes home after ten years, to an island squadron, a sister, and a lighthouse that has gone dark. Finish a chapter to open the next.')); const list = el('div', 'list');
    STORY.forEach((l, i) => { const open = i <= done, bt = el('button', 'item'); bt.disabled = !open; bt.setAttribute('aria-pressed', i === ui.chapter);
      bt.innerHTML = `<b>${i + 1}</b><span>${open ? l.title : 'Locked'}</span><i>${open ? esc(l.story.place.split('.')[0]) : ''}</i><span class="medal m${i < done ? 3 : 0}" title="${i < done ? 'flown' : 'not flown yet'}"></span>`; bt.onclick = () => { ui.chapter = i; again(); }; list.append(bt); });
    page.append(list); const seen = ACTS.filter((a, i) => save.owner || (save.acts || 0) >> i & 1), row = el('div', 'opts'), chip = (name, A) => { const b = el('button', 'chip', esc(name)); b.onclick = () => visit(A, true); row.append(b); }; chip('Look round the house', lookRound()); const when = a => a.before ? +a.before.slice(1) - (a.set ? 0.5 : 0) : 99; for (const a of seen.sort((a, b) => when(a) - when(b))) chip(a.title, a); const at = el('div'); at.append(el('div', 'label', 'At home and at the pub'), row); page.append(at);
    planes(); const def = level(); drawMap(def); title = def.title; brief = tell(def.story.intro.join(' ')); kick = `Chapter ${ui.chapter + 1} of ${STORY.length}`;
  } else if (ui.tab === 'campaign') {
    heading(...split(EVENTS[ui.event].name)); const row = el('div', 'opts'); EVENTS.forEach((ev, i) => { const got = ev.levels.reduce((n, l) => n + (save.medals[l.id] || 0), 0), bt = el('button', 'chip', `<span class="jersey" style="--j:${JERSEY[ev.id]}"></span>${ev.name} <small>${got}/${ev.levels.length * 3}</small>`); bt.setAttribute('aria-pressed', i === ui.event); bt.onclick = () => { ui.event = i; ui.level = 0; again(); }; row.append(bt); }); page.append(row);
    const ev = EVENTS[ui.event], era = SPECS[save.aircraft].era, list = el('div', 'list'); page.append(el('p', 'note', ev.blurb));
    ev.levels.forEach((l, i) => { const bt = el('button', 'item'), best = save.best[l.id + era]; bt.setAttribute('aria-pressed', i === ui.level);
      bt.innerHTML = `<b>${i + 1}</b><span>${l.title}</span><i>${best ? clockText(best) : ''}</i>${gradeOf(l.id + era)}<span class="medal m${save.medals[l.id] || 0}" title="${MEDAL[save.medals[l.id] || 0] || 'no medal yet'}"></span>`; bt.onclick = () => { ui.level = i; again(); };
      bt.onmouseenter = bt.onfocus = () => { if (i !== ui.level) peek(l); }; bt.onmouseleave = bt.onblur = () => peek(level()); list.append(bt); });   // pointing at a sortie shows its briefing and map before you choose it
    page.append(list); planes(); const def = level(), s = drawMap(def); title = def.title; brief = briefing(def); parText = parHtml(s);
  } else if (ui.tab === 'free') {
    heading('Free', 'flight'); chips('Mode', () => ui.sub, v => { ui.sub = v; const S = SANDBOX[v]; ui.time = S.time; save.land = S.land; save.weather = S.weather || 'clear'; }, [['free', 'Free flight'], ['instant', 'Dogfight'], ['duel', 'Gun duel'], ['furball', 'Furball'], ['endless', 'Endless'], ['survival', 'Survival'], ['circuit', 'Bay circuit'], ['halcyon', 'Halcyon'], ['trap', 'Carrier landing'], ['range', 'Bombing range']]);
    if (ui.sub === 'instant') { stepper('Enemies', () => ui.enemies, v => { ui.enemies = v; }, 1, 8); stepper('Wingmen', () => ui.wingmen, v => { ui.wingmen = v; }, 0, 7); chips('Skill', () => ui.skill, v => { ui.skill = v; }, [['rookie', 'Rookie'], ['veteran', 'Veteran'], ['ace', 'Ace']]); }
    else if (ui.sub === 'endless') { const W = waves(); if (W.length > 1) chips('Begin at', () => Math.min(ui.wave || 1, W.at(-1)), v => { ui.wave = v; }, W.slice(-6).map(n => [n, `Wave ${n}`])); }
    else if (ui.sub === 'free') chips('Start', () => ui.start, v => { ui.start = v; }, [['runway', 'Runway'], ['carrier', 'Carrier'], ['air', 'Over the bay'], ['approach', 'On final'], ['bridge', 'At the bridge'], ['falls', 'At the waterfall'], ['peak', 'Under the peak']]);
    chips('Sky', () => ui.time, v => { ui.time = v; }, [['golden', 'Golden hour'], ['day', 'Midday'], ['dusk', 'Dusk'], ['night', 'Night'], ['storm', 'Storm']]); chips('Weather', () => save.weather || 'clear', v => { save.weather = v; }, [['clear', 'Clear'], ['rain', 'Rain'], ['snow', 'Snow']]); chips('Season', () => save.land || 'temperate', v => { save.land = v; }, [['spring', 'Spring'], ['temperate', 'Summer'], ['autumn', 'Autumn'], ['winter', 'Winter'], ['desert', 'Desert'], ['tropic', 'Tropics']]); planes(); const def = level(); drawMap(def); title = def.title; brief = def.brief; const E = SPECS[save.aircraft].era; if (def.endless && save.tops['endless' + E]) parText = reads([['Best score', save.tops['endless' + E].toLocaleString('en')], ['Furthest', save.tops['waves' + E], 'waves']]);
  } else if (ui.tab === 'online') {
    heading('Online', 'dogfight'); const here = location.hostname === SITE.split('/')[0] || params.get('net') === 'local';
    page.append(el('p', 'note', `Fly against friends. One of you opens a room and shares its code; the others join with it. Up to about eight players. Computer pilots, marked AI, keep you company until the room has four people. ${here ? '' : `<b>Online play only works on the website: <a href="https://${SITE}/" target="_blank" rel="noopener">${SITE}</a></b>`}`));
    field('Your callsign', save.name, v => { save.name = v.slice(0, 16); }, 16, 'Pilot'); field('Room code', ui.room, v => { ui.room = v.toUpperCase(); }, 8, 'leave empty to get a new one'); chips('Computer pilots, if you open the room', () => save.bots || 'on', v => { save.bots = v; keep(); }, [['on', 'Fill the room to four'], ['off', 'None']]);
    const row = el('div', 'opts'), h = el('button', 'go', 'Open a room'), j = el('button', 'go alt', 'Join'); h.onclick = () => { audio.wake(); goOnline(true); }; j.onclick = () => { audio.wake(); goOnline(false); }; row.append(h, j); page.append(row);
    if (ui.status) page.append(el('p', 'note', `<b>${esc(ui.status)}</b>`)); planes(); drawMap(SANDBOX.arena); title = 'Online Dogfight'; brief = 'Everyone for themselves over the bay. Shot down? You are back in a few seconds. The scoreboard shows kills and losses.';
  } else if (ui.tab === 'hangar') {
    heading(...split(SPECS[save.aircraft].name)); planes(true); page.append(el('div', 'label', `Paint for the ${SPECS[save.aircraft].name}`)); const list = el('div', 'list');
    for (const [key, sc] of Object.entries(SCHEMES)) { const own = save.owner || save.owned.includes(key), bt = el('button', 'item'); bt.setAttribute('aria-pressed', key === skin());
      bt.innerHTML = `<b>${own ? '✓' : '◆'}</b><span>${sc.name}</span><i>${key === skin() ? 'On this aircraft' : own ? 'Owned' : sc.price + ' coins'}</i><span class="sw" style="--a:${sc.top || '#7b8791'};--b:${sc.camo || '#a8b0b6'}"></span>`;
      const tryOn = k => { const g = crafts.find(x => x.ac === player)?.group; if (g) repaint(g, k); }; bt.onmouseenter = bt.onfocus = () => tryOn(key); bt.onmouseleave = bt.onblur = () => tryOn(skin());   // pointing at a scheme shows it on the aircraft
      bt.onclick = () => { if (!own) { if (save.coins < sc.price) { ui.status = `${sc.name} costs ${sc.price} coins. You have ${save.coins}: medals and kills earn more.`; drawMenu(); return tryOn(key); } save.coins -= sc.price; save.owned.push(key); } ui.status = ''; save.skins[save.aircraft] = key; save.pat = Date.now(); keep(); push(); again(); }; list.append(bt); }
    page.append(list); if (ui.status) page.append(el('p', 'note', `<b>${esc(ui.status)}</b>`));
    const mine = () => crafts.find(x => x.ac === player)?.group, marked = () => { save.pat = Date.now(); const g = mine(); if (g) retag(g, tag()); }, P = save.pilot;
    if (pilotOK) { page.append(el('div', 'label', 'Your pilot')); const shot = ui.bare ? 'bare' : 'full', box = el('div', 'pilot', `<img class="${shot}" alt="Your pilot. Drag to turn" title="Drag to turn" draggable="false"><div></div>`), col = box.lastChild, im = box.firstChild, show = () => { im.src = face(shot, ui.turn ?? -0.5); }; page.append(box);
    if (!ui.bare) show(); else { const was = P.face; if (ui.bared) im.src = ui.bared; unmask(stage.renderer, P).then(() => { if (!im.isConnected || P.face !== was) return; show(); ui.bared = im.src; }, () => { ui.status = 'That face did not load. Try again in a moment.'; ui.bare = false; drawMenu(); }); }   // the picture before stays until the head has come
    im.onpointerdown = e => { im.setPointerCapture(e.pointerId); let x0 = e.clientX, busy = false; im.onpointermove = ev => { ui.turn = (ui.turn ?? -0.5) + (ev.clientX - x0) * 0.012; x0 = ev.clientX; if (!busy) { busy = true; requestAnimationFrame(() => { busy = false; show(); }); } }; im.onpointerup = im.onpointercancel = () => { im.onpointermove = null; }; };   // drag the picture to walk round the pilot
    const name = field('Callsign, on the helmet and under the canopy', save.name, v => { save.name = v.slice(0, 16); marked(); if (!ui.bare) show(); }, 16, 'Pilot'); col.append(name.parentNode);
    const pick = (label, key, T) => { const row = el('div', 'opts'); row.append(el('span', 'label', label)); for (const [val, t] of Object.entries(T)) { const bt = el('button', 'chip', Array.isArray(t) ? `<span class="jersey" style="--j:${t[1]}"></span>${t[0]}` : t); bt.setAttribute('aria-pressed', P[key] === val);
      bt.onclick = () => { P[key] = val; save.pat = Date.now(); keep(); push(); dress(SUITS[P.suit][1]); bareLook(P); drawMenu(); }; row.append(bt); } col.append(row); };
    const off = el('div', 'opts'); for (const [v, t] of [[false, 'Helmet on'], [true, 'Helmet off']]) { const bt = el('button', 'chip', t); bt.setAttribute('aria-pressed', !!ui.bare === v); bt.onclick = () => { ui.bare = v; drawMenu(); }; off.append(bt); } col.append(off);
    if (ui.bare) { pick('Face, in the story and here', 'face', Object.fromEntries(Object.keys(HEADS).map(k => [k, k]))); pick('Hair', 'hair', HAIRS); } else { pick('Helmet', 'helmet', HELMETS); pick('Design', 'art', ARTS); if (P.art !== 'plain') pick('Second colour', 'trim', HELMETS); pick('Visor', 'visor', VISORS); pick('Flight suit', 'suit', SUITS); } }
    else field('Callsign, lettered under the canopy', save.name, v => { save.name = v.slice(0, 16); marked(); }, 16, 'Pilot');
    const s = SPECS[save.aircraft]; drawMap(SANDBOX.free); title = s.name;
    brief = `${s.role}. Stalls at ${(s.vStall * KT).toFixed(0)} knots, pulls ${s.gMax} g, ${s.power ? (s.power / 745.7).toFixed(0) + ' horsepower' : (s.tAb / 1000).toFixed(0) + ' kN of thrust with afterburner'}, ${(s.mass / 1000).toFixed(1)} tonnes.`; parText = flown(save.aircraft); kick = 'In the hangar';
  } else if (ui.tab === 'help') {
    heading('How to', 'fly'); const dev = ui.dev || (isStick(getPad()) ? 'stick' : touchOn ? 'touch' : 'kbm'), how = el('div', 'how');
    chips('I play with', () => dev, v => { ui.dev = v; }, [['kbm', 'Mouse and keyboard'], ['pad', 'Touchpad or mouse only'], ['touch', 'Touchscreen'], ['keys', 'Keyboard only'], ['gamepad', 'Gamepad'], ['stick', 'Flight stick']]);
    const sets = howTo();
    how.append(el('dl', 'kv', sets[dev].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')));
    how.append(el('h3', '', 'Your first five minutes'), el('ol', '', ['<b>Take off.</b> Full throttle. When the speed on the left passes the number in the hint, ease the nose up, then raise the gear.', '<b>Fly.</b> Point where you want to go. Let go and the aircraft levels itself. Speed is life: do not climb until you are fast.',
      '<b>Find him.</b> Red brackets mark the bandit and an arrow at the edge of the screen points to him. Get behind him.', '<b>Shoot.</b> Guns: put the small circle ahead of him on your gun cross and hold. Missiles: keep him in front until the tone goes steady, then fire.',
      '<b>Survive.</b> When MISSILE flashes, drop flares and turn hard across its path.', '<b>Land.</b> Gear and flaps down, hold the speed in the hint, aim just past the start of the runway, let it settle, then brake.'].map(t => `<li>${t}</li>`).join('')));
    how.append(el('h3', '', 'Two ways to fly'), el('p', 'note', 'Assisted is on to begin with: a flight computer keeps the wing from stalling and levels you off when you let go. Realistic, in Settings, takes it away on the propeller aircraft and burns fuel.'));
    const start = el('button', 'go', 'Start flight school'); start.onclick = () => { audio.wake(); ui.tab = 'campaign'; ui.event = 0; ui.level = 0; fly(); if (scheme() === 'mouse') lockPointer(); }; how.append(start); const tale = el('button', 'chip', 'Or begin the story'); tale.style.marginLeft = '12px'; tale.onclick = () => { audio.wake(); ui.tab = save.tab = 'story'; fly(); if (!cine && scheme() === 'mouse') lockPointer(); }; how.append(tale); page.append(how);
  } else {
    heading('Settings'); { const row = el('div', 'opts'); for (const [k, t] of SETS) { const bt = el('button', 'chip', t); bt.setAttribute('aria-pressed', k === ui.set); bt.onclick = () => { ui.set = k; ui.status = ''; resetArmed = false; drawMenu(); }; row.append(bt); } page.append(row); } prefs(page, ui.set, drawMenu, false);
    drawMap(SANDBOX.free); title = 'Settings'; brief = 'Saved in this browser. Medals, coins and paint are kept here too, so they stay on this device.';
  }
  $('briefTitle').textContent = title; $('brief').textContent = brief; $('pars').innerHTML = parText; $('kick').textContent = kick; $('side').classList.remove('peek');
  const pad = getPad(), sch = scheme(); $('foot').innerHTML = `<span>Input <b>${pad ? (isStick(pad) ? 'Flight stick' : 'Gamepad') : { mouse: 'Mouse and keyboard', pointer: 'Pointer', touch: 'Touch', keys: 'Keyboard' }[sch] || sch}</b></span><span>Flight model <b>${MODELS[save.model] || 'Assisted'}</b></span><button type="button" title="Change the graphics setting">Graphics <b>${graphics()}</b></button><span>Release <b>${RELEASE}</b></span><span>© 2026 Sumaedh · <a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a> · <a href="credits.html">Credits</a></span>`; $('foot').querySelector('button').onclick = () => openSheet('display');
  if (welcome && save.name && $('enlist').hidden && $('panel').hidden) { welcome = false; card('Welcome aboard', `${SCHEMES[GIFT].name} paint is yours, free. It is waiting in the hangar.`, '', [['To the hangar', () => { $('panel').hidden = true; go('hangar'); }, true], ['Later', () => { $('panel').hidden = true; }]]); }
  if (save.name && save.rel !== RELEASE && $('panel').hidden && $('enlist').hidden && !TEST) { card('What is new', `Release ${RELEASE}`, NEWS.join('\n'), [['Carry on', () => { $('panel').hidden = true; }, true], ...(REEL && save.opened ? [['Watch the new opening', () => { $('panel').hidden = true; prologue(true); }]] : [])]); } if (save.name && save.rel !== RELEASE) { save.rel = RELEASE; keep(); }   // whoever saw the old opening would never meet the film
}
function peek(def) { const s = drawMap(def), on = def !== level(); $('briefTitle').textContent = def.title; $('brief').textContent = briefing(def); $('pars').innerHTML = s.par ? `<dl class="read"><dt>Bronze</dt><dd>Finish</dd><dt>Silver</dt><dd>${clockText(s.par[0])}</dd><dt>Gold</dt><dd>${clockText(s.par[1])}</dd></dl>` : ''; $('kick').textContent = on ? 'Preview' : 'Briefing'; $('side').classList.toggle('peek', on); }
const gradeOf = k => { const g = GRADES[GRADES.length - save.grades[k]]?.[0]; return `<em class="grade g${g || ''}"${g ? ` title="best grade ${g}"` : ''}>${g || ''}</em>`; };
const FLOWN = { peregrine: [1076, 18.8, 269], condor: [1070, 21.2, 211], swift: [330, 23.8, 108], marlin: [371, 18.7, 128] };   // top speed (knots, at height), sustained turn and roll rate (degrees a second), as measured by tests/flight.mjs
const odo = v => `<span aria-hidden="true">${String(v).replace(/\d/g, d => `<span class="od"><i style="--d:${d}">0<br>1<br>2<br>3<br>4<br>5<br>6<br>7<br>8<br>9</i></span>`)}</span>`;   // digits that roll up to their value when the page opens
function record() { const S = save.stats, r = rank(), n = medals(), row = (k, v) => `<div><dt>${k}</dt><dd aria-label="${v}">${odo(v)}</dd></div>`;
  $('record').innerHTML = `${pilotOK ? `<img class="face" alt="" src="${face('bust')}">` : ''}<span class="label">Service record</span><h3>${save.name ? esc(save.name) + ', ' : ''}${r.name}</h3><p>${r.next ? `${r.next[0] - n} more medal${r.next[0] - n === 1 ? '' : 's'} to ${r.next[1]}.` : 'Every medal won.'}</p><dl>${row('Sorties', S.sorties)}${row('Air kills', S.kills)}${row('Ground kills', S.ground)}${row('Flight time', `${Math.floor(S.secs / 3600)}:${String(Math.floor(S.secs / 60) % 60).padStart(2, '0')}`)}${row('Aces beaten', `${Object.keys(save.aces).length}/${Object.keys(ACES).length}`)}${row('Medals', n)}${row('Coins', save.coins)}</dl>`; }
{ const nav2 = $('nav2'), logo = $('logo'), openNav = on => { if (on) record(); nav2.classList.toggle('open', on); nav2.setAttribute('aria-hidden', !on); logo.setAttribute('aria-expanded', on); };   // the logo opens every section at once
  logo.onclick = () => openNav(!nav2.classList.contains('open')); addEventListener('keydown', e => { if (e.code === 'Escape' && nav2.classList.contains('open')) { openNav(false); logo.focus(); } });
  nav2.querySelectorAll('button').forEach(b => b.onclick = () => { openNav(false); go(b.dataset.tab); }); }
// ---------------------------------------------------------------- the account. Sign-in runs through the owner's Firebase project (account.js). Where it cannot be reached the game falls back to a pilot record kept on the device
const AREA = { falls: { x: -4000, y: 620, z: -42600, heading: 1.72 }, bridge: { x: -1500, y: 150, z: -7800, heading: -Math.PI / 2 }, peak: { x: 14250, y: 1800, z: -14500, heading: 0 } };   // places to start a free flight: low over the water toward the bridge, or six kilometres south of the highest mountain
const EYE = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>', EYES = { show: EYE + '</svg>', hide: EYE + '<path d="M4 4l16 16"/></svg>' };
const GIFT = 'arctic'; let acct = null, user, acctErr = '', welcome = false, WHY = {};   // acct: null while loading, false when unavailable. user: undefined until the service has answered, null when signed out
// Progress follows the account: after sign-in the record kept with the account is merged into this device's (best medal, best time, every paint owned), and this device's is sent back whenever it has changed.
const PARTS = ['medals', 'best', 'tops', 'grades', 'aces', 'coins', 'owned', 'skins', 'stats', 'name', 'gift', 'aircraft', 'pilot', 'pat', 'story', 'tale'];   // pat: when coins or paint last changed on a device
function merge(c) { if (!c || typeof c !== 'object') return; const num = v => (typeof v === 'number' && isFinite(v) ? v : 0), obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  for (const [k, v] of Object.entries(obj(c.medals))) save.medals[k] = Math.max(save.medals[k] || 0, Math.min(3, num(v)));
  for (const [k, v] of Object.entries(obj(c.best))) if (num(v) > 0) save.best[k] = save.best[k] ? Math.min(save.best[k], v) : v;
  for (const [n, v] of Object.entries(obj(c.aces))) if (ACES[n]) save.aces[n] = Math.max(save.aces[n] || 0, Math.min(1e5, num(v)));
  for (const k of ['tops', 'grades']) for (const [id, v] of Object.entries(obj(c[k]))) save[k][id] = Math.max(save[k][id] || 0, Math.min(k === 'grades' ? GRADES.length : 1e7, num(v)));
  for (const k of Array.isArray(c.owned) ? c.owned : []) if (SCHEMES[k] && !save.owned.includes(k)) save.owned.push(k);
  for (const [k, v] of Object.entries(obj(c.stats))) save.stats[k] = Math.max(save.stats[k] || 0, num(v)); Object.assign(save.gift ||= {}, obj(c.gift)); save.story = Math.min(STORY.length, Math.max(save.story || 0, Math.round(num(c.story)))); save.tale = { ...obj(c.tale), ...obj(save.tale) }; save.acts = (save.acts || 0) | num(c.acts);
  if (num(c.pat) > num(save.pat) || !save.name) { if (typeof c.name === 'string' && c.name) save.name = c.name.slice(0, 16); if (num(c.pat) > num(save.pat)) { save.pat = num(c.pat); save.coins = Math.max(0, Math.round(num(c.coins))); for (const [k, v] of Object.entries(obj(c.skins))) if (SCHEMES[v]) save.skins[k] = v; if (c.pilot) { save.pilot = look(c.pilot); dress(SUITS[save.pilot.suit][1]); bareLook(save.pilot); } } } }   // coins and current paint: whichever record was written last
async function push() { if (!dirty || !acct?.put || !user?.verified) return; dirty = false; try { await acct.put(JSON.stringify(Object.fromEntries(PARTS.map(k => [k, save[k]])))); } catch { dirty = true; } }
async function pull() { if (!acct?.load || !user?.verified) return; try { const j = await acct.load(); if (j) { merge(JSON.parse(j)); keep(); if (mode === 'menu') { sceneKey = ''; attract(); drawMenu(); } } dirty = true; push(); } catch { /* no connection: this device's record carries on */ } }
setInterval(() => { if (mode !== 'fly') push(); }, 15000); addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') push(); });
function onUser(u) { user = u; acctErr = ''; if (u && u.verified) pull(); save.owner = !!(u && u.admin);                                   // the owner is whoever has signed in with the owner's own, verified address
  if (u && u.verified && !(save.gift ||= {})[u.uid]) { save.gift[u.uid] = 1; if (!save.owned.includes(GIFT)) { save.owned.push(GIFT); welcome = true; } }   // a new pilot's free paint
  keep(); if (mode === 'menu') drawMenu(); else gate(); }
function gate() { const box = $('enlist'), f = $('enlistF'); if (TEST && !params.has('gate')) return void (box.hidden = true);
  const state = acct === null || (acct && user === undefined) ? 'wait' : acct && !user ? 'in' : acct && !user.verified ? 'verify' : !save.name ? 'name' : ''; box.hidden = !state; if (!state) return void (f.dataset.state = '');
  if (f.dataset.state !== state) { f.dataset.state = state; const head = (k, a, b) => `<span class="label">${k}</span><h2 class="ttl play"><span class="l"><span>${a}</span></span><span class="l" style="--i:1"><span><em>${b}</em></span></span></h2>`;
    f.innerHTML = state === 'wait' ? head('Aviator', 'Checking', 'in') : state === 'in' ? head('Pilot account', 'Sign in to', 'fly') + `<p class="note">Your account is your pilot record. New pilots get <b>${SCHEMES[GIFT].name}</b> paint free.</p><button class="go" type="button" data-act="google">Continue with Google</button>
        <label class="field"><span class="label">Or with an email address</span><input id="acEmail" type="email" autocomplete="email" placeholder="you@example.com" maxlength="120"></label><label class="field"><span class="label">Password</span><span class="pw"><input id="acPass" type="password" autocomplete="current-password" placeholder="Six characters or more" maxlength="128"><button class="icon eye" type="button" data-eye aria-pressed="false" aria-label="Show password" title="Show password">${EYES.show}</button></span></label><p class="note" id="acCaps" hidden><b>Caps Lock is on.</b></p>
        <div class="opts"><button class="go alt" type="submit" data-act="signIn">Sign in</button><button class="go alt" type="button" data-act="signUp">Create account</button><button class="chip" type="button" data-act="reset">Forgot password</button></div><p class="note" id="acErr" role="alert"></p>
        <p class="note">You must be 13 or older. Continuing means you accept the <a href="terms.html">Terms</a> and the <a href="privacy.html">Privacy</a> page.</p>`
      : state === 'verify' ? head('One more step', 'Check your', 'inbox') + `<p class="note">A link has gone to <b>${esc(user.email)}</b>. Open it to prove the address is yours, then come back here. Your free ${SCHEMES[GIFT].name} paint unlocks when you do.</p><div class="opts"><button class="go" type="button" data-act="check">I have opened the link</button><button class="chip" type="button" data-act="resend">Send it again</button><button class="chip" type="button" data-act="out">Sign out</button></div><p class="note" id="acErr" role="alert"></p>`
      : head('Pilot record', 'Report for', 'duty') + `<p class="note">Every pilot flies under a callsign. It goes on your service record, the top of the menu and the scoreboard online.${acct === false ? ' Sign-in cannot be reached from here, so this record is kept on this device only.' : ''}</p><label class="field"><span class="label">Callsign</span><input id="enlistName" maxlength="16" minlength="2" required autocomplete="nickname" placeholder="Two to sixteen characters"></label><button class="go" type="submit" data-act="enlist">Enlist</button>`;
    if (state === 'name' && user?.name) $('enlistName').value = user.name.split(' ')[0].slice(0, 16);
    if (state === 'in') $('acPass').onkeyup = $('acPass').onkeydown = e => { $('acCaps').hidden = !e.getModifierState?.('CapsLock'); };
    if (matchMedia('(pointer: fine)').matches) (f.querySelector('#acEmail, #enlistName'))?.focus(); }
  const er = $('acErr'); if (er) er.innerHTML = acctErr ? `<b>${esc(acctErr)}</b>` : ''; }
async function gateDo(act) { audio.wake(); if (act === 'enlist') { const v = $('enlistName').value.trim().slice(0, 16); if (v.length < 2) return; save.name = v; save.rel = RELEASE; keep(); return drawMenu(); }
  const email = $('acEmail')?.value.trim() || '', pass = $('acPass')?.value || '', busy = on => { for (const b of $('enlistF').querySelectorAll('button')) b.disabled = on; }; acctErr = ''; gate(); busy(true);   // a second press while the first is still being answered does nothing
  try { if (act === 'reset') { await acct.reset(email); acctErr = 'If that address has an account, a reset link is on its way.'; } else if (act === 'resend') { await acct.resend(); acctErr = 'Sent again.'; } else if (act === 'google' || act === 'check' || act === 'out') await acct[act](); else await acct[act](email, pass); }
  catch (e) { acctErr = WHY[e.code] ?? 'Sign-in did not work. Try again.'; } busy(false); gate(); }
$('enlistF').onsubmit = e => { e.preventDefault(); gateDo(e.submitter?.dataset.act || $('enlistF').querySelector('[type=submit]')?.dataset.act); }; $('enlistF').onclick = e => { const eye = e.target.closest('[data-eye]'); if (eye) { const i = $('acPass'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; eye.setAttribute('aria-pressed', show); eye.title = show ? 'Hide password' : 'Show password'; eye.setAttribute('aria-label', eye.title); eye.innerHTML = show ? EYES.hide : EYES.show; return i.focus(); }   // the eye shows or hides what you typed
  const a = e.target.closest('button[type=button]')?.dataset.act; if (a) gateDo(a); };
if (TEST || params.has('offline')) acct = false; else { import('./account.js').then(m => { WHY = m.WHY; return m.startAccount(onUser); }).then(a => { acct = a; gate(); pull(); }).catch(() => { acct = false; gate(); }); setTimeout(() => { if (acct === null) { acct = false; gate(); } }, 9000); }   // a slow or blocked sign-in service must not lock anyone out of the game
addEventListener('gamepadconnected', () => { if (mode === 'menu') drawMenu(); }); addEventListener('gamepaddisconnected', () => { stickLever = null; if (mode === 'menu') drawMenu(); });
setInterval(() => { const box = $('axes'), pad = box && getPad(); if (!pad) return;                    // Settings: each axis as a bar that follows the stick, and the buttons held down
  box.innerHTML = [...pad.axes].map((v, i) => `<span>Axis ${i + 1}</span><u style="--l:${(50 + Math.min(0, v) * 50).toFixed(1)}%;--w:${(Math.abs(v) * 50).toFixed(1)}%"></u><b>${v.toFixed(2)}</b>`).join('') + `<span>Buttons</span><b style="grid-column:2 / -1">${pad.buttons.map((b, i) => b.pressed ? i + 1 : 0).filter(Boolean).join(' ') || 'none held'}</b>`; }, 100);
const go = tab => { ui.tab = save.tab = tab; ui.status = ''; resetArmed = false; keep(); attract(); drawMenu(); };                       // the page you were on is the page you come back to
document.querySelectorAll('.tab').forEach(t => t.onclick = () => go(t.dataset.tab));
addEventListener('keydown', e => { const i = 'Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7'.split(' ').indexOf(e.code); if (i >= 0 && mode === 'menu' && !typing(e) && $('sheet').hidden && $('enlist').hidden && $('panel').hidden) go(['story', 'campaign', 'free', 'online', 'hangar', 'help', 'settings'][i]); });   // 1 to 7 change page
let watching = false;   // the trailer is up: the menu's world rests, and the graphics chip has the film to itself
$('trailerGo').onclick = async () => { watching = true; try { await trailer(new URL(import.meta.url).search, { volume: Math.min(1, save.volume / 6), muted: !!save.mute }); } finally { watching = false; } };
$('fly').onclick = () => { audio.wake(); fly(); if (scheme() === 'mouse') lockPointer(); };
$('full').onclick = () => { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen?.())?.catch?.(() => {}); screen.orientation?.lock?.('landscape')?.catch?.(() => {}); };

// ---------------------------------------------------------------- the loop
const movers = [];   // the aircraft in the picture, for the motion blur
let topText = '', bars = false;
// How hot it is, for the music: 0 with nobody about, a third with enemies on their way, 1 with one of them behind you.
function heat() {
  if (cine?.show?.on) return cine.show.heat; const p = player, R = p?.spec.jet ? 1 : 0.5; if (mode !== 'fly' || act || !p.alive || cine || p.onGround) return 0; if (mission.def.race) return mission.gate ? 0.8 : 0.4; if (p.threat > 0) return 1; let h = 0;
  for (const a of battle.aircraft) if (a.alive && a.team !== p.team && a.tag !== 'drone') { const d = a.pos.distanceTo(p.pos) / R; if (d < 9000) h = Math.max(h, a.target === p && d < 3000 ? 1 : 0.35 + 0.5 * Math.max(0, Math.min(1, (5000 - d) / 3000))); }
  for (const g of battle.ground) if (g.alive && g.team !== p.team && g.tag && h < 0.7) { const d = g.pos.distanceTo(p.pos) / R; if (d < 7000) h = Math.max(h, d < 3000 ? 0.7 : 0.35); }
  return h;
}
function advance(dt) {
  if (intro?.film && !intro.wait) { clock += dt; tapped.clear(); pressed.clear(); return introStep(dt); }   // the film covers the world: nothing is worked out or drawn behind it
  clock += dt; radioT -= dt; if (slowmo > 0) { slowmo -= dt; dt *= slow; } // the kill camera runs the world at a third speed
  if ((cine?.walk || act?.on || cine?.show?.on) && !paused && (hit('KeyP', 'Escape') || padPause())) pause(true); if (cine && !paused) cine.t += dt; if (cine?.walk && !paused) walkStep(dt); if (cine?.show && !paused) showStep(dt); if (act && !paused) homeStep(dt); if (intro) introStep(dt); if (capT > 0 && !paused && (capT -= dt) <= 0) capOff(); if (mode === 'fly' && !paused && !cine) switches(); if (mode === 'fly' && mission.run?.offer) paused ? choosing(dt) : slowmo > 0 || offer();
  const running = (mode === 'fly' && !paused && !cine) || mode === 'menu' || mode === 'result';
  if (running) { acc += Math.min(dt, 0.1); while (acc >= STEP) { if (mode === 'fly') { control(STEP); tapped.clear(); } battle.step(STEP); if (mission && mode === 'fly') { if (net) mission.time += STEP; else { updateMission(mission, STEP); score.step(player, battle, STEP); tape.step(battle, STEP); } } acc -= STEP; } }
  if (net && mode === 'fly') netStep(dt);
  if (mode === 'fly' && lines.length && !paused && !cine) script(dt);
  if (mode === 'fly' && mission.status !== 'running' && !(mission.status === 'won' && (mission.def.story || lines.length) && player.alive && (capT > 0.5 || lines.some(l => l[0] <= mission.time)))) finish();   // a chapter lets the last words be said
  if ((slowmo > 0 && !!killCam) !== bars) document.body.classList.toggle('bars', bars = slowmo > 0 && !!killCam);   // the kill camera plays between black bars
  if (mode === 'menu' && duel) { if (!duelEnd && (!duel.alive || !player.alive || duel.pos.distanceTo(player.pos) > 9000)) duelEnd = clock + 5; if (duelEnd && clock > duelEnd) attract(); }   // one of them is down, or they have lost each other: start the duel again
  pressed.clear(); if (mode !== 'fly' || paused) tapped.clear();
  const alpha = running ? acc : 0, show = cine?.show?.on ? cine.show : null, p = show ? show.on : player;   // during the show the picture, the light and the sound are about whoever the shot is on
  lead(alpha, true); if (running && mode === 'fly' && mouseAim && p.alive && !keyed) point(alpha);   /* the mouse moves between two rules steps too, and so does whoever it is laid on */ events(); sync(dt); updateCamera(dt); Object.assign(world.skerry, { indoors: !!stage.room, lit: act && ACTS.includes(act.A) ? act.A.lit ?? ACTS.indexOf(act.A) > 7 : mode === 'fly' && ui.tab === 'story' ? ui.chapter > 6 : save.owner || (save.story || 0) > 7 }); /* the light on Skerry Point burns from the eighth chapter on */ world.update(camera, camera.position.y - Math.max(0, terrainHeight(camera.position.x, camera.position.z)), clock, stage.lite, stage.quality); world.people(camera.position, paused ? 0 : dt, battle.aircraft, mode === 'fly' ? p : null, running, stage.lite, stage.quality); fx.update(running || (show && !paused) ? dt : 0, battle, crafts, alpha); stage.spray = world.falls?.tick(paused ? 0 : dt, camera.position, fx.film, stage.lite) || 0; stage.weather.nav(crafts, p, world.lamps);
  if (mode === 'fly' || mode === 'result') {
    const pullUp = p.alive && !p.onGround && !p.gearDown && p.meets < 3;
    const stall = p.alive && !p.onGround && (p.ias < p.spec.vStall * 1.08 || p.alpha > p.spec.alphaStall * 0.93);
    let hint = ''; const o = mission.objectives[mission.current], tp = onScreen(); if (!$('pad').hidden) $('thrK').style.bottom = p.input.throttle * 100 + '%';
    if (mission.pit > 0) hint = 'Ground crew: repairs, rounds, missiles, flares';
    else if (p.alive && p.onGround && p.vel.length() < 3 && (mission.time < 40 || mission.landing?.served)) hint = simple() ? p.ez?.go ? '' : 'Tap Take off' : `${tp ? 'Slide the throttle to the top' : 'Hold SHIFT for full power'}${p.cat ? ': the catapult fires on the yellow shirt\'s signal' : ''}. Ease the nose up at ${(p.spec.vStall * 1.2 * KT).toFixed(0)} knots.`;
    else if (simple() && p.alive) { if ((o?.type === 'land' || p.ez?.home) && !p.onGround) hint = p.ez?.on ? 'Landing by itself: thumb off the stick' : 'Let go of the stick and the aircraft lands itself'; else if (spent(mission) && (clock % 24) < 7) hint = 'Hit hard or out of weapons: tap Land, and the ground crew puts it right'; }
    else if (p.alive && !p.onGround && p.gearDown && p.agl > 120 && mission.time < 90 && o?.type !== 'land') hint = tp ? 'Tap Gear to raise the wheels' : 'G: gear up';
    else if (p.alive && p.assist && p.ez?.auto) hint = `Landing by itself   ${(p.ias * KT).toFixed(0)} knots   ${tp ? 'Tap Land' : 'L'} to fly it yourself`;
    else if (p.alive && p.assist && !p.onGround && p.app?.say && (p.app.final || Math.hypot(p.pos.x - (marker(mission) || p.pos).x, p.pos.z - (marker(mission) || p.pos).z) < 14000)) hint = p.app.say + (p.app.final ? '' : `   ${tp ? 'Land' : 'L'}: it lands by itself`);
    else if (o && o.type === 'land' && p.alive && !p.onGround && p.agl < 1500 && Math.hypot(p.pos.x - marker(mission).x, p.pos.z - marker(mission).z) < 14000) { const want = p.spec.vStall * 1.3; hint = `${p.ias > want * 1.1 ? `${(p.ias * KT).toFixed(0)} knots, slow to ${(want * KT).toFixed(0)}: close the throttle${p.spec.jet ? tp ? ', hold Brake' : ', hold B' : ''}` : `${(want * KT).toFixed(0)} knots ✓`}   gear ${p.gearDown ? '✓' : tp ? 'UP: tap Gear' : 'UP: press G'}   flaps ${p.flapsDown ? '✓' : tp ? 'up: tap Flaps' : 'up: press F'}   sink under ${(p.spec.sinkLimit * 0.6 * FT * 60).toFixed(0)} ft/min`; }
    else if (o && o.type === 'land' && p.onGround && p.vel.length() > 6) hint = p.app?.roll ? 'Down. Braking by itself' : tp ? 'Hold Brake' : 'Hold B to brake';
    else if (p.realistic && p.alive && p.fuel <= 0) hint = 'Out of fuel';
    else if (o?.type !== 'land' && p.onGround && p.alive && p.vel.length() > 2 && p.input.throttle < 0.3 && mission.landing && !mission.landing.served && worn(mission)) hint = `${tp ? 'Hold Brake' : 'Hold B'} until you stand still: the ground crew repairs and arms you`;
    else if (spent(mission) && (clock % 24) < 7) hint = 'Hit hard or out of weapons: land at home or on the carrier and stop, and the crew puts it right';
    else if (o?.type === 'way' && !o.arg.up && p.alive && p.vel.length() > 265) hint = `Too fast for the bends: ${tp ? 'slide the throttle down' : 'hold Z to slow down'}`;
    hud.draw(dt, { metric: save.units === 'metric', color: HUDC[save.hud] || '', player: p, battle, mission, aimDir, view: viewMode, mouseAim, pullUp, stall, hint, clock, lift: padLift, easy: simple() && !!padLift, more: $('pad').classList.contains('more'), wait: padLift && capT > 0, score: net ? null : score });
    const still = paused || mode !== 'fly' || !!act || (!!cine && !cine.walk && !show && !p.onGround);   // nothing flies: a card, a scene at home before the chapter, an opening that holds the world still in the air
    if (!still) for (const c of crafts) if (show ? c.ac.show : c.ac !== p) { const d = c.ac.alive && !c.ac.onGround && !c.ac.waiting ? c.ac.pos.distanceTo(show ? camera.position : p.pos) : NaN, v = show?.cut ? NaN : (c.far - d) / dt; if (v < 0 && c.near > 70 && d < 260) audio.pass(d, !c.ac.spec.power); c.far = d; c.near = v; }   // somebody goes by close: heard as he passes
    audio.fight(paused ? 0 : heat()); audio.update(p, { behind: p.forward(wv).dot(wv2.copy(p.pos).sub(camera.position).normalize()), paused: still, cockpit: viewMode === 'cockpit' && !show, g: p.g, firing: p.trigger.gun && p.ammo > 0, missile: p.threat > 0 || netThreat > 0, pullUp, stall, lock: p.weapon === 'aam' ? p.lock : 0 });
    const t = mission.doneAt || mission.time, top = (net ? '' : clockText(t) + (mission.par ? `<small>${t <= mission.par[1] ? 'gold ' + clockText(mission.par[1]) : t <= mission.par[0] ? 'silver ' + clockText(mission.par[0]) : 'bronze'}</small>` : '')) + (p.realistic ? `<small>fuel ${Math.round(p.fuel)} kg</small>` : '');
    if (top !== topText) $('top').innerHTML = topText = top;
  } else { audio.fight(0); audio.update(null, { paused: true }); }
  if (drawing) { movers.length = 0; for (const c of crafts) if (c.group.visible) { const m = c.move ||= { key: c, pos: c.group.position, quat: c.group.quaternion, r: 0, ground: 0 }; m.r = (c.group.userData.len ?? 12) * c.group.scale.x * 0.62; m.ground = c.ac.agl < 40 ? c.ac.pos.y - c.ac.agl : -1e4; movers.push(m); } stage.near = p?.alive ? { at: p.pos, high: p.agl, group: crafts.find(c => c.ac === p)?.group } : null; stage.ice = mode === 'fly' && p?.alive ? p.ice : 0; if (stage.ice < 0.05) iced = false; else if (stage.ice > 0.35 && !iced) { iced = true; hud.say('Ice is building up: get out of the cloud', '#ffd24a', 5); } stage.render(dt, p.pos, movers); }
  lead(0, false);
}
// Between two rules steps the picture runs ahead by the time left over: everything that flies along its velocity, and aircraft along their turn rate as well. Without it a roll
// advanced in whole steps, one, two or three to a frame, and shook: most on a slow machine, where the count changes from frame to frame. The rules never see the lead: it is taken back once the frame is drawn.
const qLead = new THREE.Quaternion(), wLead = new THREE.Vector3();
const ahead = (o, t) => { if (t === null) { if (o.led) o.pos.sub(o.led); } else o.pos.add((o.led ||= new THREE.Vector3()).copy(o.vel).multiplyScalar(t)); };
function lead(alpha, on) { for (const l of [battle.missiles, battle.flares]) for (const o of l) ahead(o, on ? alpha : null);
  for (const c of crafts) { const ac = c.ac; ahead(ac, !on ? null : ac.alive || !ac.crashed ? alpha : 0); if (!on) { if (c.q0) ac.quat.copy(c.q0); continue; } (c.q0 ||= new THREE.Quaternion()).copy(ac.quat); const w = ac.omega.length();
  if (alpha > 0 && ac.alive && w > 1e-4) ac.quat.multiply(qLead.setFromAxisAngle(wLead.copy(ac.omega).divideScalar(w), w * alpha)).normalize(); } }
let last = performance.now(), drawing = true;
let fpsN = 0, fpsT = 0;
// Display: one frame each time the screen refreshes (60, 120, 144, 240 a second: whatever the screen does). Unlimited: the next frame starts as soon as the last is done,
// through a message to ourselves, which the browser does not hold back to the screen's rate; a hidden tab goes back to the display's clock so it stops drawing.
// The loading screen. The world stands still behind it until the graphics driver has translated everything the next picture needs (`stage.eager` in gfx.js): on Intel graphics under Windows that is a third of a second
// for each of about 90 programs, and three.js does it one at a time with the page frozen. ready(): whatever else has to be there first. Nothing is shown when nothing is missing.
function curtain(text, then, { ready = () => true, share = () => 1, most = 20 } = {}) { if (!stage.eager) return void then?.(); stage.warm(); $('loadText').textContent = text; closed = { then, ready, share, end: performance.now() + most * 1000, most: 1, drawn: 0, asked: 0, left: 1, here: false }; }
function curtainStep(now) { const H = closed, late = now > H.end; if (!H.here && (late || H.ready())) { H.here = true; stage.warm(); H.end = Math.max(H.end, now + 12000); H.asked = 0;
    stage.draft(() => { world.shade.all(); stage.whole = true; advance(0); }); }   // drawn once with what is there: that asks for the shadows', the mirror's and the land's programs as well, side by side with all others
  stage.feed(12); if (now - H.asked > 100) { H.left = stage.pending; H.asked = now; }   // asking the driver after a hundred programs takes longer than it looks
  const left = H.left; H.most = Math.max(H.most, left); if (!H.here || left) $('loading').classList.remove('done'); $('loadBar').style.transform = `scaleX(${(H.here ? 0.8 + 0.2 * (1 - left / H.most) : H.share() * 0.8).toFixed(3)})`;
  if (!H.here || (left && now < H.end)) return;
  stage.whole = !stage.pending && H.drawn === 0;   // once with everything in the picture, seen or not: the driver finishes a program only when something is drawn with it, and that was half a second at the first cut to something new
  if (stage.whole) world.shade.all();
  advance(0); H.asked = 0; if ((stage.pending || ++H.drawn < 3) && now < H.end) return;   // pictures made behind the screen ask for the rest (shadows) and send everything to the graphics memory
  closed = null; $('loading').classList.add('done'); H.then?.(); }
const tickCh = new MessageChannel(); tickCh.port1.onmessage = () => frame(performance.now());
function frame(now) { if (save.rate === 'max' && !document.hidden && !watching) tickCh.port2.postMessage(0); else requestAnimationFrame(frame); if (watching && !net) { last = now; return; } if (closed) { curtainStep(now); last = performance.now(); return; } if (PHONE && now - last < 10 && save.rate !== 'max') return; const dt = Math.min((now - last) / 1000, 0.1); if (dt <= 0) return; last = now; advance(dt); if (save.fps && ++fpsN && now - fpsT >= 500) { $('fps').textContent = Math.round(fpsN * 1000 / (now - fpsT)) + ' fps'; fpsN = 0; fpsT = now; } }

applySettings(); attract(); drawMenu(); $('menu').hidden = false; $('hud').hidden = true;
if (TEST) { // test hook: no draw loop. __fly starts a level, __adv steps it (auto = an AI flies your aircraft), __jpg draws one frame.
  Object.assign(window, { __boats: () => world.boats?.fleet, __home: (i, free) => { visit(i < 0 ? lookRound() : ACTS[i], free); return new Promise((ok, no) => { const t0 = Date.now(), h = setInterval(() => { if (!act) { clearInterval(h); no(new Error('home gave up')); } else if (act.ready) { clearInterval(h); ok(); } else if (Date.now() - t0 > 60000) no(new Error('slow')); }, 50); }); }, __act: () => act && { on: act.on, beat: home?.at, t: act.t, cap: $('cap').hidden ? '' : $('capText').textContent, ask: asked && [...$('capPick').children].map(b => b.textContent) }, __pick: i => { if (asked) asked.t = 0; answer(i); }, __next: () => home.next(true), __room: () => home, __ui: ui, __save: save, __battle: battle, __events: EVENTS, __fly: (o = {}) => { if (o.aircraft) save.aircraft = o.aircraft; Object.assign(ui, o); fly(); return mission.def.title; }, __menu: toMenu, __show: (o = {}) => { if (o.aircraft) save.aircraft = o.aircraft; Object.assign(ui, { tab: 'story', chapter: STORY.findIndex(c => c.id === SHOW.before) }); fly({ show: true }); return cine.show.ready; }, __showAt: t => { const S = cine?.show; if (!S) return null; if (t != null) S.seek(t); return { t: S.t, shot: S.shot, on: !!S.on, cut: S.cut, end: S.end, era: S.era, shots: S.shots.map(h => h.t), sky: { ...SKY }, cap: $('cap').hidden ? '' : $('capText').textContent }; }, __view: v => { viewMode = v; }, __story: () => ({ cine: !!cine, lines: lines.length, photo: !!photo, view: viewMode }), __shoot: shoot, __world: world, __solid: solid, __three: { stage, scene, camera, world },
    __adv: (sec, auto = true) => { player.ai.mode = auto ? 'fighter' : 'player'; drawing = false; for (let t = 0; t < sec; t += STEP) { advance(STEP); if (auto && mission?.run?.offer && paused) offer.take(0); } drawing = true; const p = player; return { mode, status: mission?.status, why: mission?.why, alive: p.alive, kt: +(p.ias * KT).toFixed(0), alt: +p.pos.y.toFixed(0), agl: +p.agl.toFixed(0), onGround: p.onGround, kills: battle.kills, obj: mission?.current, crash: p.crashWhy, time: +(mission?.time || 0).toFixed(1) }; },
    __online: (host, room) => { ui.room = room; return goOnline(host).then(() => ui.status || 'ok'); }, __net: () => ({ id: net?.id, me: { kills: player.kills, deaths, alive: player.alive, hp: player.hp }, bots: (bots?.all || []).map(B => ({ n: B.name, id: B.id, k: B.ac.kills, d: B.deaths, hp: B.ac.hp, alive: B.ac.alive, pos: B.ac.pos.toArray().map(Math.round) })), peers: [...peers.values()].map(p => ({ n: p.name, k: p.kills, d: p.deaths, ac: !!p.ac, alive: p.ac?.alive, pos: p.ac?.pos.toArray().map(Math.round) })) }),
    __pad: thumb, __cur: cur, __aim: aim, __scheme: scheme, __player: () => player, __mission: () => mission, __jpg: (n = 1) => { while (n--) advance(0); return view.toDataURL('image/jpeg', 0.9); }, __face: face, __pilot: () => pilotOK, __tick: dt => { advance(dt); const c = crafts.find(k => k.ac === player); return [...c.group.quaternion.toArray(), ...player.quat.toArray()]; }, __cloud: () => window.__doc, __signin: (u, doc) => { if (doc !== undefined) window.__doc = doc; acct = { load: async () => window.__doc ?? null, put: async j => { window.__doc = j; }, out: async () => onUser(null), check: async () => onUser({ ...user, verified: true }), resend: async () => {}, reset: async () => {}, remove: async () => onUser(null), signIn: async () => { throw { code: 'auth/invalid-credential' }; } }; onUser(u); }, __gate: () => $('enlistF').dataset.state, __ready: true });
} else requestAnimationFrame(frame);
if (!save.walked) part(3, 'Wing Commander Hale', person('hale', { dress: outside }).then(P => { if (stage.eager) stage.warm(P.root, camera, scene); }));   // he will be wanted soon
{ const go = () => { $('loading').classList.add('done'); last = performance.now(); if (!save.opened && (!TEST || params.has('intro'))) prologue(); }; let came = !stage.eager; Promise.all(loads).then(() => { came = true; }); curtain('Aviator is starting', go, { ready: () => came, share: () => here / all, most: 45 }); }   // on a slow line it starts after 45 s and the rest comes in while you play
window.__up = true;   // the menu is up: from here an error is a fault to log, not a page that failed to start
view.addEventListener('webglcontextlost', e => { e.preventDefault(); window.__oops?.('The graphics driver reset. Reload to carry on: your progress is saved.'); });
