// The opening film as a new player meets it: the loading screen asks for a click long before the game is there, the film plays while it loads, each line comes at its place in the film and goes again,
// it cannot be left the first time, and it ends in the menu. Without the file, and with one that stops half way, the lines are said over the duel behind the menu.
// Until REEL in film.js names a file, one is needed here: FILM=<an mp4 of 47 s>.
// Needs Playwright and three.js: usage, from a folder with both in node_modules:  node <repository>/tests/opening.mjs [1|2|3|4]   (one part; about two minutes each)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const need = createRequire(process.cwd() + '/'), { chromium } = need('playwright'), three = path.join(path.dirname(need.resolve('three')), '..'), root = process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), bad = [], part = process.argv[2];
const [W, H] = (process.env.SIZE || '640x268').split('x').map(Number), { CUES } = await import(path.join(root, 'film.js')), INTRO = eval(/const INTRO = (\[\[[\s\S]*?\]\]);/.exec(fs.readFileSync(path.join(root, 'main.js'), 'utf8'))[1]);
const check = (name, ok, detail = '') => { console.log((ok ? '  ok   ' : '  FAIL ') + name, detail); if (!ok) bad.push(name); };
const T = { '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
let film = 'whole'; const REEL = 'assets/film/opening.mp4';
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = u.endsWith(REEL) && process.env.FILM || path.join(root, u === '/' ? 'index.html' : u);
  fs.readFile(f, (e, d) => { if (u.endsWith('/film.js')) d = Buffer.from(String(d).replace("REEL = ''", `REEL = '${REEL}'`)); const head = { 'content-type': T[path.extname(f)] || 'application/octet-stream' }; if (e || (film === 'none' && u.endsWith('.mp4'))) { r.writeHead(404); return r.end(); }
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), a = m ? +m[1] : 0, z = m?.[2] ? +m[2] : d.length - 1; r.writeHead(m ? 206 : 200, { ...head, 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m && { 'content-range': `bytes ${a}-${z}/${d.length}` }) });
    if (film === 'half' && u.endsWith('.mp4')) return r.write(d.subarray(a, Math.max(a, d.length * 0.4)));   // the rest never comes
    r.end(d.subarray(a, z + 1)); }); });
await new Promise(ok => srv.listen(0, ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function visit(look, saved) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < H, isMobile: W < H }), logs = [], p = await ctx.newPage(); p.setDefaultTimeout(120000); p.on('pageerror', e => logs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|ERR_/.test(m.text())) logs.push(m.text().slice(0, 300)); });
  await ctx.route('https://cdn.jsdelivr.net/npm/three@0.181.0/**', r => r.fulfill({ path: path.join(three, r.request().url().split('three@0.181.0/')[1].split('?')[0]), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.addInitScript(() => { let up; Object.defineProperty(window, '__up', { get: () => up, set: v => { up = v; window.__upAt ??= performance.now(); } }); document.addEventListener('playing', () => { window.__playAt ??= performance.now(); }, true); const f = window.requestAnimationFrame; window.requestAnimationFrame = g => document.querySelector('#film video')?.currentTime > 0 ? f(g) : setTimeout(() => g(performance.now()), 300); });
  if (saved) await ctx.addInitScript(s => localStorage.setItem('aviator.save.v2', s), JSON.stringify(saved));
  await p.goto(`http://127.0.0.1:${srv.address().port}/?offline`, { waitUntil: 'commit' });
  await look(p); check('no errors', !logs.length, logs.slice(0, 4).join('\n')); await ctx.close();
}
const asks = async p => { await p.waitForFunction("document.getElementById('loadGo')?.hidden === false"); check('the loading screen asks for a click before the game is there', await p.evaluate("!window.__up")); }, loaded = p => p.waitForFunction("window.__up && document.getElementById('loading').classList.contains('done')");
// what is on the screen, five times a second, until the opening is over. Asked inside a frame: between two of them the words still have the last one's opacity, and that can be seconds old while the game loads. `late`: how old the frame itself is when it answers, half a second on a busy machine, so a line may still be up that long after its end
const watch = async (p, most, every) => { const seen = [], from = Date.now(); let last = null; while (Date.now() - from < most * 1000) { const s = await p.evaluate("new Promise(ok => requestAnimationFrame(ok)).then(() => (v => ({ on: !window.__up || !document.getElementById('loading').classList.contains('done') || document.body.classList.contains('intro'), t: v ? v.currentTime : -1, late: (performance.now() - document.timeline.currentTime) / 1000, lit: !!document.querySelector('#film.on'), bars: document.body.classList.contains('walk'), said: [...document.querySelectorAll('#film.on p')].filter(p => getComputedStyle(p).opacity > 0.5).map(p => p.textContent).join(' + ') || (document.getElementById('cap').hidden ? '' : document.getElementById('capText').textContent) }))(document.querySelector('#film video')))"); s.w = (Date.now() - from) / 1000; seen.push(s); if (every) await every(s, last); last = s; if (!s.on) break; await p.waitForTimeout(150); } return seen; };
const lines = seen => seen.filter((s, i) => s.said && s.said !== seen[i - 1]?.said);
check('the words in the film are the lines of the opening', CUES.map(l => l[2]).join(' ') === INTRO.map(l => l[1]).join(' '));
try {
  if (!part || part === '1') { film = 'whole'; await visit(async p => {
    await asks(p); await p.waitForTimeout(700); check('it waits for the click', await p.evaluate("document.querySelector('#film video').currentTime") === 0);
    await p.mouse.click(W / 2, H / 2); let shot = 0; const shots = [4, 13, 22, 30, 40, 44.5];
    const seen = await watch(p, 110, async s => { if (process.env.SHOT && s.t > shots[shot]) await p.screenshot({ path: `${process.env.SHOT}_${shots[shot++]}.png` }); if (s.t > 6 && s.t < 6.4) await p.keyboard.press('Escape'); });
    if (process.env.LIST) console.log(seen.filter((s, i) => s.said !== seen[i - 1]?.said).map(s => s.t.toFixed(1) + ' ' + s.said.slice(0, 24)).join('\n'));
    check('it plays before the game is there', await p.evaluate('window.__playAt < window.__upAt')); const L = seen.filter(s => s.said && s.t >= 0);   // looked at whenever the page answers, which it does not while it loads
    check('every piece of a line comes alone, at its place in the film', new Set(L.map(s => s.said)).size > 2 && L.every(s => CUES.some(c => c[2] === s.said && s.t > c[0] - 0.4 && s.t - s.late < c[1] + 0.4)), new Set(L.map(s => s.said)).size + ' of ' + CUES.length + ' seen');
    const gaps = seen.filter(s => s.t > 0.1 && CUES.every(c => s.t < c[0] - 0.05 || s.t > c[1] + 0.3)); check('nothing is written between the lines', gaps.length > 0 && gaps.every(s => !s.said), gaps.map(s => s.t.toFixed(1)).slice(0, 12).join(' ')); check('Escape does not end it the first time', seen.some(s => s.t > 40)); check('the picture is shown', seen.filter(s => s.lit && s.t > 0).length > seen.filter(s => s.t > 0).length * 0.9);
    const end = seen.at(-1); check('it ends in the menu', !end.on, end.w.toFixed(1) + ' s'); await p.waitForTimeout(1500); check('and leaves nothing behind', await p.evaluate("!document.getElementById('film') && !document.getElementById('menu').hidden && document.getElementById('cap').hidden && JSON.parse(localStorage.getItem('aviator.save.v2')).opened === true"));
  }); }
  if (!part || part === '2') { film = 'none'; await visit(async p => {
    await loaded(p); await p.waitForTimeout(1000); await p.mouse.click(W / 2, H / 2); const seen = await watch(p, 110), L = lines(seen); check('without the file all five lines are said over the duel', L.length === 5 && seen.at(-2).bars && !seen.at(-1).on, L.map(s => s.w.toFixed(1)).join(' '));
  }); }
  if (!part || part === '3') { film = 'half'; await visit(async p => {
    await asks(p); await p.mouse.click(W / 2, H / 2); const seen = await watch(p, 200), L = lines(seen), stop = seen.findLast(s => s.t >= 0); if (process.env.LIST) for (const l of L) console.log(l.w.toFixed(1), l.t, l.said);
    const begun = i => CUES.find(c => INTRO[i][1].startsWith(c[2]))[0] < stop.t, after = seen.slice(seen.indexOf(stop) + 1), duel = lines(after).map(s => s.said.trim()).filter(t => t !== stop.said);   // a line the film had begun is not said again, the others are said whole, in their order
    check('a film that stops gives way to the duel, and no line is lost or said twice', stop.t > 5 && stop.t < 40 && !seen.at(-1).on && JSON.stringify(duel) === JSON.stringify(INTRO.filter((l, i) => !begun(i)).map(l => l[1])), `stopped at ${stop.t.toFixed(1)}, then ${duel.length} lines`);
  }); }
  if (!part || part === '4') { film = 'whole'; await visit(async p => {   // whoever saw the old opening: the card of what is new offers the film, and a second showing can be left
    await loaded(p); const go = p.locator('#cardRow button', { hasText: 'Watch the new opening' }); await go.waitFor(); await go.click();
    const seen = await watch(p, 40, async s => { if (s.t > 3) await p.keyboard.press('Escape'); }); check('a returning player is offered the film, and it plays', seen.some(s => s.t > 1 && s.lit), seen.length + ' looks');
    check('Escape ends a second showing', !seen.at(-1).on && seen.every(s => s.t < 20)); await p.waitForTimeout(1500); check('and leaves the menu', await p.evaluate("!document.getElementById('film') && !document.getElementById('menu').hidden && document.getElementById('panel').hidden"));
  }, { name: 'Wren', opened: true, walked: true, ack: true, rel: 1 }); }
} finally { await b.close(); srv.close(); }
console.log(bad.length ? bad.length + ' failed' : 'all passed'); process.exit(bad.length ? 1 : 0);
