// The pilot: a helmeted head and shoulders built from simple shapes, dressed from the player's choices and drawn once into a picture for the menus.
// Nothing here is in the flight scene: the cockpit's own pilot (models.js) only takes the suit colour.
import * as THREE from 'three';

export const HELMETS = { white: ['White', '#e8e6df'], black: ['Black', '#17191c'], grey: ['Grey', '#7d858c'], red: ['Red', '#b3201c'], blue: ['Blue', '#1d3f86'], gold: ['Gold', '#c8a15a'], olive: ['Olive', '#4a5536'], orange: ['Orange', '#e8601c'] };
export const ARTS = { plain: 'Plain', stripe: 'Stripe', twin: 'Twin stripes', split: 'Two-tone', checker: 'Chequers', rays: 'Sunburst' };
export const VISORS = { smoke: ['Smoke', '#0b0c0e'], gold: ['Gold mirror', '#d9a441'], blue: ['Blue mirror', '#2f6fd0'], silver: ['Silver mirror', '#cfd3d6'], rose: ['Rose mirror', '#c4506a'] };
export const SUITS = { olive: ['Olive', '#3f4a34'], sand: ['Sand', '#a48f68'], navy: ['Navy', '#1f2c44'], black: ['Black', '#1b1d20'], orange: ['Orange', '#c8571b'], grey: ['Grey', '#6a7178'] };
export const LOOK = { helmet: 'white', trim: 'red', art: 'stripe', visor: 'gold', suit: 'olive' };
export const look = o => { const p = { ...LOOK, ...(o && typeof o === 'object' ? o : {}) }; for (const [k, T] of [['helmet', HELMETS], ['trim', HELMETS], ['art', ARTS], ['visor', VISORS], ['suit', SUITS]]) if (!T[p[k]]) p[k] = LOOK[k]; return p; };   // a saved look with anything unknown put back to the default

const R = 0.125, CAP = 1.27, FACE = 0.6, rgb = hex => { const c = new THREE.Color(hex).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; }, dark = hex => { const [r, g, b] = rgb(hex); return 0.299 * r + 0.587 * g + 0.114 * b < 120; };
function artTex(p) { // the helmet's crown, painted texel by texel from the direction each one faces, so a stripe stays a stripe over the top
  const W = 512, H = 192, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H), A = rgb(HELMETS[p.helmet][1]), B = rgb(HELMETS[p.trim][1]);
  for (let j = 0; j < H; j++) { const th = (j + 0.5) / H * CAP, sy = Math.cos(th), sr = Math.sin(th);
    for (let i = 0; i < W; i++) { const ph = (i + 0.5) / W * 6.2832, px = -Math.cos(ph) * sr, pz = Math.sin(ph) * sr; let k = 0;   // +z is the face, +y the crown
      if (p.art === 'stripe') k = Math.abs(px) < 0.2; else if (p.art === 'twin') k = Math.abs(Math.abs(px) - 0.25) < 0.085; else if (p.art === 'split') k = px > 0;
      else if (p.art === 'checker') k = sy < 0.62 && sy > 0.3 && (Math.floor(ph / 6.2832 * 28) + Math.floor((sy - 0.3) / 0.107)) % 2 === 0;
      else if (p.art === 'rays') { const a = Math.atan2(px, sy * 0.89 - pz * 0.45), d = pz * 0.89 + sy * 0.45; k = d > 0.96 || (d < 0.9 && Math.floor((a / 6.2832 + 1) * 14) % 2 === 0); }   // rays spreading from a disc on the brow
      const C = k ? B : A, o = (j * W + i) * 4; im.data[o] = C[0]; im.data[o + 1] = C[1]; im.data[o + 2] = C[2]; im.data[o + 3] = 255; } }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function nameTex(p, name) { // the visor cover, with the callsign across it
  const c = document.createElement('canvas'); c.width = 512; c.height = 112; const x = c.getContext('2d'), base = HELMETS[p.art === 'plain' ? p.helmet : p.trim][1]; x.fillStyle = base; x.fillRect(0, 0, 512, 112);
  x.fillStyle = dark(base) ? '#ece8dc' : '#15171a'; x.font = '800 58px Archivo, "Arial Narrow", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((name || 'PILOT').toUpperCase(), 256, 60, 400);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function ribs() { const c = document.createElement('canvas'); c.width = 64; c.height = 4; const x = c.getContext('2d'); for (let i = 0; i < 64; i++) { x.fillStyle = i % 8 < 4 ? '#2c2f2a' : '#0f100e'; x.fillRect(i, 0, 1, 4); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(7, 1); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function bust(o, name) { // head centre at the origin, face toward +z, sizes in metres
  const p = look(o), g = new THREE.Group(), head = new THREE.Group(); head.scale.set(1, 1.07, 1.12); g.add(head);
  const std = (color, roughness = 0.8, more) => new THREE.MeshStandardMaterial({ color, roughness, fog: false, ...more }), put = (geo, m, x = 0, y = 0, z = 0, to = g) => { const s = new THREE.Mesh(geo, m); s.position.set(x, y, z); to.add(s); return s; };
  const shell = c => new THREE.MeshPhysicalMaterial({ ...c, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.08, fog: false }), paint = shell({ color: HELMETS[p.helmet][1] }), mirror = p.visor !== 'smoke';
  put(new THREE.SphereGeometry(R, 56, 22, 0, 6.2832, 0, CAP), shell({ map: artTex(p) }), 0, 0, 0, head);                                                                     // crown
  put(new THREE.SphereGeometry(R, 44, 14, Math.PI / 2 + FACE, 6.2832 - 2 * FACE, CAP, 0.98), Object.assign(paint, { side: THREE.DoubleSide }), 0, 0, 0, head);                 // sides and back, open at the face
  put(new THREE.SphereGeometry(R * 1.035, 36, 8, Math.PI / 2 - 0.9, 1.8, 0.9, 0.38), shell({ map: nameTex(p, name) }), 0, 0, 0, head);                                         // visor cover
  put(new THREE.SphereGeometry(R * 1.012, 40, 16, Math.PI / 2 - 0.99, 1.98, 1.2, 0.74), new THREE.MeshPhysicalMaterial({ color: VISORS[p.visor][1], metalness: mirror ? 1 : 0.7, roughness: mirror ? 0.1 : 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: mirror ? 1.6 : 1.2, fog: false }), 0, 0, 0, head);
  put(new THREE.SphereGeometry(R * 0.93, 24, 16), std(0x121315, 0.95), 0, 0, 0, head);                                                                                        // the head inside, in a dark hood
  for (const s of [1, -1]) { put(new THREE.SphereGeometry(0.056, 20, 14), paint, s * 0.112, -0.02, -0.004, head).scale.set(0.42, 1.12, 1); put(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 12), std(0x9a9c9e, 0.35, { metalness: 1 }), s * 0.082, -0.07, 0.097, head).rotation.set(0, 0, Math.PI / 2 - s * 0.7);   // ear cups and the mask's catches
    const strap = put(new THREE.BoxGeometry(0.01, 0.022, 0.05), std(0x191a1c, 0.9), s * 0.064, -0.071, 0.108, head); strap.rotation.y = s * 0.95; }
  const mask = new THREE.Group(); mask.position.set(0, -0.074, 0.106); head.add(mask);
  put(new THREE.SphereGeometry(0.056, 24, 16), std(0x4a4f45, 0.8), 0, 0, 0, mask).scale.set(1, 1.12, 0.95); put(new THREE.SphereGeometry(0.044, 24, 16), std(0x202326, 0.38), 0, -0.004, 0.03, mask).scale.set(0.9, 0.98, 0.8);
  put(new THREE.CylinderGeometry(0.019, 0.024, 0.03, 18), std(0x0e0f10, 0.5), 0, -0.014, 0.072, mask).rotation.x = Math.PI / 2;
  const hose = new THREE.CatmullRomCurve3([[0, -0.045, 0.045], [0.004, -0.1, 0.07], [0.024, -0.17, 0.06], [0.055, -0.24, 0.07], [0.075, -0.36, 0.1]].map(v => new THREE.Vector3(...v)));
  put(new THREE.TubeGeometry(hose, 48, 0.016, 12), std(0xffffff, 0.7, { map: ribs() }), 0, 0, 0, mask);
  const cloth = std(SUITS[p.suit][1], 0.92), web = std(0x23261f, 0.95), chest = (m, r, ...a) => { const s = put(new THREE.SphereGeometry(r, 36, 22, ...a), m, 0, -0.43, -0.012); s.scale.set(1.42, 0.92, 0.72); return s; };
  put(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 20), std(0x141517, 0.95), 0, -0.17, -0.008); chest(cloth, 0.2);
  for (const s of [1, -1]) { const arm = put(new THREE.CapsuleGeometry(0.078, 0.2, 8, 18), cloth, s * 0.285, -0.44, -0.014); arm.rotation.z = s * 0.22; chest(web, 0.2035, Math.PI / 2 + s * 0.3 - 0.055, 0.11, 0.5, 1.05); }   // upper arms, harness straps
  put(new THREE.TorusGeometry(0.088, 0.03, 14, 30, Math.PI * 1.36), std(new THREE.Color(SUITS[p.suit][1]).multiplyScalar(0.62), 0.95), 0, -0.255, -0.012).rotation.set(-Math.PI / 2, 0, -Math.PI * 0.18);       // life-preserver collar, open at the throat
  return g;
}

// One picture of the pilot, drawn with the game's own renderer into a side buffer and handed back as an image address. env: the sky's reflection map, so a mirror visor has something to mirror.
export function portrait(renderer, env, o, name, w = 300, h = 360) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(25, w / h, 0.1, 10), rt = new THREE.WebGLRenderTarget(w * 2, h * 2), key = new THREE.DirectionalLight(0xfff1dc, 2.8), rim = new THREE.DirectionalLight(0x9cc4ff, 2.4), fig = bust(o, name);
  scene.environment = env || null; scene.environmentIntensity = 0.85; key.position.set(-0.7, 0.8, 1); rim.position.set(0.9, 0.5, -0.9); scene.add(fig, key, rim, new THREE.HemisphereLight(0xdfe8f2, 0x2a2622, 0.8));
  fig.rotation.y = -0.42; cam.position.set(0, 0.02, 1.36); cam.lookAt(0, -0.125, 0);
  const prev = renderer.getRenderTarget(), col = new THREE.Color(), a = renderer.getClearAlpha(), px = new Uint8Array(w * h * 16); renderer.getClearColor(col);
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, w * 2, h * 2, px); renderer.setRenderTarget(prev); renderer.setClearColor(col, a);
  const big = document.createElement('canvas'), out = document.createElement('canvas'), im = new ImageData(w * 2, h * 2), lut = Array.from({ length: 256 }, (_, i) => Math.round(255 * (i / 255) ** (1 / 2.2))); big.width = w * 2; big.height = h * 2; out.width = w; out.height = h;
  for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) { const s = ((h * 2 - 1 - y) * w * 2 + x) * 4, d = (y * w * 2 + x) * 4; im.data[d] = lut[px[s]]; im.data[d + 1] = lut[px[s + 1]]; im.data[d + 2] = lut[px[s + 2]]; im.data[d + 3] = px[s + 3]; }   // the buffer is upside down and in linear light
  big.getContext('2d').putImageData(im, 0, 0); out.getContext('2d').drawImage(big, 0, 0, w, h); rt.dispose(); scene.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } });
  return out.toDataURL('image/png');
}
