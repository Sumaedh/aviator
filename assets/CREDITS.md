# Where the models and pictures come from

| File | What it is | Source | Licence |
| --- | --- | --- | --- |
| `peregrine.glb` | The single-engine jet (the game's Peregrine) | "F-16 Fighting Falcon" by k.botond431, sketchfab.com/3d-models/f-16-fighting-falcon-f4a4568d8a624026a675090852fb9546. Changed with `tools/sketchfab.mjs`: landing gear removed, national and unit markings painted out, parts joined, resized, compressed | CC BY 4.0 |
| `condor.glb` | The twin-engine jet (the game's Condor) | Shape only from "Boeing F/A-18E/F Super Hornet" by andertan, sketchfab.com/3d-models/f71e9fea01e24fea9b1b380161d21d38. Changed with `tools/sketchfab.mjs`: its pictures are not used, the paint is the game's own, parts joined, resized, compressed | CC BY 4.0 |
| `swift.glb`, `marlin.glb` | The two propeller fighters. Original designs, not copies of real aircraft. | Generated from text with PicoBerry (Tripo 3.0), account sumaedhk1, 28 December 2026, then resized and compressed with `tools/models.mjs` | CC BY 4.0 |
| `pilot.glb`, `pilot_mask.webp` | The pilot shown in the hangar and on the service record. An original figure in generic flight gear, with no insignia. | Generated from text with PicoBerry (Tripo 3.0), rigged and posed with PicoBerry's own rig, account sumaedhk1, 28 December 2026, then cleaned up with `tools/pilot.mjs` (a shoulder patch painted out, occlusion baked, a colour mask made) | CC BY 4.0 |
| `ground.webp`, tiles 0 and 2 (grass, rock) | Photographs of ground | ambientCG Ground037 and Rock023, as shipped in the Terrain3D demo (github.com/TokisanGames/Terrain3D) | CC0 1.0 |
| `ground.webp`, tiles 1, 3, 4, 5, 6, 7 (alpine meadow, sand, snow, asphalt, forest canopy, crop rows) | Pictures of ground seen from above | Generated with Higgsfield (Nano Banana 3), 28 December 2026, then evened out and made to repeat with `tools/ground.py` | Generated for this project |

Everything else in the game (land shape, sea, sky, clouds, effects, sound, buildings, trees) is drawn or synthesised by the code.

| `fonts/archivo.woff2` | Archivo variable (menus) | Omnibus-Type, from the `@fontsource-variable/archivo` package | SIL Open Font License 1.1 |
| `fonts/bodoni*.woff2` | Bodoni Moda variable, upright and italic (titles) | Indestructible Type, from the `@fontsource-variable/bodoni-moda` package | SIL Open Font License 1.1 |
| `fonts/b612mono-*.woff2` | B612 Mono (clock, key caps, head-up display) | Airbus / Intactile / PolarSys, from `@fontsource/b612-mono` | SIL Open Font License 1.1 |
| `relief.png`, `relief_n.webp` | Erosion bake of the game's own terrain | Made with `tools/terrain.py` | Own work |
