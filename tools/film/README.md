# The opening film

`assets/film/opening.mp4`: 47 s, nine shots and a title, 1920 by 804, rendered in Blender (Cycles, `pip install bpy`) from the game's own aircraft, airbase and people. `film.js` plays it. The five spoken lines are in its sound (`SAYS` in `sound.py` says when); the words on the screen are laid over it by `film.js` (`CUES`: change both). Nothing of it waits for the page, so it can play while the game is still loading.

Everything works in a folder of its own, `FILM` (default `~/film`; the raw material is not in the repository, scripts, land and frames of the first version are in the project's shared folder `aviator-film`):

1. `exp/` takes models out of the running game (needs Playwright and three.js in `node_modules`): `node jets.js`, `node more.js`; for `node base.js` a copy of the game with `keep.patch` applied, `ROOT=<copy>`. They write `obj/` and `base/`.
2. `hdr/`, `tex/`: skies and pictures from Poly Haven (`<name>.hdr`, `<name>_diff.jpg`, `_rough`, `_nor_gl`): kloppenheim_06_puresky at 16K, saved as `klop16.hdr` (a long lens shows a twentieth of it: at 4K its clouds were smears), small_hangar_01 at 4K, and at 2K cliff_side, rock_face_03, hangar_concrete_floor, dark_wood, dark_wooden_planks, painted_plaster_wall. `font/`: `cinzel400.ttf`, `cinzel600.ttf`.
3. `dem/`: real heights of the Lofoten islands. `python dem.py reine 67.95 13.02 13 16`, then `python land.py dem/l1.npz -4500 6500 -5500 4500 7` (the coast) and `fjland.py` (the fjord, made half as wide and bent).
4. `queue.txt` has one shot a line; `runq.sh` renders them one after another into `out/<shot>/` (8 to 12 samples a pixel and Blender's denoiser, 30 to 45 s a frame on four cores, about nine hours in all; frames that are there are skipped, `touch STOP` ends it after a shot). One frame to try something: `python3 s4.py tag=try f=60 w=1000`; what else can be set is in each script (`A.get`).
5. `sound.py`: wind, sea, boots, engines, the music and the recorded lines. `python3 sound.py <piano> <cello> snd/film.wav` also prints how far the voice stands out.
6. `cut.py <out.mp4>`: colour, bloom, grain, title, cuts, sound (`quick` for a rough one; a missing frame is replaced by the nearest). Needs OpenCV, Pillow and OpenEXR.

What went wrong once: haze belongs in the shaders (`air.py`), laid on afterwards it is wrong at every edge and in every blur; soft pictures of snow and flame one behind another need `transparent_max_bounces` of 400; a mountain lost in the haze can still bite a piece out of the sun; look at a frame of each second before starting the queue.
