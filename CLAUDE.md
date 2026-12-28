# Aviator: Air Combat

Browser flight combat game: 2 original jets and 2 propeller fighters (sculpted models in `assets/`), a six-degree-of-freedom flight model, dogfights, ground attack, runway and carrier operations, wingmen, 35 levels with medals, a paint shop, and online dogfights. Plain ES modules on three.js r181, no build step. Live at https://sumaedh.github.io/aviator/ (GitHub Pages serves the `main` branch of Sumaedh/aviator).

## Run and test

```
python3 -m http.server 8000        # then open http://localhost:8000
npm install three@0.181.0          # only needed for the node tests below
node tests/flight.mjs              # flight model: trim, top speed, turn, takeoff, landing, catapult, wire, spin. Must print "all passed"
node tests/handsoff.mjs            # stick released in a dive: every aircraft must level out ("all passed")
node tests/fights.mjs              # AI-versus-AI dogfights: prints kills. Jets end by missile; an even propeller duel can run out the clock
node tests/shadows.mjs             # mountain shadows: the one-sweep method in gfx.js must agree with marching a ray to the sun ("all passed")
python3 tests/phone.py <served folder>   # a phone, sideways and upright, with real touch events: stick, runway steering, takeoff, turn, Weapon button ("all passed"). Needs Playwright, Chrome and three.js served locally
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
- `world.js` terrain and sea shaders, bases, carrier, bridge, town, trees, ground units. Farmland, hedges, town streets and the airfield road are painted in the terrain shader; `TOWN` is the street grid the houses stand on. Ground photographs: `loadGround` cuts `assets/ground.webp` into a texture array (`uGround`); `gnd()` in the terrain shader samples a layer at three sizes (60 m, 420 m, 2.6 km per tile) and multiplies the terrain's own colours, so the palette stays where the code puts it.
- `models.js` aircraft built from cross-sections and airfoil wings, painted skins (`SCHEMES`), a wear map (gloss and bare metal), moving parts (tailplanes, nozzle petals, stick, throttle). Wheels are drawn from `SPECS[key].wheels`, so they always match the physics. `buildAircraft(..., pit)` builds the player's own aircraft with its cockpit (`cockpit()`): a tub let into the fuselage, panel with a live horizon, glare shield, seat, pilot. The afterburner is a shader (`FLAME`), not a texture. Modelled airframes (`SKIN`, `loadSkins`, `applySkin`): once `assets/<name>.glb` has loaded it replaces the code-built airframe, which is kept in `parts.frame` and shown again from the cockpit (the model's canopy is solid). Wheels, propeller disc, flames and the cockpit stay code-built; `SKIN[name]` says where the model's nozzles, propeller and wingtips are.
- `assets/` the four fighter models (`<name>.glb`: meshes `hi` and `lo`, meshopt-compressed, WebP textures) and `ground.webp` (8 ground photographs, 1024 px tiles, 2 across). `assets/CREDITS.md` lists sources and licences: the models are CC BY 4.0, so the credit in Settings has to stay. `tools/models.mjs` and `tools/ground.py` rebuild them from the raw files (not in the repository: the raw models are in the owner's PicoBerry account).
- `fx.js` particles (lumpy puffs: edge eaten by noise, smoke lit by sun and sky, fire that cools from white to red as it ages), tracers, missiles. `hud.js` 2D head-up display. `audio.js` synthesised sound. `main.js` loop, controls, camera, menus, save file (`localStorage` key `aviator.save.v2`), online play. Control schemes (`scheme()`): `mouse` (locked pointer), `pointer` (free pointer as a stick, for touchpads), `touch` (on-screen stick), `keys`; `auto` follows the last pointing device used. The on-screen buttons in `index.html` (`#pad [data-key]`) press the same key codes as the keyboard.
- `index.html` all markup and CSS: top bar, menu pages are built in `drawMenu()`, on-screen controls, result card. Local modules are listed in the import map with `?v=dev`; `deploy.sh` stamps a new version at release so browsers never mix old and new files.

- `weapons.js` the weapons as models: one merged, vertex-coloured shape per weapon (`weaponGeo`), used for the stores under the wings (`models.js`, with `hardware()` pylons and rails at `SKIN[name].st` stations) and for rounds in flight (`fx.js`); `Trails` draws smoke as camera-facing ribbons.
- Relief: `tools/terrain.py` (with `tools/erode.c`, `tools/terrain_dump.mjs`) runs droplet erosion on the formula terrain and writes `assets/relief.png` (height change, two bytes per 24 m cell, 5 cm steps) and `assets/relief_n.webp` (normal x, z and sky visibility). `loadRelief()` in `gfx.js` puts the change into `RELIEF.data` (read by `terrainHeight`) and into the `uRelief` texture (read by `terrainH` in GLSL), so physics and picture still agree. Airfields, the town, bridge ends, sea and shore are locked in the bake. Node tests run without it. `?relief=0` flies the plain formula.
- Aircraft clean-up: `tools/models.mjs` calls `tools/paint.py` and `tools/bake.c`: Taubin smoothing, ray-traced occlusion per vertex, then every texel repainted from its place on the aircraft (scheme, markings, panel joints, glass canopy, burnt nozzles). The generated colour and normal textures are no longer used. Build arguments: `peregrine 90 15 0`, `condor 180 19.3 2`, `swift 180 11.2 0`, `marlin 90 12.4 2`.
- Round 5 additions in the flight code: `aimAt()` (mouse-aim instructor, `tests/handling.mjs`), `STORE` weight and drag, `battle.wind()`, proportional-navigation missiles, `gunLine()` aim help. `PLAN.md` and `docs/RESEARCH.md` hold what is still to do and why.

## Rules of the codebase

- World: metres, +x east, +y up, -z north, heading 0 = north. Aircraft body: nose -z, up +y, right wing +x. Positive `omega.x` pitches up, positive `omega.y` yaws left, positive `omega.z` rolls left.
- Rules run in fixed 1/60 s steps: `control()` -> `battle.step()` -> `updateMission()`; physics takes two sub-steps inside each. Drawing is per frame. Key toggles go in `switches()` (once per frame), not in `control()`.
- Every material goes through `air()` from `gfx.js`, or sets `fog: false`. Otherwise it has no haze uniforms and renders black at distance.
- No allocations in `battle.step` or `Aircraft.sub` hot paths; reuse the module-level vectors.
- Changing a spec in `sim.js`: rerun `tests/flight.mjs`. The control law is tuned against the airframes, and a tail-dragger that ground-loops shows up there first.
- The Claude artifact copy: scripts only from cdn.jsdelivr.net/npm, cdnjs or unpkg; no fetch to other hosts; WebRTC is refused there, so online play only works on the website.
- No film or real-aircraft names, callsigns or likenesses: the aircraft are original designs.
- Whatever reaches the lens pass's contrast curve must be clamped to 0..1 first: above about 1.5 the curve returns negative values (the sun's glare once drew as a black hole).
- A material from a loaded model goes through `air()` like any other, and again after `clone()` (a clone loses `onBeforeCompile`). Model files carry no tangents: stored ones did not survive resizing and drew the aircraft black.
- Texture reads inside an `if` in the terrain shader use `textureGrad` with gradients taken outside the branch.
- Assisted flight toward a point (`steer`) is followed by `wingGuard`: near the ground the bank is capped so a wingtip cannot touch.
- Ground detail that depends on the interpolated height or on metre-scale noise fades out with distance (`nearK`, `dCam`): on the coarse far mesh it turns to hatching.

## State of the work

Sixth round (2026-12-28, night): modelled spruce and broadleaf trees out to 1.4 km (`createTrees`), sun shafts in the lens pass, a planar reflection pass for the sea (`reflect()` in `gfx.js`, high quality and below 1,500 m only), Assisted point-to-steer on keyboard and gamepad (`easy` in `control()`: hold a direction to turn or climb, let go to level), flight-stick support (`isStick`, `stickAxes`, `BTN.stick`: never tried with a real stick), and the menu restyled to match the owner's portfolio site (ink, ivory, brass, Bodoni Moda titles, grain, a circle opening onto each flight). Checked: node tests, phone test, 35 levels in both eras, a keys-only turn and climb. Still to do: buildings and carrier, PBR ground set, sound, HUD layout, menu layout beyond the restyle.

Fifth round (2026-12-28, evening): node tests pass (flight, handsoff, handling, shadows, fights run), all 35 levels start in both eras with the relief loaded, `tests/phone.py` passes, a takeoff and a 3-v-3 dogfight run on autopilot; repainted aircraft, weapons under the wings, a missile launch with its trail and the eroded land were looked at in pictures. Not done yet from `PLAN.md`: trees and buildings, PBR ground set, sea reflection, sun shafts, sound, menu and HUD layout.

Checked in headless Chrome (software rendering) on 2026-12-28, third round: page loads without errors with the models and ground photographs; all four fighters draw as models in chase view, from the cockpit, on the runway on their wheels and beside other aircraft; all 35 levels start in both eras; `tests/phone.py` passes sideways and upright (it found and fixed a real fault: a turn straight after takeoff rolled a wingtip into the ground); keyboard weapon change with R; node tests pass.

Earlier rounds, not repeated since: point-to-fly, the menu pages, carrier launch, a level won through the game's own damage path, two tabs online.

Not checked: nobody has played it by hand. A real phone (the phone test is Chrome's phone emulation: Safari on an iPhone has not been tried), frame rate on any real device, online play over the real internet, mouse aim under pointer lock, gamepad, sound, par times and Realistic mode have not been tried by a person.

Known weak spots: the fighter models are machine-generated, so their surfaces are slightly lumpy close up, the canopies are solid, and nothing on them moves (no tailplanes, no gear doors); missiles and bombs are not drawn under modelled aircraft; navigation lights are hidden on them; the two bombers are scaled-up fighters; trees are simple firs drawn within a kilometre; buildings, hangars and the carrier are plain blocks generated from code; sound is synthesised; mountain shadows are resolved to about 115 m and do not fall on clouds; in the cockpit only the horizon display, stick and throttle move; AI does not attack ground targets; no rudder or aerobatics on the touch and point-to-fly schemes; carrier does not move; no bots online; an even AI propeller duel can last minutes.
