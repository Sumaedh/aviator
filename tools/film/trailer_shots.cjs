// The trailer's gameplay shots, filmed in the running game frame by frame, so the slowest computer films the Ultra setting without a stutter.
// node trailer_shots.cjs <out folder> <tall|wide|look> [shot ...]     from a folder with Playwright and three@0.181.0 in node_modules. look: small and quick, every fourth frame, for trying a shot out
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..'), [out, shape, ...only] = process.argv.slice(2), LOOK = shape.startsWith('look');
// Ultra's canvas has one and a half points to a page's point: 1920 by 804 and 1080 by 1920
const [w, h] = { wide: [1280, 536], tall: [720, 1280], look: [640, 268], looktall: [270, 480] }[shape], TALL = h > w;
const TYPE = { '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary', '.json': 'application/json', '.svg': 'image/svg+xml' };

// Each shot: how the flight is begun (`go`), who stands where (`set`, once), and what happens in frame i (`each`). In the page: P the player, F the others, B the battle, T tall or not.
const SHOTS = {
  wheel: { frames: 20, go: { land: 'temperate', time: 'golden', aircraft: 'peregrine', sub: 'free', start: 'runway' },   // on the ground behind the wheel as the reheat lights and he goes
    set() { K.c = at(P, T ? -2.6 : -3.4, -1.15, T ? -13 : -11); K.l = at(P, 0.2, 0.3, 4); },
    each() { spot(K.c, K.l, T ? 52 : 50); } },
  pass: { frames: 20, go: { land: 'temperate', time: 'golden', aircraft: 'peregrine', enemies: 1 },
    set() { P.place(0, 900, -9000, 0.9, 230); calm(P, 50); F[0].place(9000, 3000, 9000, 0, 200); },   // he overtakes the camera, sun on the near side
    each(i) { const k = i / 20; spot(at(P, T ? -14 : -11, -2.5 - k, (T ? 30 : 15) - 36 * k), at(P, 0, 0, 2 - 2 * k), T ? 66 : 54); } },
  hunt: { frames: 28, go: { land: 'winter', time: 'golden', aircraft: 'condor', enemies: 2 },
    set() { P.place(-2500, 620, -9000, 0.9, 225); calm(P, 25); const e = F[0]; e.place(0, 0, 0, 0.9, 222); e.pos.copy(at(P, 3, 13, 75)); calm(e, 45); F[1].place(-9000, 3000, 9000, 0, 200); },
    each(i) { spot(at(P, T ? -4 : -8, 4, T ? -24 : -17), at(P, 3, 6, 70), T ? 58 : 46); } },
  kill: { frames: 20, go: { land: 'winter', time: 'golden', aircraft: 'condor', enemies: 2 },   // the same chase from in front: he blows up between the camera and the one behind him
    set() { P.place(-2500, 620, -9000, 0.9, 225); calm(P); const e = F[0]; e.place(0, 0, 0, 0.9, 225); e.pos.copy(at(P, 6, 5, 95)); calm(e); F[1].place(-9000, 3000, 9000, 0, 200); },
    each(i) { if (i === 1) B.hurt(F[0], 1e6, P, 'missile'); spot(at(P, -12, 2, 160), at(P, 4, 3, 75), T ? 42 : 26); } },
  strike: { frames: 20, go: { land: 'desert', time: 'golden', aircraft: 'condor', sub: 'range' },   // from the ground beyond the trucks: they go up one by one and he comes over the top
    set() { const g = B.ground.filter(q => q.alive), c = g[2].pos, h = 0.4, V = 235, D = V * 0.8 + 75, s = Math.sin(h), k = Math.cos(h); P.place(c.x - s * D, c.y + 24, c.z + k * D, h, V); calm(P); K.g = g.sort((a, b) => a.pos.distanceTo(c) - b.pos.distanceTo(c)); K.c = c.clone(); K.c.x += s * 46 + 6; K.c.z -= k * 46; K.c.y = ground(K.c.x, K.c.z) + 2.2; K.l = c.clone(); K.l.y += T ? 16 : 11; },
    each(i) { if (i >= -9 && (i + 9) % 5 === 0) { const g = K.g[(i + 9) / 5]; if (g?.alive) B.hurtGround(g, 1e4, P); } spot(K.c, K.l, T ? 66 : 62); } },
  night: { frames: 20, go: { land: 'temperate', time: 'night', aircraft: 'peregrine', enemies: 1 },
    set() { const t = window.__town; P.place(t.x + 360, 150, t.z + 1400, 0.05, 200); calm(P); F[0].place(-9000, 3000, 9000, 0, 200); },
    each() { spot(at(P, -7, 10, T ? -19 : -14), at(P, 2, -4, 22), T ? 62 : 56); } },
  ice: { frames: 20, go: { land: 'winter', time: 'golden', aircraft: 'peregrine', enemies: 1, wingmen: 1 },
    set() { P.place(-3000, 95, -12000, 0.3, 230); calm(P); const f = W[0]; f.place(0, 0, 0, 0.3, 230); f.pos.copy(at(P, 15, 2, 9)); calm(f); F[0].place(-9000, 3000, 9000, 0, 200); },
    each(i) { lit(W[0]); spot(at(P, T ? -3 : -9, 3.2, T ? -19 : -17), at(P, 5, 0.5, 14), T ? 60 : 50); } },
  visor: { frames: 20, go: { land: 'temperate', time: 'golden', aircraft: 'peregrine', enemies: 1 },   // his helmet through the glass
    set() { P.place(0, 900, -9000, 0.9, 230); calm(P); F[0].place(9000, 3000, 9000, 0, 200); },
    each(i) { spot(on(P, -1.45 + i * 0.012, 1.3, 6.0), on(P, 0, 0.95, 4.1), T ? 42 : 30); } },
  burst: { frames: 20, go: { land: 'temperate', time: 'day', aircraft: 'swift', enemies: 2 },
    set() { P.place(-3000, 420, -9000, 0.7, 120); calm(P); const e = F[0]; e.place(0, 0, 0, 0.7, 118); e.pos.copy(at(P, 3, 5, 48)); calm(e); F[1].place(-9000, 3000, 9000, 0, 100); },
    each(i) { P.trigger.gun = true; if (i === 1) B.hurt(F[0], 1e6, P, 'guns'); spot(at(P, T ? -2 : -5, 3.6, T ? -15 : -12), at(P, 1.5, 2.5, 40), T ? 60 : 50); } },
  pit: { frames: 20, go: { land: 'autumn', time: 'golden', aircraft: 'condor', enemies: 2 },
    set() { P.place(-3000, 1100, -9000, 2.2, 225); calm(P); const e = F[0]; e.place(0, 0, 0, 2.2, 222); e.pos.copy(at(P, 1, 7, 65)); calm(e, 25); F[1].place(-9000, 3000, 9000, 0, 200); __view('cockpit'); },
    each(i) { window.__spot = null; P.target = F[0]; F[0].hp = F[0].spec.hp; P.trigger.gun = i > 2; } },
};

(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(ROOT, u); if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); } fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(k => srv.listen(0, '127.0.0.1', k));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(600000); p.on('pageerror', e => console.log('PAGE ERROR', e.stack));
  await p.route('https://cdn.jsdelivr.net/npm/three@0.181.0/**', r => r.fulfill({ path: path.join(process.cwd(), 'node_modules/three', new URL(r.request().url()).pathname.split('three@0.181.0/')[1]), contentType: 'text/javascript' }));
  await p.addInitScript(() => { let s = 7; window.__seed = n => { s = n; }; Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; });   // the same fight each time it is filmed
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?test=1&quality=${process.env.Q || (LOOK ? 0 : 3)}`); await p.waitForFunction('window.__ready === true && window.__stock && window.__trees && window.__bombers && window.__billows');   // the pictures come last: without them the town's houses are bare and nothing that blows up has a fireball
  await p.evaluate(async tall => { const M = (await import('./terrain.js' + [...document.querySelectorAll('script[type=importmap]')].map(s => (JSON.parse(s.textContent).imports['./terrain.js'] || '').match(/\?.*/)?.[0] || '')[0])); window.__town = M.TOWN; window.T = tall; window.K = {};
    window.off = (a, r, u, f) => { const V = a.pos.constructor, h = a.heading; return new V(Math.cos(h) * r + Math.sin(h) * f, u, Math.sin(h) * r - Math.cos(h) * f); };   // metres to his right, up and ahead
    window.at = (a, r, u, f) => off(a, r, u, f).add(a.pos); window.on = (a, r, u, f) => new a.pos.constructor(r, u, -f).applyQuaternion(a.quat).add(a.pos).addScaledVector(a.vel, 1 / 30);   // a place on the aircraft itself, where it will be when this frame is drawn
    window.lit = a => { if (!a.spec.power) { a.thr = 1; a.ab = 1; } };   // full reheat
    window.calm = (a, turn = 0) => { a.ai.mode = 'cruise'; const k = turn * Math.PI / 180, d = off(a, Math.sin(k) * 6e4, 0, Math.cos(k) * 6e4); a.ai.waypoint = { x: a.pos.x + d.x, y: a.pos.y, z: a.pos.z + d.z }; a.ai.noGuns = true; };
    window.ground = M.terrainHeight; window.N = 0;
    window.spot = (c, l, fov) => { const t = ++N / 30, d = c.distanceTo(l) * Math.tan(fov * Math.PI / 360), q = (a, b) => Math.sin(t * a + b) + 0.5 * Math.sin(t * a * 2.3 + b * 2); window.__spot = [c.x, c.y, c.z, l.x + d * 0.012 * q(5.1, 0), l.y + d * 0.014 * q(6.3, 2), l.z + d * 0.012 * q(4.4, 4), fov]; }; }, TALL);   // held by hand: a few slow swings, as wide as the picture is narrow
  for (const name of only.length ? only : Object.keys(SHOTS)) { const s = SHOTS[name], dir = path.join(out, `${name}_${shape}`), t0 = Date.now(); fs.mkdirSync(dir, { recursive: true });
    await p.evaluate(g => { __seed(11); N = 0; __spot = null; __view('chase'); Object.assign(__save, { land: g.land, weather: 'clear', model: 'assisted', killcam: 'off' }); __fly({ tab: 'free', sub: 'instant', skill: 'veteran', wingmen: 0, ...g }); }, s.go);
    await p.evaluate(({ set, each }) => { const f = x => (0, eval)('({' + x + '})'); window.P = __player(); window.B = __battle; window.F = B.aircraft.filter(a => a.team !== P.team); window.W = B.aircraft.filter(a => a !== P && a.team === P.team); window.SHOT = { ...f(set), ...f(each) }; window.K = {}; SHOT.set(); }, { set: s.set.toString(), each: s.each.toString() });
    const LEAD = 24;   // the picture is put together from many frames: these come before the shot and are thrown away
    for (let i = -LEAD; i < s.frames; i++) { const keep = i >= 0 && (!LOOK || i % 4 === 0);
      const u = await p.evaluate(({ i, keep }) => { lit(P); SHOT.each(i); __tick(1 / 30); if (!keep) return ''; const v = document.getElementById('view'); return v.toDataURL('image/jpeg', 0.97); }, { i, keep});
      if (keep) fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64')); }
    console.log(name, shape, ((Date.now() - t0) / 1000).toFixed(0) + ' s', JSON.stringify(await p.evaluate(() => ({ alive: P.alive, agl: Math.round(P.agl), foe: F[0]?.alive, v: Math.round(P.vel.length()) })))); }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
