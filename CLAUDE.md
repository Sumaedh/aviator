# Aviator: Air Combat

Browser flight combat game: 2 original jets and 2 propeller fighters, a six-degree-of-freedom flight model, dogfights, ground attack, runway and carrier operations, wingmen, 35 levels with medals, a paint shop, and online dogfights. Plain ES modules on three.js r181, no build step. Live at https://sumaedh.github.io/aviator/ (GitHub Pages serves the `main` branch of Sumaedh/aviator).

## Run and test

```
python3 -m http.server 8000        # then open http://localhost:8000
npm install three@0.181.0          # only needed for the node tests below
node tests/flight.mjs              # flight model: trim, top speed, turn, takeoff, landing, catapult, wire, spin. Must print "all passed"
node tests/handsoff.mjs            # stick released in a dive: every aircraft must level out ("all passed")
node tests/fights.mjs              # AI-versus-AI dogfights: prints kills. Jets end by missile; an even propeller duel can run out the clock
node tests/shadows.mjs             # mountain shadows: the one-sweep method in gfx.js must agree with marching a ray to the sun ("all passed")
node tests/trace.mjs swift land    # one flight second by second (hi|turn|cat|to|land|spin|stall); tests/duel.mjs does the same for a duel
```

Browser test hook: `index.html?test=1` stops the draw loop and exposes `__fly({tab:'campaign'|'free'|'online', event, level, sub:'free'|'instant', aircraft, time, start, enemies, wingmen, skill})`,
`__adv(seconds, auto)` (auto = an AI flies the player's aircraft), `__jpg()` (draws one frame, returns a JPEG data URL), `__player()`, `__mission()`, `__battle`, `__save`, `__events`, `__online(host, room)`, `__net()`, `__pad` (the on-screen stick and throttle: set `x`, `y`, `thr`; `y` negative pulls back), `__cur` (the free pointer), `__scheme()`, `__view('chase'|'cockpit')`. A still frame (`__jpg()`, `dt` 0) snaps the sun's lens glare on, so captures show what a player sees. `&quality=0|1|2` pins quality. `&net=local` carries online messages between tabs of one browser (BroadcastChannel) instead of WebRTC: open two tabs to test online play.

## Files

- `terrain.js` world shape. **One height function written twice** (JavaScript for physics, GLSL for drawing). Change both together or collisions stop matching the picture. Also runway, apron, carrier and bridge positions.
- `sim.js` flight physics. `design()` turns a few measurements into lifting surfaces, inertia and gear; `Aircraft.sub()` is one physics step: `engine` -> `controls` (fly-by-wire, or direct for Realistic propeller aircraft) -> `aero` (per-surface lift and drag) -> `ground` (spring gear, tyres, catapult, wire). `steer()` is used by AI and mouse aim.
- `battle.js` guns, missiles, rockets, bombs, flares, ground units, AI pilots (`pilot()`), events for the front end. No drawing. `battle.net` is set while online: `hurt()` then sends hits on remote players instead of applying them.
- `missions.js` `EVENTS` (5 groups of 7 levels), `SANDBOX`, objective checks, par times (`pars`, `medalFor`). Each level works in both eras; the player's aircraft picks the era.
- `net.js` rooms: PeerJS (WebRTC, host relays) or BroadcastChannel. `main.js` holds the game protocol (`netMsg`, `netStep`): each player simulates their own aircraft and decides their own hits.
- `gfx.js` renderer, sky, shared haze (`applyAir`), raymarched clouds, bloom, lens pass. Mountain shadows: `castShadows()` redraws one map of the whole world whenever the sun moves (for each spot, the height below which land to sunward blocks the sun); every material reads it through `sunlit()` in the shared fog chunk. The cockpit pass (`stage.pit`): from the cockpit the player's own aircraft sits on layer 1 and is drawn a second time with its own near plane, squeezed into the front 2% of the depth range, with a tight shadow map.
- `world.js` terrain and sea shaders, bases, carrier, bridge, town, trees, ground units. Farmland, hedges, town streets and the airfield road are painted in the terrain shader; `TOWN` is the street grid the houses stand on.
- `models.js` aircraft built from cross-sections and airfoil wings, painted skins (`SCHEMES`), a wear map (gloss and bare metal), moving parts (tailplanes, nozzle petals, stick, throttle). Wheels are drawn from `SPECS[key].wheels`, so they always match the physics. `buildAircraft(..., pit)` builds the player's own aircraft with its cockpit (`cockpit()`): a tub let into the fuselage, panel with a live horizon, glare shield, seat, pilot. The afterburner is a shader (`FLAME`), not a texture.
- `fx.js` particles (lumpy puffs: edge eaten by noise, smoke lit by sun and sky, fire that cools from white to red as it ages), tracers, missiles. `hud.js` 2D head-up display. `audio.js` synthesised sound. `main.js` loop, controls, camera, menus, save file (`localStorage` key `aviator.save.v2`), online play. Control schemes (`scheme()`): `mouse` (locked pointer), `pointer` (free pointer as a stick, for touchpads), `touch` (on-screen stick), `keys`; `auto` follows the last pointing device used. The on-screen buttons in `index.html` (`#pad [data-key]`) press the same key codes as the keyboard.
- `index.html` all markup and CSS: top bar, menu pages are built in `drawMenu()`, on-screen controls, result card. Local modules are listed in the import map with `?v=dev`; `deploy.sh` stamps a new version at release so browsers never mix old and new files.

## Rules of the codebase

- World: metres, +x east, +y up, -z north, heading 0 = north. Aircraft body: nose -z, up +y, right wing +x. Positive `omega.x` pitches up, positive `omega.y` yaws left, positive `omega.z` rolls left.
- Rules run in fixed 1/60 s steps: `control()` -> `battle.step()` -> `updateMission()`; physics takes two sub-steps inside each. Drawing is per frame. Key toggles go in `switches()` (once per frame), not in `control()`.
- Every material goes through `air()` from `gfx.js`, or sets `fog: false`. Otherwise it has no haze uniforms and renders black at distance.
- No allocations in `battle.step` or `Aircraft.sub` hot paths; reuse the module-level vectors.
- Changing a spec in `sim.js`: rerun `tests/flight.mjs`. The control law is tuned against the airframes, and a tail-dragger that ground-loops shows up there first.
- The Claude artifact copy: scripts only from cdn.jsdelivr.net/npm, cdnjs or unpkg; no fetch to other hosts; WebRTC is refused there, so online play only works on the website.
- No film or real-aircraft names, callsigns or likenesses: the aircraft are original designs.
- Whatever reaches the lens pass's contrast curve must be clamped to 0..1 first: above about 1.5 the curve returns negative values (the sun's glare once drew as a black hole).
- Ground detail that depends on the interpolated height or on metre-scale noise fades out with distance (`nearK`, `dCam`): on the coarse far mesh it turns to hatching.

## State of the work

Checked in headless Chrome (software rendering) on 2026-12-28: page loads without errors; all 35 levels start in both eras with an AI flying and draw in chase and cockpit view; the visitor flow with the draw loop running (menu, Fly button, cockpit key, throttle) gives no console errors or warnings; takeoff with the on-screen stick on a phone-sized touch viewport, then a turn seen from the cockpit; keyboard takeoff from the runway (jet and propeller) and a carrier launch; a level won through the game's own damage path, with its medal and coins saved; two tabs can join a room, see each other, shoot each other down and respawn. Node tests pass. Looked at frame by frame: both jets close up, the afterburner, explosions, missile and damage smoke, low passes over land by day, golden hour, dusk and storm, the town, both cockpits, the sun in the lens.

Earlier rounds, not repeated since: the on-screen buttons pressing their keys, point-to-fly, the menu pages.

Not checked: nobody has played it by hand. Online play over the real internet (PeerJS) has not been exercised, only the two-tab path. Real fingers on a real phone, frame rate on any real device (drawing a frame costs about 7% more than before this round, measured in software rendering), mouse aim under pointer lock, gamepad input, sound, par times (set by estimate, not by flying them) and Realistic mode have not been tried by a person.

Known weak spots: aircraft and buildings are generated from code, not scanned or modelled assets; the carrier's island and the hangars are plain blocks; trees are simple firs, drawn within a kilometre of the camera; mountain shadows are resolved to about 115 m and do not fall on clouds; in the cockpit only the horizon display, stick and throttle move, and there is no free look (the head follows the turn, V looks at the target); AI does not attack ground targets; no rudder or aerobatics on the touch and point-to-fly schemes (they fly toward where the stick points); carrier does not move; no terrain collision for missiles' line of sight; no bots online; an even AI propeller duel can last minutes.
