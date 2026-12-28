# Round 5 plan and saved state

Saved 2026-12-28 16:50 (New York). The owner said: "stop for now but save all your progress", research until the usage limit resets, "then finally pour
everything into making the designs look good". So: **no building until the owner says the limit has reset.** Research notes are in `docs/RESEARCH.md`.

The owner's asks this round, in their words: more realistic physics and more playable; fine-tune the controls; weapons distinct and realistic; planes look
clean; terrain stops looking fake and is "actually 3D modelled"; nicer font and better UI ("like business modeling" = professional); follow the video's six
steps (heightmap displacement, high-poly modelling, ray-traced lighting, particle effects, photoreal textures, Higgsfield sound effects); and add colour
grading, procedural instancing, PBR textures, planar reflectors, emissive bloom, volumetric light. "Take your time, do it slowly, make it as perfect as it can be."

## Where everything is

- Working copy (source of truth): `/home/claude/Aviator`. Snapshot from before this round: `/tmp/work/snap0`.
- Repo clone: `/home/claude/aviator`. `main` = the live site, still release `f22f696` (nothing from this round is live).
  Branch `round5-wip` = this round's work in progress, pushed to GitHub as a backup only. GitHub Pages serves `main`, so the branch changes nothing a player sees.
- Asset workshop: `/home/claude/assets_src` (raw models in `raw/`, built ones in `out/`, node modules for the model tool; run the tool from here: `cp ../Aviator/tools/models.mjs proc.mjs && node proc.mjs <name> <yaw> <size> <axis>`).
- Artifact copy: slug `03732ec0-6fad-4313-92ce-8e77ca5bd1b8` (old release). Laptop copy: `C:\Users\sumae\Downloads\CarveSim\Aviator` (old release).
- Test harness: `/tmp/avweb/run.sh '<steps json>' [quality]`; `/tmp/avweb/glbshot.py <glb> <out.jpg> [flat] [only=hi]` renders three views of a model
  (too bright as it stands: lower the light and use a mid-grey material before judging surfaces with it).

## Done this round (tested with the node tests; not yet seen by a person, not released)

- `sim.js`: `aimAt()` instructor for mouse aim (`tests/handling.mjs` "all passed"); jets rotate properly on takeoff; `STORE` weight and drag; yaw loop `YAW.w` 4.5;
  `aimA`/`aimT` direct angle-of-attack request; wind hook passes height above ground.
- `battle.js`: `air` + `wind()` (steady wind and four sizes of gust); proportional-navigation missiles with a 0.22 s drop before the motor lights (`m.wait`),
  `m.quat` at launch; heat-seeker lock range by aspect and afterburner (`ac.heat`); `gunLine()` aim help (`ac.aimHelp`).
- `main.js`: key ramp `kb`, `AIRS` per sky, aim help per control scheme, mouse aim calls `aimAt`, B612 Mono preloaded for the HUD canvas.
- `index.html`, `hud.js`: Archivo (`assets/fonts/archivo.woff2`, width axis) and B612 Mono, hosted with the game. No Google Fonts call any more.
  The HUD in the new font has not been looked at in a picture yet.
- `deploy.sh`: copies `assets/` with its subfolders (it skipped `assets/fonts/` before and would have stopped on it).

## Half done (stopped mid-step)

- **Aircraft clean-up.** `tools/bake.c` is written and has never been compiled or run. `tools/models.mjs` is unchanged; `tools/paint.py` does not exist yet.
  Findings: the generated models' shapes are fine at 58k triangles (the "lumpy" look is mostly the paint); their colour textures are an atlas of
  hundreds of small scattered islands with lighting and highlights painted in, which is why they look blotchy; filtering in texture space would bleed across islands.
  Design decided:
  1. `models.mjs` dumps the transformed mesh (positions, normals, UVs, indices) before `weld()`.
  2. Python: weld by position, Taubin-smooth the positions lightly (pin open edges), recompute area-weighted normals.
  3. `bake` (C): per-vertex ray-traced sky visibility (128 cosine-weighted rays, 6 m reach), then rasterise position, normal and occlusion into the UV atlas.
  4. `paint.py`: repaint every texel from its object-space position: a designed scheme per aircraft in the `PAINT` colours (two-tone grey for the peregrine,
     splinter camouflage for the condor, green over pale for the swift, sea blue for the marlin), panel lines and original markings drawn as flat decal
     sheets with cairo and projected from above, below and the sides, nozzles as burnt metal, canopy as dark glossy tinted glass with a painted frame,
     occlusion multiplied in, a new roughness/metal map, the old noisy normal map turned down or dropped. Preview by splatting texels into top/side views
     in Python; then check in the model viewer and in the game.
  5. Back in `models.mjs`: write positions, normals and the two textures back, then the existing `lo` mesh, compression and write.
  Hangar schemes and the enemy team keep the existing tint for now (`shortcut:` a mask texture recoloured in the shader would give real scheme patterns).
- **Weapons.** The PicoBerry missile (60 credits, asset `01a2be93-e929-77dd-adc8-722413b0ddb9`, file `assets_src/raw2/missile.glb`) came out as a fat toy
  rocket with nine fins: not used. Weapons will be code-built to real proportions instead.

## To do, in order (after the owner says go)

1. Aircraft clean-up as above; real propeller blur disc (the yellow ring is wrong); sky reflections check.
2. Weapons: heat-seeking missile on a rail, rocket pod and rockets, prop-era rockets on stubs, low-drag bomb, ground missile; carried under the wings from
   `stores`, removed as fired. Effects: ribbon smoke trail, motor flame, flares, tracers, layered explosion.
3. Release 1 after checks, so the owner sees progress.
4. Terrain bake (`tools/terrain`): erosion simulation in C on the analytic height function -> atlas maps (height change, normals, AO, flow, deposit, forest,
   snow); runtime height = `terrainHeight()` + map, in JS and GLSL alike; per-pixel normals; ratio-2 clipmap rings; PBR ground set; instanced forests with far cards.
5. Lighting and lens: colour grade per sky (the picture is milky), planar reflection on the sea, sun shafts, bloom on emissives.
6. Sound: Higgsfield's library is licensed per video (cannot ship in a game). Find a licence-clean source or generate.
7. Menus and HUD layout redesign on the new type system. The owner's saved website preferences apply where they fit a game menu: parallax layers, hero zoom,
   circle reveal, film grain, sticky titles, rising lines.
8. Release 2: all tests, 35 levels in both eras, phone test, laptop frame cost, artifact and laptop copies, `CLAUDE.md`, `assets/CREDITS.md` (fonts), before/after pictures.

## Credits

PicoBerry 460 left (60 spent this round on the unused missile). Higgsfield 2.7 credits + 5 free Muse Image 2.0 generations; 3D on Higgsfield costs 10: not affordable.
