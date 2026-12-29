# Where the models and pictures come from

| File | What it is | Source | Licence |
| --- | --- | --- | --- |
| `peregrine.glb`, `condor.glb`, `swift.glb`, `marlin.glb` | The four fighters. Original designs, not copies of real aircraft. | Generated from text with PicoBerry (Tripo 3.0), account sumaedhk1, 28 December 2026, then resized and compressed with `tools/models.mjs` | CC BY 4.0 |
| `pilot.glb`, `pilot_mask.webp` | The pilot shown in the hangar and on the service record. An original figure in generic flight gear, with no insignia. | Generated from text with PicoBerry (Tripo 3.0), rigged and posed with PicoBerry's own rig, account sumaedhk1, 28 December 2026, then cleaned up with `tools/pilot.mjs` (a shoulder patch painted out, occlusion baked, a colour mask made) | CC BY 4.0 |
| `ground.webp`, tiles 0 and 2 (grass, rock) | Photographs of ground | ambientCG Ground037 and Rock023, as shipped in the Terrain3D demo (github.com/TokisanGames/Terrain3D) | CC0 1.0 |
| `ground.webp`, tiles 1, 3, 4, 5, 6, 7 (alpine meadow, sand, snow, asphalt, forest canopy, crop rows) | Pictures of ground seen from above | Generated with Higgsfield (Nano Banana 3), 28 December 2026, then evened out and made to repeat with `tools/ground.py` | Generated for this project |

Everything else in the game (land shape, sea, sky, clouds, effects, sound, buildings, trees) is drawn or synthesised by the code.

| `fonts/archivo.woff2` | Archivo variable (menus) | Omnibus-Type, from the `@fontsource-variable/archivo` package | SIL Open Font License 1.1 |
| `fonts/bodoni*.woff2` | Bodoni Moda variable, upright and italic (titles) | Indestructible Type, from the `@fontsource-variable/bodoni-moda` package | SIL Open Font License 1.1 |
| `fonts/b612mono-*.woff2` | B612 Mono (clock, key caps, head-up display) | Airbus / Intactile / PolarSys, from `@fontsource/b612-mono` | SIL Open Font License 1.1 |
| `relief.png`, `relief_n.webp` | Erosion bake of the game's own terrain | Made with `tools/terrain.py` | Own work |
