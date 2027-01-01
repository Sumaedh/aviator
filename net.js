// Online play: carries small messages between the players in a room.
// On the website the messages travel browser to browser (WebRTC, set up through the free PeerJS service); the player who
// opens the room relays for everyone. With ?net=local they travel between tabs of one browser instead, which is how it is tested.
const PEERJS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js', PEERJS_HASH = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';   // the browser refuses the file if it is not exactly this one
const SEATS = 7;   // guests in a room, besides the host
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.integrity = PEERJS_HASH; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => no(new Error('Could not load the networking library. Check your connection.')); document.head.append(s); });

// What a guest may say. The host stamps each message with the connection it came through, so nobody can speak for another player or close the room.
const GUEST = new Set(['me', 's', 'hit', 'msl', 'dead', 'leave']);

// Returns { id, host, send(msg), close() }. A message goes out under the sender's own id unless it names another (`f`: the host's computer pilots, bots.js). `on` gets every message from the others as { f: sender id, t: type, ... }.
export async function joinRoom(code, { host, local, on }) {
  const room = 'aviator-room-' + code;
  if (local) {
    const id = Math.random().toString(36).slice(2, 10), bc = new BroadcastChannel(room); bc.onmessage = e => on(e.data);
    return { id, host, send(m) { m.f ??= id; bc.postMessage(m); }, close() { bc.close(); } };
  }
  if (!window.Peer) await script(PEERJS);
  return new Promise((ok, no) => {
    let done = false; const fail = why => { if (!done) { done = true; try { peer.destroy(); } catch { /* already gone */ } no(new Error(why)); } };
    const peer = host ? new window.Peer(room) : new window.Peer(), conns = new Map();
    const timer = setTimeout(() => fail(host ? 'Could not reach the matchmaking service. Try again in a moment.' : 'No room with that code answered. Check the code, and that the host is still in the game.'), 15000);
    peer.on('error', e => fail(e.type === 'unavailable-id' ? 'That room code is already in use. Pick another, or join it instead.' : e.type === 'peer-unavailable' ? 'No room with that code. Check the code with the host.' : 'Connection problem: ' + (e.type || e.message)));
    const api = { host, send(m) { m.f ??= peer.id; for (const c of conns.values()) if (c.open) c.send(m); }, close() { clearTimeout(timer); try { peer.destroy(); } catch { /* already gone */ } } };
    peer.on('disconnected', () => { if (done && !peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch { /* destroyed meanwhile */ } }, 1500); });   // the link to the matchmaking service drops now and then: without it nobody new can find the room
    peer.on('open', id => { api.id = id;
      if (host) { done = true; clearTimeout(timer); ok(api);
        peer.on('connection', c => { if (conns.size >= SEATS) { c.on('open', () => c.close()); return; } c.on('open', () => conns.set(c.peer, c));
          c.on('data', m => { if (!m || typeof m !== 'object' || !GUEST.has(m.t) || !conns.has(c.peer)) return; m.f = c.peer; on(m); for (const o of conns.values()) if (o !== c && o.open) o.send(m); });           // the host passes every message on to the others
          c.on('close', () => { conns.delete(c.peer); const bye = { f: c.peer, t: 'leave' }; on(bye); for (const o of conns.values()) if (o.open) o.send(bye); }); });
      } else { const c = peer.connect(room, { reliable: true, serialization: 'json' });
        c.on('open', () => { conns.set(room, c); done = true; clearTimeout(timer); ok(api); }); c.on('data', on); c.on('close', () => on({ f: room, t: 'closed' })); c.on('error', () => fail('Could not connect to the host.')); } });
  });
}
