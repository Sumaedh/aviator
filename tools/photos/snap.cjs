// One-off: takes the family photographs of assets/home/photos.webp. Needs plates shot from the game, the figures of tools/people.py (father, boy, girl) and the paths of the machine it was made on; then chart.py, then photos.py.
const { open } = require('./lib'), fs = require('fs'); (async () => { const s = await open({ page: '_snap.html', w: 768, h: 1024 }); const J = {
 family: ['family', { fov: 25, cam: [[.05, 1.5, 4.6], [.05, 1.18, 0]], from: [2.5, 4, 4], who: [['father', 'stand', .1, -.1, 4, 0, 3, [0, 1.5, 5]], ['girl', 'stand', -.42, .35, 12, 0, 1, [0, 1.4, 5]], ['boy', 'stand', .42, .42, -14, 0, 2, [0, 1.4, 5]]] }],
 dad: ['dad', { fov: 40, cam: [[.35, 1.72, 2.6], [-.1, 1.42, 0]], from: [-4, 1.6, -.5], sun: 0xffc890, sky: 0xd8cdbb, fill: 1.3, key: 4, rail: 2.05, who: [['father', 'stand', -.15, .0, 168, 0, 5]] }],
 boy: ['boy', { fov: 24, cam: [[0, .95, 3.9], [.12, .72, 0]], from: [-2.5, 4, 3.5], who: [['boy', 'stand', -.12, 0, 10, 0, 4, [0, 1.2, 5]]], kite: [.4, .02, .12, -.25, -.12] }],
 boat: ['boat', { fov: 32, cam: [[0, 1.7, 21], [0, 1.72, 0]], from: [-6, 3, 1], sun: 0xffc890, sky: 0xd9cbbd, fill: 1.3, boat: [-.4, .05, 0, .5, .04] }] };
 for (const n of process.argv[2] ? process.argv[2].split(',') : Object.keys(J)) { const u = await s.p.evaluate(([a, b]) => snap(a, b), J[n]); fs.writeFileSync(`/home/user/work/out/sn_${n}.jpg`, Buffer.from(u.split(',')[1], 'base64')); }
 console.log(s.logs.slice(0, 5).join('\n')); await s.close(); })().catch(e => { console.log(String(e).slice(0, 800)); process.exit(1); });
