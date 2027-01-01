// How much of the sky's light reaches a place among buildings: worked out beforehand for the town and the airbase (tools/skylight.py), read by every lit material (gfx.js).
// A box of cells, CELL metres wide, over each of the two; both airbases are built alike, so the enemy's uses the home base's.
import { HOME, ENEMY_BASE } from './terrain.js';
export const CELL = 3, LAYERS = 16, LOW = 0.4, RISE = 0.2;   // layer k lies LOW + RISE k^2 metres above the ground; a seventeenth holds how high the ground is (GROUND + SPAN metres times what is stored)
export const BOXES = [[1222, -2731, 234, 486, 0.05], [82, -3863, 176, 486, 0.004]], GROUND = 10, SPAN = 80, ACROSS = BOXES[0][2] + BOXES[1][2], DOWN = BOXES[0][3];   // x, z, cells across, cells down, and below how much sky a cell counts as walled in (nobody gets into the town's houses, but hangars are open); they lie side by side in the picture
const f = v => v.toFixed(4), side = ([x, z, w, d]) => `vec4(${[x, z, w, d].map(f)})`;
// among(v, n) asks once for the surface at v (seen from the camera) that faces n; open9(way, light) then makes of an open field's light from that way what comes here.
export const OPEN_GLSL = `
uniform sampler3D uOpen; vec4 open_ = vec4(1.0, 0.0, 0.0, 0.0);
void among(vec3 v, vec3 n) { vec3 p = (vec4(-v, 0.0) * viewMatrix).xyz + cameraPosition; if (p.z < -20000.0) p -= vec3(${[ENEMY_BASE.x - HOME.x, ENEMY_BASE.elev - HOME.elev, ENEMY_BASE.z - HOME.z].map(f)}); vec4 a = ${side(BOXES[0])}, b = ${side(BOXES[1])};
 vec2 q = p.xz + n.xz * 2.0, t = (q - a.xy) / ${f(CELL)}, d = min(t, a.zw - t); float from = 0.0;   // two metres off the wall, or what lies in it and behind it shines through
 if (min(d.x, d.y) <= 0.0) { a = b; t = (q - a.xy) / ${f(CELL)}; d = min(t, a.zw - t); from = ${f(BOXES[0][2])}; } float in_ = min(d.x, d.y); if (in_ <= 0.0) return;
 vec2 at = vec2(clamp(t.x, 0.5, a.z - 0.5) + from, t.y) / vec2(${f(ACROSS)}, ${f(DOWN)}); float k = sqrt(max(p.y + n.y * 0.8 - ${f(GROUND + LOW)} - ${f(SPAN)} * textureLod(uOpen, vec3(at, 1.0), 0.0).r, 0.0) / ${f(RISE)}), on = min(in_ * 0.2, 1.0) * (1.0 - smoothstep(${f(LAYERS - 3)}, ${f(LAYERS - 1)}, k));
 if (on > 0.0) { vec4 o = textureLod(uOpen, vec3(at, (k + 0.5) / ${f(LAYERS + 1)}), 0.0); open_ = mix(open_, vec4(o.r * 1.3333, o.gba * 2.0 - 1.0039), on); } }
uniform vec3 uBounce; vec3 open9(vec3 n, vec3 sky) { float o = clamp(open_.x + dot(open_.yzw, n), 0.02, 1.0); return sky * o + uBounce * (o * (1.0 - o)); }   // between walls some of the sun comes round the corner: most where half the sky is hidden, none deep inside
`;
