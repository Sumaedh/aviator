# Aviator: Air Combat

Browser flight combat game: 2 original jets and 2 propeller fighters, a six-degree-of-freedom flight model, dogfights, ground attack, runway and carrier operations, wingmen, 35 levels with medals, a paint shop, and online dogfights. Plain ES modules on three.js r181, no build step. Live at https://sumaedh.github.io/aviator/ (GitHub Pages serves the `main` branch of Sumaedh/aviator).

## Run and test

```
python3 -m http.server 8000        # then open http://localhost:8000
npm install three@0.181.0          # only needed for the node tests below
node tests/flight.mjs              # flight model: trim, top speed, turn, takeoff, landing, catapult, wire, spin. Must print "all passed"
node tests/handsoff.mjs            # stick released in a dive: every aircraft must level out ("all passed")
node tests/fights.mjs              # AI-versus-AI dogfights: prints kills. Jets end by missile; an even propeller duel can run out the clock
node tests/trace.mjs swift land    # one flight second by second (hi|turn|cat|to|land|spin|stall); tests/duel.mjs does the same for a duel
```

Browser test hook: `index.html?test=1` stops the draw loop and exposes `__fly({tab:'campaign'|'free'|'online', event, level, sub:'free'|'instant', aircraft, time, start, enemies, wingmen, skill})`,
`__adv(seconds, auto)` (auto = an AI flies the player's aircraft), `__jpg()` (draws one frame, returns a JPEG data URL), `__player()`, `__mission()`, `__battle`, `__save`, `__events`, `__online(host, room)`, `__net()`, `__pad` (the on-screen stick and throttle: set `x`, `y`, `thr`), `__cur` (the free pointer), `__scheme()`. `&quality=0|1|2` pins quality. `&net=local` carries online messages between tabs of one browser (BroadcastChannel) instead of WebRTC: open two tabs to test online play.

## Files

- `terrain.js` world shape. **One height function written twice** (JavaScript for physics, GLSL for drawing). Change both together or collisions stop matching the picture. Also runway, apron, carrier and bridge positions.
- `sim.js` flight physics. `design()` turns a few measurements into lifting surfaces, inertia and gear; `Aircraft.sub()` is one physics step: `engine` -> `controls` (fly-by-wire, or direct for Realistic propeller aircraft) -> `aero` (per-surface lift and drag) -> `ground` (spring gear, tyres, catapult, wire). `steer()` is used by AI and mouse aim.
- `battle.js` guns, missiles, rockets, bombs, flares, ground units, AI pilots (`pilot()`), events for the front end. No drawing. `battle.net` is set while online: `hurt()` then sends hits on remote players instead of applying them.
- `missions.js` `EVENTS` (5 groups of 7 levels), `SANDBOX`, objective checks, par times (`pars`, `medalFor`). Each level works in both eras; the player's aircraft picks the era.
- `net.js` rooms: PeerJS (WebRTC, host relays) or BroadcastChannel. `main.js` holds the game protocol (`netMsg`, `netStep`): each player simulates their own aircraft and decides their own hits.
- `gfx.js` renderer, sky, shared haze (`applyAir`), raymarched clouds, bloom, lens pass. `world.js` terrain and sea shaders, bases, carrier, bridge, town, trees, ground units.
- `models.js` aircraft built from cross-sections and airfoil wings, painted skins (`SCHEMES`), moving parts. Wheels are drawn from `SPECS[key].wheels`, so they always match the physics.
- `fx.js` particles, tracers, missiles. `hud.js` 2D head-up display. `audio.js` synthesised sound. `main.js` loop, controls, camera, menus, save file (`localStorage` key `aviator.save.v2`), online play. Control schemes (`scheme()`): `mouse` (locked pointer), `pointer` (free pointer as a stick, for touchpads), `touch` (on-screen stick), `keys`; `auto` follows the last pointing device used. The on-screen buttons in `index.html` (`#pad [data-key]`) press the same key codes as the keyboard.
- `index.html` all markup and CSS: top bar, menu pages are built in `drawMenu()`, on-screen controls, result card. Local modules are listed in the import map with `?v=dev`; `deploy.sh` stamps a new version at release so browsers never mix old and new files.

## Rules of the codebase

- World: metres, +x east, +y up, -z north, heading 0 = north. Aircraft body: nose -z, up +y, right wing +x. Positive `omega.x` pitches up, positive `omega.y` yaws left, positive `omega.z` rolls left.
- Rules run in fixed 1/60 s steps: `control()` -> `battle.step()` -> `updateMission()`; physics takes two sub-steps inside each. Drawing is per frame. Key toggles go in `switches()` (once per frame), not in `control()`.
- Every material goes through `air()` from `gfx.js`, or sets `fog: false`. Otherwise it has no haze uniforms and renders black at distance.
- No allocations in `battle.step` or `Aircraft.sub` hot paths; reuse the module-level vectors.
- Changing a spec in `sim.js`: rerun `tests/flight.mjs`. The control law is tuned against the airframes, and a tail-dragger that ground-loops shows up there first.
- The Claude artifact copy: scripts only from cdn.jsdelivr.net/npm, cdnjs or unpkg; no fetch to other hosts; WebRTC is refused there, so online play only works on the website.
- No film or real-aircraft names, callsigns or likenesses: the aircraft are original designs.

## State of the work

Checked in headless Chrome (software rendering): page loads without errors, all 35 levels start in both eras with an AI flying, keyboard takeoff from runway and carrier, menu pages render, a level can be won and the medal and coins are saved, two tabs can join a room, see each other, shoot each other down and respawn; takeoff with the on-screen stick and throttle on a phone-sized touch viewport, on-screen buttons, and point-to-fly, all driven by script. Node tests pass. The live site loads without console errors in the owner's desktop browser (Intel integrated graphics).

Not checked: nobody has played it by hand. Online play over the real internet (PeerJS) has not been exercised, only the two-tab path. Real fingers on a real phone, frame rate on any real device, mouse aim under pointer lock, gamepad input, sound, par times (set by estimate, not by flying them) and Realistic mode have not been tried by a person.

Known weak spots: aircraft and buildings are generated from code, not scanned or modelled assets; AI does not attack ground targets; no rudder or aerobatics on the touch and point-to-fly schemes (they fly toward where the stick points); carrier does not move; no terrain collision for missiles' line of sight; no bots online; an even AI propeller duel can last minutes.
