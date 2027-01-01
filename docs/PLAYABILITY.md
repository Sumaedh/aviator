# Why it felt generic, and what is being done about it

Written 2026-12-31 after the owner said the game feels "generic and boring". Read: reviews of Ace Combat 7 and Project Wingman (PC Gamer, IGN, GameSpot, Game Informer, TheGamer, Creative Bloq), summaries of player reviews of Project Wingman, interviews with the makers of Sky Rogue and Tiny Combat Arena, articles on game feel, and the `game-feel` and `level-design` notes in github.com/gamedev-skills/awesome-gamedev-agent-skills.

What players praise, again and again:

1. Missions that change half way: a new order, a new enemy, a new reason to hurry.
2. Named enemies with a voice and a style. A duel is remembered; a wave is not.
3. Close fights, head-on passes and gun kills. Waiting for a missile to arrive is the dull part.
4. Everything answers at once: a hit is seen, heard and felt, without taking the controls away. Freezes stay under 0.15 s.
5. Music and radio that rise with the fight.
6. Being told that something was done well, and a reason to do it again better.
7. Something without an end, for after the campaign.

What they call generic: wave after wave of the same enemy, enemies that only fly to and fro, nothing to do between targets, one tune on repeat, wingmen who do nothing.

- Part 1 (release 41): 3, 4, 5, 6. Points, chain, call-outs, grade, hit and kill feedback, fight music.
- Part 2 (release 44): 1 and 2. Six named aces (`aces.js`), 14 levels with a turn halfway (`TURNS` in `missions.js`), a few quiet seconds before each. And wingmen who really catch what they chase.
- Part 3 (release 47): 7, and wingmen who take orders. An endless run (`endless.js`) with ten kinds of wave and seven things to take along.
- After that (release 52), from about 1,100 sorties by a simulated player with human delays: guns that come back, a nose that stays on a lined-up enemy without a mouse, a pull-up at the last moment, fairer first waves, and recorded sounds. A simulated player is still not a person.

# Aviator beside other flight games

Written 2027-01-01 for the owner's "compare it to other flight games and then it will be playable". Read, not played: reviews and the games' own pages (list at the end); "not said" means they say nothing about it. "Aviator" is release 73.

| | Ace Combat 7 and 8 | Project Wingman | War Thunder, arcade | Turnfight (browser) | Skyedge (browser) | Aviator |
|---|---|---|---|---|---|---|
| Starts in | an install of tens of GB | an install | an install | a browser, no account | a browser | a browser, free, an account or a name on the device |
| Flying | easy, no stall to fear | easy; mouse and keys too touchy for its reviewer | easy, guns reload in the air, a mark says where to aim | mouse, lead mark | mouse | mouse, keys, stick, pad, touch; lead mark, reload, help near the ground; Realistic without any of it |
| Campaign | 20 and 30 missions with checkpoints | 21 missions | none | none | 30 missions | 11 chapters with voiced scenes at home, 35 levels with medals, going on from halfway |
| Enemies with a name | ace squadrons | yes | no | no | no | six aces, and turns halfway through 14 levels |
| Wingmen | poor in 7, obey orders in 8 | yes, can be ordered | no | no | switch between your own jets | attack or cover |
| Cloud | hides you, ices up, shakes | not said | hides you from sight | not said | not said | hides you, ices up, shakes, enemies use it |
| Without an end | score missions | a roguelike campaign mode | online | online | endless, a checkpoint every five waves | endless, ten kinds of wave, something to take after each |
| Online | fights, missions together, computer pilots fill up | none | the whole game | servers never empty, things to capture | not said | fights for up to eight, computer pilots fill up to four |
| Weapons and repairs in flight | fly over the return line, or land | no | in the air | in the air | land on the carrier | missiles and guns come back by themselves; no repairs |
| After a mission | a replay, film or radar | no | no | no | landing grade | points, grade, medal; the flight drawn on the map |
| To earn | dozens of aircraft and parts | aircraft | a very long tree | better aircraft within minutes | skills | paint; all four aircraft are open from the start |

What is missing in Aviator, most felt first:

1. Losing meant starting again. AC7's most repeated complaint. Done in release 71.
2. An online room with nobody in it. Both browser rivals with many players fill theirs. Done in release 73.
3. Coming home has no use. Land on the runway or the carrier and stop: armed and repaired. It gives the flying home, which this game does well, a reason in the middle of a fight. Done in release 73.
4. The endless run always begins at the first wave, so a good player repeats ten easy minutes. Begin at the last fifth wave reached. Done in release 73.
5. No replay. AC shows each flight afterwards as lines on a map: cheap, and it shows a player why he lost. Done in release 75.
6. Friends can only fight each other. Together against computer pilots: what release 73 built carries most of it. After that.
7. Fewer things to look at and to fly than any bought game: four aircraft, one map in six lands. Each new aircraft is a model, a cockpit and days of tuning. Not promised.
8. Left out on purpose: a tree of aircraft to buy (everything here is open and free, and unlocking is what players of War Thunder complain about), fuel and refuelling in Assisted flying.

What no table says: nobody but the made-up player of `tests/hand.js` has flown these levels hundreds of times, and no reviewer has played it at all. Ten minutes of a stranger's play would be worth more than this page.

Sources: PC Gamer and Worthplaying on Ace Combat 8 (September 2026), PCGamesN and a summary of player reviews on Ace Combat 7, PC Gamer on Project Wingman, the War Thunder wiki on arcade battles, the pages of Turnfight and Skyedge on CrazyGames.
