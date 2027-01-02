# Where the models and pictures come from

| File | What it is | Source | Licence |
| --- | --- | --- | --- |
| `peregrine.glb` | The single-engine jet (the game's Peregrine) | "F-16 Fighting Falcon" by k.botond431, sketchfab.com/3d-models/f-16-fighting-falcon-f4a4568d8a624026a675090852fb9546. Changed with `tools/sketchfab.mjs`: landing gear removed, national and unit markings painted out, parts joined, resized, compressed | CC BY 4.0 |
| `condor.glb` | The twin-engine jet (the game's Condor) | Shape only from "Boeing F/A-18E/F Super Hornet" by andertan, sketchfab.com/3d-models/f71e9fea01e24fea9b1b380161d21d38. Changed with `tools/sketchfab.mjs`: its pictures are not used, the paint is the game's own (panel lines, wear and markings: `panels.js`), the missiles and pylons moulded on the model removed with `tools/strip.mjs`, parts joined, resized, compressed | CC BY 4.0 |
| `swift.glb`, `skins/swift_*` | The turning propeller fighter (the game's Swift) | "WWII Soviet Plane (with interior)" by Gonzalo Sánchez, sketchfab.com/3d-models/wwii-soviet-plane-with-interior-7e23e8dd241e4d0798322014ff2079d1. Changed with `tools/warbird.py`, `warpaint.py` and `warbird.mjs`: its pictures are not used, paint and markings are the game's own, control surfaces, wheels and propeller cut free to move, resized, compressed | CC BY 4.0 |
| `marlin.glb`, `skins/marlin_*` | The naval propeller fighter (the game's Marlin) | "Corsair F4U-1 Airplane" by Alec Huxley, sketchfab.com/3d-models/corsair-f4u-1-airplane-7d3f0002261346c8adc20c11f86992f1. Changed in the same way | CC BY 4.0 |
| `pelican.glb` | The propeller bomber (the game's Pelican) | The shape of "Avro683" by manilov.ap, sketchfab.com/3d-models/avro683-a16982859e7c4f92af72a2defe3e6207. Changed with `tools/bomber.py`, `bomberpaint.py` and `bomber.mjs`: cut open for windows, cockpit frame, turrets and propellers made new, paint and markings are the game's own, compressed | CC BY 4.0 |
| `albatross.glb` | The jet bomber (the game's Albatross) | Made for this game with `tools/bomber.py` | the game's own |
| `pilot.glb`, `pilot_mask.webp` | The pilot shown in the hangar and on the service record. An original figure in generic flight gear, with no insignia. | Generated from text with PicoBerry (Tripo 3.0), rigged and posed with PicoBerry's own rig, 28 December 2026, then cleaned up with `tools/pilot.mjs` (a shoulder patch painted out, occlusion baked, a colour mask made) | CC BY 4.0 |
| `ground.webp`, tiles 0 and 2 (grass, rock) | Photographs of ground | ambientCG Ground037 and Rock023, as shipped in the Terrain3D demo (github.com/TokisanGames/Terrain3D) | CC0 1.0 |
| `ground.webp`, tiles 1, 3, 4, 5, 6, 7 (alpine meadow, sand, snow, asphalt, forest canopy, crop rows) | Pictures of ground seen from above | Generated with Higgsfield (Nano Banana 3), 28 December 2026, then evened out and made to repeat with `tools/ground.py` | Generated for this project |
| `ground.webp`, tiles 8 and 9 (concrete, worn tarmac) | Photographs of ground | Poly Haven `asphalt_04`, `gravel_concrete_03`, `asphalt_02`, prepared with `tools/ground_add.py` | CC0 |
| `cliff.webp` (the face of steep mountain walls) | Cliffs of marble, scanned by drone | Poly Haven `marble_cliff_01` to `marble_cliff_06` by Amal Kumar, put together with beds and ledges by `tools/cliff.py` | CC0 |
| `stones.webp` (stones of river banks, floor of the desert) | Photographs of ground | Poly Haven `ganges_river_pebbles` by Amal Kumar, `dry_ground_rocks` by Rob Tuytel, evened out with `tools/stones.py` | CC0 |
| `grass.webp` | Blades of grass | Poly Haven: grass_medium_01, grass_medium_02, grass_bermuda_01 (rendered to a sheet with `tools/grass.cjs`) | CC0 |
| `crew.glb` | The pilot in the seat and the ejection seat; how the jets' cockpit looks from outside | "Fighter Pilot Character" by SoftNote, sketchfab.com/3d-models/fighter-pilot-character-9c53b42d13994cefa8916729021b3104, and "Fighter Jet Ejection Seat" by k.botond431, sketchfab.com/3d-models/fighter-jet-ejection-seat-d7ba3a2437d64dfe8309f4a557db8cd7. Changed with `tools/crew.py`, `tools/crewtex.py`, `tools/crew.mjs`: seated, given a skeleton, badges and lettering left out, suit and helmet recoloured, made lighter | CC BY 4.0 |
| `pit_prop.glb` | The propeller fighters' cockpit | "The Spitfire Cockpit experience" by Alexios Apokaukos, sketchfab.com/3d-models/the-spitfire-cockpit-experience-fff15c46761b43049520cca82b5b4334. Changed with `tools/pitprop.mjs`: only what the pilot can see, needles and controls as moving parts, resized, compressed | CC BY 4.0 |
| `pit_jet.glb` | The jets' cockpit | An original design, modelled and lit in Blender with `tools/pitjet.py`; its screens are drawn by `mfd.js` | Made for this game |
| `gear.glb` | The jets' landing gear | Cut from the "F-16 Fighting Falcon" named above with `tools/gear.mjs` | CC BY 4.0 |
| `weapons.glb` | Missiles, bombs, rockets, rocket pods, racks and rails | The missile's body and fins from "AIM-120C AMRAAM" by Jeyhun1985, sketchfab.com/3d-models/aim-120c-amraam-838fa923340a4d108e05c99bf0146ff6. Changed with `tools/weapons.py`: a new nose, new paint and markings, no real designations. Everything else in the file was made for this game | CC BY 4.0 |
| `stock.glb`, `stock/*.webp`, `trees.glb`, `trees/*.webp` | Buildings, vehicles, airbase, people on the ramp, trees | The 70 Sketchfab models listed at the end of this file, packed with `tools/stock.mjs` and `tools/trees.mjs`: hidden parts cut away, brand and national lettering left out, made lighter, pictures resized | CC BY 4.0 |

Everything else in the game (land shape, sea, sky, clouds, effects, bridge) is drawn or synthesised by the code.

| `fonts/b612-*.woff2` | B612 (menus, subtitles) | Airbus / Intactile / PolarSys, from `@fontsource/b612` | SIL Open Font License 1.1 |
| `fonts/b612mono-*.woff2` | B612 Mono (clock, key caps, head-up display) | Airbus / Intactile / PolarSys, from `@fontsource/b612-mono` | SIL Open Font License 1.1 |
| `fonts/hand-old.woff2` | La Belle Aurore (the father's handwriting), cut down to the letters used | Kimberly Geswein, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-young.woff2` | Nothing You Could Do (the son's handwriting), cut down to the letters used | Kimberly Geswein, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-nell.woff2` | Cedarville Cursive (Nell's handwriting in the keeper's log), cut down to the letters used | Kimberly Geswein, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-corrie.woff2` | Covered By Your Grace (Corrie's handwriting in the keeper's log), cut down to the letters used | Kimberly Geswein, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-ines.woff2` | Shadows Into Light Two (Ines's handwriting in the keeper's log), cut down to the letters used | Kimberly Geswein, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-tully.woff2` | Just Me Again Down Here (Tully's handwriting in the keeper's log), cut down to the letters used | Kimberly Geswein, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-rook.woff2` | Reenie Beanie (Rook's handwriting in the keeper's log), cut down to the letters used | James Grieshaber, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-pike.woff2` | Nanum Pen Script (Pike's handwriting in the keeper's log), cut down to the letters used | Sandoll Communication, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-sabre.woff2` | Square Peg (Sabre's handwriting in the keeper's log), cut down to the letters used | Robert Leuschke, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-irena.woff2` | Licorice (Irena's handwriting in the keeper's log), cut down to the letters used | Robert Leuschke, from Google Fonts | SIL Open Font License 1.1 |
| `fonts/hand-hale.woff2` | Homemade Apple (Hale's handwriting in the keeper's log), cut down to the letters used | Font Diner, from Google Fonts | Apache License 2.0 |
| `relief.png`, `relief_n.webp` | Erosion bake of the game's own terrain | Made with `tools/terrain.py` | Own work |

## Models from Sketchfab (all CC BY 4.0)

### Houses, shops and works in the town

- "Brownstone Building Set - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/brownstone-building-set-low-poly-model-b15e6344acd844eabc823e1cc8332574
- "Downtown Buildings Set - Low Poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/downtown-buildings-set-low-poly-model-7378e7fb9c914c39880d9913a6f4e1d6
- "Industrial Buildings Set - Low poly models" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/industrial-buildings-set-low-poly-models-e0b0d0342be24e6c923319991a2a4d3d
- "Midcity Buildings Set - Low Poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/midcity-buildings-set-low-poly-model-d5cbc471d20c4c9da31c3df656648916
- "Rural Buildings Set - Low Poly models" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/rural-buildings-set-low-poly-models-51ab7e74bac347a89725f1d22b928edf
- "American House" by AleixoAlonso, https://sketchfab.com/3d-models/american-house-798ffaeadacf4e08a2665785422fb45d
- "House: "Dawson" (Design 36)" by AleixoAlonso, https://sketchfab.com/3d-models/house-dawson-design-36-36e4e93baf464c94ae6c447bb67f12c7
- "House: "Glenwood" (Design 45)" by AleixoAlonso, https://sketchfab.com/3d-models/house-glenwood-design-45-686f14daaeef42fe82420890813002fd
- "House: "May-Flower" (Design 39)" by AleixoAlonso, https://sketchfab.com/3d-models/house-may-flower-design-39-1ff9aaa72bc24037ac3e3e08c9a35e33
- "Stone church in Karuna, Finland" by Lassi Kaukonen, https://sketchfab.com/3d-models/stone-church-in-karuna-finland-d79d30e39182482f8655b01ea77879d5
- "Suburban shabby house low poly" by Simlion, https://sketchfab.com/3d-models/suburban-shabby-house-low-poly-f4678340de204c829e79a01f216e1be0

### Cars and vans

- "Carter '98 - Low Poly Model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/carter-98-low-poly-model-3af773617c7f481da2ba5d307412ce35
- "Conquer '89 Pickup - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/conquer-89-pickup-low-poly-model-6c48c94be8974dc7a5932f697c0ba68f
- "Eugene MK6 '65 - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/eugene-mk6-65-low-poly-model-22732575b0644cc9b65cf21857288189
- "Fairheaven SW '84 - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/fairheaven-sw-84-low-poly-model-aa0becb6e854422596cac6b21bf79787
- "Illinois '90 - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/illinois-90-low-poly-model-d604871eee5b4181bb298163b0b675b7
- "Illinois '90 Taxi #2 - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/illinois-90-taxi-2-low-poly-model-fa1a26fc2b0848c38efba4ed132b49ad
- "Kiri '10 - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/kiri-10-low-poly-model-7fd6e15785fa4aa9bfd6e31eb7c97ba6
- "LCT 3000 '07- Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/lct-3000-07-low-poly-model-3be03b6a43aa41898c9ca806b8787052
- "Lightbody '90 MD Flatbed - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/lightbody-90-md-flatbed-low-poly-model-39195e554c7a41a2884186c10d5079c0
- "Lightbody '90 MD Utility - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/lightbody-90-md-utility-low-poly-model-d3aca50a8f2b4917bb9f4ce2bf1ccfe5
- "Milano '95 - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/milano-95-low-poly-model-122a22d210234596ad23623588d0d166
- "Shvan '92 - Low poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/shvan-92-low-poly-model-09d718c9cf72401b8534d265a06a803f
- "Shvan '92 Ambulance - Low Poly model" by Daniel Zhabotinsky, https://sketchfab.com/3d-models/shvan-92-ambulance-low-poly-model-2856dd3c61f940909dced9a5c0379484

### Airbase, ships and vehicles

- "Air Traffic Control Tower" by abass20, https://sketchfab.com/3d-models/air-traffic-control-tower-84f215391662453680e646649d42b264
- "Airport Fuel Truck" by Nguyễn Tuấn Nghĩa, https://sketchfab.com/3d-models/airport-fuel-truck-15a96ac34ece464480a9b8620dc3a3d3
- "Container Ship" by LavaWave, https://sketchfab.com/3d-models/container-ship-4f7cf10593824061bfe2e36ffd823cde
- "GPU (Aiport Ground Power Unit)" by omri_ha_muglob, https://sketchfab.com/3d-models/gpu-aiport-ground-power-unit-b18e62dda2e04e97a95312bb6a284f1c
- "Low Poly T-72 Tank - Game Ready" by Mr. The Rich, https://sketchfab.com/3d-models/low-poly-t-72-tank-game-ready-8c9d0d6640a244e39082cd9fdf565cef
- "MIM-104 Patriot Surface-To-Air Missile (SAM)" by Muhamad Mirza Arrafi, https://sketchfab.com/3d-models/mim-104-patriot-surface-to-air-missile-sam-7a64d0af78514a159877edab1ab2bccb
- "Street and City Props Dumpster Traffic Light" by VR.Space, https://sketchfab.com/3d-models/street-and-city-props-dumpster-traffic-light-27a6775c51e44bfda8e1ac8725eb3e9e
- "Ural 4320" by Brout, https://sketchfab.com/3d-models/ural-4320-f953c51a5dbc4a15949f4dcc0905c4e8
- "50-100 kg aerial bombs transport cart" by Tiltow, https://sketchfab.com/3d-models/50-100-kg-aerial-bombs-transport-cart-eea198442ec14af48b12de08ca46aec3
- "Barrier & Traffic Cone Pack" by Sabri Ayeş, https://sketchfab.com/3d-models/barrier-traffic-cone-pack-23c4dfca76a24bf0b21894847867af2a
- "Chain link fence pack (low poly game ready)" by TampaJoey, https://sketchfab.com/3d-models/chain-link-fence-pack-low-poly-game-ready-777e50cd6e5d4db99d70bf7b20370f7a
- "Fire extinguisher with cart" by Kozlov Maksim, https://sketchfab.com/3d-models/fire-extinguisher-with-cart-a4804851e44c4050bebcaf41ada63017
- "Fire Station No. 1" by CommonSpence, https://sketchfab.com/3d-models/fire-station-no-1-87edf04deb28434993274d9f05070865
- "Forklift low poly" by Ricardo Sanchez, https://sketchfab.com/3d-models/forklift-low-poly-8ab650b3982243f8b661142de50f79c9
- "Guard Booth with interior" by castleonsandYT, https://sketchfab.com/3d-models/guard-booth-with-interior-181cd7b921c14f70ba5b64d3f4fdd8db
- "Hesco Barrier PBR" by polbrainstorm, https://sketchfab.com/3d-models/hesco-barrier-pbr-ab21217481094e9a84f989e71fd56a59
- "Military Control Building - Game Ready" by 3RDimens, https://sketchfab.com/3d-models/military-control-building-game-ready-2bff5075256e4370b93ad58237567008
- "Outdoor Floodlights" by SangeetBlaze, https://sketchfab.com/3d-models/outdoor-floodlights-ea5d32f3dbc94d26a0ae1c73b1ae604c
- "Russian Jet Blast Deflector" by guifly, https://sketchfab.com/3d-models/russian-jet-blast-deflector-b86e940ee7fd4f429425db0e1d80a16f
- "Hangar" by Matvis, https://sketchfab.com/3d-models/hangar-bad8c6349749480d85ee58f8d1a9355b
- "Hilltop Radar Post — Intact and Destroyed" by xFORTUNAx, https://sketchfab.com/3d-models/hilltop-radar-post-intact-and-destroyed-fea336419bc34d43be69f5e01384f988
- "Road Gate Barrier" by ngooiwong, https://sketchfab.com/3d-models/road-gate-barrier-586414c41f6c460ca9256ce691fbf93d
- "Wind sleeve" by mira9, https://sketchfab.com/3d-models/wind-sleeve-3b99ba8bd6c6481687dcc95f2f861e42
- "aircraft carrier set (carrier crew)" by waelXcm, https://sketchfab.com/3d-models/aircraft-carrier-set-carrier-crew-a16ff70624824a09b7d408b0bfcc2689
- "Airport Baggage Tractor & Cart - Free Sample" by PromptKettle, https://sketchfab.com/3d-models/airport-baggage-tractor-cart-free-sample-fe59d72c444c4812a48df894803185ec
- "Freight shipping container - Orange" by Sousinho, https://sketchfab.com/3d-models/freight-shipping-container-orange-133b0810d90d4d3992e1f8d67f439e03
- "Hardened Aircraft Shelter HAS -DRAFT-" by samuelbrunner, https://sketchfab.com/3d-models/hardened-aircraft-shelter-has-draft-ccc398978c0f4bb3955ada9d9a1dcf3c
- "HMMWV Shelter Humvee" by Muhamad Mirza Arrafi, https://sketchfab.com/3d-models/hmmwv-shelter-humvee-bdf3dea0dd254d6280e4ac0d29719115
- "j type hanger" by ElectricLeo, https://sketchfab.com/3d-models/j-type-hanger-d86713d61b4941378a6ad21569e0cbac
- "Low Poly Humvee vehicle" by Duane's Mind, https://sketchfab.com/3d-models/low-poly-humvee-vehicle-fac4178dc3db4eb9abf7f45425125e1e
- "Mig-31 Boarding Ladder" by guifly, https://sketchfab.com/3d-models/mig-31-boarding-ladder-666a25c52ff9422988a0385fcc251259
- "Pallets and plastic barrels" by HGowl, https://sketchfab.com/3d-models/pallets-and-plastic-barrels-69a8bf23d8d841299045bf2f8001cf84
- "Renault TRM Radar Truck" by Muhamad Mirza Arrafi, https://sketchfab.com/3d-models/renault-trm-radar-truck-1ad95e5724624a3bba7d36a686817efc
- "Rusty airbase fuel tank" by LuddePudde, https://sketchfab.com/3d-models/rusty-airbase-fuel-tank-5ac257aee23e47e0a0f91a4e07a40692
- "Sandbag Barrier (Ready for Unreal Engine)" by G4AGamingLabs, https://sketchfab.com/3d-models/sandbag-barrier-ready-for-unreal-engine-593800671c8e45eca93b8b7c765c0f77
- "Soviet airfield tow bar К2К" by Tiltow, https://sketchfab.com/3d-models/soviet-airfield-tow-bar-2-0e3807ef892746238d3d03220710d21c
- "Wooden Boxes" by MaX3Dd, https://sketchfab.com/3d-models/wooden-boxes-ddecbe4586594bddb4822a90c0cba222
- "Mobile Anti Aircraft Gun 40mm" by artfletch, https://sketchfab.com/3d-models/mobile-anti-aircraft-gun-40mm-2ca7a58415fb472399716013d4d34785
- "Large Industrial Storage Tanks" by Duane's Mind, https://sketchfab.com/3d-models/large-industrial-storage-tanks-bd3ac97071104b64bc388a155b64f79e
- "Bunker LO36 exterior" by matousekfoto, https://sketchfab.com/3d-models/bunker-lo36-exterior-32fd5fba0fd94884a14e5ac6db202768
- "1:1 Low poly US NAVY DDG-51 USS Arleigh Burke." by Yi Tsung Lee, https://sketchfab.com/3d-models/11-low-poly-us-navy-ddg-51-uss-arleigh-burke-17be09c31c6047e4a5969b68c29eba03
- "Gerald R Ford aircraft Carrier" by waelXcm, https://sketchfab.com/3d-models/gerald-r-ford-aircraft-carrier-562bf516e1494df38d8f222504dc798b

### From Poly Haven (CC0)

- What stands on flat roofs, put together with `tools/roofkit.mjs`: exterior_aircon_unit by Monsta3D, modular_airduct_rectangular_01 by James Ray Cock, modular_airduct_circular_01 by Riley Queen, https://polyhaven.com
- Benches and the bronze horse in the parks, put together with `tools/parkkit.mjs`: modular_street_seating by Stuart Attenborrow, horse_statue_01 by Rico Cilliers, the plinth's stone old_sandstone_02 by Dimitrios Savva, https://polyhaven.com

### Trees

- "Oak trees pack (17var, LODs, seasons, gameready)" by LOLIPOP, https://sketchfab.com/3d-models/oak-trees-pack-17var-lods-seasons-gameready-a5e4e64f9f1d4089bdcc6170a9333393
- "Realistic fir trees pack (LODS, gameready)" by LOLIPOP, https://sketchfab.com/3d-models/realistic-fir-trees-pack-lods-gameready-f58e8b6d733e4b0586e5b7db847b89e7
- "Realistic Palm Tree Low Poly" by Free Models., https://sketchfab.com/3d-models/realistic-palm-tree-low-poly-dc894acc16544bc69630e9a5232cf74c
- "Various Forest Assets Pack" by Dari, https://sketchfab.com/3d-models/various-forest-assets-pack-cf138b8eb2d340cda643ed59f824989c

### Coast, boats and race gates (`shore.glb`, `shore/`, part of `stock.glb`)

- Rocks and sea cliffs: coastal_cliff_01, coastal_cliff_02, coastal_cliff_04, coast_rocks_03, coast_land_rocks_03, namaqualand_boulder_03, namaqualand_boulder_04, boulder_01 by Rob Tuytel, Rico Cilliers, Jenelle van Heerden and Dario Barresi, Poly Haven, https://polyhaven.com, CC0. Changed: three weights each, smaller pictures (`tools/shorelod.mjs`, `tools/shore.mjs`)
- "Container Ship" by LavaWave, https://sketchfab.com/3d-models/container-ship-4f7cf10593824061bfe2e36ffd823cde, CC BY 4.0. Changed: repainted, parts joined, made lighter (`tools/boats.py`)
- "Svitzer Gelliswick - Fishing boat 3D Scan" by Sircher, https://sketchfab.com/3d-models/svitzer-gelliswick-fishing-boat-3d-scan-172f7b2cddb942c4a6867e55bea4c47a, CC BY 4.0. Changed: name and company marks painted out, made lighter
- Halcyon's crags: worked out for this game (`tools/crag.py`), their stone from marble_cliff_03 and marble_cliff_05 by Amal Kumar and rock_01 by Rob Tuytel, Poly Haven, https://polyhaven.com, CC0
- Buoys: lateral sea marker by James Ray Cock and Kuutti Siitonen, red ocean buoy by Mateusz Sadek, Poly Haven, CC0
- Halcyon, the temple hill (stairs, terraces, temples, houses, braziers): built for this game (`tools/halcyon.py`), with sandstone_blocks_08 and marble_01 by Rob Tuytel, clay_roof_tiles_02 by Amal Kumar and white_stucco_02 by Dimitrios Savva, Poly Haven, https://polyhaven.com, CC0. Its statues: "Classical Marble Statue", a scan by the Smithsonian American Art Museum (Smithsonian Institution), https://mint.gg/free-3d-models/classical-marble-statue, CC0. Changed: made lighter
- Trawler, yacht, launch, dinghy, tethered balloon, winch raft and race cone: built for this game (`tools/boats.py`), with green_metal_rust, blue_metal_plate and weathered_planks by Dario Barresi and Dimitrios Savva, Poly Haven, CC0

### The opening film (`film/opening.mp4`)

- Rendered in Blender for this game (`tools/film/`) from the game's own aircraft, airbase, vehicles and people; their authors are named above and below
- Mountains, coast and fjord: real heights of the Lofoten islands from Terrain Tiles (Mapzen, Amazon Web Services), https://registry.opendata.aws/terrain-tiles/, with data from © Kartverket. Changed: scaled, moved and bent
- Skies: "Kloppenheim 06 (Pure Sky)" by Greg Zaal and Jarod Guest, "Small Hangar 01" by Sergej Majboroda; rock, concrete, wood and plaster by Dario Barresi, James Ray Cock, Jenelle van Heerden, Rico Cilliers, Dimitrios Savva and Amal Kumar, all Poly Haven, https://polyhaven.com, CC0
- Lettering: Cinzel by Natanael Gama, SIL Open Font License 1.1
- Music and sounds: written and made for this game (`tools/film/sound.py`), played on the piano and cello named below

### The trailer (`film/trailer_wide.mp4`, `film/trailer_tall.mp4`)

- Words, order and beats: Sumaedh's own edit. Pictures: the opening film above and the game itself (`tools/film/trailer_shots.cjs`, `tools/film/trailer.py`). Music: the game's fight music, see below
- Lettering: Anton by Vernon Adams, https://fonts.google.com/specimen/Anton, SIL Open Font License 1.1 (only its letters are in the picture, the font file is not in the repository)

### The home and its people

- Everyone in the story scenes, and how they move: Microsoft Rocketbox Avatar Library, https://github.com/microsoft/Microsoft-Rocketbox, MIT licence, copyright (c) Microsoft Corporation. Changed: resized textures, lighter copies for a distance, clothes and hair recoloured, movements converted (`tools/people.py`, `tools/people.mjs`)
- Townspeople, ground crew, sailors and the carrier's deck crew (`assets/crowd/`), and how they move: the same library, same licence. Changed: 28 figures at three weights each, textures resized, jerseys, vests and coats recoloured, movements baked into one texture (`tools/crowd.py`, `tools/crowd.mjs`)
- Furniture, fittings, stone, wood and plaster in the cottage at Skerry Point and in The Slipway, the pub (`assets/pub/`): Poly Haven, https://polyhaven.com, CC0. Both rooms, their light, the outside of the cottage and the lighthouse were built for this game (`tools/home.py`, `tools/pub.py`, `tools/skerry.py`)
- The crowd in the pub (murmur, cheer, glasses): put together for this game from the voices named below and made sounds (`tools/pubsound.py`)
- Photographs and the sea chart on the walls: rendered from the game itself (`tools/photos/`)
- Music at home, at the pub, in the opening and in a fight (`assets/home/score_*.mp3`): written for this game (`tools/score.py`, `tools/score_fight.py`), played on recorded instruments: Salamander Grand Piano V3 by Alexander Holm, https://archive.org/details/SalamanderGrandPianoV3, and the cello, contrabass, violin, French horn, trombone, trumpet, electric guitar and electric bass of tonejs-instruments, https://github.com/Makefully-Studios/tonejs-instruments, both CC BY 3.0, https://creativecommons.org/licenses/by/3.0/, cut, tuned and mixed
- Engines, wind, guns, missiles, explosions, hits, thunder and landing gear (`assets/sounds.mp3`, cut, mixed and looped by `tools/sounds.py`): recordings from freesound.org by way of FSD50K (E. Fonseca, X. Favory, J. Pons, F. Font, X. Serra, https://zenodo.org/record/4060432, CC BY 4.0)
  - "Fw-190 Taxiing" by Fight2FlyPhoto, https://freesound.org/s/143556, CC BY 3.0, and "b24.wav" by relwin, https://freesound.org/s/391516, CC BY 3.0. Changed: evened out, muffled, looped
  - "P-47 Flyby" by Fight2FlyPhoto, https://freesound.org/s/143560, CC BY 3.0. Changed: cut, faded
  - CC0: 67458, 67464, 67475, 67480, 67578, 160355, 162361, 162408, 162417, 182429, 182797, 184723, 187708, 187734, 189446, 189778, 239138 by qubodup, 215447 by laribum, 267893 by coolguy244e, 276291 by Sandermotions, 386113 and 386278 by ldezem, 388329 by morganpurkis, 394071 by sophoclesarvanitis, 400866 by eardeer, 404435 and 404436 by Duesenbert (the number is the address: https://freesound.org/s/<number>)
- Voices in the scenes at home, on the radio, on the walk-round and the opening: the stock voices of ElevenLabs, https://elevenlabs.io (Multilingual v2), from lines written for this game (`tools/voices.py`)

MIT licence of the Rocketbox library: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
