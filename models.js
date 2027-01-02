// Aircraft built from measurements: lofted fuselages, airfoil-section wings, painted and weathered skins.
// Body axes: nose toward -z, up +y, right wing +x. Metres.
import * as THREE from 'three';
import { air, gleam, AIR } from './gfx.js';
import { late } from './post.js';
import { SPECS } from './sim.js'; import { press, slim } from './pocket.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { weaponGeo, weaponMat, armed, rack, STORE_SHAPE, RACK, HANG, PER_TUBE } from './weapons.js';
import { surveyed, borrowed, panelled, marked, livery } from './panels.js';
import { IN, behind, board, eyeOf, fly, loadCrew, seated, tailor } from './pit.js';

// A skin stretched over cross-sections. Each station: z, width, height, y offset, e (2 = ellipse, higher = boxier).
export function loft(stations, seg = 24, hole) { // hole = [z0, z1]: leave the top open between those stations, for a cockpit
  const pos = [], uv = [], idx = [], z0 = stations[0].z, z1 = stations[stations.length - 1].z, n = seg + 1;
  stations.forEach((s, i) => { for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), p = 2 / (s.e || 2);
    pos.push(s.w / 2 * Math.sign(c) * Math.abs(c) ** p + (s.x || 0), (s.y || 0) + s.h / 2 * Math.sign(sn) * Math.abs(sn) ** p, s.z); uv.push((s.z - z0) / (z1 - z0), k / seg); } });
  for (let i = 0; i < stations.length - 1; i++) for (let k = 0; k < seg; k++) { if (hole && k >= seg / 6 && k < seg / 3 && stations[i].z >= hole[0] - 1e-6 && stations[i + 1].z <= hole[1] + 1e-6) continue; const a = i * n + k, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const FOIL = [[0, 0], [0.02, 0.36], [0.08, 0.68], [0.2, 0.93], [0.36, 1], [0.56, 0.85], [0.78, 0.5], [1, 0.05]]; // chord fraction, thickness fraction
// One wing panel. sections: [{ f: span fraction, chord, le: leading-edge setback }]. Upper skin maps to the top half of the texture, lower to the bottom.
export function wing({ at, span, sections, thick, dihedral = 0, side = 1 }) {
  const pos = [], uv = [], idx = [], m = FOIL.length, row = 2 * m;
  sections.forEach(s => { const x = at[0] + side * span * s.f * Math.cos(dihedral), y = at[1] + span * s.f * Math.sin(dihedral), t = Math.max(0.03, thick * s.chord) / 2;
    for (const top of [1, -0.8]) for (const [cf, th] of FOIL) { pos.push(x, y + top * th * t, at[2] + s.le + cf * s.chord); uv.push(s.f, (top > 0 ? 0.02 : 0.52) + 0.46 * cf); } });
  for (let j = 0; j < sections.length - 1; j++) for (let i = 0; i < m - 1; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, b, c, b, d, c, a + m, c + m, b + m, b + m, c + m, d + m); }
  const l = (sections.length - 1) * row; for (let i = 0; i < m - 1; i++) idx.push(l + i, l + i + 1, l + m + i, l + i + 1, l + m + i + 1, l + m + i); // tip
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const taper = (rootChord, tipChord, sweep) => [{ f: 0, chord: rootChord, le: 0 }, { f: 1, chord: tipChord, le: sweep }];

// ---------------------------------------------------------------- paint
const PAINT = {
  jet0: { top: '#7b8791', camo: '#6a7680', belly: '#aeb7be', accent: '#16346e', mark: ['#f2c230', '#16346e'] },   // carrier air wing: ghost grey, navy blue and gold on the tail
  jet1: { top: '#3b4147', camo: '#262a2f', belly: '#6c737b', accent: '#b3201c', mark: ['#b3201c', '#e8e8e2'] },   // the other side: charcoal with red
  prop0: { top: '#4a5838', camo: '#5f5846', belly: '#9db2bd', accent: '#e9e9e2', mark: ['#1b3f8a', '#e8e8e2'] },
  prop1: { top: '#5a6166', camo: '#3d4549', belly: '#a9b0ae', accent: '#d7a81c', mark: ['#111111', '#d7a81c'] }
};
function skin(w, h, paint, draw) {
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const x = c.getContext('2d'); x.scale(2, 2); // painted at twice the size it is described in, so panel lines stay sharp close up
  draw(x, w, h);
  const t = new THREE.CanvasTexture(slim(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function wear(x, w, h, along) { // dirt streaked by airflow, chipped paint, panel lines
  for (let i = 0; i < 900; i++) { const dark = Math.random() < 0.7; x.fillStyle = `rgba(${dark ? '10,10,10' : '220,220,215'},${Math.random() * 0.07})`; const L = 8 + Math.random() * 90, T = 1 + Math.random() * 3; along ? x.fillRect(Math.random() * w, Math.random() * h, L, T) : x.fillRect(Math.random() * w, Math.random() * h, T, L); }
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(190,195,200,${Math.random() * 0.35})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
}
function roundel(x, cx, cy, r, mark) { x.fillStyle = mark[0]; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.fillStyle = mark[1]; x.beginPath(); x.arc(cx, cy, r * 0.55, 0, 7); x.fill(); x.fillStyle = mark[0]; x.beginPath(); x.arc(cx, cy, r * 0.22, 0, 7); x.fill(); }
function blotches(x, w, y0, y1, color, n) { x.fillStyle = color; for (let i = 0; i < n; i++) { x.beginPath(); x.ellipse(Math.random() * w, y0 + Math.random() * (y1 - y0), 30 + Math.random() * 90, 14 + Math.random() * 40, Math.random() * 3, 0, 7); x.fill(); } }
const fuselageSkin = (p, jet, id) => skin(1024, 512, p, (x, w, h) => {
  x.fillStyle = p.top; x.fillRect(0, 0, w, h);
  x.save(); x.beginPath(); x.rect(0, 0, w, h * 0.53); x.rect(0, h * 0.97, w, h); x.clip(); blotches(x, w, -20, h * 0.55, p.camo, 16); x.restore();
  const gr = x.createLinearGradient(0, h * 0.52, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.18, p.belly); gr.addColorStop(0.82, p.belly); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, h * 0.52, w, h * 0.48); // belly: v 0.5..1
  x.fillStyle = jet ? '#3c4046' : p.accent; x.fillRect(0, 0, w * (jet ? 0.075 : 0.05), h);                                  // radome or nose band
  if (!jet) { x.fillStyle = p.accent; x.fillRect(w * 0.66, 0, w * 0.022, h); }
  else { x.fillStyle = '#17181b'; x.fillRect(w * 0.075, h * 0.215, w * 0.16, h * 0.07);                                    // anti-glare panel ahead of the windscreen
    x.fillStyle = p.accent; x.fillRect(w * 0.3, h * 0.235, w * 0.5, h * 0.03); x.fillStyle = p.mark[0]; x.fillRect(w * 0.3, h * 0.228, w * 0.5, h * 0.006); x.fillRect(w * 0.3, h * 0.266, w * 0.5, h * 0.006); // spine stripe in squadron colours
    for (const y of [0.04, 0.46, 0.54, 0.96]) { x.fillStyle = '#c9d36a'; x.fillRect(w * 0.12, h * y - 3, w * 0.07, 6); x.fillRect(w * 0.62, h * y - 3, w * 0.07, 6); } // formation light strips
    for (const y of [0.0, 0.5, 1.0]) { x.fillStyle = '#b3201c'; x.beginPath(); x.moveTo(w * 0.3, h * y - 16); x.lineTo(w * 0.33, h * y); x.lineTo(w * 0.3, h * y + 16); x.fill(); } } // intake warning chevrons
  if (!jet) { x.fillStyle = '#16171a'; x.fillRect(w * 0.06, h * 0.2, w * 0.3, h * 0.035); x.fillRect(w * 0.06, h * 0.26, w * 0.3, h * 0.03); } // anti-glare panel and exhaust stain
  x.strokeStyle = 'rgba(15,15,18,0.5)'; x.lineWidth = 1.2; for (let i = 1; i < 16; i++) { const u = (i + (i % 3) * 0.3) / 16 * w; x.beginPath(); x.moveTo(u, 0); x.lineTo(u, h); x.stroke(); }
  for (const v of [0.06, 0.19, 0.31, 0.44, 0.56, 0.69, 0.81, 0.94]) { x.beginPath(); x.moveTo(w * 0.08, v * h); x.lineTo(w * 0.95, v * h); x.stroke(); }
  for (const v of [0.0, 0.5]) { roundel(x, w * 0.56, v * h + (v ? 0 : 0), h * 0.07, p.mark); roundel(x, w * 0.56, h, h * 0.07, p.mark); }
  x.fillStyle = 'rgba(20,20,22,0.85)'; x.font = `bold ${h * 0.085}px Arial`; const tw = x.measureText(id).width; // the skin runs nose to tail on the right side and bottom to top on the left, so the number is written backwards there and upside down here
  x.save(); x.translate(w * 0.72 + tw, h * 0.07); x.scale(-1, 1); x.fillText(id, 0, 0); x.restore(); x.save(); x.translate(w * 0.72, h * 0.47); x.scale(1, -1); x.fillText(id, 0, 0); x.restore();
  const soot = x.createLinearGradient(w * 0.8, 0, w, 0); soot.addColorStop(0, 'rgba(0,0,0,0)'); soot.addColorStop(1, 'rgba(8,8,8,0.6)'); x.fillStyle = soot; x.fillRect(w * 0.8, 0, w * 0.2, h);
  wear(x, w, h, true);
});
const wingSkin = (p, jet, stripes) => skin(512, 512, p, (x, w, h) => {
  x.fillStyle = p.top; x.fillRect(0, 0, w, h / 2); x.save(); x.beginPath(); x.rect(0, 0, w, h / 2); x.clip(); blotches(x, w, 0, h / 2, p.camo, 7); x.restore();
  x.fillStyle = p.belly; x.fillRect(0, h / 2, w, h / 2);
  if (stripes) for (const [y0] of [[0], [h / 2]]) for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? '#141414' : '#e6e6e0'; x.fillRect(w * (0.2 + i * 0.045), y0, w * 0.045, h / 2); } // identification stripes
  x.strokeStyle = 'rgba(15,15,18,0.5)'; x.lineWidth = 1.2;
  for (const y0 of [0, h / 2]) { for (let i = 1; i < 9; i++) { x.beginPath(); x.moveTo(i / 9 * w, y0); x.lineTo(i / 9 * w, y0 + h / 2); x.stroke(); }
    for (const cf of [0.12, 0.38, 0.72]) { const y = y0 + (0.02 + 0.46 * cf) * h; x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
    x.fillStyle = 'rgba(200,205,210,0.5)'; x.fillRect(0, y0 + 0.02 * h, w, 3);                                             // worn leading edge
    roundel(x, w * 0.7, y0 + h * 0.24, h * 0.085, p.mark); }
  wear(x, w, h, false);
});
// Tail fins carry the squadron: a coloured cap, a stripe, a chevron. Both faces are drawn alike so neither reads mirrored.
const finSkin = p => skin(256, 512, p, (x, w, h) => {
  x.fillStyle = p.top; x.fillRect(0, 0, w, h); x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip(); blotches(x, w, 0, h, p.camo, 5); x.restore();
  for (const y0 of [0, h / 2]) { const H = h / 2;
    x.fillStyle = p.accent; x.fillRect(w * 0.74, y0, w * 0.26, H); x.fillStyle = p.mark[0]; x.fillRect(w * 0.69, y0, w * 0.03, H);                   // cap and stripe across the tip
    x.strokeStyle = p.mark[0]; x.lineWidth = w * 0.045; x.lineJoin = 'miter'; for (const k of [0, 1]) { x.beginPath(); x.moveTo(w * (0.28 + k * 0.14), y0 + H * 0.2); x.lineTo(w * (0.46 + k * 0.14), y0 + H * 0.45); x.lineTo(w * (0.28 + k * 0.14), y0 + H * 0.7); x.stroke(); } // double chevron
    x.strokeStyle = 'rgba(15,15,18,0.55)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, y0 + H * 0.72); x.lineTo(w, y0 + H * 0.72); x.stroke(); }    // rudder hinge
  wear(x, w, h, false);
});
let roughTex;
function roughness() { // green: how rough. blue: how much bare metal shows through. Blotchy gloss and chipped paint are the difference between new plastic and a used machine
  if (roughTex) return roughTex;
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = 'rgb(0,128,26)'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,${Math.random() < 0.5 ? 70 : 205},26,${Math.random() * 0.25})`; x.beginPath(); x.ellipse(Math.random() * 512, Math.random() * 512, 6 + Math.random() * 70, 3 + Math.random() * 16, 0, 0, 7); x.fill(); }
  for (let i = 0; i < 520; i++) { x.fillStyle = `rgba(0,64,255,${0.25 + Math.random() * 0.6})`; x.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 4, 1 + Math.random() * 1.5); }
  roughTex = new THREE.CanvasTexture(c); roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping; return roughTex;
}
export const SCHEMES = { // paint schemes for the player's aircraft, bought in the hangar. The propeller fighters have a painted sheet for each (assets/skins/<aircraft>_<scheme>.webp); on the jets livery() in panels.js lays it on: `pat` is its pattern there, `third` its third colour. The colours also paint the code-built airframe and the hangar's swatch
  standard: { name: 'Squadron', price: 0 },
  arctic: { name: 'Arctic', price: 300, top: '#d5dbdf', camo: '#9aa6b0', belly: '#e4e8ea', accent: '#2a6fb8', mark: ['#4a6f9c', '#e8e8e2'], pat: 1 },
  desert: { name: 'Desert', price: 300, top: '#b89a6a', camo: '#8a6e48', belly: '#d8ccb0', accent: '#5a3a22', mark: ['#5a3a22', '#e8dcc0'], pat: 1 },
  jungle: { name: 'Jungle', price: 300, top: '#3f4f30', camo: '#5c5136', belly: '#a8b0a0', accent: '#2a3324', mark: ['#d8d2b8', '#2a3324'], pat: 2, third: '#2a3324' },
  ocean: { name: 'Ocean', price: 400, top: '#3a5068', camo: '#56708a', belly: '#c2ccd2', accent: '#e4e6e0', mark: ['#e4e6e0', '#3a5068'], pat: 1 },
  night: { name: 'Night', price: 500, top: '#1c1f23', camo: '#14161a', belly: '#1c1f23', accent: '#7a1410', mark: ['#7a1410', '#3a3f45'], gloss: 1.45, pat: 10 },
  ghost: { name: 'Ghost', price: 500, top: '#474e56', camo: '#3d444c', belly: '#525a62', accent: '#69727b', mark: ['#69727b', '#474e56'], gloss: 1.35, pat: 1 },
  splinter: { name: 'Splinter', price: 600, top: '#8a949c', camo: '#3b444c', belly: '#a9b1b7', accent: '#5d6871', mark: ['#d0d4d6', '#3b444c'], pat: 3, third: '#5d6871' },
  aggressor: { name: 'Aggressor', price: 700, top: '#7fa3c4', camo: '#27405e', belly: '#b4c4d2', accent: '#b3201c', mark: ['#b3201c', '#e8e8e2'], pat: 3, third: '#3f6690' },
  digital: { name: 'Digital', price: 700, top: '#868f96', camo: '#5a646c', belly: '#aab2b8', accent: '#b4bbc0', mark: ['#2a3038', '#b4bbc0'], pat: 4, third: '#b4bbc0' },
  tiger: { name: 'Tiger', price: 800, top: '#d8891e', camo: '#141210', belly: '#e8d7b0', accent: '#141210', mark: ['#141210', '#d8891e'], pat: 5 },
  shark: { name: 'Sharkmouth', price: 900, top: '#7b8791', camo: '#8a1612', belly: '#a8b0b6', accent: '#8a1612', mark: ['#c8cdd1', '#8a1612'], pat: 11 },
  airshow: { name: 'Airshow', price: 1000, top: '#e9e7e0', camo: '#b3201c', belly: '#1d3f86', accent: '#1d3f86', mark: ['#1d3f86', '#e9e7e0'], gloss: 0.7, pat: 6, third: '#1d3f86' },
  testpilot: { name: 'Test Pilot', price: 1000, top: '#e6e4dc', camo: '#e8601c', belly: '#e6e4dc', accent: '#e8601c', mark: ['#141414', '#e8601c'], gloss: 0.8, pat: 7 },
  racer: { name: 'Air Racer', price: 1200, top: '#b3201c', camo: '#e9e6dc', belly: '#e9e6dc', accent: '#f2c230', mark: ['#f2c230', '#141210'], gloss: 0.7, pat: 8, third: '#f2c230' },
  metal: { name: 'Bare Metal', price: 1500, top: '#b4b8bc', camo: '#2f3526', belly: '#b4b8bc', accent: '#1d3f86', mark: ['#1d3f86', '#b4b8bc'], orm: true, pat: 9 }
};
const reliefs = [];
function relief(body) { // height picture for the skin: grey is flush, dark is a gap between panels, light dots are rivet heads, soft blotches are metal that is not quite flat
  if (reliefs[+body]) return reliefs[+body];
  const w = body ? 1024 : 512, h = 512, c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const x = c.getContext('2d'); x.scale(2, 2); x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < (body ? 320 : 160); i++) { const g = 116 + Math.random() * 24; x.fillStyle = `rgba(${g},${g},${g},0.5)`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 14 + Math.random() * 40, 8 + Math.random() * 22, 0, 0, 7); x.fill(); }
  const line = (x0, y0, x1, y1) => { x.strokeStyle = '#333'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); x.fillStyle = '#a2a2a2'; const n = Math.hypot(x1 - x0, y1 - y0) / 9; for (let k = 0; k < n; k++) x.fillRect(x0 + (x1 - x0) * k / n + (x1 === x0 ? 4 : 0) - 0.6, y0 + (y1 - y0) * k / n + (y1 === y0 ? 4 : 0) - 0.6, 1.3, 1.3); };
  if (body) { for (let i = 1; i < 16; i++) { const u = (i + (i % 3) * 0.3) / 16 * w; line(u, 0, u, h); } for (const v of [0.06, 0.19, 0.31, 0.44, 0.56, 0.69, 0.81, 0.94]) line(w * 0.08, v * h, w * 0.95, v * h); }
  else for (const y0 of [0, h / 2]) { for (let i = 1; i < 9; i++) line(i / 9 * w, y0, i / 9 * w, y0 + h / 2); for (const cf of [0.12, 0.38, 0.72]) line(0, y0 + (0.02 + 0.46 * cf) * h, w, y0 + (0.02 + 0.46 * cf) * h); }
  const t = new THREE.CanvasTexture(slim(c)); t.anisotropy = 8; return reliefs[+body] = t;
}
// The afterburner is a volume, not a surface: one box behind each nozzle, and for every pixel of it the shader walks the line of sight through the box
// adding up the light of an axisymmetric jet: a hot core that narrows, shock diamonds standing in it, a torn shear layer where the jet meets the air, a blue ring at the lip.
// The box runs from z -0.5 (the nozzle) to +0.5 (the tip); R0 is the nozzle's radius as a share of the box's half-width.
const PLUME = { vertexShader: 'varying vec3 vO, vC; void main(){ vO = position; vC = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uPow, uKick; uniform vec3 uSize; varying vec3 vO, vC; float seen();
    const float R0 = 0.56;   // the nozzle's rim; before it, flame is inside the petals only
    vec3 jet(vec3 p) { float s = p.z + 0.5, r = length(p.xy) * 2.0; if (r > R0 && s < 0.194 * uSize.x / uSize.z) return vec3(0.0); float left = max(1.0 - s, 0.0), fade = left * sqrt(left), ang = atan(p.y, p.x) * 0.159;
      float n = texture2D(uNoise, vec2(ang * 2.0, s * 1.3 - uTime * 2.6)).r, n2 = texture2D(uNoise, vec2(ang + 0.37, s * 4.1 - uTime * 6.5)).r;
      float wave = cos(s * mix(46.0, 31.0, uPow) - 0.7), rc = R0 * (1.0 - 0.6 * s) * (1.0 + 0.17 * wave * exp(-2.4 * s));          // the core breathes in and out with the shock cells, which stand further apart as the pressure rises
      float q = r / rc, core = exp(-q * q * 2.3) * fade, k = r / (rc * 0.5), knot = pow(0.5 + 0.5 * wave, 6.0) * exp(-3.4 * s) * exp(-k * k * 1.6);
      float e = (r - R0 * (0.82 + 0.4 * s)) / (0.13 + 0.34 * s), shear = exp(-e * e) * fade * (0.25 + 3.0 * n * n2);                   // where the jet tears at the still air: ragged and cooler
      float l = (r - R0 * 0.9) / 0.12, lip = exp(-s * 15.0) * exp(-l * l);                                                             // fuel still burning blue at the flame's root
      return (vec3(1.0, 0.3, 0.07) * shear * 0.5 + mix(vec3(1.0, 0.36, 0.11), vec3(1.0, 0.6, 0.46), core) * core * 1.5 + vec3(1.0, 0.8, 0.58) * knot * 4.5 + vec3(0.28, 0.4, 1.0) * lip * 3.0) * (0.72 + 0.56 * n); }
    void main(){ vec3 rd = vO - vC, inv = 1.0 / rd, a = (-0.5 - vC) * inv, b = (0.5 - vC) * inv, lo = min(a, b), hi = max(a, b);
      float t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)), t1 = min(min(hi.x, min(hi.y, hi.z)), seen() * gl_FragCoord.w); if (t1 <= t0) discard;   // as far as whatever stands in the flame: nozzle petals hide it, and it shows between them
      float dt = (t1 - t0) / float(STEPS), t = t0 + dt * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime) * 43758.5453); vec3 sum = vec3(0.0);   // each pixel starts its walk at a different depth, so the steps never show as bands
      for (int i = 0; i < STEPS; i++) { sum += jet(vC + rd * t); t += dt; }
      float flick = 0.92 + 0.08 * sin(uTime * 61.0) * sin(uTime * 37.0);
      sum *= dt * length(rd * uSize) / uSize.x * 11.0 * flick * uPow * (1.0 + 2.5 * uKick);                                   // the scene is lit in daylight units, so a flame has to be bright to show against the sky at all
      gl_FragColor = vec4(18.0 * (1.0 - exp(-sum / 18.0)), 1.0); }                                                                    // looking up the jet the light of its whole length piles up: let it run to white-hot, not to infinity` };
const plume = steps => new THREE.ShaderMaterial({ uniforms: { uTime: AIR.uTime, uNoise: AIR.uNoise, uPow: { value: 0 }, uKick: { value: 0 }, uSize: { value: new THREE.Vector3(1, 1, 1) } }, defines: { STEPS: steps }, ...PLUME, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false });
// Looking up the jet pipe: a flat disc drawn as if it were a hole. Each pixel's line of sight is followed down a bore to the liner, the flame-holder rings and the turbine, so they slide against each other as the view moves.
const BORE = { vertexShader: 'varying vec2 vP; varying vec3 vV; void main(){ vP = position.xy; vV = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uTime, uThr, uAb; uniform vec3 uHaze; varying vec2 vP; varying vec3 vV;
    void main(){ vec3 v = normalize(vV); vec2 d = -v.xy / max(v.z, 0.06);                                                             // how far the line of sight drifts sideways for each nozzle radius it goes in
      float a = dot(d, d), b = dot(vP, d), c = dot(vP, vP) - 1.0, wall = a < 1e-6 ? 1e6 : (-b + sqrt(max(b * b - a * c, 0.0))) / a;     // depth at which it meets the pipe wall
      vec3 hot = vec3(1.0, 0.3, 0.07) * (0.008 + 0.16 * pow(uThr, 5.0)) + vec3(1.0, 0.5, 0.28) * uAb * 1.6, day = uHaze * vec3(0.10, 0.095, 0.085), col;   // dark with a red breath at full power, white in reheat; day: what comes in from outside falls on the first of the liner
      if (wall > 2.6) { vec2 q = vP + d * 2.6; float r = length(q), blade = abs(fract((atan(q.y, q.x) + uTime * (2.0 + 26.0 * uThr)) * 3.5) - 0.5) * 2.0;   // the turbine, turning
        col = hot * (0.5 + 0.5 * smoothstep(0.25, 0.75, blade)) * smoothstep(0.26, 0.34, r) * 0.8 + hot * smoothstep(0.3, 0.0, r) * 0.25; }
      else col = hot * (0.12 + 0.55 * wall / 2.6) * (0.75 + 0.25 * step(0.5, fract(wall * 2.5))) + day * exp(-wall * 1.5) * (0.7 + 0.3 * step(0.5, fract(wall * 2.5)));                                      // the liner, in rings, hotter further in
      if (wall > 1.3) { vec2 q = vP + d * 1.3; float r = length(q), g = max(smoothstep(0.05, 0.02, abs(r - 0.42)), smoothstep(0.05, 0.02, abs(r - 0.76))); g = max(g, smoothstep(0.1, 0.04, abs(fract(atan(q.y, q.x) * 1.2732) - 0.5)) * step(0.14, r));   // flame holders: two gutter rings on eight struts
        col = mix(col, vec3(1.0, 0.7, 0.5) * uAb * 2.6 + vec3(0.012), g); }                                                           // black against the glow until the reheat lights on them
      gl_FragColor = vec4(col, 1.0); }` };
const bore = () => new THREE.ShaderMaterial({ uniforms: { uTime: AIR.uTime, uHaze: AIR.uHaze, uThr: { value: 0 }, uAb: { value: 0 } }, ...BORE, fog: false });
// Canopy glass: clear looking straight through, a mirror of the sky at a glancing angle. Front faces only: from the pilot's seat there is no glass in the way.
export const clear = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor.a = mix(0.14, 0.95, pow(max(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0), 2.2));\n#include <dithering_fragment>'); };
const BOX = new THREE.BoxGeometry(1, 1, 1), cache = new Map();
function materials(key, team, scheme = 'standard') {
  const id = key + team + scheme; if (cache.has(id)) return cache.get(id);
  const jet = key === 'peregrine' || key === 'condor', p = scheme !== 'standard' && SCHEMES[scheme] ? SCHEMES[scheme] : PAINT[(jet ? 'jet' : 'prop') + team], std = o => air(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }));
  const base = { roughness: 1, roughnessMap: roughness(), metalness: 1, metalnessMap: roughness(), bumpScale: 1.6 }, bodyMap = fuselageSkin(p, jet, String(100 + Math.floor(Math.random() * 899))), wingMap = wingSkin(p, jet, !jet && team === 0 && scheme === 'standard');
  const m = { body: std({ map: bodyMap, bumpMap: relief(true), ...base }), wing: std({ map: wingMap, bumpMap: relief(false), ...base }), // worn metal: matt paint over bright alloy that shows where it has chipped; the relief is a picture of its own, panel gaps and rivet rows
    glass: air(new THREE.MeshStandardMaterial({ color: jet ? 0xc9b98a : 0xb8c6ca, metalness: 1, roughness: 0.05, transparent: true, envMapIntensity: 1.3 }), clear, 'glass'), dark: std({ color: 0x111214, metalness: 0.7, roughness: 0.45 }), metal: std({ color: 0x8a8f96, metalness: 0.9, roughness: 0.35 }),
    tyre: std({ color: 0x0c0c0d, roughness: 0.9 }), white: std({ color: 0xd9d9d4, roughness: 0.5, metalness: 0.2 }), olive: std({ color: 0x35402a, roughness: 0.6 }), accent: std({ color: p.accent, roughness: 0.5, metalness: 0.3 }),
    fin: std({ map: finSkin(p), bumpMap: relief(false), ...base }), hot: std({ color: 0x4a423a, metalness: 0.9, roughness: 0.5 }), strip: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.6, 0.7), fog: false }) };
  cache.set(id, m); return m;
}

// ---------------------------------------------------------------- the cockpit
// Built into the player's own aircraft: a tub let into the fuselage with the panel, coaming, consoles, seat, stick, throttle and the pilot.
// The same parts are seen from outside through the glass and from the pilot's own eye.
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0); let PIT, SUIT = '#3f4a34';
function dial(x, cx, cy, r, name, turn, marks = 12) { // one round instrument: bezel, face, scale, pointer
  x.fillStyle = '#2b2d31'; x.beginPath(); x.arc(cx, cy, r + 9, 0, 7); x.fill(); x.fillStyle = '#050506'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  x.strokeStyle = x.fillStyle = '#e6dfc4'; x.lineWidth = 3; for (let i = 0; i < marks; i++) { const a = i / marks * 6.283; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); x.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95); x.stroke(); }
  x.font = `bold ${r * 0.2}px Arial`; x.textAlign = 'center'; x.fillText(name, cx, cy + r * 0.52);
  if (turn != null) { x.lineWidth = 5; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(turn) * r * 0.72, cy + Math.sin(turn) * r * 0.72); x.stroke(); x.beginPath(); x.arc(cx, cy, r * 0.08, 0, 7); x.fill(); }
}
function panelTex(jet) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 736; const x = c.getContext('2d'); x.fillStyle = '#0c0d0f'; x.fillRect(0, 0, 1024, 736);
  if (jet) {
    for (const [px, kind] of [[52, 0], [382, 1], [712, 2]]) { // three displays, each in a ring of buttons
      x.fillStyle = '#1a1c20'; x.fillRect(px - 26, 40, 312, 312); x.fillStyle = '#3a3d43'; for (let i = 0; i < 5; i++) for (const [bx, by] of [[px + 22 + i * 50, 46], [px + 22 + i * 50, 332], [px - 20, 88 + i * 50], [px + 264, 88 + i * 50]]) x.fillRect(bx, by, 16, 14);
      x.fillStyle = kind ? '#03080c' : '#04140a'; x.fillRect(px, 66, 260, 260); x.strokeStyle = x.fillStyle = '#35e07a'; x.lineWidth = 2; x.font = '15px monospace'; x.textAlign = 'left';
      if (kind === 0) { for (const r of [75, 150, 225]) { x.beginPath(); x.arc(px + 130, 322, r, Math.PI * 1.2, Math.PI * 1.8); x.stroke(); } for (const a of [1.2, 1.5, 1.8]) { x.beginPath(); x.moveTo(px + 130, 322); x.lineTo(px + 130 + Math.cos(Math.PI * a) * 240, 322 + Math.sin(Math.PI * a) * 240); x.stroke(); }
        for (const [bx, by] of [[88, 150], [171, 118], [140, 210]]) x.fillRect(px + bx, by, 12, 5); x.fillText('RWS 40', px + 8, 86); x.fillText('A4 B2', px + 196, 86); }
      if (kind === 2) { for (const [i, n] of [[0, 'RPM'], [1, 'EGT']]) { x.beginPath(); x.arc(px + 70 + i * 122, 150, 46, Math.PI * 0.8, Math.PI * (1.7 + i * 0.25)); x.stroke(); x.fillText(n, px + 56 + i * 122, 156); }
        for (let i = 0; i < 4; i++) { x.strokeRect(px + 34 + i * 54, 222, 30, 88); x.fillRect(px + 34 + i * 54, 246 + i * 9, 30, 64 - i * 9); } x.fillText('ENG', px + 8, 86); x.fillText('FUEL', px + 208, 86); }
    }
    dial(x, 392, 560, 60, 'ALT', 2.2); dial(x, 512, 560, 60, 'KT', 4.1); dial(x, 632, 560, 60, 'VS', 3.14);                                  // standby instruments
    for (let i = 0; i < 3; i++) { x.fillStyle = '#2fd060'; x.beginPath(); x.arc(110 + i * 46, 470 + (i === 1 ? -26 : 0), 12, 0, 7); x.fill(); } x.fillStyle = '#b9b3a0'; x.font = 'bold 16px Arial'; x.textAlign = 'center'; x.fillText('GEAR', 156, 512); // three greens
    for (let i = 0; i < 12; i++) { x.fillStyle = i === 7 ? '#2fd060' : '#33280f'; x.fillRect(760 + (i % 4) * 52, 440 + Math.floor(i / 4) * 40, 46, 32); }                // caution lights, dark when all is well
  } else { dial(x, 190, 200, 118, 'KNOTS', 3.9); dial(x, 512, 200, 118, '', null, 0); dial(x, 834, 200, 118, 'ALT', 5.2, 10); dial(x, 190, 508, 118, 'TURN', 4.71, 8); dial(x, 512, 508, 118, 'HDG', 4.2, 36); dial(x, 834, 508, 118, 'CLIMB', 3.14);
    for (const [cx, n, a] of [[350, 'RPM', 5], [674, 'OIL', 4]]) dial(x, cx, 670, 46, n, a, 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function horizonTex() { // sky above, earth below, a bar every ten degrees: turned and slid behind the panel to follow the real horizon
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#2f76c8'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#6d4a26'; x.fillRect(0, 256, 512, 256);
  x.fillStyle = '#fff'; x.fillRect(0, 254, 512, 4); for (let i = -4; i <= 4; i++) if (i) x.fillRect(256 - (i % 2 ? 26 : 50), 255 - i * 51, i % 2 ? 52 : 100, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(0.5, 0.5); t.center.set(0.5, 0.5); return t;
}
function cockpit(D, M, craft) { // everything here is measured from the pilot's eye: +y up, -z ahead
  const jet = !D.prop, c = D.canopy[2], hw = c.w * 0.36, zf = jet ? -0.75 : -0.6, g = new THREE.Group(), pilot = new THREE.Group(), stick = new THREE.Group(), B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  PIT ||= { tub: air(new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.9, side: THREE.BackSide })), matt: air(new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.95 })), suit: air(new THREE.MeshStandardMaterial({ color: SUIT, roughness: 0.9 })), adi: horizonTex(),
    glass: new THREE.MeshLambertMaterial({ color: 0x8dffc0, transparent: true, opacity: 0.11, depthWrite: false, fog: false, side: THREE.DoubleSide }), mark: new THREE.MeshBasicMaterial({ color: 0xffc21a, fog: false }) };
  const tex = PIT['tex' + jet] ||= panelTex(jet), face = PIT['panel' + jet] ||= air(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: jet ? 1.1 : 0.3, roughness: 0.6 }));
  const add = (geo, m, x, y, z, rx = 0, to = g) => { const o = mesh(geo, m, false); o.receiveShadow = true; o.position.set(x, y, z); o.rotation.x = rx; to.add(o); return o; };
  const limb = (x0, y0, z0, x1, y1, z1, r, m, to = g) => { vA.set(x1 - x0, y1 - y0, z1 - z0); const o = add(new THREE.CylinderGeometry(r, r * 0.85, vA.length(), 8), m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, to); o.quaternion.setFromUnitVectors(UPV, vA.normalize()); };
  g.position.set(0, c.y + 0.22, c.z); craft.add(g); g.add(pilot, stick);
  add(B(hw * 2, 0.8, 0.5 - zf), PIT.tub, 0, -0.7, (0.5 + zf) / 2);                                                                                       // the tub, seen from inside only
  for (const s of [1, -1]) { add(B(0.05, 0.03, 0.62 - zf), PIT.matt, s * (hw + 0.012), -0.3, (0.5 + zf) / 2); add(B(0.1, 0.34, 0.95), M.dark, s * (hw - 0.05), -0.64, -0.1); } // canopy rails and side consoles
  const panel = add(new THREE.PlaneGeometry(0.5, 0.36), face, 0, -0.4, zf + 0.03, -0.12), disp = new THREE.Mesh(jet ? new THREE.PlaneGeometry(0.127, 0.127) : new THREE.CircleGeometry(0.057, 28), new THREE.MeshBasicMaterial({ map: PIT.adi, fog: false }));
  disp.position.set(0, jet ? 0.084 : 0.082, 0.002); panel.add(disp); add(B(0.05, 0.004, 0.001), PIT.mark, 0, disp.position.y, 0.004, 0, panel);                                // the live horizon and its fixed aircraft mark
  const hood = add(new THREE.CylinderGeometry(hw + 0.07, hw + 0.07, jet ? 0.4 : 0.26, 20, 1, false, -Math.PI / 2, Math.PI), PIT.matt, 0, -0.33, zf - (jet ? 0.2 : 0.13), -Math.PI / 2); hood.scale.z = (jet ? 0.14 : 0.09) / (hw + 0.07); // glare shield: a low arch over the panel
  if (jet) { add(B(0.2, 0.06, 0.2), PIT.matt, 0, -0.16, zf - 0.1); add(new THREE.PlaneGeometry(0.17, 0.15), PIT.glass, 0, -0.045, zf - 0.08, -0.35); for (const s of [1, -1]) add(B(0.007, 0.17, 0.012), M.dark, s * 0.089, -0.045, zf - 0.08, -0.35); add(B(0.185, 0.007, 0.012), M.dark, 0, 0.033, zf - 0.108, -0.35); } // head-up display: its box, glass and posts
  else { add(B(0.07, 0.1, 0.07), PIT.matt, 0, -0.13, zf - 0.02); add(new THREE.PlaneGeometry(0.09, 0.1), PIT.glass, 0, -0.03, zf - 0.02, -0.5); }                             // reflector gunsight
  add(new THREE.CylinderGeometry(0.012, 0.014, 0.28, 8), M.metal, 0, 0.14, 0, 0, stick); add(new THREE.CylinderGeometry(0.023, 0.02, 0.12, 10), M.dark, 0, 0.33, -0.01, -0.2, stick); add(new THREE.SphereGeometry(0.046, 10, 8), M.dark, 0.012, 0.33, 0, 0, stick); stick.position.set(0, -0.8, -0.38); // stick, with the right glove on it
  const lever = add(B(0.035, 0.08, 0.05), M.dark, -(hw - 0.05), -0.44, -0.22); lever.userData.z = -0.22; add(new THREE.SphereGeometry(0.046, 10, 8), M.dark, 0.01, 0.03, 0, 0, lever);           // throttle, with the left glove
  add(B(0.42, 0.8, 0.07), M.dark, 0, -0.62, 0.33, 0.1); add(B(0.15, 0.16, 0.06), M.dark, 0, -0.03, 0.31); add(B(0.4, 0.06, 0.42), M.dark, 0, -0.9, 0.1);                           // seat back, headrest, seat pan
  for (const s of [1, -1]) { limb(s * 0.1, -0.82, 0.12, s * 0.13, -0.68, -0.36, 0.075, PIT.suit); limb(s * 0.13, -0.68, -0.36, s * 0.12, -1.05, -0.72, 0.06, PIT.suit);        // thighs and shins
    limb(s * 0.25, -0.46, -0.02, s === 1 ? 0.04 : -(hw - 0.07), s === 1 ? -0.48 : -0.42, s === 1 ? -0.36 : -0.24, 0.045, PIT.suit);                                             // forearms
    limb(s * 0.2, -0.2, 0.12, s * 0.25, -0.46, -0.02, 0.055, PIT.suit, pilot); }                                                                                                  // upper arms
  add(B(0.4, 0.46, 0.24), PIT.suit, 0, -0.4, 0.15, 0, pilot); add(B(0.3, 0.3, 0.1), M.dark, 0, -0.36, 0.02, 0, pilot);                                                             // torso and harness
  add(new THREE.SphereGeometry(0.14, 16, 12), M.white, 0, -0.04, 0.06, 0, pilot); add(new THREE.SphereGeometry(0.128, 16, 12), M.dark, 0, -0.05, 0.02, 0, pilot); add(B(0.085, 0.09, 0.09), M.dark, 0, -0.13, -0.07, 0, pilot); // helmet, visor, mask
  return { pit: g, pilot, stick, lever, adi: PIT.adi };
}

// ---------------------------------------------------------------- designs
const S = (z, w, h, y = 0, e = 2, x = 0) => ({ z, w, h, y, e, x });
const DESIGN = {
  peregrine: { len: 15, // light single-engine fighter: shoulder intakes, leading-edge extensions, one tall fin, two ventral fins
    body: [S(-7.6, 0.03, 0.03, -0.12), S(-7.3, 0.22, 0.24, -0.11), S(-6.5, 0.6, 0.66, -0.06), S(-5.4, 0.92, 1.04, 0), S(-4.2, 1.12, 1.42, 0.06, 2.3), S(-2.8, 1.3, 1.62, 0.08, 2.6), S(-1, 1.6, 1.66, 0.04, 3), S(1.5, 1.72, 1.58, 0, 3), S(4, 1.5, 1.42, 0.02, 2.6), S(6, 1.22, 1.24, 0.05, 2.2), S(7, 1.1, 1.1, 0.06)],
    canopy: [S(-5.5, 0.06, 0.06, 0.46), S(-5.0, 0.56, 0.5, 0.62), S(-4.2, 0.78, 0.86, 0.78), S(-3.3, 0.76, 0.82, 0.86), S(-2.5, 0.5, 0.42, 0.88), S(-2.0, 0.06, 0.06, 0.84)],
    extra: [[S(-3.4, 0.66, 0.9, -0.28, 4, 1.02), S(-2.4, 0.74, 1.0, -0.26, 4, 1.02), S(-0.5, 0.7, 0.95, -0.2, 3.4, 0.95), S(1.6, 0.4, 0.7, -0.1, 3, 0.8)], [S(-3.4, 0.66, 0.9, -0.28, 4, -1.02), S(-2.4, 0.74, 1.0, -0.26, 4, -1.02), S(-0.5, 0.7, 0.95, -0.2, 3.4, -0.95), S(1.6, 0.4, 0.7, -0.1, 3, -0.8)]],
    intakes: [[1.02, -0.28, -3.42, 0.56, 0.8]],
    wings: [{ at: [0.95, 0, -1.9], span: 3.95, sections: taper(4.6, 1.3, 3.0), thick: 0.045 }, { at: [0.62, 0.05, -4.9], span: 0.95, sections: taper(3.4, 0.25, 3.1), thick: 0.03 }],
    tails: [{ at: [0.8, -0.05, 4.6], span: 2.0, sections: taper(2.4, 1.0, 1.5), thick: 0.04, dihedral: -0.05 }],
    fins: [{ at: [0, 0.7, 2.2], span: 3.0, sections: taper(3.8, 1.3, 2.7), thick: 0.045, cant: 0 }, { at: [0.55, -0.6, 4.7], span: 0.9, sections: taper(1.7, 0.8, 0.7), thick: 0.04, cant: 2.62 }, { at: [-0.55, -0.6, 4.7], span: 0.9, sections: taper(1.7, 0.8, 0.7), thick: 0.04, cant: -2.62 }],
    nozzles: [[0, 0.06, 7.0, 0.55]], tips: 4.9, tipZ: 1.9, hook: 5.6, strips: [[0.47, 0.25, -6.0], [0.86, 0.3, 2.6]] },
  condor: { len: 19.3, // heavy twin-engine fighter: engines apart under a lifting body, twin fins, long nose
    body: [S(-9.7, 0.03, 0.03, -0.05), S(-9.3, 0.26, 0.28, -0.04), S(-8.2, 0.72, 0.8, 0.02), S(-6.8, 1.08, 1.3, 0.12), S(-5.2, 1.36, 1.8, 0.22, 2.3), S(-3.4, 1.6, 1.9, 0.26, 2.4), S(-1.2, 1.7, 1.7, 0.24, 2.6), S(1.5, 1.5, 1.3, 0.28, 2.6), S(4.5, 1.0, 0.85, 0.32), S(7.6, 0.5, 0.45, 0.34), S(9.3, 0.12, 0.14, 0.34)],
    canopy: [S(-7.6, 0.06, 0.06, 0.7), S(-6.9, 0.66, 0.6, 0.9), S(-5.7, 0.9, 1.0, 1.1), S(-4.3, 0.86, 0.94, 1.2), S(-3.1, 0.6, 0.5, 1.18), S(-2.3, 0.06, 0.06, 1.1)],
    extra: [[S(-3.9, 1.15, 1.2, -0.42, 5, 1.3), S(-2.6, 1.3, 1.4, -0.44, 4, 1.3), S(0.5, 1.36, 1.46, -0.42, 3, 1.28), S(4.5, 1.36, 1.46, -0.38, 2.4, 1.22), S(7.6, 1.24, 1.28, -0.33, 2, 1.18), S(8.5, 1.12, 1.14, -0.32, 2, 1.16)],
      [S(-3.9, 1.15, 1.2, -0.42, 5, -1.3), S(-2.6, 1.3, 1.4, -0.44, 4, -1.3), S(0.5, 1.36, 1.46, -0.42, 3, -1.28), S(4.5, 1.36, 1.46, -0.38, 2.4, -1.22), S(7.6, 1.24, 1.28, -0.33, 2, -1.18), S(8.5, 1.12, 1.14, -0.32, 2, -1.16)],
      [S(-4.4, 2.4, 0.42, 0.02, 3), S(-1.5, 4.3, 0.8, -0.06, 3), S(4, 4.1, 0.8, -0.06, 3), S(8, 3.0, 0.45, -0.1, 3)]],
    intakes: [[1.3, -0.42, -3.92, 1.02, 1.06]],
    wings: [{ at: [2.0, 0.02, -2.0], span: 4.6, sections: taper(6.4, 1.9, 4.0), thick: 0.04 }, { at: [0.85, 0.04, -6.4], span: 1.25, sections: taper(4.6, 0.2, 4.2), thick: 0.03 }],
    tails: [{ at: [1.95, -0.12, 6.3], span: 2.8, sections: taper(3.1, 1.15, 2.0), thick: 0.04, dihedral: -0.04 }],
    fins: [{ at: [1.55, 0.28, 3.9], span: 3.3, sections: taper(3.7, 1.3, 2.4), thick: 0.04, cant: 0.12 }, { at: [-1.55, 0.28, 3.9], span: 3.3, sections: taper(3.7, 1.3, 2.4), thick: 0.04, cant: -0.12 }],
    nozzles: [[1.17, -0.32, 8.5, 0.6], [-1.17, -0.32, 8.5, 0.6]], tips: 6.6, tipZ: 2.4, hook: 7.6, strips: [[0.56, 0.4, -7.6], [1.75, 0.3, 4.4]] },
  swift: { len: 9.4, prop: { z: -4.05, r: 1.62, blades: 4, spinner: 0.36 },
    body: [S(-3.95, 0.66, 0.74, 0), S(-3.2, 0.88, 1.05, 0), S(-1.6, 0.96, 1.3, 0, 2.3), S(0, 0.9, 1.36, 0.02, 2.3), S(1.8, 0.7, 1.1, 0.06), S(3.6, 0.38, 0.75, 0.14), S(5.0, 0.07, 0.34, 0.26), S(5.25, 0.02, 0.1, 0.3)],
    canopy: [S(-1.25, 0.08, 0.08, 0.6), S(-0.8, 0.55, 0.5, 0.72), S(-0.1, 0.66, 0.68, 0.8), S(0.7, 0.55, 0.5, 0.76), S(1.3, 0.08, 0.08, 0.62)], extra: [],
    wings: [{ at: [0.35, -0.42, -1.9], span: 5.3, sections: [{ f: 0, chord: 2.55, le: 0 }, { f: 0.45, chord: 2.25, le: 0.1 }, { f: 0.78, chord: 1.6, le: 0.32 }, { f: 0.94, chord: 0.95, le: 0.62 }, { f: 1, chord: 0.4, le: 0.95 }], thick: 0.13, dihedral: 0.1 }],
    tails: [{ at: [0.12, 0.28, 3.75], span: 1.75, sections: [{ f: 0, chord: 1.3, le: 0 }, { f: 0.7, chord: 1.0, le: 0.16 }, { f: 1, chord: 0.4, le: 0.5 }], thick: 0.09 }],
    fins: [{ at: [0, 0.3, 3.55], span: 1.55, sections: [{ f: 0, chord: 1.6, le: 0 }, { f: 0.7, chord: 1.15, le: 0.42 }, { f: 1, chord: 0.5, le: 0.9 }], thick: 0.09, cant: 0 }], nozzles: [], tips: 5.6, tipZ: -0.9,
    gear: [[0, 4.6], [1.45, -1.5]], gearH: 1.55, tailwheel: true },
  marlin: { len: 10.4, prop: { z: -4.45, r: 1.9, blades: 4, spinner: 0.3 },
    body: [S(-4.35, 1.2, 1.2, 0), S(-4.1, 1.36, 1.36, 0), S(-3, 1.42, 1.48, 0), S(-1.4, 1.26, 1.6, 0.04, 2.3), S(0.4, 1.05, 1.62, 0.08, 2.3), S(2.5, 0.8, 1.25, 0.12), S(4.6, 0.42, 0.8, 0.2), S(5.9, 0.07, 0.36, 0.3), S(6.1, 0.02, 0.1, 0.34)],
    canopy: [S(-1.1, 0.08, 0.08, 0.76), S(-0.6, 0.6, 0.5, 0.86), S(0.2, 0.7, 0.66, 0.92), S(1.1, 0.56, 0.44, 0.86), S(1.8, 0.08, 0.08, 0.7)], extra: [],
    wings: [{ at: [0.5, -0.5, -2.1], span: 5.7, sections: [{ f: 0, chord: 2.85, le: 0 }, { f: 0.9, chord: 1.6, le: 0.45 }, { f: 1, chord: 0.9, le: 0.75 }], thick: 0.14, dihedral: 0.09 }],
    tails: [{ at: [0.15, 0.3, 4.4], span: 2.0, sections: [{ f: 0, chord: 1.5, le: 0 }, { f: 0.8, chord: 1.0, le: 0.3 }, { f: 1, chord: 0.5, le: 0.55 }], thick: 0.09 }],
    fins: [{ at: [0, 0.35, 4.1], span: 1.8, sections: [{ f: 0, chord: 1.9, le: 0 }, { f: 0.75, chord: 1.2, le: 0.55 }, { f: 1, chord: 0.6, le: 0.95 }], thick: 0.09, cant: 0 }], nozzles: [], tips: 6.2, tipZ: -1.0,
    gear: [[0, 5.4], [1.9, -1.6]], gearH: 1.7, tailwheel: true }
};
let discTex, puffTex; export const blur = () => { if (!discTex) gradients(); return discTex; };   // a propeller at speed
function gradients() {
  let x, g;
  const d = document.createElement('canvas'); d.width = d.height = 128; x = d.getContext('2d'); g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(20,20,20,0)'); g.addColorStop(0.12, 'rgba(25,25,25,0.34)'); g.addColorStop(0.5, 'rgba(35,35,35,0.2)'); g.addColorStop(0.9, 'rgba(45,45,42,0.11)'); g.addColorStop(0.955, 'rgba(170,150,70,0.13)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.translate(64, 64); for (let i = 0; i < 3; i++) { x.rotate(Math.PI * 2 / 3); const b = x.createLinearGradient(0, -9, 0, 9); b.addColorStop(0, 'rgba(20,20,20,0)'); b.addColorStop(0.5, 'rgba(20,20,20,0.16)'); b.addColorStop(1, 'rgba(20,20,20,0)'); x.fillStyle = b; x.beginPath(); x.moveTo(8, -3); x.lineTo(60, -9); x.lineTo(60, 9); x.lineTo(8, 3); x.fill(); } // blade smears that strobe slowly
  discTex = new THREE.CanvasTexture(d);
  const e = document.createElement('canvas'); e.width = e.height = 64; x = e.getContext('2d'); g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  puffTex = new THREE.CanvasTexture(e);
}
const mesh = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = shadow; return o; };
// ---------------------------------------------------------------- modelled airframes
// The four fighters are models (assets/<name>.glb, see assets/CREDITS.md), drawn in place of the code-built airframe once they have loaded.
// Each file holds the mesh three times: 'hi' for the aircraft you fly, 'lo' for everyone else, and 'far', part for part the same as 'lo' with a fifth of the triangles, for whoever is far away (tools/lod.mjs).
// The propeller fighters' files (tools/warbird.mjs) also hold what moves: ailerons, elevators and rudder under 'hi', and hub, blades, wheels and wheel wells. Built from code: the propeller's blur and the afterburner.
const SKIN = { // y: lift that puts the model's thrust line on the flight model's. nozzles: [x, y, z, radius] of each jet pipe. prop: [z, radius] of the propeller. tip: a wingtip. z: shift that stands the model on its wheels
// where the flight model has them (the rest of the numbers are the model's own). legs: size of the landing gear, and how many metres its struts are drawn out by. petals: where a nozzle's petals are hinged (z), the radius there, and how many there are (CONE in tools/jets.py); nozzles then says where they end
  peregrine: { z: -1.08, legs: { nose: [1, 0.13], main: [1, 0.08] }, name: [0.05, -2.6, 1.5, 0.19], y: 1.1, nozzles: [[0, 0.05, 6.9, 0.45]], petals: [5.8, 0.593, 14], tip: [4.42, 0.05, 2.3] },
  condor: { plain: true, z: -0.5, legs: { nose: [1.3, 0.5], main: [1.12, 0] }, name: [0.35, -4.0, 1.7, 0.21], y: 1.07, nozzles: [[0.535, 0.065, 8.8, 0.36], [-0.535, 0.065, 8.8, 0.36]], petals: [7.84, 0.5, 12], tip: [7.0, 0.05, 2.9] },
  // fold: which way the main wheels go up. hood: see opened(). plain: no pictures of its own, painted by panels.js
  swift: { name: [0.42, 1.2, 1.1, 0.13], y: 0, prop: [-2.81, 1.62], fold: 'in', hood: [0.46, 2.5, 0.56], tip: [5.6, 0.1, 0] },
  marlin: { name: [0.35, 1.0, 1.1, 0.14], y: 0, prop: [-3, 1.85], fold: 'back', hood: [0.5, 2.2, 0.5], tip: [6.2, -0.03, -0.2] } };
for (const S of Object.values(SKIN)) if (S.z) { for (const n of S.nozzles) n[2] += S.z; S.petals[0] += S.z; S.tip[2] += S.z; S.name[1] += S.z; }
const skins = {}, paints = new Map(), solid = g => { const l = []; g?.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
let skinBase = 'assets/';
// 'hi' and 'lo' are each a mesh, or a group of meshes when the model has several materials.
export function loadSkins(base = 'assets/') { skinBase = base; const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // a model that fails to load leaves its aircraft code-built
  const arms = loader.loadAsync(base + 'weapons.glb').then(f => armed(f.scene)).catch(() => {});   // before any aircraft, which are dressed once
  return Promise.allSettled(Object.keys(SKIN).map(key => loader.loadAsync(`${base}${key}.glb${{ peregrine: '?71', condor: '?70' }[key] || ''}`).then(async f => { await arms; const k = {}; f.scene.traverse(o => { const n = o.userData.name; if (/^(hi|lo|far|well|cone|petal_(hi|lo)|(hub|blades|leg|tail)_(hi|lo|far))$/.test(n)) k[n] = o; }); if (k.hi && k.lo) { if (SKIN[key].petals) for (const o of [k.hi, k.lo, k.far]) surveyed(o, SKIN[key].plain ? undefined : borrowed); skins[key] = k; } })).concat(loader.loadAsync(base + 'gear.glb').then(f => { f.scene.updateMatrixWorld(true); f.scene.traverse(o => { if (/_(hi|lo|far)$/.test(o.name)) LEGS[o.name] = o; }); }), loadCrew(base)));
}
const FOE = new THREE.Color(0.6, 0.5, 0.47), tint = sc => { const k = c => Math.min(1.9, Math.max(0.35, c)), a = new THREE.Color(sc.top), b = new THREE.Color(PAINT.prop0.top); return a.setRGB(k(a.r / b.r), k(a.g / b.g), k(a.b / b.b)); };   // what a scheme does to a propeller fighter's own paint
/** A jet's own shade (tools/jets.py): how much of the sky each point sees, in intakes and wheel bays, under the wings, between the nozzles. Pale paint throws light about in there, so pale is never as dark as black is. */
const shaded = sh => { sh.vertexShader = 'attribute float _shade; varying float vShade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vShade = _shade;'); sh.fragmentShader = 'varying float vShade;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
  { float s_ = clamp(vShade, 0.0, 1.0); reflectedLight.indirectDiffuse *= s_ / (1.0 - diffuseColor.rgb * (1.0 - metalnessFactor) * (1.0 - s_)); reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), s_, material.roughness); }`); };
/** A jet's paint. The order is the other way round in the shader: what comes last here is laid on first. */
const coated = (key, pictured, sc) => sh => { pictured ? marked(sh) : panelled(sh); shaded(sh); livery(sh, key, sc || null, pictured ? 'pictured' : key); };
let NOZZLE; const nozzle = src => NOZZLE ||= gleam(Object.assign(air(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: src.metalness, roughness: src.roughness }), shaded, 'shaded'), { userData: { shade: true } }));   // heat-stained steel, whatever the scheme
function paint(key, team, scheme, src) { // one material per look: the model's own paint, tinted or with another skin for the other side or for a scheme bought in the hangar
  if (src.name === 'nozzle') return nozzle(src); const jet = !DESIGN[key].prop, own = src.name === 'skin', id = jet || own ? `${key}/${team}/${scheme}/${src.uuid}` : src.uuid; if (paints.has(id)) return paints.get(id);   // own: the propeller fighters' painted sheet, which every scheme has its own version of. The jets keep their own paint: a scheme is laid over it in the shader
  const own_ = src.isMeshPhysicalMaterial ? THREE.MeshStandardMaterial.prototype.copy.call(new THREE.MeshStandardMaterial(), src) : src.clone();   // a second coat of lacquer makes a shader the graphics driver needs three to four seconds for, twice
  if (own_.normalMap) own_.normalMap.channel = 0;   // the Peregrine's fuselage names a second layout its packed file no longer has (the two were the same): read there, its panel lines and rivets were flat
  const m = air(own_), sc = scheme !== 'standard' && SCHEMES[scheme];
  if (m.transparent) { m.userData.pane = true; m.color.set(jet ? 0xc9b98a : 0x9aa5aa); m.metalness = 1; m.roughness = 0.05; m.envMapIntensity = 1.3; m.opacity = 1; air(m, clear, 'pane'); }   // canopy glass
  else if (jet) { const plan = m.userData.plan = !!SKIN[key].plain || src.name === 'flat'; m.userData.shade = true; air(m, coated(key, !plan, sc), plan ? 'panelled' : 'coated'); }
  if (own) { const file = sc ? scheme : team ? 'foe' : '', swap = (file, done) => new THREE.TextureLoader().load(`${skinBase}skins/${key}_${file}.webp`, async t => { t = await press(t); const o = m.map; t.flipY = o.flipY; t.wrapS = o.wrapS; t.wrapT = o.wrapT; t.anisotropy = o.anisotropy; t.channel = o.channel; done(t); m.needsUpdate = true; }, undefined, () => {});
    if (sc) m.color.copy(tint(sc)); else if (team) m.color.setRGB(0.95, 0.78, 0.6);   // a tint until the skin has arrived, and for good if it never does
    if (file) swap(file, t => { t.colorSpace = m.map.colorSpace; m.map = t; m.color.setRGB(1, 1, 1); }); if (sc.orm) swap(scheme + '_orm', t => { m.roughnessMap = m.metalnessMap = m.aoMap = t; }); if (sc.gloss) m.roughness *= sc.gloss; }
  else if (jet && !m.transparent) { if (sc) { if (sc.gloss) m.roughness *= sc.gloss; if (sc.orm && m.metalness < 0.9) { m.metalness = 0.92; m.metalnessMap = null; m.roughness = Math.min(m.roughness, 0.5); } } else if (team) m.color.multiply(FOE); }
  paints.set(id, gleam(m)); return m;
}
const rich = P => P.own && (!detail.lite || !!SKIN[P.key].fold);   // the propeller fighters' full shape is lighter than the jets' light one
export const detail = { lite: false, far: false };   // Performance mode: your own aircraft uses the shape the others have (33,000 triangles in place of 166,000), from the next flight on
const petalAt = new THREE.Matrix4(), petalTilt = new THREE.Matrix4();
const clad = (P, m, scheme) => m.traverse(o => { if (o.isMesh && !o.userData.mark) o.material = paint(P.key, P.team, scheme, o.userData.src ||= o.material); });
// Landing gear, cut from a real model (tools/gear.mjs): one leg per wheel of the flight model, standing where that wheel stands. Your own aircraft's legs fold one by one; everyone else's are one piece.
const LEGS = {}, legMat = {};
function undercarriage(P) { const S = SKIN[P.key], fine = P.own && !detail.lite ? '_hi' : detail.far ? '_far' : '_lo'; if (!S.legs || !LEGS['nose' + fine]) return; let G = new THREE.Group();
  for (const w of SPECS[P.key].wheels) { const nose = w.x === 0, [size, more] = S.legs[nose ? 'nose' : 'main'], leg = new THREE.Group(), src = LEGS[(nose ? 'nose' : w.x > 0 ? 'right' : 'left') + fine];
    src.traverse(o => { if (!o.isMesh) return; const geo = o.geometry.clone(), A = geo.attributes.position, out = new Float32Array(A.count * 3), top = nose ? 0.52 : 0.74; for (let i = 0; i < A.count; i++) { vA.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld); out[i * 3] = vA.x * size; out[i * 3 + 1] = vA.y * size + more * Math.min(1, Math.max(0, (vA.y - top) / 0.45)); out[i * 3 + 2] = vA.z * size; }
      geo.setAttribute('position', new THREE.BufferAttribute(out, 3)); leg.add(mesh(geo, legMat[o.material.name] ||= gleam(air(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: o.material.metalness, roughness: o.material.roughness }))))); });
    const hinge = (nose ? 1.0 : 1.35) * size + more; for (const m of leg.children) m.geometry.translate(0, -hinge, 0); leg.position.set(w.x, w.y + hinge, w.z); leg.userData = { y: w.y + hinge, x: w.x, way: nose ? 1 : -1 }; G.add(leg); }
  if (P.own) P.legs = G.children; else G = weld(G); P.gear.clear(); P.gear.add(...G.children); P.gear.traverse(o => { o.layers.mask = P.skin.layers.mask; }); if (P.legs) P.legs = [...P.gear.children]; }
// A propeller fighter's wheels come with its model: the right leg, its mirror image, and the tail wheel, each standing at its hinge.
const FOLD = { in: (l, up, side) => l.rotation.z = -side * up * 1.62, back: (l, up, side) => l.quaternion.setFromAxisAngle(vA.set(1, 0, 0), -up * 1.62).multiply(twist.setFromAxisAngle(vA.set(0, 1, 0), side * up * 1.57)), tail: (l, up) => l.rotation.x = -up * 1.5 }, twist = new THREE.Quaternion();
function wheels(P) { const K = skins[P.key], fine = rich(P) ? '_hi' : detail.far ? '_far' : '_lo', id = P.key + fine; let G = new THREE.Group();
  if (P.own || !legs.has(id)) for (const w of SPECS[P.key].wheels) { const part = w.x ? 'leg' : 'tail', [x, y, z] = K[part + '_lo'].userData.at, side = w.x < 0 ? -1 : 1, src = K[part + fine], leg = new THREE.Group(); leg.add(mesh(baked(src, side), paint(P.key, P.team, P.scheme, src.material))); leg.position.set(x * side, y, z); leg.userData = { fold: up => FOLD[w.x ? SKIN[P.key].fold : 'tail'](leg, up, side) }; G.add(leg); }
  if (!P.own) { if (!legs.has(id)) legs.set(id, weld(G)); G = legs.get(id).clone(); } P.gear.clear(); P.gear.add(...G.children); P.gear.traverse(o => { o.layers.mask = P.skin.layers.mask; }); if (P.own) P.legs = [...P.gear.children]; }
const legs = new Map();
function baked(o, side = 1) { const k = new THREE.BufferGeometry(), A = o.geometry.attributes, I = new Uint32Array(o.geometry.index.array); for (const n of ['position', 'normal', 'color']) if (A[n]) { const f = new Float32Array(A[n].count * 3); for (let i = 0; i < A[n].count; i++) { vA.fromBufferAttribute(A[n], i); if (n === 'position') vA.applyMatrix4(o.matrix); if (n !== 'color') vA.x *= side; vA.toArray(f, i * 3); } k.setAttribute(n, new THREE.BufferAttribute(f, 3)); }   // a part in metres, or its mirror image
  if (side < 0) for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; k.setIndex(new THREE.BufferAttribute(I, 1)); return k; }
// What your own aircraft's shadow is cast by: the lighter shape in one piece, drawn into the shadow map only.
const shades = {}, ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false });
const whole = K => { const g = new THREE.Group(); g.add(K.lo.clone()); if (K.cone) g.add(K.cone.clone()); g.updateMatrixWorld(true); return g; };   // the lighter shape, and the jets' tail cone closed where the petals stand
function shade(key, m) { const geo = shades[key] ||= mergeGeometries(solid(whole(skins[key])).filter(o => o.material.name !== 'glass').map(o => { const k = new THREE.BufferGeometry(), A = o.geometry.attributes.position, f = new Float32Array(A.count * 3); for (let i = 0; i < A.count; i++) vA.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld).toArray(f, i * 3); k.setAttribute('position', new THREE.BufferAttribute(f, 3)); k.setIndex(new THREE.BufferAttribute(new Uint32Array(o.geometry.index.array), 1)); return k; }));
  const o = new THREE.Mesh(geo, ghost); o.castShadow = true; o.layers.mask = m.layers.mask; o.userData.mark = true; o.onBeforeRender = () => geo.setDrawRange(0, 0); o.onAfterRender = () => geo.setDrawRange(0, Infinity); return o; }
const TURN = { aileron_r: { da: -1 }, aileron_l: { da: -1 }, elevator: { de: -1 }, rudder: { dr: 1 } };   // radians about the hinge for each of the flight model's own; the jets' files say it themselves
function applySkin(g) { const P = g.userData, S = SKIN[P.key], K = skins[P.key]; if (!S || !K || P.skin) return;
  P.hi = rich(P); const m = new THREE.Group(); m.add((P.hi ? K.hi : K.lo).clone()); clad(P, m, P.scheme); m.position.set(0, S.y, S.z || 0); m.traverse(o => { o.castShadow = o.receiveShadow = !!o.isMesh; o.layers.mask = g.layers.mask; }); g.add(m);
  if (P.hi) { for (const o of solid(m)) o.castShadow = false; m.add(shade(P.key, m)); } else { const F = solid(K.far); P.body = solid(m).map((o, i) => [o, o.geometry, F[i]?.geometry || o.geometry]); for (const o of solid(m).slice(F.length)) (P.fine ||= []).push(o); }   // what the far shape has no twin of (the ring the petals hang in) goes with them
  P.skin = m; (K.leg_lo ? wheels : undercarriage)(P); letter(g); m.visible = !P.inPit; P.frame.visible = !!P.inPit;
  if (S.prop) { P.spinner.visible = false; P.hub.position.z = S.prop[0]; P.disc.scale.setScalar(S.prop[1] / DESIGN[P.key].prop.r); P.blades.clear(); P.boss = new THREE.Group(); P.hub.add(P.boss);
    for (const [n, into] of [['hub', P.boss], ['blades', P.blades]]) { const o = K[n + (P.hi ? '_hi' : '_lo')].clone(); clad(P, o, P.scheme); o.position.z -= S.prop[0]; o.castShadow = P.own; o.layers.mask = g.layers.mask; into.add(o); P.body?.push([o, o.geometry, K[n + '_far'].geometry]); }
    P.well = K.well.clone(); clad(P, P.well, P.scheme); P.well.layers.mask = g.layers.mask; m.add(P.well); }
  m.traverse(o => { const u = o.userData; if (u.axis) (P.vanes ||= []).push(o), o.userData = { turn: Object.entries(u.turn || TURN[u.name]), at: new THREE.Vector3(...u.at), axis: new THREE.Vector3(...u.axis), home: o.position.clone().sub(vA.set(...u.at)), src: u.src }; });
  P.burners.forEach((b, i) => { const [x, y, z, r] = S.nozzles[i], [z0, r0, N] = S.petals, gl = P.glows[i]; b.position.x = x; b.position.y = y; b.userData.z = z - r * 0.7; b.userData.len = r * 13; b.userData.wide = r * 3.6; P.nozzles[i] = new THREE.Vector3(x, y, z);
    const ring = new THREE.InstancedMesh(petal(P.key, P.hi), nozzle(), N); ring.position.set(x, y, z0); ring.userData.r = r0; (P.petals ||= []).push(ring); lay(ring, 0); ring.castShadow = false; ring.receiveShadow = true; ring.layers.mask = g.layers.mask; g.add(ring); (P.fine ||= []).push(ring);   // the petals are hinged at the front: they close for dry thrust and open for reheat
    g.add(gl); gl.position.set(x, y, z0 - 0.05); gl.scale.setScalar(r0 - 0.06); gl.layers.mask = g.layers.mask; });   // the flame and the view up the pipe stand in the model's own nozzles
  P.tips[0].set(-S.tip[0], S.tip[1], S.tip[2]); P.tips[1].set(S.tip[0], S.tip[1], S.tip[2]);
  load(g);
  board(g, P.key, () => furnished(g)); if (!detail.far) { P.crew = seated(P.key, detail.parked); if (P.crew) { P.crew.layers.mask = g.layers.mask; g.add(P.crew); if (P.key === 'condor' && !P.own) cleared(g); } }
}
// What it carries, where sim.js says it hangs (`hang`): each weapon by itself, everything they hang from in one piece. Only your own throw shadows, the others' are too small to see.
function load(g) { const P = g.userData, jet = !SKIN[P.key].prop, racks = [], put = (w, into) => { w.castShadow = P.own; w.layers.mask = g.layers.mask; into.add(w); return w; };
  for (const [kind, list] of Object.entries(SPECS[P.key].hang)) for (const [x, y, z, from, at] of list) { const shape = STORE_SHAPE(kind, jet), w = put(mesh(weaponGeo(shape, P.hi ? 'hi' : 'lo'), weaponMat()), g), name = from ?? RACK[shape], tip = from === 'tip', turn = kind === 'aam' && (tip || !name) ? Math.sign(x) * Math.PI / 2 : 0;   // on a wingtip the rail is beside the missile, not over it
    w.position.set(x, y, z); w.rotation.z = turn; P.stores[kind].push(w); P.body?.push([w, w.geometry, weaponGeo(shape, 'far')]); if (name) racks.push(rack(tip ? 'rail' : name, P.hi ? 'hi' : 'lo', turn, at, tip ? y : y + HANG[shape], z));
    if (shape === 'pod' && P.hi) { const all = weaponGeo('tips'), t = new THREE.BufferGeometry(); Object.assign(t.attributes, all.attributes); t.setIndex(all.index); w.userData.tips = put(mesh(t, weaponMat()), w).geometry; } }   // the seven rockets in your own pods, counted down as they go
  P.racks = put(mesh(mergeGeometries(racks) || weaponGeo(), weaponMat()), g); (P.fine ||= []).push(P.racks); hue(P, P.scheme); }
const UNDER = { peregrine: '#8d9499', condor: '#9aa1a6' };   // the colour of the jets' undersides, which are pictures
function hue(P, scheme) { const c = P.racks?.geometry.attributes.color, jet = UNDER[P.key], sc = scheme !== 'standard' && SCHEMES[scheme], k = new THREE.Color(jet || (sc || PAINT['prop' + P.team]).belly); if (!c) return; if (jet && sc) { if (sc.pat < 11) k.set(sc.belly); } else if (jet && P.team) k.multiply(FOE); for (let i = 0; i < c.count; i++) c.setXYZ(i, k.r, k.g, k.b); c.needsUpdate = true; }   // racks and rails wear the paint of the wing over them
const petals = {}; function petal(key, hi) { const id = key + !!hi; return petals[id] ||= (o => { const k = o.geometry.clone(), A = k.attributes.position, f = new Float32Array(A.count * 3); o.updateMatrix(); for (let i = 0; i < A.count; i++) vA.fromBufferAttribute(A, i).applyMatrix4(o.matrix).toArray(f, i * 3); k.setAttribute('position', new THREE.BufferAttribute(f, 3)); return k; })(skins[key][hi ? 'petal_hi' : 'petal_lo']); }
function lay(ring, tilt) { const r = ring.userData.r; if (Math.abs((ring.userData.tilt ?? 9) - tilt) < 0.002) return; ring.userData.tilt = tilt;   // hinge each petal about the pipe's rim
  petalTilt.makeRotationY(tilt).setPosition(r, 0, 0); for (let k = 0; k < ring.count; k++) ring.setMatrixAt(k, petalAt.makeRotationZ(k / ring.count * Math.PI * 2).multiply(petalTilt)); ring.instanceMatrix.needsUpdate = true; }
// Lettering on the model (the pilot's callsign under the canopy; the fin numbers are part of the painted skins): a ribbon laid on the skin by casting rays at it from the side, so it follows the curve of the fuselage or the lean of a fin.
const caster = new THREE.Raycaster(), strips = new Map(), inks = new Map(); caster.layers.enableAll();
function strip(g, m, id, side, [y, z, len, h]) { // one ribbon per aircraft type, place and side, in the model's own coordinates; null where a ray found no skin
  if (strips.has(id)) return strips.get(id); const N = 14, pos = [], uv = [], idx = []; g.updateWorldMatrix(true, true); strips.set(id, null);
  for (let i = 0; i <= N; i++) for (const t of [1, 0]) { caster.set(g.localToWorld(vA.set(side * 12, y + (t - 0.5) * h, z + side * (0.5 - i / N) * len)), vB.set(-side, 0, 0).transformDirection(g.matrixWorld)); const hit = caster.intersectObject(m, true)[0]; if (!hit) return null;
    const p = g.worldToLocal(hit.point); p.x += side * 0.014; m.worldToLocal(g.localToWorld(p)); pos.push(p.x, p.y, p.z); uv.push(i / N, t); }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); strips.set(id, geo); return geo;
}
function ink(text, color, w, h, font) { const id = [text, color, w].join(); if (inks.has(id)) return inks.get(id);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(text, w / 2, h * 0.54, w - 12);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const k = air(new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.75 })); inks.set(id, k); return k; }
function letter(g) { const P = g.userData, S = SKIN[P.key], m = P.skin; if (!m) return; for (const d of P.marks || []) m.remove(d); P.marks = []; if (!P.tag || typeof document === 'undefined') return;
  const jet = !DESIGN[P.key].prop, top = new THREE.Color(SCHEMES[P.scheme]?.top || PAINT[jet ? 'jet0' : 'prop0'].top).convertLinearToSRGB(), col = top.r * 0.3 + top.g * 0.59 + top.b * 0.11 > 0.42 ? '#16191d' : '#d9dbd4';   // dark letters on light paint, light on dark
  const text = (P.tag.name || '').toUpperCase(); if (text && S.name) for (const side of [1, -1]) {
    const geo = strip(g, m, [P.key, P.hi ? 1 : 0, side].join(), side, S.name); if (!geo) continue; const d = new THREE.Mesh(geo, ink(text, col, 512, 64, '700 44px "B612 Mono", "Courier New", monospace')); d.layers.mask = m.layers.mask; d.renderOrder = 2; d.userData.mark = true; m.add(d); P.marks.push(d); }
}
export const retag = (g, tag) => { g.userData.tag = tag; letter(g); };   // new lettering on an aircraft already built
export const dress = suit => { SUIT = suit; PIT?.suit.color.set(suit); tailor(suit); };   // the flight suit seen from the cockpit
// From the cockpit a propeller fighter goes without its own windscreen frame and hood, whose bars stand outside ours: the triangles wholly between two z and above a height (SKIN[key].hood).
function opened(geo, [z0, z1, y], M) { const A = geo.attributes.position, I = geo.index.array, keep = []; for (let i = 0; i < I.length; i += 3) { let inside = 0; for (let k = 0; k < 3; k++) { vA.fromBufferAttribute(A, I[i + k]).applyMatrix4(M); inside += vA.z > z0 && vA.z < z1 && vA.y > y; } if (inside < 3) keep.push(I[i], I[i + 1], I[i + 2]); }
  const k = new THREE.BufferGeometry(); for (const n in geo.attributes) k.setAttribute(n, geo.attributes[n]); k.setIndex(keep); k.boundingSphere = geo.boundingSphere; return k; }
// The heavy jet's own model has two places in it, dark blocks in plain greys (its paint is never quite grey): ours stand there instead, in front only in your own.
function emptied(geo, own, M) { const A = geo.attributes.position, C = geo.attributes.color, I = geo.index.array, [y, z] = eyeOf('condor'), keep = []; for (let i = 0; i < I.length; i += 3) { vA.set(0, 0, 0); for (let k = 0; k < 3; k++) vA.add(vB.fromBufferAttribute(A, I[i + k])); vA.multiplyScalar(1 / 3).applyMatrix4(M); if (Math.abs(C.getX(I[i]) - C.getZ(I[i])) < 0.015 && vA.y > y - 1.3 && vA.y < y + 0.1 && (vA.z > z + 0.5 ? vA.z < z + 2.15 && Math.abs(vA.x) < 0.42 : own && Math.abs(vA.x) < 0.5 && vA.z > z - 1.34)) continue; keep.push(I[i], I[i + 1], I[i + 2]); }
  const k = new THREE.BufferGeometry(); for (const n in geo.attributes) k.setAttribute(n, geo.attributes[n]); k.setIndex(keep); k.boundingSphere = geo.boundingSphere; return k; }
const bare = [new Map(), new Map()];
function cleared(g) { const P = g.userData, done = bare[+!!P.own]; g.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(); for (const o of solid(P.skin)) { if (o.material.name !== 'flat') continue; const was = o.geometry; o.geometry = done.get(was) || done.set(was, emptied(was, P.own, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))).get(was); const b = P.body?.find(b => b[0] === o); if (b) b[1] = o.geometry; } }
function furnished(g) { const P = g.userData; if (P.key === 'condor' && !P.back) { P.back = behind(); P.back.castShadow = true; g.add(P.back); cleared(g); }
  enter(g, !!P.inPit); }
/** Into the cockpit and out of it: the aircraft is drawn in a pass of its own from there (layer 1), without the pilot's head. A model's own nose and wings are what the pilot sees. Left out: its glass (he looks through it across the whole screen, which cost 3 ms at 3440 by 1440) and, in a propeller fighter, its own bare cockpit, which stands where ours does. */
export function enter(g, on) { const P = g.userData, real = !!(P.skin && P.kit); P.inPit = on; g.traverse(o => { if (!o.userData.late && !o.isLight) o.layers.set(on ? 1 : 0); }); if (P.pilot) P.pilot.visible = !on;
  if (P.skin) { P.skin.visible = !on || real; P.frame.visible = on && !real; for (const o of solid(P.skin)) { if (o.material === ghost || o.material.userData.pane || (P.hub && o.material.name === 'plain')) o.visible = !on; else if (P.hub && !o.userData.mark && !o.userData.turn) o.geometry = on ? o.userData.cut ||= opened(o.userData.whole ||= o.geometry, SKIN[P.key].hood, new THREE.Matrix4().copy(g.matrixWorld).invert().multiply(o.matrixWorld)) : o.userData.whole || o.geometry; } }
  if (P.kit) { P.cabin.visible = on; P.cabin.position.set(0, ...(on ? [P.eye.y, P.eye.z] : P.seat)); if (P.hub) for (const [n, o] of Object.entries(P.kit)) if (o?.isObject3D && !['rig', 'stick', 'lever'].includes(n)) o.visible = on; if (P.back) P.kit.bows.visible = P.kit.mirrors.visible = on; P.kit.helmet.visible = !on; IN.value = +on; } }
export const reskin = groups => groups.forEach(applySkin);
export const repaint = (g, scheme) => { const P = g.userData; if (P.skin) { clad(P, P.skin, scheme); hue(P, scheme); const was = P.scheme; P.scheme = scheme; letter(g); P.scheme = was; } };   // the hangar tries a scheme on before you buy it // for aircraft built before their model arrived

export function buildAircraft(key, team, scale = 1, scheme = 'standard', pit = false, tag = null) { // tag: { name } lettered on the model // pit: build the cockpit too (the player's own aircraft)
  if (!discTex) gradients();
  const D = DESIGN[key], M = materials(key, team, scheme), g = new THREE.Group(), parts = { burners: [], glows: [], stores: { aam: [], bomb: [], rocket: [] }, tips: [new THREE.Vector3(-D.tips, 0, D.tipZ), new THREE.Vector3(D.tips, 0, D.tipZ)], nozzles: D.nozzles.map(n => new THREE.Vector3(n[0], n[1], n[2])), len: D.len, eye: new THREE.Vector3(0, D.canopy[2].y + 0.22, D.canopy[2].z) };
  const c2 = D.canopy[2], jet = !D.prop, hole = pit && [c2.z - (jet ? 0.75 : 0.6), c2.z + 0.5], body = D.body.map(s => ({ ...s }));
  if (hole) for (const z of hole) { const i = body.findIndex(s => s.z > z), a = body[i - 1], b = body[i], t = (z - a.z) / (b.z - a.z), mid = k => (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t; body.splice(i, 0, S(z, mid('w'), mid('h'), mid('y'), (a.e || 2) + ((b.e || 2) - (a.e || 2)) * t, mid('x'))); } // a station at each end of the opening
  g.add(mesh(loft(body, 24, hole), M.body), mesh(loft(D.canopy, 14), M.glass, false));
  for (const e of D.extra) g.add(mesh(loft(e, 16), M.body));
  if (pit) Object.assign(parts, cockpit(D, M, g)); else { const helmet = mesh(new THREE.SphereGeometry(0.15, 12, 10), M.white, false), torso = mesh(new THREE.BoxGeometry(0.42, 0.4, 0.3), M.olive, false); helmet.position.set(0, c2.y + 0.08, c2.z); torso.position.set(0, c2.y - 0.22, c2.z + 0.08); g.add(helmet, torso); }
  for (const k of D.prop ? [1.4, 2.5, 3.4] : [3.4]) { const i = Math.floor(k), t = k - i, A = D.canopy[i], B = D.canopy[i + 1], hoop = mesh(new THREE.TorusGeometry(1, 0.024, 5, 18, Math.PI), M.dark, false); // canopy frames
    hoop.scale.set((A.w + (B.w - A.w) * t) / 2 + 0.012, (A.h + (B.h - A.h) * t) / 2 + 0.012, 1); hoop.position.set(0, A.y + (B.y - A.y) * t, A.z + (B.z - A.z) * t); g.add(hoop); }
  parts.lights = [[-D.tips, 0, D.tipZ, [8, 0.3, 0.2]], [D.tips, 0, D.tipZ, [0.2, 8, 0.6]], [0, D.fins[0].at[1] + D.fins[0].span * 0.9, D.fins[0].at[2] + D.fins[0].sections.at(-1).le + 0.5, [9, 9, 9]]].map(([x, y, z, c]) => { const l = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), fog: false })); l.position.set(x, y, z); g.add(l); return l; });
  for (const w of D.wings) for (const side of [1, -1]) g.add(mesh(wing({ ...w, at: [w.at[0] * side, w.at[1], w.at[2]], side }), M.wing));
  parts.tails = []; for (const w of D.tails) for (const side of [1, -1]) { const hinge = w.sections[0].chord * 0.45, piv = new THREE.Group(); piv.position.set(0, w.at[1], w.at[2] + hinge); piv.userData.side = side; // tailplanes turn on a pivot, as the real ones do
    piv.add(mesh(wing({ ...w, at: [w.at[0] * side, 0, -hinge], side }), M.wing)); g.add(piv); parts.tails.push(piv); }
  parts.pipes = [];
  for (const f of D.fins) { const fin = mesh(wing({ ...f, at: [0, 0, 0], side: 1 }), M.fin); fin.rotation.z = Math.PI / 2 - f.cant; fin.position.set(f.at[0], f.at[1], f.at[2]); g.add(fin); }
  for (const [x, y, z, r] of D.nozzles) { // jet pipes: dark petals, a hot core, and an afterburner plume
    for (const [a, b2, len, m, dz] of [[0.8, 1.02, 1.1, M.hot, 0.45], [0.76, 0.9, 1.0, M.dark, 0.42]]) { const pipe = mesh(new THREE.CylinderGeometry(r * a, r * b2, len, 24, 1, true), m, m === M.hot); pipe.rotation.x = Math.PI / 2; pipe.position.set(x, y, z + dz); g.add(pipe); parts.pipes.push(pipe); }
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1, 28), bore()); glow.scale.setScalar(r * 0.74); glow.position.set(x, y, z + 0.05); g.add(glow); parts.glows.push(glow);
    const f = late(new THREE.Mesh(BOX, plume(pit ? 18 : 9)), 0.05, 1e4); f.position.set(x, y, z); Object.assign(f.userData, { z: z + 0.75, len: r * 13, wide: r * 3.6 }); f.frustumCulled = false; g.add(f); parts.burners.push(f);   // the player's own flame is walked in finer steps than anyone else's
  }
  if (D.prop) { // propeller: blades that blur into a disc at speed
    const hub = new THREE.Group(); hub.position.z = D.prop.z;
    const sp = mesh(new THREE.ConeGeometry(D.prop.spinner, D.prop.spinner * 2.2, 16), M.accent); sp.rotation.x = -Math.PI / 2; sp.position.z = -D.prop.spinner * 0.6; hub.add(sp);
    const blades = new THREE.Group(); for (let i = 0; i < D.prop.blades; i++) { const b = mesh(new THREE.BoxGeometry(0.17, D.prop.r, 0.03), M.dark); b.position.y = D.prop.r / 2; b.rotation.y = 0.5; const arm = new THREE.Group(); arm.rotation.z = i / D.prop.blades * Math.PI * 2; arm.add(b); blades.add(arm); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(D.prop.r, 32), new THREE.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    hub.add(blades, disc); g.add(hub); Object.assign(parts, { hub, blades, disc, spinner: sp });
    if (key === 'marlin') { const face = mesh(new THREE.CircleGeometry(0.56, 20), M.dark, false); face.position.z = -4.36; face.rotation.y = Math.PI; g.add(face); }
  }
  const gear = new THREE.Group(); // wheels stand exactly where the flight model's wheels are
  for (const w of SPECS[key].wheels) { const main = w.x !== 0, r = main ? (D.prop ? 0.4 : 0.37) : w.z > 0 ? 0.15 : 0.26, wide = main ? 0.26 : 0.14, top = main || w.z < 0 ? -0.3 : 0.05, len = top - (w.y + r);
    const strut = mesh(new THREE.CylinderGeometry(0.075, 0.055, len, 8), M.metal); strut.position.set(w.x, top - len / 2, w.z);
    const tyre = mesh(new THREE.CylinderGeometry(r, r, wide, 18), M.tyre); tyre.rotation.z = Math.PI / 2; tyre.position.set(w.x, w.y + r, w.z); const rim = mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, wide + 0.02, 12), M.metal, false); rim.rotation.z = Math.PI / 2; rim.position.copy(tyre.position); gear.add(strut, tyre, rim); }
  if (!D.prop) { // what makes a jet read as a warplane up close: intake mouths, probe, hook, formation lights
    for (const [x, y, z, w, h] of D.intakes) for (const side of [1, -1]) { const mouth = mesh(new THREE.BoxGeometry(w, h, 0.06), M.dark, false); mouth.position.set(x * side, y, z); const plate = mesh(new THREE.BoxGeometry(0.03, h * 1.05, 0.9), M.body); plate.position.set((x - w / 2 - 0.05) * side, y, z + 0.1); g.add(mouth, plate); }
    const probe = mesh(new THREE.CylinderGeometry(0.012, 0.03, 1.1, 6), M.metal, false); probe.rotation.x = -Math.PI / 2; probe.position.set(0, D.body[0].y, D.body[0].z - 0.5); g.add(probe);
    const hook = mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), M.dark, false); hook.rotation.x = Math.PI / 2 - 0.06; hook.position.set(0, -0.72, D.hook); g.add(hook);
    for (const [x, y, z] of D.strips) for (const side of [1, -1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.7), M.strip); st.position.set(x * side, y, z); g.add(st); }
  }
  parts.vapor = [1, -1].map(side => { const w = D.wings[0], v = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: puffTex, transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide })); // cloud that forms over the wings in a hard pull
    v.rotation.x = -Math.PI / 2; v.position.set(side * (w.at[0] + w.span * 0.42), w.at[1] + 0.3, w.at[2] + w.sections[0].chord * 0.55); v.scale.set(w.span * 0.95, w.sections[0].chord * 0.85, 1); g.add(v); return v; });
  parts.gear = weld(gear); g.add(parts.gear);
  if (pit && D.nozzles.length) { const n = D.nozzles[0], lamp = new THREE.Object3D(); lamp.power = 0; lamp.position.set(0, n[1], n[2] + 3); g.add(lamp); parts.lamp = lamp; }   // the flame lights the tail of your own aircraft: where the light in fx.js goes
  const frame = new THREE.Group(), stay = new Set([parts.gear, parts.hub, parts.lamp, ...parts.burners, ...parts.vapor]); for (const c of [...g.children]) if (!stay.has(c)) frame.add(c); g.add(frame); // everything a modelled airframe replaces
  Object.assign(parts, { frame, key, team, scheme, own: pit, tag });
  g.scale.setScalar(scale); g.userData = parts; applySkin(g);
  return g;
}
// A parked aircraft: the same aircraft with nothing on it moving, welded into one mesh per material (some 100 draws become about 10). Welded once per type; the rest are copies.
const still = new Map(), place = new THREE.Matrix4();
function weld(g) { // everything solid and visible in g as one mesh per material
  g.updateMatrixWorld(true); const by = new Map(), out = new THREE.Group();
  g.traverseVisible(o => { if (!o.isMesh) return; const mats = [].concat(o.material), whole = !(o.geometry.groups.length && mats.length > 1), src = o.geometry.index && !whole ? o.geometry.toNonIndexed() : o.geometry;
    for (const part of !whole ? src.groups : [{ start: 0, count: src.attributes.position.count, materialIndex: 0 }]) { const mat = mats[part.materialIndex]; if ((mat.transparent && !mat.userData.pane) || mat.isMeshBasicMaterial) continue;
      const k = new THREE.BufferGeometry(), n = Math.min(part.count, src.attributes.position.count - part.start);
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['_shade', 1]]) { const a = src.attributes[name], f = new Float32Array(n * size); if (!a) { if (name === 'color' ? mat.vertexColors : name === '_shade' && mat.userData.shade) f.fill(1); else if (name === 'color' || name === '_shade' || (name === 'uv' && !mat.map && !mat.userData.plan)) continue; } else for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) f[i * size + c] = a.getComponent(part.start + i, c); k.setAttribute(name, new THREE.BufferAttribute(f, size)); }
      k.setIndex(new THREE.BufferAttribute(src.index ? new Uint32Array(src.index.array) : Uint32Array.from({ length: n }, (_, i) => i), 1));
      const list = by.get(mat) || by.set(mat, []).get(mat); for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) { place.identity(); if (o.isInstancedMesh) o.getMatrixAt(i, place); list.push((o.isInstancedMesh ? k.clone() : k).applyMatrix4(place.premultiply(o.matrixWorld))); } } });
  for (const [mat, list] of by) { const shared = ['uv', 'color', '_shade'].filter(n => list.every(k => k.attributes[n])); for (const k of list) for (const n of ['uv', 'color', '_shade']) if (!shared.includes(n)) k.deleteAttribute(n); out.add(mesh(mergeGeometries(list), mat)); }
  return out;
}
export function buildParked(key, ac, far = false) {   // far: the weight for a flight line seen from the air
  const id = key + far; if (still.has(id)) return still.get(id).clone();
  detail.far = far; detail.parked = true; const g = buildAircraft(key, 0); detail.far = detail.parked = false; animateAircraft(g, ac, 0, far); if (!g.userData.skin) return g;                            // the model has not arrived yet: the code-built one stands in, whole
  const out = weld(g); still.set(id, out); return out.clone();
}
/** What holds a parked aircraft: chocks at the main wheels and, aboard ship, chains from each leg to the deck. In the aircraft's own frame, one piece. */
const holds = new Map(), holdMat = air(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.2 }));
export function holdfast(key, chains, sink = 0) { const id = key + chains; if (holds.has(id)) return holds.get(id); const list = [], tint = (g, r, gr, b) => { const k = g.toNonIndexed(), n = k.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([r, gr, b], i * 3); k.deleteAttribute('uv'); k.setAttribute('color', new THREE.BufferAttribute(c, 3)); list.push(k); };
  const lie = SPECS[key].groundPitch;   // tail-draggers stand nose-high: the ground slopes in their own frame
  for (const w of SPECS[key].wheels) { const foot = w.y + sink, r = 0.38; if (w.x) for (const s of [-1, 1]) tint(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 3).rotateZ(Math.PI / 2).translate(w.x, foot + 0.06 + s * (r - 0.06) * lie, w.z + s * (r - 0.06)), 0.62, 0.4, 0.04);
    if (chains) for (const [x, z] of w.x ? [[1.5, -1.5], [1.5, 1.7], [0.15, 1.9]] : [[1.2, -1.1], [-1.2, -1.1]]) { const a = new THREE.Vector3(w.x + Math.sign(w.x) * 0.1, w.y + 0.62, w.z), b = new THREE.Vector3(w.x + (Math.sign(w.x) || 1) * x, foot + 0.02 + z * lie, w.z + z), l = a.distanceTo(b); tint(new THREE.CylinderGeometry(0.016, 0.016, l, 4, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), 0.13, 0.12, 0.11); tint(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate(b.x + (a.x - b.x) * 0.2, b.y + (a.y - b.y) * 0.2, b.z + (a.z - b.z) * 0.2), 0.45, 0.36, 0.06); } }
  const m = mesh(mergeGeometries(list), holdMat); holds.set(id, m); return m; }
/** The outline of an aircraft type as bare triangles, for collisions; null until its model has loaded. */
export const hulls = new Map();
export function hull(key) { const K = skins[key], S = SKIN[key]; if (hulls.has(key)) return hulls.get(key); if (!K) return null; { const out = [], v = new THREE.Vector3(), m = whole(K); m.position.set(0, S.y, S.z || 0); m.updateMatrixWorld(true); for (const o of solid(m)) { const A = o.geometry.attributes.position, I = o.geometry.index?.array, n = I ? I.length : A.count; for (let i = 0; i < n; i++) { v.fromBufferAttribute(A, I ? I[i] : i); v.applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } } hulls.set(key, new Float32Array(out)); } return hulls.get(key); }
/** What is left of an aircraft: nose, middle, tail and the two wings, torn apart along the edges of its own triangles. Each: { geo about its own middle, at: where that middle was, half: half its size }. */
const torn = new Map(), WRECK = air(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.35, side: THREE.DoubleSide }), sh => { sh.vertexShader = 'varying vec3 vOwn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOwn = position;'); sh.fragmentShader = 'varying vec3 vOwn;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float n_ = noise3(vOwn * 1.1), m_ = noise3(vOwn * 4.7); diffuseColor.rgb = mix(vec3(0.018, 0.016, 0.015), mix(vec3(0.21, 0.22, 0.235), vec3(0.1, 0.075, 0.055), m_), smoothstep(0.5, 0.78, n_ * 0.7 + m_ * 0.3)); if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.02 + 0.05 * m_); }`); }, 'wreck');
export function pieces(key) { const T = hull(key); if (!T) return null; if (torn.has(key)) return torn.get(key); let x1 = 0, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.length; i += 3) { x1 = Math.max(x1, Math.abs(T[i])); z0 = Math.min(z0, T[i + 2]); z1 = Math.max(z1, T[i + 2]); }
  const L = z1 - z0, parts = [[], [], [], [], []]; for (let i = 0; i < T.length; i += 9) { const x = (T[i] + T[i + 3] + T[i + 6]) / 3, z = (T[i + 2] + T[i + 5] + T[i + 8]) / 3, k = z < z0 + L * 0.3 ? 0 : z > z0 + L * 0.74 ? 2 : Math.abs(x) > x1 * 0.26 ? (x > 0 ? 3 : 4) : 1; for (let j = 0; j < 9; j++) parts[k].push(T[i + j]); }
  const out = parts.map(p => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.computeVertexNormals(); geo.computeBoundingBox(); const at = geo.boundingBox.getCenter(new THREE.Vector3()), half = geo.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5); geo.translate(-at.x, -at.y, -at.z); return { geo, at, half, mat: WRECK }; }); torn.set(key, out); return out; }
// Called every frame: moving parts follow the aircraft's state.
export function animateAircraft(g, ac, dt, far = false, near = false) { // far: too distant for nozzle petals and racks to show. near: close enough to look into the cockpit
  const p = g.userData; if (p.fine && p.far !== far) { p.far = far; for (const f of p.fine) f.visible = !far; for (const [o, near, light] of p.body || []) o.geometry = far ? light : near; }
  p.gear.visible = ac.gear > 0.02; p.gear.position.y = ac.spec.stop / 2.1 * (ac.wow || 0);   // the struts give under the weight, so that the tyres stand on the ground and not in it
  if (p.well) p.well.visible = p.gear.visible;
  if (p.legs) for (const l of p.legs) { const up = 1 - ac.gear, u = l.userData; if (u.fold) { u.fold(up); continue; } l.rotation.x = u.way * up * 1.65; l.position.y = u.y + up * 0.35; } else p.gear.scale.y = Math.max(0.05, ac.gear);
  const vap = ac.alive ? Math.min(0.55, Math.max(0, (ac.g - 4.5) / 4) * Math.min(1, Math.max(0, 1.7 - ac.pos.y / 2500)) + (Math.abs(ac.mach - 0.97) < 0.035 && ac.pos.y < 3000 ? 0.4 : 0)) : 0; for (const v of p.vapor) { v.material.opacity += (vap - v.material.opacity) * Math.min(1, dt * 6); v.material.color.setScalar(1 - 0.94 * AIR.uNight.value); }   // nothing lights it but the sky: by night it glowed like two lamps
  const ab = ac.alive ? ac.ab : 0, thr = ac.alive ? ac.thr : 0, open = 0.88 - 0.12 * thr + 0.2 * ab;
  p.kick = Math.max(0, (p.kick || 0) - dt * 3.5); if (ab > 0.04 && !(p.abWas > 0.04)) p.kick = 1; p.abWas = ab;                 // the reheat lights with a thump: a flash that dies away in a third of a second
  for (const b of p.burners) { const u = b.userData, U = b.material.uniforms, L = u.len * (0.45 + 0.55 * ab); b.visible = ab > 0.02; U.uPow.value = ab; U.uKick.value = p.kick; b.scale.set(u.wide, u.wide, L); U.uSize.value.copy(b.scale); b.position.z = u.z + L / 2; }
  if (p.petals) for (const ring of p.petals) lay(ring, 0.08 * Math.max(0, 1 - thr / 0.75) + 0.15 * ab);   // as modelled at full dry thrust; a little open at idle, wide in reheat
  for (const gl of p.glows) { gl.material.uniforms.uThr.value = thr; gl.material.uniforms.uAb.value = ab; }
  if (p.lamp) p.lamp.power = ab * (260 + 500 * p.kick);
  for (const n of p.pipes) n.scale.set(open, 1, open);                                                                       // the nozzle closes down as power comes up and opens wide in afterburner
  for (const t of p.tails) t.rotation.x = -(ac.de || 0) * (p.hub ? 0.4 : 1) - t.userData.side * (ac.da || 0) * (p.hub ? 0 : 0.5);
  if (p.vanes) for (const o of p.vanes) { const u = o.userData; let a = 0; for (const [k, by] of u.turn) a += by * (ac[k] || 0); o.quaternion.setFromAxisAngle(u.axis, a); o.position.copy(u.home).applyQuaternion(o.quaternion).add(u.at); }   // ailerons, flaps, tailplanes and rudders about their hinges
  if (p.stick) { p.stick.rotation.set(ac.stick.pitch * 0.2, 0, -ac.stick.roll * 0.2); p.lever.position.z = p.lever.userData.z - 0.1 * ac.thr;
    vA.set(1, 0, 0).applyQuaternion(ac.quat); vB.set(0, 1, 0).applyQuaternion(ac.quat); p.adi.rotation = Math.atan2(-vA.y, vB.y); p.adi.offset.y = Math.asin(Math.max(-1, Math.min(1, vA.set(0, 0, -1).applyQuaternion(ac.quat).y))) * 0.57; } // the attitude display follows the real horizon
  if (p.crew) { const whole = !!p.kit && (p.inPit || near); if (p.kit) p.cabin.visible = whole; if (p.back) p.back.visible = whole; p.crew.visible = !whole && !far; }
  if (p.kit && p.cabin.visible) fly(p.kit, ac);
  if (p.hub) { const rpm = ac.alive ? 6 + ac.thr * 34 : 0; p.blades.rotation.z -= rpm * dt * 6.28; if (p.boss) p.boss.rotation.z = p.blades.rotation.z; p.blades.visible = !ac.alive; p.disc.visible = ac.alive; p.disc.material.opacity = 1 + Math.max(0, 14 - rpm) * 0.15; p.disc.rotation.z += dt * 2.3; p.disc.material.color.copy(AIR.uHaze.value).multiplyScalar(0.6); }
  const blink = performance.now() % 1300; p.lights[0].visible = p.lights[1].visible = ac.alive; p.lights[2].visible = ac.alive && blink < 90;
  for (const k in p.stores) { const list = p.stores[k], n = list.length, left = ac.stores[k], pods = k === 'rocket' && ac.spec.jet; if (pods) p.pods = Math.max(p.pods || 0, left);                     // an empty pod stays on the wing
    for (let i = 0; i < n; i++) { list[i].visible = i < (pods ? p.pods : left); if (list[i].userData.tips) list[i].userData.tips.setDrawRange(0, PER_TUBE * Math.max(0, Math.ceil((left - i) / n))); } }
}

