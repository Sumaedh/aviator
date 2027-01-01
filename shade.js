// Far shadows. The sun's own shadow map reaches 70 m round the aircraft; beyond that, buildings, hangars and trees threw no shadow at all.
// This is a second map, a kilometre round the camera, drawn again only when the camera has moved on, the sun has moved or more trees
// have been planted: the lightest shapes of the stock, ships and targets, the bridge, and each tree as its picture turned to the sun. Terrain is not drawn
// into it (mountains have their own shadows, castShadows in gfx.js), so the ground can never shade itself.
// Lit materials read it in the lights chunk and the sea by hand, through farlit() in gfx.js.
import * as THREE from 'three';
import { AIR } from './gfx.js'; import { POCKET } from './pocket.js';
import { terrainHeight, HOME } from './terrain.js';

const REACH = 1024, STEP = 128, SIZE = POCKET ? 1024 : 2048, AWAY = 10000;
/** What the map covers, seen from the sun: across it reaches r either way, up and down as far as r of ground between heights lo and hi asks for. */
export function frame(eye, sun, x, z, lo, hi, r = REACH, size = SIZE) {
  const el = Math.max(sun.y, 0.07), flat = Math.hypot(sun.x, sun.z) || 1e-6, k = Math.sqrt(1 - el * el) / flat, dx = sun.x * k, dz = sun.z * k, y = (lo + hi) / 2, tall = r * el + (hi - lo) / 2 * Math.sqrt(1 - el * el);   // a sun on the horizon is lifted to 4 degrees: shadows without end help nobody
  eye.left = -r; eye.right = r; eye.top = tall; eye.bottom = -tall; eye.near = 100; eye.far = 2 * AWAY; eye.updateProjectionMatrix(); eye.up.set(0, 1, 0);
  eye.position.set(x + dx * AWAY, y + el * AWAY, z + dz * AWAY); eye.lookAt(x, y, z); eye.updateMatrixWorld();
  const e = eye.matrixWorld.elements, tx = 2 * r / size, ty = 2 * tall / size, a = (x * e[0] + y * e[1] + z * e[2]) % tx, b = (x * e[4] + y * e[5] + z * e[6]) % ty;   // moved in whole texels, or every edge would crawl each time the map is drawn again
  eye.position.x -= e[0] * a + e[4] * b; eye.position.y -= e[1] * a + e[5] * b; eye.position.z -= e[2] * a + e[6] * b; eye.updateMatrixWorld(); eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
  return [tx, ty];   // a texel in metres, across and up
}
export function createShade(renderer, stock, trees, extra = []) {
  const map = new THREE.WebGLRenderTarget(SIZE, SIZE, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType) }), depth = map.depthTexture;
  depth.compareFunction = THREE.LessEqualCompare; depth.magFilter = depth.minFilter = THREE.LinearFilter; AIR.uFar.value = depth;
  // a cut-out (a fence, a railing) would throw the shadow of a wall
  const plain = new THREE.ShaderMaterial({ colorWrite: false, side: THREE.DoubleSide, vertexShader: `#include <batching_pars_vertex>
attribute vec4 aK; void main() { vec4 p = vec4(position, 1.0);
#ifdef USE_BATCHING
#include <batching_vertex>
p = batchingMatrix * p;
#endif
gl_Position = aK.y == 2.0 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * p; }`, fragmentShader: 'void main() {}' });
  const built = new THREE.Scene(), wood = new THREE.Scene(), eye = new THREE.OrthographicCamera(), at = new THREE.Vector3(1e9, 0, 0), lit = new THREE.Vector3(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  built.children = [stock.root, ...extra]; built.overrideMaterial = plain; built.matrixWorldAutoUpdate = wood.matrixWorldAutoUpdate = false;   // lent, not moved: they stay where they are in the world
  let planted = -1, count = -1, wait = 0;
  function draw(x, z, all) { const sun = AIR.uSunDir.value; let lo = 1e9, hi = 0; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const h = Math.max(0, terrainHeight(x + i * REACH / 4, z + j * REACH / 4)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const [tx, ty] = frame(eye, sun, x, z, lo - 5, hi + 60), card = trees.cast(x, z, REACH + 200, all); count = card ? card.geometry.instanceCount : 0; wood.children = card ? [card] : [];
    const target = renderer.getRenderTarget(), clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate; renderer.autoClear = renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(map); renderer.clear();
    stock.cast(() => renderer.render(built, eye)); renderer.render(wood, eye); renderer.setRenderTarget(target); renderer.autoClear = clear; renderer.shadowMap.autoUpdate = shadows;
    AIR.uFarM.value.multiplyMatrices(bias, eye.projectionMatrix).multiply(eye.matrixWorldInverse); AIR.uFarAt.value.set(x, z, REACH, 0.6 / (2 * AWAY - 100)); AIR.uFarLift.value.set(1.5 * tx, 1.5 * ty, 1.5 * tx);
    at.set(x, 0, z); lit.copy(sun); planted = trees.planted; }
  return { map, /** Behind the loading screen, once: over the home base, where every kind of thing throws into it (over the open sea there is nothing, and the first town would hold up the flight). */ all() { draw(HOME.x, HOME.z, true); at.x = 1e9; },
    /** Each frame: draws the map again if the camera has gone far enough, the sun has moved, or trees have come up (looked at a few times a second at most). */
    update(cam, dt) { wait -= dt; const moved = Math.hypot(cam.x - at.x, cam.z - at.z) > STEP || lit.distanceToSquared(AIR.uSunDir.value) > 1e-8; let more = false;
      if (!moved && trees.planted !== planted && (wait <= 0 || dt === 0)) { wait = 0.4; planted = trees.planted; more = (trees.cast(at.x, at.z, REACH + 200)?.geometry.instanceCount || 0) !== count; }
      if (moved) draw(Math.round(cam.x / 32) * 32, Math.round(cam.z / 32) * 32); else if (more) draw(at.x, at.z); } };
}
