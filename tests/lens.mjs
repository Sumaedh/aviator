// The lens and whoever holds the camera: flying from behind or from the seat nothing is out of focus; the fly-by view is focused on the aircraft and keeps it in the picture; a view that sets no focus has none left over from the last one; the chase camera hangs back when the aircraft leaps and then stands still again. No program works in half precision.
// Needs Playwright and three.js: usage, from a folder with both in node_modules:  node <repository>/tests/lens.mjs   (under a minute)   ("all passed")
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const need = createRequire(process.cwd() + '/'), { chromium } = need('playwright'), three = path.join(path.dirname(need.resolve('three')), '..'), root = process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), bad = [];
const check = (name, ok, detail = '') => { console.log((ok ? '  ok   ' : '  FAIL ') + name, detail); if (!ok) bad.push(name); };
const T = { '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); fs.readFile(path.join(root, u === '/' ? 'index.html' : u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': u === '/' ? 'text/html' : T[path.extname(u)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise(ok => srv.listen(0, ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const ctx = await b.newContext({ viewport: { width: 320, height: 200 } }), p = await ctx.newPage(), logs = []; p.setDefaultTimeout(120000); p.on('pageerror', e => logs.push(e.message));
  await ctx.route('https://cdn.jsdelivr.net/npm/three@0.181.0/**', r => r.fulfill({ path: path.join(three, r.request().url().split('three@0.181.0/')[1].split('?')[0]), contentType: 'text/javascript' }));
  await p.addInitScript(() => { window.__half = []; const P = WebGL2RenderingContext.prototype, hand = P.shaderSource; P.shaderSource = function (x, text) { if (/precision mediump (float|int)/.test(text)) window.__half.push(/#define SHADER_NAME (\w+)/.exec(text)?.[1] || 'no name'); return hand.call(this, x, text); }; });   // what reaches the chip: three.js throws the programs' text away once they are linked
  await p.goto(`http://127.0.0.1:${srv.address().port}/?test=1&quality=0`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction("window.__ready && document.getElementById('loading').classList.contains('done')");
  const r = await p.evaluate(() => { __save.shake = 1; __fly({ tab: 'free', sub: 'free', aircraft: 'peregrine', start: 'air', enemies: 0, wingmen: 0, time: 'day' }); __battle.hurt = () => {};
    const P = __player(), cam = __three.camera, F = __three.stage.lens.uFocus.value, v = cam.position.clone(), go = n => { for (let i = 0; i < n; i++) __tick(1 / 60); }, back = () => v.copy(cam.position).sub(P.pos).length(), out = {};
    P.pos.y += 2000 - P.agl; __view('chase'); go(180); out.chase = F.y; const home = back();
    P.vel.addScaledVector(P.forward(v.clone()), 60); go(6); out.leap = back() - home; go(240); out.rest = back(); go(120); out.rest -= back();   // sixty metres a second more at once: as much as reheat gives in a few seconds
    __view('cockpit'); go(30); out.pit = F.y;
    __view('flyby'); go(60); out.fly = [F.x, F.y, cam.position.distanceTo(P.pos), cam.getWorldDirection(v.clone()).angleTo(v.copy(P.pos).sub(cam.position)) / (cam.fov * Math.PI / 180)];
    window.__spot = [P.pos.x + 30, P.pos.y, P.pos.z, P.pos.x, P.pos.y, P.pos.z, 50]; go(2); out.spot = F.y; window.__spot = null; return out; });
  check('from behind nothing is out of focus', r.chase === 0); check('nor from the seat', r.pit === 0);
  check('the fly-by view is focused on the aircraft', r.fly[1] > 0 && Math.abs(r.fly[0] - r.fly[2]) < 0.15 * r.fly[2] + 2, `set to ${Math.round(r.fly[0])} m, it is ${Math.round(r.fly[2])} m off`);
  check('and keeps it in the picture', r.fly[3] < 0.3, `${Math.round(r.fly[3] * 100)}% of the picture's height off its middle`);
  check('a view that sets no focus has none left over', r.spot === 0);
  check('the camera hangs back when the aircraft leaps', r.leap > 0.3 && r.leap < 5, `${r.leap.toFixed(2)} m`); check('and then stands still again', Math.abs(r.rest) < 0.15, `${r.rest.toFixed(2)} m`);
  const half = await p.evaluate('window.__half');
  check('no program asks for half precision: phones and Safari take it at its word, and three.js works out the light of the sky that way', !half.length, half.join());
  check('nothing thrown', !logs.length, logs.join(' | '));
} finally { await b.close(); srv.close(); }
console.log(bad.length ? `FAILED: ${bad.join('; ')}` : 'all passed'); process.exitCode = bad.length ? 1 : 0;
