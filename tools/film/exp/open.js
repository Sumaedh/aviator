const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const T = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.jpg': 'image/jpeg' };
exports.open = async (o = {}) => {
  const root = o.root || process.env.ROOT || require('path').join(__dirname, '../../..');
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(root, u); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(k => srv.listen(0, k)); const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(o.args || [])] });
  const ctx = await b.newContext({ viewport: { width: o.w || 1024, height: o.h || 576 }, deviceScaleFactor: o.dpr || 1, ...(o.ctx || {}) });
  await ctx.route('https://cdn.jsdelivr.net/npm/three@0.181.0/**', r => { const p = r.request().url().split('three@0.181.0/')[1].split('?')[0]; r.fulfill({ path: path.join(path.dirname(require.resolve('three', { paths: [process.cwd()] })), '..', p), contentType: 'text/javascript' }); });
  if (o.init) await ctx.addInitScript(o.init); const p = await ctx.newPage(), logs = []; p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text())) logs.push(m.type() + ': ' + m.text().slice(0, 1500)); }); p.on('pageerror', e => logs.push('PAGEERROR ' + e.stack));
  await p.goto(`http://127.0.0.1:${port}/${o.page || "index.html"}?test=1${o.q || ''}`); await p.waitForFunction('window.__ready === true', null, { timeout: 120000 }).catch(e => { console.log(logs.join('\n')); throw e; });
  return { p, b, logs, close: async () => { await b.close(); srv.close(); } };
};
exports.shot = async (p, f) => { const u = await p.evaluate('__jpg()'); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); };
