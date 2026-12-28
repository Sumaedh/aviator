// Aircraft built from measurements: lofted fuselages, airfoil-section wings, painted and weathered skins.
// Body axes: nose toward -z, up +y, right wing +x. Metres.
import * as THREE from 'three';
import { air } from './gfx.js';
import { SPECS } from './sim.js';

// A skin stretched over cross-sections. Each station: z, width, height, y offset, e (2 = ellipse, higher = boxier).
export function loft(stations, seg = 24) {
  const pos = [], uv = [], idx = [], z0 = stations[0].z, z1 = stations[stations.length - 1].z, n = seg + 1;
  stations.forEach((s, i) => { for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), p = 2 / (s.e || 2);
    pos.push(s.w / 2 * Math.sign(c) * Math.abs(c) ** p + (s.x || 0), (s.y || 0) + s.h / 2 * Math.sign(sn) * Math.abs(sn) ** p, s.z); uv.push((s.z - z0) / (z1 - z0), k / seg); } });
  for (let i = 0; i < stations.length - 1; i++) for (let k = 0; k < seg; k++) { const a = i * n + k, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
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
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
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
  x.fillStyle = 'rgba(20,20,22,0.85)'; x.font = `bold ${h * 0.085}px Arial`; x.fillText(id, w * 0.72, h * 0.04 + h * 0.03); x.fillText(id, w * 0.72, h * 0.5 + h * 0.03);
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
function roughness() { // blotchy gloss: the difference between new plastic and a used machine
  if (roughTex) return roughTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = 'rgb(0,120,0)'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(0,${Math.random() < 0.5 ? 60 : 200},0,${Math.random() * 0.25})`; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 40, 2 + Math.random() * 9, 0, 0, 7); x.fill(); }
  roughTex = new THREE.CanvasTexture(c); roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping; return roughTex;
}
export const SCHEMES = { // paint schemes for the player's aircraft, bought in the hangar
  standard: { name: 'Squadron', price: 0 },
  arctic: { name: 'Arctic', price: 300, top: '#c9d2d8', camo: '#9aa6b0', belly: '#e4e8ea', accent: '#2a6fb8', mark: ['#1b3f8a', '#e8e8e2'] },
  desert: { name: 'Desert', price: 300, top: '#b89a6a', camo: '#8a6e48', belly: '#d8c8a8', accent: '#5a3a22', mark: ['#5a3a22', '#e8dcc0'] },
  night: { name: 'Night', price: 500, top: '#23272c', camo: '#15181c', belly: '#2e3338', accent: '#7a1410', mark: ['#7a1410', '#3a3f45'] },
  tiger: { name: 'Tiger', price: 800, top: '#d8891e', camo: '#141210', belly: '#e8d7b0', accent: '#141210', mark: ['#141210', '#d8891e'] },
  racer: { name: 'Air Racer', price: 1200, top: '#b3201c', camo: '#e9e6dc', belly: '#e9e6dc', accent: '#f2c230', mark: ['#f2c230', '#141210'] }
};
const cache = new Map();
function materials(key, team, scheme = 'standard') {
  const id = key + team + scheme; if (cache.has(id)) return cache.get(id);
  const jet = key === 'peregrine' || key === 'condor', p = scheme !== 'standard' && SCHEMES[scheme] ? SCHEMES[scheme] : PAINT[(jet ? 'jet' : 'prop') + team], std = o => air(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }));
  const base = { roughness: 1, roughnessMap: roughness(), metalness: jet ? 0.55 : 0.25, bumpScale: 0.9 }, bodyMap = fuselageSkin(p, jet, String(100 + Math.floor(Math.random() * 899))), wingMap = wingSkin(p, jet, !jet && team === 0 && scheme === 'standard');
  const m = { body: std({ map: bodyMap, bumpMap: bodyMap, ...base }), wing: std({ map: wingMap, bumpMap: wingMap, ...base }), // the paint doubles as relief: panel lines become grooves
    glass: std({ color: 0x0e2026, metalness: 1, roughness: 0.06, transparent: true, opacity: 0.72, envMapIntensity: 1.6 }), dark: std({ color: 0x111214, metalness: 0.7, roughness: 0.45 }), metal: std({ color: 0x8a8f96, metalness: 0.9, roughness: 0.35 }),
    tyre: std({ color: 0x0c0c0d, roughness: 0.9 }), white: std({ color: 0xd9d9d4, roughness: 0.5, metalness: 0.2 }), olive: std({ color: 0x35402a, roughness: 0.6 }), accent: std({ color: p.accent, roughness: 0.5, metalness: 0.3 }),
    fin: std({ map: finSkin(p), ...base }), hot: std({ color: 0x4a423a, metalness: 0.9, roughness: 0.5 }), strip: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.6, 0.7), fog: false }) };
  cache.set(id, m); return m;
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
    nozzles: [[0, 0.06, 7.0, 0.55]], tips: 4.9, tipZ: 1.9, rails: [[4.9, 0, 1.7], [2.9, -0.5, 0.2]], bombs: [[1.9, -0.72, 0.2]], pods: [[2.3, -0.6, 0]], hook: 5.6, strips: [[0.47, 0.25, -6.0], [0.86, 0.3, 2.6]] },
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
    nozzles: [[1.17, -0.32, 8.5, 0.6], [-1.17, -0.32, 8.5, 0.6]], tips: 6.6, tipZ: 2.4, rails: [[6.6, 0.02, 2.2], [4.4, -0.5, 0.9], [3.0, -0.6, 0.3]], bombs: [[0, -1.2, 0.8], [2.4, -0.75, 0.3]], pods: [[3.7, -0.65, 0.6]], hook: 7.6, strips: [[0.56, 0.4, -7.6], [1.75, 0.3, 4.4]] },
  swift: { len: 9.4, prop: { z: -4.05, r: 1.62, blades: 4, spinner: 0.36 },
    body: [S(-3.95, 0.66, 0.74, 0), S(-3.2, 0.88, 1.05, 0), S(-1.6, 0.96, 1.3, 0, 2.3), S(0, 0.9, 1.36, 0.02, 2.3), S(1.8, 0.7, 1.1, 0.06), S(3.6, 0.38, 0.75, 0.14), S(5.0, 0.07, 0.34, 0.26), S(5.25, 0.02, 0.1, 0.3)],
    canopy: [S(-1.25, 0.08, 0.08, 0.6), S(-0.8, 0.55, 0.5, 0.72), S(-0.1, 0.66, 0.68, 0.8), S(0.7, 0.55, 0.5, 0.76), S(1.3, 0.08, 0.08, 0.62)], extra: [],
    wings: [{ at: [0.35, -0.42, -1.9], span: 5.3, sections: [{ f: 0, chord: 2.55, le: 0 }, { f: 0.45, chord: 2.25, le: 0.1 }, { f: 0.78, chord: 1.6, le: 0.32 }, { f: 0.94, chord: 0.95, le: 0.62 }, { f: 1, chord: 0.4, le: 0.95 }], thick: 0.13, dihedral: 0.1 }],
    tails: [{ at: [0.12, 0.28, 3.75], span: 1.75, sections: [{ f: 0, chord: 1.3, le: 0 }, { f: 0.7, chord: 1.0, le: 0.16 }, { f: 1, chord: 0.4, le: 0.5 }], thick: 0.09 }],
    fins: [{ at: [0, 0.3, 3.55], span: 1.55, sections: [{ f: 0, chord: 1.6, le: 0 }, { f: 0.7, chord: 1.15, le: 0.42 }, { f: 1, chord: 0.5, le: 0.9 }], thick: 0.09, cant: 0 }], nozzles: [], tips: 5.6, tipZ: -0.9,
    rails: [], bombs: [[0, -0.9, -0.5]], pods: [[2.6, -0.45, -0.9], [3.3, -0.4, -0.85], [4.0, -0.35, -0.8]], gear: [[0, 4.6], [1.45, -1.5]], gearH: 1.55, tailwheel: true },
  marlin: { len: 10.4, prop: { z: -4.45, r: 1.9, blades: 4, spinner: 0.3 },
    body: [S(-4.35, 1.2, 1.2, 0), S(-4.1, 1.36, 1.36, 0), S(-3, 1.42, 1.48, 0), S(-1.4, 1.26, 1.6, 0.04, 2.3), S(0.4, 1.05, 1.62, 0.08, 2.3), S(2.5, 0.8, 1.25, 0.12), S(4.6, 0.42, 0.8, 0.2), S(5.9, 0.07, 0.36, 0.3), S(6.1, 0.02, 0.1, 0.34)],
    canopy: [S(-1.1, 0.08, 0.08, 0.76), S(-0.6, 0.6, 0.5, 0.86), S(0.2, 0.7, 0.66, 0.92), S(1.1, 0.56, 0.44, 0.86), S(1.8, 0.08, 0.08, 0.7)], extra: [],
    wings: [{ at: [0.5, -0.5, -2.1], span: 5.7, sections: [{ f: 0, chord: 2.85, le: 0 }, { f: 0.9, chord: 1.6, le: 0.45 }, { f: 1, chord: 0.9, le: 0.75 }], thick: 0.14, dihedral: 0.09 }],
    tails: [{ at: [0.15, 0.3, 4.4], span: 2.0, sections: [{ f: 0, chord: 1.5, le: 0 }, { f: 0.8, chord: 1.0, le: 0.3 }, { f: 1, chord: 0.5, le: 0.55 }], thick: 0.09 }],
    fins: [{ at: [0, 0.35, 4.1], span: 1.8, sections: [{ f: 0, chord: 1.9, le: 0 }, { f: 0.75, chord: 1.2, le: 0.55 }, { f: 1, chord: 0.6, le: 0.95 }], thick: 0.09, cant: 0 }], nozzles: [], tips: 6.2, tipZ: -1.0,
    rails: [], bombs: [[1.9, -0.85, -0.8]], pods: [[2.9, -0.5, -1], [3.5, -0.46, -0.98], [4.1, -0.42, -0.95], [4.7, -0.38, -0.92], [5.2, -0.34, -0.9]], gear: [[0, 5.4], [1.9, -1.6]], gearH: 1.7, tailwheel: true }
};
let burnerTex, discTex, puffTex;
function gradients() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 128; let x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,200,120,0.9)'); g.addColorStop(0.45, 'rgba(255,110,40,0.45)'); g.addColorStop(1, 'rgba(120,60,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 8, 128);
  for (let i = 0; i < 5; i++) { const y = 12 + i * 21, d = x.createLinearGradient(0, y - 6, 0, y + 6); d.addColorStop(0, 'rgba(255,235,190,0)'); d.addColorStop(0.5, `rgba(255,240,205,${0.7 - i * 0.12})`); d.addColorStop(1, 'rgba(255,235,190,0)'); x.fillStyle = d; x.fillRect(0, y - 6, 8, 12); } // shock diamonds
  burnerTex = new THREE.CanvasTexture(c); burnerTex.flipY = false; // hot end at the pipe
  const d = document.createElement('canvas'); d.width = d.height = 128; x = d.getContext('2d'); g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(30,30,30,0)'); g.addColorStop(0.25, 'rgba(40,40,40,0.12)'); g.addColorStop(0.9, 'rgba(60,60,55,0.2)'); g.addColorStop(0.96, 'rgba(220,190,60,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  discTex = new THREE.CanvasTexture(d);
  const e = document.createElement('canvas'); e.width = e.height = 64; x = e.getContext('2d'); g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  puffTex = new THREE.CanvasTexture(e);
}
const mesh = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = shadow; return o; };
function store(kind, M) { // what hangs under the wings
  const g = new THREE.Group();
  if (kind === 'aam') { const b = mesh(new THREE.CylinderGeometry(0.075, 0.075, 2.7, 8), M.white); b.rotation.x = Math.PI / 2; const n = mesh(new THREE.ConeGeometry(0.075, 0.3, 8), M.dark); n.rotation.x = -Math.PI / 2; n.position.z = -1.5; g.add(b, n); for (const r of [0, Math.PI / 2]) { const f = mesh(new THREE.BoxGeometry(0.5, 0.012, 0.32), M.metal); f.rotation.z = r + Math.PI / 4; f.position.z = 1.15; const f2 = f.clone(); f2.position.z = -0.9; f2.scale.setScalar(0.7); g.add(f, f2); } }
  else if (kind === 'bomb') { const b = mesh(loft([S(-1.1, 0.03, 0.03), S(-0.7, 0.34, 0.34), S(0, 0.42, 0.42), S(0.7, 0.3, 0.3), S(1.15, 0.1, 0.1)], 10), M.olive); g.add(b); for (const r of [0, Math.PI / 2]) { const f = mesh(new THREE.BoxGeometry(0.5, 0.012, 0.35), M.olive); f.rotation.z = r; f.position.z = 1; g.add(f); } }
  else { const b = mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), M.olive); b.rotation.x = Math.PI / 2; const n = mesh(new THREE.ConeGeometry(0.06, 0.25, 6), M.dark); n.rotation.x = -Math.PI / 2; n.position.z = -0.87; g.add(b, n); }
  return g;
}
export function buildAircraft(key, team, scale = 1, scheme = 'standard') {
  if (!burnerTex) gradients();
  const D = DESIGN[key], M = materials(key, team, scheme), g = new THREE.Group(), parts = { burners: [], glows: [], stores: { aam: [], bomb: [], rocket: [] }, tips: [new THREE.Vector3(-D.tips, 0, D.tipZ), new THREE.Vector3(D.tips, 0, D.tipZ)], nozzles: D.nozzles.map(n => new THREE.Vector3(n[0], n[1], n[2])), len: D.len, eye: new THREE.Vector3(0, D.canopy[2].y + 0.22, D.canopy[2].z) };
  g.add(mesh(loft(D.body), M.body), mesh(loft(D.canopy, 14), M.glass, false));
  for (const e of D.extra) g.add(mesh(loft(e, 16), M.body));
  const eye = D.canopy[2], helmet = mesh(new THREE.SphereGeometry(0.15, 12, 10), M.white, false), torso = mesh(new THREE.BoxGeometry(0.42, 0.4, 0.3), M.olive, false); // the pilot
  helmet.position.set(0, eye.y + 0.08, eye.z); torso.position.set(0, eye.y - 0.22, eye.z + 0.08); g.add(helmet, torso);
  parts.lights = [[-D.tips, 0, D.tipZ, [8, 0.3, 0.2]], [D.tips, 0, D.tipZ, [0.2, 8, 0.6]], [0, D.fins[0].at[1] + D.fins[0].span * 0.9, D.fins[0].at[2] + D.fins[0].sections.at(-1).le + 0.5, [9, 9, 9]]].map(([x, y, z, c]) => { const l = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), fog: false })); l.position.set(x, y, z); g.add(l); return l; });
  for (const w of [...D.wings, ...D.tails]) for (const side of [1, -1]) g.add(mesh(wing({ ...w, at: [w.at[0] * side, w.at[1], w.at[2]], side }), M.wing));
  for (const f of D.fins) { const fin = mesh(wing({ ...f, at: [0, 0, 0], side: 1 }), M.fin); fin.rotation.z = Math.PI / 2 - f.cant; fin.position.set(f.at[0], f.at[1], f.at[2]); g.add(fin); }
  for (const [x, y, z, r] of D.nozzles) { // jet pipes: dark petals, a hot core, and an afterburner plume
    const pipe = mesh(new THREE.CylinderGeometry(r * 0.8, r * 1.02, 1.1, 24, 1, true), M.hot); pipe.rotation.x = Math.PI / 2; pipe.position.set(x, y, z + 0.45); const inner = mesh(new THREE.CylinderGeometry(r * 0.76, r * 0.9, 1.0, 24, 1, true), M.dark, false); inner.rotation.x = Math.PI / 2; inner.position.set(x, y, z + 0.42); g.add(inner);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(r * 0.8, 16), new THREE.MeshBasicMaterial({ color: 0xff7a30, fog: false })); glow.position.set(x, y, z + 0.1);
    const plume = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.25, r * 0.8, 1, 14, 1, true), new THREE.MeshBasicMaterial({ map: burnerTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); plume.rotation.x = Math.PI / 2; plume.position.set(x, y, z + 0.9);
    g.add(pipe, glow, plume); parts.burners.push(plume); parts.glows.push(glow);
  }
  if (D.prop) { // propeller: blades that blur into a disc at speed
    const hub = new THREE.Group(); hub.position.z = D.prop.z;
    const sp = mesh(new THREE.ConeGeometry(D.prop.spinner, D.prop.spinner * 2.2, 16), M.accent); sp.rotation.x = -Math.PI / 2; sp.position.z = -D.prop.spinner * 0.6; hub.add(sp);
    const blades = new THREE.Group(); for (let i = 0; i < D.prop.blades; i++) { const b = mesh(new THREE.BoxGeometry(0.17, D.prop.r, 0.03), M.dark); b.position.y = D.prop.r / 2; b.rotation.y = 0.5; const arm = new THREE.Group(); arm.rotation.z = i / D.prop.blades * Math.PI * 2; arm.add(b); blades.add(arm); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(D.prop.r, 32), new THREE.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    hub.add(blades, disc); g.add(hub); Object.assign(parts, { hub, blades, disc });
    if (key === 'marlin') { const face = mesh(new THREE.CircleGeometry(0.56, 20), M.dark, false); face.position.z = -4.36; face.rotation.y = Math.PI; g.add(face); }
  }
  const hang = (kind, list, n) => { let k = 0; outer: for (const [x, y, z] of list) for (const side of x === 0 ? [1] : [1, -1]) { if (k >= n) break outer; const s = store(kind, M); s.position.set(x * side, y, z); g.add(s); parts.stores[kind].push(s); k++; } };
  hang('aam', D.rails, 99); hang('bomb', D.bombs, 99); hang('rocket', D.pods, 99);
  const gear = new THREE.Group(); // wheels stand exactly where the flight model's wheels are
  for (const w of SPECS[key].wheels) { const main = w.x !== 0, r = main ? (D.prop ? 0.4 : 0.37) : w.z > 0 ? 0.15 : 0.26, wide = main ? 0.26 : 0.14, top = main || w.z < 0 ? -0.3 : 0.05, len = top - (w.y + r);
    const strut = mesh(new THREE.CylinderGeometry(0.075, 0.055, len, 8), M.metal); strut.position.set(w.x, top - len / 2, w.z);
    const tyre = mesh(new THREE.CylinderGeometry(r, r, wide, 18), M.tyre); tyre.rotation.z = Math.PI / 2; tyre.position.set(w.x, w.y + r, w.z); const rim = mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, wide + 0.02, 12), M.metal, false); rim.rotation.z = Math.PI / 2; rim.position.copy(tyre.position); gear.add(strut, tyre, rim); }
  if (!D.prop) { // what makes a jet read as a warplane up close: intake mouths, probe, hook, pylons, formation lights
    for (const [x, y, z, w, h] of D.intakes) for (const side of [1, -1]) { const mouth = mesh(new THREE.BoxGeometry(w, h, 0.06), M.dark, false); mouth.position.set(x * side, y, z); const plate = mesh(new THREE.BoxGeometry(0.03, h * 1.05, 0.9), M.body); plate.position.set((x - w / 2 - 0.05) * side, y, z + 0.1); g.add(mouth, plate); }
    const probe = mesh(new THREE.CylinderGeometry(0.012, 0.03, 1.1, 6), M.metal, false); probe.rotation.x = -Math.PI / 2; probe.position.set(0, D.body[0].y, D.body[0].z - 0.5); g.add(probe);
    const hook = mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), M.dark, false); hook.rotation.x = Math.PI / 2 - 0.06; hook.position.set(0, -0.72, D.hook); g.add(hook);
    for (const [x, y, z] of [...D.rails.slice(1), ...D.bombs, ...D.pods]) for (const side of x === 0 ? [1] : [1, -1]) { const py = mesh(new THREE.BoxGeometry(0.07, Math.max(0.1, -y - 0.2), 1.5), M.body); py.position.set(x * side, y / 2 + 0.05, z); g.add(py); }
    for (const [x, y, z] of D.strips) for (const side of [1, -1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.7), M.strip); st.position.set(x * side, y, z); g.add(st); }
  }
  parts.vapor = [1, -1].map(side => { const w = D.wings[0], v = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: puffTex, transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide })); // cloud that forms over the wings in a hard pull
    v.rotation.x = -Math.PI / 2; v.position.set(side * (w.at[0] + w.span * 0.42), w.at[1] + 0.3, w.at[2] + w.sections[0].chord * 0.55); v.scale.set(w.span * 0.95, w.sections[0].chord * 0.85, 1); g.add(v); return v; });
  g.add(gear); parts.gear = gear;
  g.scale.setScalar(scale); g.userData = parts;
  return g;
}
// Called every frame: moving parts follow the aircraft's state.
export function animateAircraft(g, ac, dt) {
  const p = g.userData;
  p.gear.visible = ac.gear > 0.02; p.gear.scale.y = Math.max(0.05, ac.gear);
  const vap = ac.alive ? Math.min(0.55, Math.max(0, (ac.g - 4.5) / 4) * Math.min(1, Math.max(0, 1.7 - ac.pos.y / 2500)) + (Math.abs(ac.mach - 0.97) < 0.035 && ac.pos.y < 3000 ? 0.4 : 0)) : 0; for (const v of p.vapor) v.material.opacity += (vap - v.material.opacity) * Math.min(1, dt * 6);
  for (const b of p.burners) { const k = ac.alive ? ac.ab : 0; b.visible = k > 0.02; b.scale.set(1, (2.5 + 3.5 * k) * (0.9 + 0.2 * Math.random()), 1); b.position.z = p.nozzles[p.burners.indexOf(b)].z + 0.6 + b.scale.y / 2; }
  for (const gl of p.glows) gl.material.color.setRGB(0.25 * ac.thr + 5 * ac.ab, 0.06 * ac.thr + 2 * ac.ab, 0.02 * ac.thr + 0.8 * ac.ab);
  if (p.hub) { const rpm = ac.alive ? 6 + ac.thr * 34 : 0; p.blades.rotation.z -= rpm * dt * 6.28; p.blades.visible = rpm < 14; p.disc.visible = rpm >= 14; }
  const blink = performance.now() % 1300; p.lights[0].visible = p.lights[1].visible = ac.alive; p.lights[2].visible = ac.alive && blink < 90;
  for (const k of ['aam', 'bomb', 'rocket']) { const list = p.stores[k], left = ac.stores[k], per = k === 'rocket' ? Math.max(1, Math.ceil(ac.spec.stores.rocket / Math.max(1, list.length))) : 1; list.forEach((s, i) => s.visible = i < Math.ceil(left / per) && ac.spec.stores[k] > 0); }
}

// What the pilot sees around the glass. Built four times life size and four times as far away, so the camera's near plane never cuts it.
export function buildCockpit(jet) {
  const g = new THREE.Group(), K = 4, dark = air(new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.8, metalness: 0.3 })), trim = air(new THREE.MeshStandardMaterial({ color: jet ? 0x2a2e33 : 0x2c3324, roughness: 0.7, metalness: 0.4 }));
  const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x * K, y * K, z * K); o.rotation.x = rx; o.scale.setScalar(K); g.add(o); return o; };
  const c = document.createElement('canvas'); c.width = 512; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#0c0d0f'; x.fillRect(0, 0, 512, 200);
  if (jet) { for (const [px, col] of [[26, '#0f3a22'], [186, '#0f2a3a'], [346, '#0f3a22']]) { x.fillStyle = col; x.fillRect(px, 30, 140, 140); x.strokeStyle = '#3ddc84'; x.lineWidth = 2; x.strokeRect(px + 6, 36, 128, 128); x.beginPath(); x.arc(px + 70, 100, 44, 0, 7); x.moveTo(px + 20, 100); x.lineTo(px + 120, 100); x.stroke(); } }
  else for (let i = 0; i < 6; i++) { const cx = 60 + (i % 3) * 196, cy = 52 + Math.floor(i / 3) * 96; x.fillStyle = '#050505'; x.beginPath(); x.arc(cx, cy, 42, 0, 7); x.fill(); x.strokeStyle = '#d8d2b8'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 38, 0, 7); x.moveTo(cx, cy); x.lineTo(cx + 30 * Math.cos(i * 1.3), cy - 30 * Math.sin(i * 1.3)); x.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  add(new THREE.BoxGeometry(1.25, 0.5, 0.6), dark, 0, -0.62, -0.72); add(new THREE.BoxGeometry(1.05, 0.05, 0.4), trim, 0, -0.2, -0.86, 0.12);                  // dash and glare shield
  add(new THREE.PlaneGeometry(0.9, 0.33), new THREE.MeshBasicMaterial({ map: tex, fog: false }), 0, -0.385, -0.7, -0.2);                                        // instruments
  add(new THREE.TorusGeometry(0.66, 0.028, 6, 28, Math.PI), trim, 0, -0.34, -0.95); for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.07, 0.1, 1.7), trim, sx * 0.64, -0.36, -0.2); // canopy bow and sills
  if (jet) { for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.012, 0.3, 0.012), trim, sx * 0.17, -0.06, -0.8); add(new THREE.BoxGeometry(0.36, 0.012, 0.012), trim, 0, 0.09, -0.8);
    add(new THREE.PlaneGeometry(0.34, 0.3), new THREE.MeshBasicMaterial({ color: 0x66ffaa, transparent: true, opacity: 0.05, fog: false, depthWrite: false }), 0, -0.06, -0.8); }                      // HUD glass
  else add(new THREE.CylinderGeometry(0.34, 0.42, 3.2, 14).rotateX(Math.PI / 2), trim, 0, -0.74, -2.6);                                                           // engine cowl ahead
  return g;
}
