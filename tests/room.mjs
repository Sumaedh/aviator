// The room's relay, with a stand-in for the networking library: honest messages get through, and a guest cannot speak for others, close the room or overfill it.
import assert from 'node:assert/strict';
const on = () => { const h = {}; return { on(e, f) { h[e] = f; }, fire(e, ...a) { h[e]?.(...a); } }; };
let host; globalThis.window = { Peer: class { constructor(id) { Object.assign(this, on(), { id }); host = this; setTimeout(() => this.fire('open', id)); } destroy() {} } };
const { joinRoom } = await import('../net.js');
const got = [], api = await joinRoom('ABCD', { host: true, on: m => got.push(m) });
const guest = id => { const c = Object.assign(on(), { peer: id, open: true, sent: [], shut: false, send(m) { this.sent.push(m); }, close() { this.shut = true; } }); host.fire('connection', c); c.fire('open'); return c; };
const a = guest('a'), b = guest('b');
a.fire('data', { f: 'a', t: 'me', n: 'Ann' }); assert.equal(got.at(-1).n, 'Ann'); assert.deepEqual(b.sent, [{ f: 'a', t: 'me', n: 'Ann' }]); assert.equal(a.sent.length, 0);
a.fire('data', { f: 'b', t: 'leave' }); assert.equal(got.at(-1).f, 'a', 'stamped with its own id');
const n = got.length, m = b.sent.length; for (const bad of [{ f: 'x', t: 'closed' }, null, 'hi', { t: 'nope' }]) a.fire('data', bad); assert.equal(got.length, n); assert.equal(b.sent.length, m, 'nothing bad is passed on');
for (let i = 0; i < 5; i++) assert.equal(guest('g' + i).shut, false); const late = guest('late'); assert.equal(late.shut, true, 'the ninth player is turned away'); late.fire('data', { t: 'me', n: 'Late' }); assert.equal(got.length, n);
api.send({ t: 's' }); assert.equal(b.sent.at(-1).f, 'aviator-room-ABCD'); a.fire('close'); assert.deepEqual(got.at(-1), { f: 'a', t: 'leave' });
console.log('room: ok');
