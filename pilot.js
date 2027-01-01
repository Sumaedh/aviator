// The pilot: a modelled, rigged figure (assets/pilot.glb, built by tools/pilot.mjs) standing in an idle pose, dressed from the player's choices and drawn into a picture for the menus.
// The model's own textures stay; a mask (assets/pilot_mask.webp: R helmet paint, G visor, B flight suit) says which parts take the chosen colours, and the helmet's design and the
// callsign are painted in the shader from where each point sits on the helmet. Nothing here is in the flight scene: the cockpit's pilot (models.js) only takes the suit colour.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { AIR } from './gfx.js';
import { person, self } from './people.js';

export const HELMETS = { white: ['White', '#e8e6df'], black: ['Black', '#17191c'], grey: ['Grey', '#7d858c'], red: ['Red', '#b3201c'], blue: ['Blue', '#1d3f86'], gold: ['Gold', '#c8a15a'], olive: ['Olive', '#4a5536'], orange: ['Orange', '#e8601c'] };
export const ARTS = { plain: 'Plain', stripe: 'Stripe', twin: 'Twin stripes', split: 'Two-tone', checker: 'Chequers', rays: 'Chevrons' };
export const VISORS = { smoke: ['Smoke', '#0b0c0e'], gold: ['Gold mirror', '#d9a441'], blue: ['Blue mirror', '#2f6fd0'], silver: ['Silver mirror', '#cfd3d6'], rose: ['Rose mirror', '#c4506a'] };
export const SUITS = { olive: ['Olive', '#4a5440'], sand: ['Sand', '#a48f68'], navy: ['Navy', '#1f2c44'], black: ['Black', '#1b1d20'], orange: ['Orange', '#c8571b'], grey: ['Grey', '#9aa0a4'] };
export const HAIRS = { own: 'Natural', black: ['Black', '#12100f'], dark: ['Dark brown', '#2c1b10'], brown: ['Brown', '#54341c'], blond: ['Blond', '#a98752'], red: ['Red', '#5c2c14'], grey: ['Grey', '#85827e'] };
export const HEADS = { 1: 'pilot', 2: 'pilot1', 3: 'pilot2', 4: 'pilot3', 5: 'pilot4', 6: 'pilot5' };   // the face under the helmet: a file in assets/people each
export const LOOK = { helmet: 'white', trim: 'red', art: 'stripe', visor: 'gold', suit: 'olive', face: '1', hair: 'own' };
export const look = o => { const p = { ...LOOK, ...(o && typeof o === 'object' ? o : {}) }; for (const [k, T] of [['helmet', HELMETS], ['trim', HELMETS], ['art', ARTS], ['visor', VISORS], ['suit', SUITS], ['face', HEADS], ['hair', HAIRS]]) if (!T[p[k]]) p[k] = LOOK[k]; return p; };   // a saved look with anything unknown put back to the default

const INFO = { head: [-0.0023, 0.925, -0.0127], min: [-0.4442, -0.0008, -0.1375], max: [0.4405, 0.9999, 0.1024], tall: 1.83 };   // measured by tools/pilot.py on the model at rest: 1 unit tall, face toward +z
const U = { uMask: { value: null }, uName: { value: null }, uHelm: { value: new THREE.Color() }, uTrim: { value: new THREE.Color() }, uVisor: { value: new THREE.Color() }, uSuit: { value: new THREE.Color() }, uInk: { value: new THREE.Color() },
  uArt: { value: 0 }, uMirror: { value: 1 }, uHead: { value: new THREE.Vector3(...INFO.head) }, uS: { value: new THREE.Vector3(1, 1, 1) }, uO: { value: new THREE.Vector3() } };
const HEAD = 'uniform sampler2D uMask, uName; uniform vec3 uHelm, uTrim, uVisor, uSuit, uInk, uHead; uniform int uArt; uniform float uMirror; varying vec3 vBind;\n';
const PAINT = `
  vec3 pm = texture2D(uMask, vMapUv).rgb; float pL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));       // pm: how much of this point is helmet paint, visor, flight suit
  { vec3 hd = normalize(vBind - uHead); float px = hd.x, sy = hd.y, pz = hd.z, k = 0.0;                           // the helmet's design, from the direction this point faces: +z the face, +y the crown
    if (uArt == 1) k = 1.0 - smoothstep(0.2, 0.23, abs(px)); else if (uArt == 2) k = 1.0 - smoothstep(0.075, 0.1, abs(abs(px) - 0.27)); else if (uArt == 3) k = smoothstep(-0.015, 0.015, px);
    else if (uArt == 4) k = step(0.28, sy) * step(sy, 0.64) * mod(floor((atan(pz, px) / 6.2832 + 1.0) * 26.0) + floor((sy - 0.28) / 0.12), 2.0);
    else if (uArt == 5) k = step(0.05, sy) * mod(floor((pz - abs(px) * 0.9 + 2.0) * 4.2), 2.0);                                                                    // chevrons pointing forward over the crown
    vec3 paint = mix(uHelm, uTrim, k); vec2 tu = vec2(atan(px, pz) / 1.05 + 0.5, (asin(clamp(sy, -1.0, 1.0)) - 0.5) / 0.34);                               // the callsign, across the brow above the visor
    if (pz > 0.0 && tu.x > 0.0 && tu.x < 1.0 && tu.y > 0.0 && tu.y < 1.0) paint = mix(paint, uInk, texture2D(uName, tu).a);
    diffuseColor.rgb = mix(diffuseColor.rgb, paint * clamp(pL / 0.78, 0.0, 1.2), pm.r); }
  diffuseColor.rgb = mix(diffuseColor.rgb, uVisor * (0.55 + 0.45 * clamp(pL / 0.06, 0.0, 1.0)), pm.g * 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, uSuit * clamp(pL / 0.3, 0.0, 1.7), pm.b);`;
let fig = null, wait = null, nameKey = null; const aim = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export function loadPilot(base = 'assets/') { // resolves true when the figure can be drawn; a failed load leaves the menus without a picture
  return wait ||= Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'pilot.glb'), new THREE.TextureLoader().loadAsync(base + 'pilot_mask.webp')]).then(([g, mask]) => {
    let mesh; g.scene.traverse(o => { if (o.isMesh) mesh = o; }); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mask.flipY = false; mask.colorSpace = THREE.NoColorSpace; U.uMask.value = mask;
    mesh.geometry.computeBoundingBox(); const bb = mesh.geometry.boundingBox; for (const [i, a] of ['x', 'y', 'z'].entries()) { const s = (INFO.max[i] - INFO.min[i]) / (bb.max[a] - bb.min[a]); U.uS.value[a] = s; U.uO.value[a] = INFO.min[i] - bb.min[a] * s; }   // the file stores positions packed: this unpacks them to the rest pose the paint is measured in
    const m = mesh.material; m.fog = false; m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vBind; uniform vec3 uS, uO;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBind = position * uS + uO;');
      sh.fragmentShader = HEAD + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>' + PAINT).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.06, pm.g); roughnessFactor = mix(roughnessFactor, 0.34, pm.r * 0.8);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix(metalnessFactor, uMirror, pm.g);'); };
    const scene = new THREE.Scene(), mixer = new THREE.AnimationMixer(g.scene), key = new THREE.DirectionalLight(0xfff1dc, 3.4), rim = new THREE.DirectionalLight(0x9cc4ff, 2.6), pose = new THREE.Group();
    g.scene.scale.setScalar(INFO.tall); pose.add(g.scene); if (g.animations[0]) mixer.clipAction(g.animations[0]).play(); mixer.setTime(0.4);
    pose.updateMatrixWorld(true); mesh.skeleton.update(); mesh.computeBoundingBox(); const box = mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld), mid = box.getCenter(new THREE.Vector3());   // the pose as it stands: put its feet on the floor and its middle over the origin
    g.scene.position.set(-mid.x, -box.min.y, -mid.z); pose.updateMatrixWorld(true); const head = (g.scene.getObjectByName('Head') || mesh).getWorldPosition(new THREE.Vector3()), tall = box.max.y - box.min.y;
    key.position.set(-1.6, 3.2, 3.0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1.3, right: 1.3, top: 2.1, bottom: -0.2, near: 0.5, far: 9 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.target.position.set(0, 1, 0);
    rim.position.set(2.2, 2.4, -2.4); scene.add(pose, key, key.target, rim, new THREE.HemisphereLight(0xdfe8f2, 0x2a2622, 0.9)); scene.environmentIntensity = 0.9;
    fig = { scene, pose, mixer, head, tall, cam: new THREE.PerspectiveCamera(24, 1, 0.1, 30) }; return true; }).catch(() => false);
}
const dark = hex => { const c = new THREE.Color(hex).convertLinearToSRGB(); return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b < 0.47; };
function nameTex(name) { if (name === nameKey) return; nameKey = name; U.uName.value?.dispose(); const c = document.createElement('canvas'); c.width = 512; c.height = 116; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.font = '700 62px B612, "Arial Narrow", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((name || '').toUpperCase(), 256, 62, 470); U.uName.value = new THREE.CanvasTexture(c); }

// One picture of the pilot, drawn with the game's own renderer into a side buffer and handed back as an image address ('' until the model has loaded). shot: 'full' or 'bust'.
// env: the sky's reflection map, so a mirror visor has something to mirror. turn: radians the figure is turned from facing the camera.
function wear(p, name) { const centre = p.art === 'stripe' ? p.trim : p.helmet;   // the look goes into the shader's colours: one figure, one look at a time
  U.uHelm.value.set(HELMETS[p.helmet][1]); U.uTrim.value.set(HELMETS[p.trim][1]); U.uVisor.value.set(VISORS[p.visor][1]); U.uSuit.value.set(SUITS[p.suit][1]); U.uArt.value = Object.keys(ARTS).indexOf(p.art); U.uMirror.value = p.visor === 'smoke' ? 0.55 : 1;
  U.uInk.value.set(dark(HELMETS[centre][1]) ? '#ece8dc' : '#15171a'); nameTex(name); }
export function portrait(renderer, env, o, name, shot = 'bust', turn = -0.3) {
  if (!fig) return ''; const p = look(o), full = shot === 'full', w = full ? 240 : 264, h = full ? 500 : 316, { scene, cam, pose } = fig;
  wear(p, name); scene.environment = env || null; pose.rotation.y = turn;
  const at = aim.copy(fig.head).applyAxisAngle(UP, turn); cam.aspect = w / h; cam.fov = full ? 23 : 21;                                                             // the close-up follows the head wherever the pose and the turn put it
  if (full) { cam.position.set(0, fig.tall * 0.54, fig.tall * 2.6); cam.lookAt(0, fig.tall * 0.5, 0); } else { cam.position.set(at.x, at.y + 0.1, at.z + 1.95); cam.lookAt(at.x, at.y + 0.005, at.z); } cam.updateProjectionMatrix();
  const rt = new THREE.WebGLRenderTarget(w * 2, h * 2), prev = renderer.getRenderTarget(), col = new THREE.Color(), a = renderer.getClearAlpha(), px = new Uint8Array(w * h * 16); renderer.getClearColor(col);
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, w * 2, h * 2, px); renderer.setRenderTarget(prev); renderer.setClearColor(col, a); rt.dispose();
  const big = document.createElement('canvas'), out = document.createElement('canvas'), im = new ImageData(w * 2, h * 2), lut = Array.from({ length: 256 }, (_, i) => Math.round(255 * (i / 255) ** (1 / 2.2))); big.width = w * 2; big.height = h * 2; out.width = w; out.height = h;
  for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) { const s = ((h * 2 - 1 - y) * w * 2 + x) * 4, d = (y * w * 2 + x) * 4; im.data[d] = lut[px[s]]; im.data[d + 1] = lut[px[s + 1]]; im.data[d + 2] = lut[px[s + 2]]; im.data[d + 3] = px[s + 3]; }   // the buffer is upside down and in linear light
  big.getContext('2d').putImageData(im, 0, 0); out.getContext('2d').drawImage(big, 0, 0, w, h); return out.toDataURL('image/png');
}

// The pilot without the helmet: one of the six heads of the story's people, in front of a plain backdrop. unmask() fetches the head (1 MB each) and says true once bare() can draw it.
let booth = null; const sat = new Map(), W = 270, H = 360;
function backdrop() { const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), x = c.getContext('2d'), g = x.createRadialGradient(128, 104, 10, 128, 120, 190); g.addColorStop(0, '#56616a'); g.addColorStop(1, '#14181b'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace }); }
/** What the story and the hangar show of a saved look. */
export function bareLook(p) { self.head = HEADS[p.face]; self.hair = HAIRS[p.hair][1].length > 1 ? HAIRS[p.hair][1] : null; }
export async function unmask(renderer, p) {
  const n = HEADS[p.face]; if (sat.get(n)?.root) return true; if (!sat.has(n)) sat.set(n, person('pilot', { head: n })); const P = await sat.get(n); sat.set(n, P); P.play('stand', 0); P.feel('warm', 0.35); for (let i = 0; i < 40; i++) P.tick(1 / 30);
  if (!booth) { const scene = new THREE.Scene(), key = new THREE.DirectionalLight(0xffe6c8, 4.2), rim = new THREE.DirectionalLight(0xc4d6ee, 1.1), cam = new THREE.PerspectiveCamera(10.5, W / H, 0.1, 30); scene.background = backdrop(); key.position.set(-1.9, 2.9, 2.6); key.target.position.set(0, 1.6, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.5, far: 6 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.006; rim.position.set(1.8, 2.5, -2.2); rim.target.position.set(0, 1.6, 0); scene.add(key, key.target, rim, rim.target, new THREE.HemisphereLight(0xc9d6e4, 0x40342a, 1.5)); cam.position.set(0, 1.72, 2.3); cam.lookAt(0, 1.665, 0); booth = { scene, cam, rt: new THREE.WebGLRenderTarget(W * 2, H * 2, { type: THREE.HalfFloatType, samples: 4 }) }; }
  const prev = renderer.getRenderTarget(); booth.scene.add(P.root); renderer.setRenderTarget(booth.rt); const made = renderer.compileAsync(booth.scene, booth.cam); renderer.setRenderTarget(prev); booth.scene.remove(P.root); await made; return true; }
export function bare(renderer, p, turn = -0.35) { const P = sat.get(HEADS[p.face]); if (!P?.root || !booth) return '';
  bareLook(p); P.dye(self.hair); P.root.rotation.y = turn; booth.scene.add(P.root); P.root.updateMatrixWorld(true); const prev = renderer.getRenderTarget(), stray = AIR.uStray.value, w = W * 2, h = H * 2, px = new Uint16Array(w * h * 4); AIR.uStray.value = 0; renderer.setRenderTarget(booth.rt); renderer.clear(); renderer.render(booth.scene, booth.cam); renderer.readRenderTargetPixels(booth.rt, 0, 0, w, h, px); renderer.setRenderTarget(prev); AIR.uStray.value = stray; booth.scene.remove(P.root);
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), im = new ImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4; for (let k = 0; k < 3; k++) { const v = THREE.DataUtils.fromHalfFloat(px[s + k]) * 0.62; im.data[d + k] = 255 * (Math.min(1, v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14))) ** (1 / 2.2); } im.data[d + 3] = 255; }   // a film curve: light skin keeps its colour
  c.getContext('2d').putImageData(im, 0, 0); return c.toDataURL('image/jpeg', 0.93); }
