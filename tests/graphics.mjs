// The graphics setting as a player meets it (no ?test=1): an old saved Ultra goes to Auto, one chosen by hand stays, Auto comes back from Ultra to a size it can draw, and the setting is one click from the menu and the pause card. The world is still drawn after the picture has changed size.
// Needs Playwright and three.js: usage, from a folder with both in node_modules:  node <repository>/tests/graphics.mjs [1|2|3]   (one part; each takes about a minute)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const need = createRequire(process.cwd() + '/'), { chromium } = need('playwright'), three = path.join(path.dirname(need.resolve('three')), '..'), root = process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), bad = [], RELEASE = +/const RELEASE = (\d+)/.exec(fs.readFileSync(path.join(root, 'main.js'), 'utf8'))[1], part = process.argv[2];
const check = (name, ok, detail = '') => { console.log((ok ? '  ok   ' : '  FAIL ') + name, detail); if (!ok) bad.push(name); };
const T = { '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); fs.readFile(path.join(root, u === '/' ? 'index.html' : u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(u)] || (u === '/' ? 'text/html' : 'application/octet-stream') }); r.end(d); }); });
await new Promise(ok => srv.listen(0, ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function visit(save, look) {   // a first visit with this record in the browser; few frames, or drawing them in software leaves no time for loading
  const ctx = await b.newContext({ viewport: { width: 400, height: 530 } }), logs = [], p = await ctx.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', e => logs.push(e.message)); p.on('console', m => { if (/INVALID_FRAMEBUFFER/.test(m.text()) || m.type() === 'error' && !/404|ERR_/.test(m.text())) logs.push(m.text().slice(0, 300)); });
  await ctx.route('https://cdn.jsdelivr.net/npm/three@0.181.0/**', r => r.fulfill({ path: path.join(three, r.request().url().split('three@0.181.0/')[1].split('?')[0]), contentType: 'text/javascript' }));
  await ctx.addInitScript(s => { localStorage.setItem('aviator.save.v2', s); window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 400); }, JSON.stringify({ name: 'Test', opened: true, walked: true, seen: true, ack: true, rel: RELEASE, tab: 'free', ...save }));
  await p.goto(`http://127.0.0.1:${srv.address().port}/?offline`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction("window.__up && document.getElementById('loading').classList.contains('done')");
  await look(p, { saved: () => p.evaluate("JSON.parse(localStorage.getItem('aviator.save.v2'))"), foot: () => p.evaluate("document.getElementById('foot').innerText.match(/Graphics (.*?)(?=\\s*Release)/s)?.[1]"), open: () => p.evaluate("!document.getElementById('sheet').hidden && /Performance/.test(document.getElementById('sheetBody').innerText)"),
    click: (box, text) => p.evaluate(([box, text]) => { const e = [...document.querySelectorAll(box + ' button')].find(e => e.textContent.trim() === text); if (!e) throw Error('no button ' + text); e.click(); }, [box, text]) });
  check('no errors', !logs.length, logs.slice(0, 4).join('\n')); await ctx.close();
}
try {
  if (!part || part === '1') await visit({ quality: 'ultra' }, async (p, { saved, foot, open, click }) => {
    check('a saved Ultra nobody is known to have chosen becomes Auto', /^Auto, now (?!Ultra)/.test(await foot()), await foot());
    await p.evaluate("document.querySelector('#foot button').click()"); check('the word Graphics under the menu opens the setting', await open()); await p.evaluate("document.getElementById('sheetBack').click()");
    await p.evaluate("document.getElementById('fly').click()"); await p.waitForFunction("document.body.classList.contains('flying') && document.getElementById('loading').classList.contains('done')"); await p.keyboard.press('KeyP', { delay: 1500 }); await p.waitForFunction("!document.getElementById('panel').hidden");
    await click('#cardRow', 'Graphics'); check('the pause card has a Graphics button that opens it', await open()); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    await click('#sheetBody', 'Low'); await p.evaluate("document.getElementById('sheetBack').click()"); check('what is chosen in flight is on the pause card', /Graphics: Low/.test(await p.evaluate("document.getElementById('cardStats').textContent")));
    await p.evaluate("document.getElementById('snd').click()"); await click('#sheetTabs', 'Graphics'); await click('#sheetBody', 'Ultra'); const s = await saved(); check('Ultra chosen by hand is saved as such', s.quality === 'ultra' && s.ultra === true);
  });
  if (!part || part === '2') await visit({ quality: 'ultra', ultra: true }, async (p, { saved, foot, click }) => {
    check('Ultra chosen by hand is kept on the next visit', await foot() === 'Ultra', await foot());
    await p.evaluate("document.querySelector('#foot button').click()"); await click('#sheetBody', 'Auto'); await p.evaluate("document.getElementById('sheetBack').click()"); check('back to Auto leaves Ultra at once', /^Auto, now (?!Ultra)/.test(await foot()), await foot());
    await p.waitForFunction("localStorage.getItem('aviator.pace')"); const pace = JSON.parse(await p.evaluate("localStorage.getItem('aviator.pace')")); check('and Auto then settles on a size that can be drawn', pace[1] > 0.3 && pace[0] < 3, JSON.stringify(pace));
  });
  if (!part || part === '3') await visit({ quality: 'medium' }, async p => {   // on the runway the sea's mirror is drawn before the world: with a depth picture of the old size nothing was drawn at all (caught by `no errors`)
    await p.evaluate("document.getElementById('fly').click()"); await p.waitForFunction("document.body.classList.contains('flying') && document.getElementById('loading').classList.contains('done')");
    for (const s of [[520, 640], [360, 480]]) { await p.setViewportSize({ width: s[0], height: s[1] }); await p.waitForTimeout(6000); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); }
  });
} finally { await b.close(); srv.close(); }
console.log(bad.length ? bad.length + ' failed' : 'all passed'); process.exit(bad.length ? 1 : 0);
