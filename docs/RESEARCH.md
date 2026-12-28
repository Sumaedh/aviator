# Research notes for the "make it look good" pass

Written 2026-12-28 while building was paused. Each section ends with **Build:** what will actually be done. Sources are at the bottom.
Lines marked (web) come from a page read today; the rest is working knowledge that was not looked up again.

## 0. What the pictures have to pass

Four views decide whether the game "looks real": (1) chase view at 1 to 3 km up, (2) low and fast over land, (3) on the runway or the carrier, (4) the hangar menu.
The faults found in the self-review map onto them: (1) milky colour, dome mountains, weak haze depth; (2) flat ground, cone trees, block houses;
(3) blotchy aircraft paint, yellow-ring propeller, no weapons under the wings; (4) a narrow column of text beside a small aircraft.

## 1. Aircraft

- The generated meshes are sound (about 58k triangles each). The blotches are in the colour texture: lighting and highlights are painted into it, and its
  UV atlas is hundreds of scattered islands, so nothing can be fixed by filtering the picture itself.
- Physically based values to paint with: paint is a non-metal. Matt military paint roughness 0.55 to 0.7, semi-gloss 0.35 to 0.45, bare aluminium metal 1 /
  roughness 0.3 to 0.5, burnt nozzle steel metal 1 / roughness 0.45 with dark blue-brown tint, tyres roughness 0.9, canopy glass roughness 0.03 to 0.08.
  Keep base colours in the middle range (no pure white or black) or the tone curve clips them.
- Clean look = large calm areas + crisp small detail: straight panel lines (0.6 to 1 cm wide, 15 to 25 % darker), a few rivet rows, stencils, national-style
  marking of our own design, a tail code, walkway lines; weathering kept light and directional (streaks run back along the airflow, soot behind nozzles and gun ports).
- Canopy: seen from outside in daylight a fighter canopy reads as dark glass with a sharp sky reflection and one sun glint; a painted frame line sells it.
- Propeller at speed: a transparent disc whose alpha falls from hub to tip, darker toward the hub, with two or three faint blade smears that strobe slowly;
  tips often yellow, which blurs into a thin ring only at the very edge (the present ring is too strong and has no disc).
- Effects that say "fast jet": afterburner with 4 to 6 shock diamonds spaced about 1.2 nozzle diameters, heat shimmer behind the nozzles, vapour over the wing
  roots under high g, wingtip trails in humid air.

**Build:** the repaint pipeline in `PLAN.md` (mesh-space smoothing, ray-traced occlusion, repaint from object-space position, decals projected flat).

## 2. Weapons

Real proportions to model from (designs stay our own, no real names in the game):

| Weapon class | Length | Body | Fins | Mass | Notes |
|---|---|---|---|---|---|
| Short-range heat-seeking missile | 2.9 to 3.0 m | 127 mm | 4 small nose fins + 4 tail fins, span 0.45 to 0.63 m | about 85 kg | glass seeker dome, rail launcher under a pylon |
| 70 mm rocket | motor 1.06 m, about 1.4 m with warhead (web) | 70 mm (web) | 3 or 4 folding fins | 10 to 12 kg | motor burns about 1.05 to 1.10 s (web) |
| 19-tube rocket pod | 1.52 m (web) | 0.406 m (web) | none | 70 kg empty (web) | honeycomb tube face, optional nose fairing |
| 7-tube rocket pod | 1.5 to 1.9 m | 0.25 m (web) | none | | for the lighter aircraft |
| 500 lb low-drag bomb | 2.2 m | 273 mm | 4 tail fins, span 0.38 m | about 230 kg | two suspension lugs 356 mm apart, nose fuze |
| Propeller-era 5 in rocket | 1.73 m | 127 mm | 4 fixed tail fins | about 61 kg | hangs on two short stubs under the wing |
| Propeller-era 500 lb bomb | 1.5 m | 0.36 m | box tail | about 230 kg | fat teardrop |

- Carriage matters as much as the weapon: pylon (0.3 m deep, swept), launcher rail (2.6 m), sway braces, ejector rack. A missile sits 3 to 4 cm under its rail.
- Launch sequence: drop or slide off (0.2 s, already in `battle.js`), motor lights (white-yellow flame 1 to 2 m, strong glow), boost 2 to 5 s, then coast.
- Trail: modern motors are reduced-smoke: a thin white-grey trail that widens and fades over 8 to 20 s, kinked by wind. Draw it as a camera-facing ribbon
  emitted per distance, never a row of puffs. Rockets: short dense grey trail. Bombs: none.
- Tracers: one round in five glows; a streak about 15 to 20 m long (speed times one frame), hot core with a red-orange halo that blooms.
- Flares: burn 3 to 5 s, thrown down and back at 20 to 30 m/s, white core with orange halo, a thin smoke line each, strong bloom and a light on nearby surfaces.
- Explosion in stages: white flash (1 to 2 frames, big bloom, lights the ground) -> fireball 0 to 0.3 s (yellow to dark red) with fast sparks -> dark smoke
  rising 0.2 to 2 s with debris arcs trailing smoke -> ground ring of dust -> smoke that lingers 10 to 20 s and drifts with the wind -> scorch mark.

**Build:** code-built weapon models from the table (the generated missile was unusable), hung from `stores`, with the effects above.

## 3. Terrain

- Why it looks fake now: (a) no drainage pattern, mountains are noise domes; (b) normals per vertex, so distant land shades as smooth blobs;
  (c) one photo per surface with visible repetition; (d) colours too clean and even; (e) nothing gives scale between 100 m and 10 km.
- Erosion bake (researched earlier): stream-power erosion with priority-flood routing for valleys, thermal erosion for scree slopes, droplet erosion for gullies;
  outputs height change, normals, occlusion, flow, deposit. Texture rules from those masks: rock where slope is steep, scree where material was deposited below
  cliffs, darker wetter soil and denser trees along flow lines, grass on gentle sunlit slopes, snow above a line that dips on shaded slopes.
- Repetition: hex-tiling (Heitz and Neyret's by-example noise as simplified by Mikkelsen) samples the same texture three times at random offsets and rotations
  on a hexagon grid and blends with sharpened weights; it needs no extra lookup texture and the reference shader is MIT-licensed (web).
  Cost is 3 samples per layer, so use it on the near two scales only and keep plain sampling for the far scale.
- Macro variation: multiply albedo by very low-frequency noise (2 to 8 km) and by the baked occlusion; real land is never one green.
  Ground albedo should be dark and dull: grass about sRGB (90,105,60), rock (110,105,98), dry soil (120,100,75), sand (190,175,140), snow (235,240,245).
- Scale cues: field boundaries, roads, tree lines, isolated farm buildings, rivers and lakes with sky reflection, breaking surf on the shore, cloud shadows
  (already in the game: `cloudShadow`).
- Forests: three ranges. Near (under about 400 m): real low-poly trees, instanced, two or three species, wind sway. Middle (to 3 km): one camera-facing card
  per tree or clump. Far: the forest mask darkens and roughens the ground itself, with a bumpy canopy normal. A three.js forest demo uses the same split:
  full mesh, a simplified mesh from 15 to 100 units, then an octahedral impostor, with 200,000 trees culled by a BVH (web). A flight game sees trees from above
  and far away, so plain cards with a baked top-and-side picture are enough; full octahedral impostors are not needed.
- Rocks: the free CC0 library has scanned boulders from Poly Haven ("Weathered Rock", "Brown Karoo Boulder", about 19k triangles each) (web): decimate and
  instance them on scree and shores. It has no military vehicles, houses, ships, radar or realistic forest trees, so those stay code-built or generated.
- Haze: clear-day visibility 40 to 70 km, golden hour 15 to 30 km. Distant land shifts toward the sky colour and loses contrast; near the sun the haze glows.
  Lookup-table sky models (Hillaire 2020) are the production answer (web), but an analytic height fog with a sun-side glow is enough at this scale.

**Build:** the bake pipeline, per-pixel baked normals, hex-tiled PBR layers driven by the masks, three-range forests, scanned rocks, shoreline surf.

## 4. Light and lens

- Tone curve: three.js r181 has ACES, AgX and Neutral (checked in the installed copy). ACES gives contrast and saturation but skews hot colours; AgX rolls
  highlights off more gently and needs a contrast lift afterwards. The milky picture comes mostly from too much haze in-scatter and exposure, not from the curve:
  fix black level first, then choose the curve by looking at fire and sun glints.
- Colour grading: `LUTPass` exists but costs a full-screen pass; the lens pass is already full-screen, so sample a small 3D table (32 cubed, built in code per
  time of day) inside it. Grade recipe: firm blacks, slightly cool shadows and warm highlights at golden hour, neutral at noon, cold and low-saturation in the
  storm, a small saturation lift in mid-tones only. Everything reaching the contrast curve stays clamped 0 to 1 (existing rule).
- Sun shafts: the installed `GodRaysShader` follows the Crytek method: a mask of what hides the sun, blurred along lines from the sun's screen position in
  3 passes of 6 taps (equal to 216 samples), then added to the picture (checked in the installed copy). The mask must include the clouds, not only depth.
  Run it at quarter resolution, only while the sun is on or near the screen, and fade it by how much of the sun is hidden.
- Planar reflection: the installed `Reflector` mirrors the camera in the plane and replaces the near plane with the mirror plane (oblique clipping) so nothing
  below the surface leaks in (checked in the installed copy). For the sea: quarter-resolution target, a reduced scene (land, ships, aircraft, no particles),
  wave normals bend the lookup, Fresnel sets the strength, and it switches off above about 1.5 km where it cannot be seen. High quality setting only.
- Bloom: let only emissive things bloom (afterburner, motors, flares, tracers, explosions, sun glints, lights) by giving them values well above 1 and keeping
  the threshold near 1; do not bloom the sky or snow, which is part of the present haze.
- Small lens touches: fine grain, light vignette, almost no colour fringing, a little sharpening; the heavy corner blur at speed goes.

## 5. Sound

- Higgsfield's sound library is licensed per video. vidIQ's generated sounds cannot be downloaded at all (its tool says so), and its library is for videos.
  No licence-clean recorded source is reachable from this workspace (CC0 texture and sound sites are blocked hosts).
- So the clean route is better synthesis. Farnell's "Designing Sound" jet model (web): five sine partials at 3097, 4495, 5588, 7471 and 11000 Hz, each
  multiplied by engine speed, mixed at 0.25, 0.25, 1, 0.4, 0.4 and clipped at 0.9 for the turbine whine; for the burn, noise through a band-pass at 8 kHz,
  then a resonant filter whose centre is 150 Hz times speed, a high-pass at 120 Hz, heavy gain into a clipper, and a second filter at 12 kHz times speed;
  turbine at half level plus burn, low-passed at 11 kHz.
- Add on top: afterburner = low rumble (30 to 120 Hz) plus "crackle", which real jet noise gets from shock-like pressure spikes (web): random short clicks with
  a skewed waveform. Cannon at 100 rounds a second = a 100 Hz train of short noise bursts with a tail. Missile = a rising whoosh then a roar that fades with
  distance. Explosions = a sub thump, a noise burst with a falling low-pass, arriving late by distance / 340 m/s. Propeller = blade-pass pulses (blades x rpm)
  plus exhaust stacks. Wind noise rising with speed. Doppler on fly-bys. A short generated outdoor echo.

**Build:** rework `audio.js` on these models. Tell the owner plainly that it is synthesis, and why recorded sounds were not possible.

## 6. Menus and HUD

- What professional game menus share: one full-screen scene behind everything (the hangar), a strict grid, few type sizes, one accent colour, large calm
  areas, numbers shown as small charts rather than sentences, and motion that answers the player.
- "Business-like" for this game = a data-first hangar: each aircraft with a performance chart (speed, climb, turn, roll, weapons) drawn as a clean radar or
  bar chart, the campaign as a relief map of the islands made from the baked terrain with the levels pinned on it, medals and par times as a table.
- The owner's saved website effects, where they fit a game menu: parallax layers (hangar scene moves against the panels with the pointer), hero zoom (camera
  pushes in on the chosen aircraft), circle reveal (launching a mission opens the view through a growing circle), film grain (fine overlay), sticky titles
  (level-group headings stay while the list scrolls), rising lines (headings slide up when a page opens), curved text (a squadron patch with text on a circle),
  link preview (hovering a level shows its area of the map), logo menu (the patch opens the main navigation). Scroll video does not fit.
- Their component sites are React libraries; the menu is plain JavaScript, so the patterns are rebuilt natively: spotlight and aurora backgrounds, glare and
  3D-tilt cards, text-reveal effects, a floating dock (names from Aceternity UI's list) (web).
- HUD: one line weight, one green with a faint glow, dark outline for contrast on bright sky, fewer words; flight-path marker, pitch ladder, heading tape,
  speed and height boxes, g and angle-of-attack, weapon and lock cues (symbology researched earlier).

## 7. Assets, licences, limits

- Reachable from the workspace: GitHub, npm, PicoBerry and Higgsfield result hosts. Blocked: Poly Haven, ambientCG and other texture or sound sites.
  If the owner allows `dl.polyhaven.org` or `ambientcg.com`, real scanned CC0 ground materials (colour, normal, roughness) replace derived ones.
- Without that: PBR ground sets are derived from photos (height from brightness -> normal, roughness from brightness and saturation). Five free Higgsfield
  image generations remain for missing surfaces (cliff rock, scree, forest canopy from above, snow, shoreline).
- PicoBerry: 460 credits. A generation is 60 untextured (enough, since models get repainted). Candidates: tank, truck, anti-aircraft gun, warship.
  Generated hard-surface models are hit and miss (the missile failed), so each is looked at before it is used.
- Whether the free-model host (mint.gg) can be downloaded from here has not been tried.

## 8. Order and checks

Aircraft -> weapons -> first release -> terrain -> light and lens -> sound -> menus and HUD -> second release. After every item: a picture is taken and looked
at before moving on; node tests after any physics or battle change; all levels, the phone test and the laptop frame cost before each release.

## Sources read today

- Mikkelsen, "Practical Real-Time Hex-Tiling", JCGT 2022: https://jcgt.org/published/0011/03/05/paper.pdf ; MIT-licensed shader port: https://godotshaders.com/shader/stochastic-hex-tiling-mikkelsens-adaptation/
- three.js forum, "A forest of octahedral impostors": https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735
- Mitchell, "Volumetric Light Scattering as a Post-Process", GPU Gems 3 ch. 13: https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process
- Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique", 2020: https://diglib.eg.org/handle/10.1111/cgf14050
- three.js docs through Context7 (tone mapping constants, OutputPass, LUTPass, Reflector, Water) and the installed r181 sources (GodRaysShader, Reflector, LUTPass)
- Farnell, "Designing Sound", practical 24, jet engine: https://mitp-content-server.mit.edu/books/content/sectbyfn/books_pres_0/8375/designing_sound.zip/practical24.html
- Stanford Engineering on jet noise crackle: https://biox.stanford.edu/node/5440
- Arnold Defense 19-round launcher sheet: https://arnolddefense.com/wp-content/uploads/2025/06/LAU-61-CA-slick-final.pdf ; rocket motor data: https://en.wikipedia.com/wiki/Hydra_70
- Aceternity UI component list: https://ui.aceternity.com/components
- Mint free CC0 model library (searches: rock, tree, tank, truck, ship, house, hangar, radar): https://mint.gg/free-3d-models/weathered-boulder
