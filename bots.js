// Computer pilots in an online room. Whoever opened the room flies them on their own machine; to everybody else they are players like any other:
// the same messages under an id of their own (the host's, a '#' and a number), so nobody but the host needs to know more about them.
const SEATS = 4, BACK = 6, HOME = { x: 2000, y: 2400, z: -14000 }, FAR = 9000, STALE = 40, FRESH = 12, MORE = 20, MEND = 15;   // the room is filled up to this many; seconds until one that was shot down is back. An even duel between two of them drifted 40 km away and never ended: nobody goes after anybody more than FAR metres from the middle, and after STALE seconds on somebody he looks for someone else. Guns are full again after FRESH seconds and a missile comes back after MORE, as they do for people in Assisted. One shot half to pieces could hardly climb and crept about low down for the rest of the day: whoever has not been hit for MEND seconds mends, 4% a second
const WHO = [['Tern', 'veteran', 'arctic'], ['Skua', 'ace', 'desert'], ['Plover', 'veteran', 'standard']];   // each on a side of its own: everyone for themselves
const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;

/** `host`: the id of whoever opened the room. `send(message)`, `spawn(n)` a place to start from, `arm(ac, skill)` what he carries, `added(ac)` and `gone(ac)` for the picture. */
export function createBots(battle, { host, send, spawn, arm, added, gone }) {
  const all = [], out = o => Math.hypot(o.pos.x - HOME.x, o.pos.z - HOME.z) > FAR; let n = Math.floor(Math.random() * 12), soon = 0, slow = 0;
  const up = B => { const s = spawn(n++), ac = B.ac; ac.reset(); ac.wreckDone = false; ac.place(s.x, s.y, s.z, s.heading, ac.spec.jet ? 230 : 115); arm(ac, B.skill); ac.target = B.on = B.stale = null; B.back = BACK; B.secs = B.dry = B.bare = B.calm = 0; B.hp = ac.hp; };
  const hello = B => send({ f: B.id, t: 'me', n: B.name, k: B.ac.key, sc: B.ac.scheme, kills: B.ac.kills, deaths: B.deaths });
  const join = (i, keys) => { const [who, skill, scheme] = WHO[i], B = { i, id: `${host}#${i}`, name: who + ' (AI)', skill, deaths: 0 };
    B.ac = Object.assign(battle.addAircraft(keys[i % keys.length], 2 + i, { skill, name: B.name }), { bot: true, netId: B.id, scheme }); B.ac.aimHelp = B.ac.spec.jet ? 0 : 0.03;   // guns alone: without the help a person has on keys in Assisted they hit nobody all day
   ; B.ac.ai.patrol = HOME;
    B.ac.ai.rate = (o, far) => { if (o === B.stale || out(o) || out(B.ac)) return Infinity; for (const x of all) if (x !== B && x.ac.alive && x.ac.target === o) far += 2500; return o.bot ? far : far * 0.6; };   // rather a person than one of their own, but not all of them at once
    up(B); all.push(B); added(B.ac); hello(B); };
  return {
    all, find: id => all.find(B => B.id === id),
    /** One step of the rules. `people`: how many persons are here. `keys`: the aircraft to choose from. */
    step(dt, people, keys) {
      for (const B of all) { const ac = B.ac; if (!ac.alive) { if ((B.back -= dt) <= 0) up(B); continue; }
        if (ac.target !== B.on) { B.on = ac.target; B.secs = 0; } else if (B.on && (B.secs += dt) > STALE) { B.stale = B.on; ac.target = null; ac.ai.think = 0; }
        if (ac.hp < B.hp) B.calm = 0; else if ((B.calm += dt) > MEND) ac.hp = Math.min(ac.spec.hp, ac.hp + ac.spec.hp * 0.04 * dt); B.hp = ac.hp;
        if (ac.ammo < 1 && (B.dry += dt) > FRESH) { ac.ammo = ac.spec.gun.ammo; B.dry = 0; } if (ac.spec.stores.aam && !ac.stores.aam && (B.bare += dt) > MORE) { ac.stores.aam = 1; B.bare = 0; } }
      if ((soon -= dt) <= 0) { soon = 1 / 15; for (const B of all) { const a = B.ac; send({ f: B.id, t: 's', p: a.pos.toArray().map(r1), q: a.quat.toArray().map(r3), v: a.vel.toArray().map(r1), a: [r1(a.thr), r1(a.ab), r1(a.gear), r1(a.g), (a.alive ? 1 : 0) | (a.trigger.gun && a.ammo > 0 ? 2 : 0) | (a.trigger.flare ? 4 : 0)] }); } }
      if ((slow -= dt) <= 0) { slow = 1; all.forEach(hello); const want = Math.min(WHO.length, Math.max(0, SEATS - people));   // one comes or goes a second, as people leave or join
        if (all.length < want) join([0, 1, 2].find(i => !all.some(B => B.i === i)), keys); else if (all.length > want) { const B = all.pop(); gone(B.ac); send({ f: B.id, t: 'leave' }); } }
    },
    /** One of them is down (`by`: the id of whoever did it). Everybody is told, as a player tells it of himself. */
    down(ac, by, how) { const B = all.find(x => x.ac === ac); if (B) { B.deaths++; send({ f: B.id, t: 'dead', by, how }); } },
  };
}
