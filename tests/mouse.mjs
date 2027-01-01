// Mouse aim as a player has it: a locked pointer moved by real mouse events, frames of uneven length. The view follows the mouse and nothing else: while the hand is still it stands still, also while the aircraft pulls itself up off the ground, and once that is over the nose is the player's again.
// Needs Playwright and three.js: usage, from a folder with both in node_modules:  node <repository>/tests/mouse.mjs [aircraft]   (about a minute)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const need = createRequire(process.cwd() + '/'), { chromium } = need('playwright'), three = path.join(path.dirname(need.resolve('three')), '..'), root = process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), craft = process.argv[2] || 'peregrine', bad = [];
const check = (name, ok, detail = '') => { console.log((ok ? '  ok   ' : '  FAIL ') + name, detail); if (!ok) bad.push(name); }, deg = r => Math.round(r * 573) / 10;
const T = { '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); fs.readFile(path.join(root, u === '/' ? 'index.html' : u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': u === '/' ? 'text/html' : T[path.extname(u)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise(ok => srv.listen(0, ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const ctx = await b.newContext({ viewport: { width: 320, height: 200 } }), p = await ctx.newPage(), logs = []; p.setDefaultTimeout(120000); p.on('pageerror', e => logs.push(e.message));
  await ctx.route('https://cdn.jsdelivr.net/npm/three@0.181.0/**', r => r.fulfill({ path: path.join(three, r.request().url().split('three@0.181.0/')[1].split('?')[0]), contentType: 'text/javascript' }));
  await p.goto(`http://127.0.0.1:${srv.address().port}/?test=1&quality=-1`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction("window.__ready && document.getElementById('loading').classList.contains('done')");
  await p.evaluate(a => { __save.control = 'mouse'; __save.model = 'assisted'; __fly({ tab: 'free', sub: 'free', aircraft: a, start: 'air', enemies: 0, wingmen: 0, time: 'day' }); __battle.hurt = () => {}; __tick(1 / 30); }, craft);
  await p.waitForFunction("document.elementFromPoint(160, 100)?.id === 'view'"); await p.mouse.click(160, 100); await p.waitForFunction('document.pointerLockElement'); check('a click locks the pointer', true);   // not before the loading screen has faded away: it would take the click
  let x = 160, y = 100, n = 0; const hand = async (rad) => { const px = -rad / 0.0019, k = Math.ceil(Math.abs(px) / 60); for (let i = 0; i < k; i++) { y += px / k; await p.mouse.move(x, y); } };   // rad up, in moves of a hand's size
  const fly = (secs, high) => p.evaluate(([secs, high, n]) => { const out = [], p = __player(), v = p.pos.clone(), e = __three.camera; let t = 0; while (t < secs) { const dt = [1 / 60, 1 / 24, 1 / 30, 1 / 45, 1 / 15][n++ % 5]; __tick(dt); t += dt; e.getWorldDirection(v); const cam = Math.asin(v.y); p.forward(v); out.push([t, dt, cam, Math.asin(v.y), p.agl, p.alive, p.vel.y]); if (high && p.agl > high) break; } return out; }, [secs, high, n]);
  const up = r => r.slice(1).reduce((m, a, i) => Math.max(m, Math.abs(a[2] - r[i][2]) / a[1]), 0), low = r => Math.min(...r.map(a => a[4]));
  await p.evaluate(() => { const p = __player(); p.pos.y += 900 - p.agl; }); await fly(1); await hand(-0.45); await fly(0.7);
  const a = await fly(14); check('pointed at the ground and left alone, it pulls itself up', a.at(-1)[5] && low(a) > 5, `lowest ${Math.round(low(a))} m`); check('the view does not jump while it does', up(a) < 2.5, `fastest ${deg(up(a))} degrees a second`);
  await hand(0.5); const c = await fly(60, 1500); check('then the mouse has it again: up it goes', c.at(-1)[4] > 1500, `${Math.round(c.at(-1)[4])} m`);
  const top = c.at(-1)[2]; await hand(-0.15 - top); await fly(1.5); const d = await fly(6), cams = d.map(a => a[2]), noses = d.slice(d.length >> 1).map(a => a[3]);
  check('high up, pointed down a little, the view stands still', Math.max(...cams) - Math.min(...cams) < 0.06, `it moved ${deg(Math.max(...cams) - Math.min(...cams))} degrees`); check('and the nose stays down with it', Math.max(...noses) - Math.min(...noses) < 0.06 && Math.max(...noses) < 0, `${deg(Math.min(...noses))} to ${deg(Math.max(...noses))} degrees`);
  check('no errors', !logs.length, logs.slice(0, 3).join('\n'));
} finally { await b.close(); srv.close(); }
console.log(bad.length ? bad.length + ' failed' : 'all passed'); process.exit(bad.length ? 1 : 0);
