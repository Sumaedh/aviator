// The paintwork of the heavy jet. Its model came without pictures of its own (they were another artist's), so what a real airframe shows close up is painted here once, in metres, and laid on from above, below and the side:
// panel joints with their rows of fasteners, panels of slightly different grey where paint has been touched up, gear and bay doors, dirt streaked aft, and the markings (ring and bar, side number, warnings).
import * as THREE from 'three';

const N = 2048, L = 19.4, PX = N / L, HALF = 7.3, SIDE = 14.6, LOW = 2.1;   // the picture: nose to tail along x; rows 0..7.3 m the top (one half, mirrored), 7.3..14.6 the underside, then the side from 2.1 m below the middle to 2.1 above
const NUMBERS = ['201', '204', '206', '207', '210', '211', '213', '214'];

/** The joints: red is the shade of each panel, green the joints and fasteners, blue dirt and wear. Everything is added to what is there. */
export function joints(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.fillStyle = 'rgb(104,0,40)'; x.fillRect(0, 0, N, N); x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round';
  let row = 0; const X = z => (z + L / 2) * PX, Y = v => (v + row) * PX;
  const path = (pts, shut) => { x.beginPath(); pts.forEach(([z, v], i) => i ? x.lineTo(X(z), Y(v)) : x.moveTo(X(z), Y(v))); if (shut) x.closePath(); };
  const line = (pts, w = 1.5, k = 1, shut = false) => { path(pts, shut); x.setLineDash([]); x.lineWidth = w; x.strokeStyle = `rgba(0,255,0,${0.62 * k})`; x.stroke(); };
  const rivets = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[1] - a[1]) / l * 0.036, v = (a[0] - b[0]) / l * 0.036; x.lineWidth = 1.3; x.setLineDash([1.3, 5.2]); x.strokeStyle = 'rgba(0,120,0,0.55)'; for (const s of [-1, 1]) { path([[a[0] + u * s, a[1] + v * s], [b[0] + u * s, b[1] + v * s]]); x.stroke(); } x.setLineDash([]); };
  // a four-cornered part of the skin cut into panels: n along its first edge, m across; some joints are left out, so that no two panels are alike
  const skin = ([a, b, c2, d], n, m, edge = 1) => { const at = (u, v) => [0, 1].map(k => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c2[k] * u) * v), us = Array.from({ length: n + 1 }, (_, i) => i === 0 || i === n ? i / n : (i + (rnd() - 0.5) * 0.5) / n), vs = Array.from({ length: m + 1 }, (_, i) => i === 0 || i === m ? i / m : (i + (rnd() - 0.5) * 0.4) / m);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = [at(us[i], vs[j]), at(us[i + 1], vs[j]), at(us[i + 1], vs[j + 1]), at(us[i], vs[j + 1])]; path(q, true); const k = rnd(); x.fillStyle = `rgba(${k < 0.16 ? 74 : 44},0,0,${k < 0.16 ? 0.9 : rnd()})`; x.fill();
      if (i && rnd() < 0.8) { line([q[0], q[3]]); rivets(q[0], q[3]); } if (j && rnd() < 0.8) { line([q[0], q[1]]); rivets(q[0], q[1]); }
      const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), h = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]);
      if (w > 0.45 && h > 0.3 && rnd() < 0.5) { const s = 0.2 + rnd() * 0.25, e = 0.2 + rnd() * 0.25, f = (o, p) => at(us[i] + (us[i + 1] - us[i]) * o, vs[j] + (vs[j + 1] - vs[j]) * p), r = [f(s, e), f(s + 0.35, e), f(s + 0.35, e + 0.35), f(s, e + 0.35)]; line(r, 1.2, 0.8, true); rivets(r[0], r[1]); rivets(r[2], r[3]); }   // a small access panel
      if (rnd() < 0.3) { const p = at((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2); x.beginPath(); x.arc(X(p[0]), Y(p[1]), 3 + rnd() * 4, 0, 7); x.lineWidth = 1.1; x.strokeStyle = 'rgba(0,190,0,0.6)'; x.stroke(); } }   // a round cap
    if (edge) line([a, b, c2, d], 1.8, edge, true); };
  const ooze = (z, v, len, k = 1) => { const g = x.createLinearGradient(X(z), 0, X(z + len), 0); g.addColorStop(0, `rgba(0,0,255,${0.3 * k})`); g.addColorStop(1, 'rgba(0,0,255,0)'); x.fillStyle = g; x.fillRect(X(z), Y(v), len * PX, 1 + rnd() * 5); };
  for (const under of [false, true]) { row = under ? HALF : 0;
    skin([[0.03, 2.02], [1.5, 5], [2.22, 4.93], [0.78, 2.02]], 3, 1, 1.3); skin([[1.62, 5], [2.4, 6.72], [2.98, 6.72], [2.22, 4.93]], 2, 1, 1.3);                                // leading-edge flaps
    skin([[0.78, 2.02], [2.22, 4.93], [3.72, 4.93], [3.62, 1.6]], 4, 3); skin([[2.22, 4.93], [2.98, 6.72], [3.85, 6.72], [3.72, 4.93]], 3, 2);                                 // the wing inside and outside its fold
    skin([[3.62, 1.6], [3.72, 4.9], [4.6, 4.9], [4.75, 1.5]], 2, 1, 1.5); skin([[3.72, 4.96], [3.85, 6.72], [4.5, 6.72], [4.6, 4.96]], 1, 1, 1.5);                           // flap and aileron
    for (const o of [-0.03, 0.03]) line([[1.5, 4.93 + o], [4.6, 4.93 + o]], 1.5); for (const v of [2.5, 3.3, 4.2, 5.6, 6.3]) line([[3.45, v], [3.95, v]], 3, 0.7);                     // the fold, and the flap hinges
    skin([[5.7, 1.2], [8.33, 3.8], [9.62, 3.4], [8.35, 1.05]], 3, 3, 0.6);                                                                                                         // tailplane
    for (let i = 0; i < 170; i++) { const v = 1.6 + rnd() * 5; ooze(1.2 + rnd() * 2.6, v, 0.5 + rnd() * 1.6, rnd()); }
    if (!under) { skin([[-5.0, 0.52], [-0.1, 0.52], [-0.1, 1.9], [-3.4, 1.35]], 6, 2, 0.6); skin([[-0.1, 0.42], [3.6, 0.35], [3.6, 1.55], [-0.1, 1.95]], 5, 3, 0.8); skin([[3.6, 0.3], [7.1, 0.3], [7.1, 1.15], [3.6, 1.2]], 5, 2, 1.2);   // wing root extension, back, engine bays
      skin([[-0.6, 0], [7.0, 0], [7.0, 0.3], [-0.6, 0.42]], 9, 1, 0.8); skin([[-7.55, 0], [-6.2, 0], [-6.2, 0.5], [-7.55, 0.5]], 2, 1); for (let i = 0; i < 7; i++) line([[1.0 + i * 0.07, 0.75], [1.0 + i * 0.07, 1.25]], 2.2, 1.1);   // spine, gun bay, the slots that bleed the intakes
      for (let i = 0; i < 60; i++) ooze(3.4 + rnd() * 3, 0.1 + rnd() * 1.1, 0.4 + rnd() * 1.4, 1.3); }
    else { skin([[-7.5, 0], [-0.1, 0], [-0.1, 0.55], [-7.5, 0.5]], 8, 2, 0.8); skin([[-4.2, 0.6], [-0.1, 0.65], [-0.1, 1.9], [-3.2, 1.2]], 5, 2, 0.6); skin([[0.1, 0.1], [7.1, 0.1], [7.1, 0.95], [0.1, 1.1]], 8, 2, 1);
      line([[-5.4, 0.3], [-3.1, 0.3]], 3.4, 1.5); line([[-5.4, 0], [-5.4, 0.3]], 3, 1.4); line([[-3.1, 0], [-3.1, 0.3]], 3, 1.4); line([[1.1, 0.35], [3.4, 0.35], [3.4, 1.05], [1.1, 1.05]], 3.4, 1.5, true);                                    // gear doors
      for (let i = 0; i < 260; i++) ooze(-2 + rnd() * 9, rnd() * 1.1, 0.5 + rnd() * 2.4, 1.6); } }   // bellies are filthy
  row = SIDE + LOW; const up = y => y;   // the side: y up from the middle
  skin([[-7.55, up(-1.5)], [-5.05, up(-1.6)], [-5.05, up(-0.45)], [-7.55, up(-0.6)]], 4, 3); skin([[-5.05, up(-1.6)], [-0.8, up(-1.65)], [-0.8, up(-0.72)], [-5.05, up(-0.6)]], 6, 2); skin([[-0.4, up(-2)], [7.05, up(-1.7)], [7.05, up(-0.6)], [-0.9, up(-1.05)]], 9, 3);
  skin([[-0.9, up(-0.6)], [3.6, up(-0.6)], [3.6, up(0.1)], [-0.9, up(0.1)]], 5, 2, 0.5); for (const z of [-7.6, -7.57]) line([[z, up(-1.7)], [z, up(0.3)]], 2, 1.2);                                                                               // the nose cone's joint
  skin([[3.72, up(-0.5)], [6.08, up(2.0)], [6.98, up(2.0)], [6.32, up(-0.55)]], 4, 3, 1); skin([[6.32, up(-0.4)], [6.9, up(1.62)], [7.36, up(1.62)], [6.93, up(-0.4)]], 2, 1, 1.6);                                                             // fin and rudder
  for (let i = 0; i < 220; i++) ooze(-6 + rnd() * 12, up(-1.9 + rnd() * 1.6), 0.4 + rnd() * 1.6, 1);
  return tex(c); }

/** The markings, white on nothing, so that they take whatever colour stands out: a row of side numbers, then the ring and bar, warnings and the unit's fin badge. */
function marks() { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 256); x.fillStyle = x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 78px "B612 Mono", "Arial Narrow", Arial'; NUMBERS.forEach((n, i) => x.fillText(n, 64 + i * 128, 66, 116));
  x.lineWidth = 11; x.beginPath(); x.arc(128, 192, 42, 0, 7); x.stroke(); x.fillRect(22, 183, 212, 18); x.clearRect(0, 0, 0, 0);                       // our own marking: a ring with a bar through it
  x.lineWidth = 5; x.font = '700 22px Arial'; x.beginPath(); x.moveTo(280, 160); x.lineTo(370, 160); x.lineTo(325, 224); x.closePath(); x.stroke(); x.fillText('DANGER', 325, 146); x.fillText('RESCUE', 450, 160); x.fillRect(404, 178, 70, 12); x.beginPath(); x.moveTo(474, 166); x.lineTo(500, 184); x.lineTo(474, 202); x.fill(); x.font = '700 30px Arial'; x.fillText('NO STEP', 582, 160); x.fillText('NO STEP', 582, 215);
  x.save(); x.translate(832, 192); for (let i = 0; i < 8; i++) { x.rotate(Math.PI / 4); x.beginPath(); x.moveTo(0, i & 1 ? -56 : -34); x.lineTo(8, -9); x.lineTo(-8, -9); x.fill(); } x.restore(); x.lineWidth = 4; x.beginPath(); x.arc(832, 192, 15, 0, 7); x.stroke();   // the unit's badge: a north star
  return tex(c); }
const tex = c => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };

/** Give a model's plain parts their own place on the aircraft (kept when the parts are welded together or moved): x stays in the shape, z and y travel in uv. Everything in metres. `place` says where else on the paintwork a point belongs; parts with pictures keep their own places. */
export function surveyed(root, place = (x, y, z) => [z, y]) { root.updateMatrixWorld(true); const v = new THREE.Vector3(); root.traverse(o => { if (!o.isMesh) return; const A = o.geometry.attributes.position, n = A.count, p = new Float32Array(n * 3), uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { v.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld).toArray(p, i * 3); uv.set(place(v.x, v.y, v.z), i * 2); }
  o.geometry.setAttribute('position', new THREE.BufferAttribute(p, 3)); if (!o.material.map) o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); }); root.traverse(o => { o.position.set(0, 0, 0); o.scale.setScalar(1); }); }

/** The light jet's tailplanes, flaperons and rudder came without pictures too: each takes the joints of the heavy jet's own, front edge on front edge, back on back. */
const over = (z, a, b, c, d) => c + (z - a) / (b - a) * (d - c);
export function borrowed(x, y, z) { const u = Math.abs(x);
  if (u > 1 && z > 4.4 && y < -0.85) return [over(z, 3.66 + 0.83 * u, 6.55, 4.49 + 1.01 * u, 7.78 + 0.54 * u), y]; if (u > 1 && z > 2.4 && z < 4) return [over(z, 2.39 + 0.168 * u, 3.35, 3.57 + 0.03 * u, 4.82 - 0.044 * u), y];
  if (u < 0.1 && z > 5.6 && y > 0) { const v = y - 0.11; return [over(z, 5.65 + 0.677 * v, 6.47 + 0.545 * v, 6.32 + 0.307 * v, 6.93 + 0.228 * v), v * 1.07 - 0.4]; } return [z, y]; }

let shared = null;
/** The paintwork, for a material's shader (after air()). */
export function panelled(sh) { let s = 7; shared ||= { uPan: { value: joints(() => (s = (s * 16807) % 2147483647) / 2147483647) }, uMarks: { value: marks() } }; Object.assign(sh.uniforms, shared);
  sh.vertexShader = 'varying vec3 vPan, vPn; flat varying float vNo;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vPan = vec3(position.x, uv.y, uv.x); vPn = normal; vNo = 1.0;
    #ifdef USE_INSTANCING\n vNo = mod(floor(abs(instanceMatrix[3].x) * 0.37 + abs(instanceMatrix[3].z) * 0.21), 8.0);\n #endif`);
  sh.fragmentShader = 'uniform sampler2D uPan, uMarks; varying vec3 vPan, vPn; flat varying float vNo;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    vec3 pn_ = normalize(vPn); bool flat_ = abs(pn_.y) > 0.6; float own_ = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), painted = smoothstep(0.06, 0.12, own_);
    vec2 pd_ = vec2(length(vec2(dFdx(vPan.z), dFdy(vPan.z))), length(vec2(length(dFdx(vPan.xy)), length(dFdy(vPan.xy))))) / ${L};
    vec4 pan_ = textureGrad(uPan, (vec2(vPan.z + ${L / 2}, flat_ ? abs(vPan.x) + (pn_.y > 0.0 ? 0.0 : ${HALF}) : vPan.y + ${(SIDE + LOW).toFixed(2)})) / ${L}, vec2(pd_.x, 0.0), vec2(0.0, pd_.y));
    float run_ = noise3(vec3(vPan.xy * 3.1, vPan.z * 0.42)), spot_ = noise3(vPan * 7.0), dirt_ = clamp(pan_.b * (0.4 + 1.1 * run_) + 0.35 * smoothstep(0.55, 0.9, run_ * 0.7 + spot_ * 0.3) + 0.25 * smoothstep(-0.9, -1.9, vPan.y), 0.0, 1.0) * painted;
    diffuseColor.rgb *= mix(1.0, (0.74 + 0.52 * pan_.r) * (0.94 + 0.12 * spot_), painted); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.37, 0.33), dirt_ * 0.72); diffuseColor.rgb *= 1.0 - 0.85 * pan_.g * painted;
    { float s_ = sign(pn_.x); vec4 r_ = vec4(0.0); vec2 m_ = vec2(0.0); bool on_ = true;                                                            // markings: where each lies on the aircraft, and where it lies in the picture (r_: left, top, width, height in pixels)
      #define MARK(cz, cy, w, h, R) { vec2 q_ = vec2((vPan.z - (cz)) * -s_, vPan.y - (cy)) / vec2(w, h) + 0.5; if (q_.x > 0.0 && q_.x < 1.0 && q_.y > 0.0 && q_.y < 1.0) { r_ = R; m_ = vec2(q_.x, 1.0 - q_.y); } }
      if (!flat_) { MARK(-6.7, -0.98, 0.9, 0.6, vec4(vNo * 128.0, 24.0, 128.0, 92.0)) MARK(6.35, 1.78, 0.72, 0.36, vec4(vNo * 128.0, 24.0, 128.0, 84.0)) MARK(5.9, 0.75, 1.15, 1.0, vec4(764.0, 128.0, 136.0, 128.0)) MARK(1.55, -1.32, 1.9, 0.86, vec4(16.0, 136.0, 224.0, 112.0)) MARK(-1.35, -1.0, 0.5, 0.55, vec4(272.0, 132.0, 108.0, 100.0)) MARK(-4.7, -0.5, 0.62, 0.32, vec4(398.0, 144.0, 108.0, 64.0)) }
      else { vec2 q_ = (pn_.y > 0.0) == (vPan.x < 0.0) ? vec2(vPan.x * (pn_.y > 0.0 ? 1.0 : -1.0) + (pn_.y > 0.0 ? 5.55 : -5.55) * 1.0, vPan.z - 3.05) / vec2(2.3, 1.1) + 0.5 : vec2(-1.0); if (q_.x > 0.0 && q_.x < 1.0 && q_.y > 0.0 && q_.y < 1.0) { r_ = vec4(16.0, 136.0, 224.0, 112.0); m_ = q_; } }   // one wing above, the other below
      if (r_.z > 0.0) { vec2 g_ = vec2(length(fwidth(vPan))) / vec2(1.2) * r_.zw; float k_ = textureGrad(uMarks, (r_.xy + m_ * r_.zw) / vec2(1024.0, 256.0), vec2(g_.x / 1024.0, 0.0), vec2(0.0, g_.y / 256.0)).r * painted; diffuseColor.rgb = mix(diffuseColor.rgb, own_ > 0.12 ? vec3(0.045, 0.05, 0.058) : vec3(0.5, 0.52, 0.54), k_ * (0.88 - 0.4 * smoothstep(0.5, 0.8, spot_))); } }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, clamp(0.44 + 0.3 * pan_.r - 0.1 * spot_ + 0.25 * dirt_, 0.3, 0.9) - 0.16 * metalness, painted);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { vec3 px_ = dFdx(vViewPosition), py_ = dFdy(vViewPosition); float d_ = max(length(px_), length(py_)), k_ = 0.004 * (1.0 - smoothstep(0.006, 0.03, d_)); if (k_ > 0.0) { vec3 a_ = cross(py_, normal), b_ = cross(normal, px_); float D_ = dot(px_, a_); normal = normalize(abs(D_) * normal - sign(D_) * k_ * -(dFdx(pan_.g) * a_ + dFdy(pan_.g) * b_)); } }`); }   // the joints are grooves: the light catches their far edge
