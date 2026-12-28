# Aviator: Air Combat

Browser flight combat game: 2 jets and 2 propeller fighters, dogfights, ground attack, runway and carrier operations, wingmen, an 8-mission campaign. Plain ES modules on three.js r181, no build step.

## Run and test

```
python3 -m http.server 8000        # then open http://localhost:8000
npm install three@0.181.0          # only needed for the node tests below
node tests/fights.mjs              # AI-versus-AI dogfights: must end in kills, no crashes into terrain
node tests/handsoff.mjs            # stick released in a dive: every aircraft must level out ("all passed")
```

Browser test hook: `index.html?test=1` stops the draw loop and exposes
`__fly({tab:'campaign'|'instant'|'free', mission, aircraft, time, start, enemies, wingmen, skill})`,
`__adv(seconds, auto)` (auto = an AI flies the player's aircraft), `__jpg()` (draws one frame, returns a JPEG data URL), `__player()`, `__battle`. `&quality=0|1|2` pins quality.

## Files

- `terrain.js` world shape. **One height function written twice** (JavaScript for physics, GLSL for drawing). Change both together or collisions stop matching the picture. Also runway, apron and carrier positions.
- `sim.js` flight model (`Aircraft.step`), aircraft specs, `steer()` used by AI and by mouse aim.
- `battle.js` guns, missiles, rockets, bombs, flares, ground units, AI pilots (`pilot()`), events for the front end. No drawing.
- `missions.js` mission definitions and objective checks. Each mission works in both eras; the player's aircraft picks the era.
- `gfx.js` renderer, sky (atmosphere model), shared haze (`applyAir`), raymarched cloud pass, bloom, lens pass (distortion, colour fringe, motion blur, grain, grade, g-effects). Time-of-day presets in `TIMES`.
- `world.js` terrain shader (erosion terrain, rock/grass/snow, painted airfields), sea shader, bases, carrier, ground unit meshes.
- `models.js` aircraft built from cross-sections and airfoil wings, painted skins, moving parts.
- `fx.js` particles, tracers, missiles. `hud.js` 2D head-up display. `audio.js` synthesised sound. `main.js` loop, controls, camera, menus.

## Rules of the codebase

- World: metres, +x east, +y up, -z north, heading 0 = north. Aircraft body: nose -z, up +y, right wing +x.
- Rules run in fixed 1/60 s steps: `control()` -> `battle.step()` -> `updateMission()`. Drawing is per frame. Key toggles go in `switches()` (once per frame), not in `control()`.
- Every material goes through `air()` from `gfx.js`, or sets `fog: false`. Otherwise it has no haze uniforms and renders black at distance.
- No allocations in `battle.step` hot paths; reuse the module-level vectors.
- Published as a Claude artifact: scripts only from cdn.jsdelivr.net/npm, cdnjs or unpkg; no fetch to other hosts; any model or image must ship as one of the page's own files.

## State of the work

Checked in headless Chrome (software rendering): page loads without errors, all 8 missions and both sandbox modes start, AI flies every mission type, keyboard takeoff works, menu and HUD render. Node tests pass.

Not checked: nobody has played it by hand. Frame rate on real graphics hardware is unmeasured. Mouse aim under pointer lock, gamepad input, sound, carrier trap and bomb/rocket aiming have not been exercised by a person.

Known weak spots: aircraft and buildings are generated from code, not scanned or modelled assets; AI does not attack ground targets; no touch controls; carrier does not move; no terrain collision for missiles' line of sight.
