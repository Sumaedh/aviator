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
- After that (release 51), from about 1,100 sorties by a simulated player with human delays: guns that come back, a nose that stays on a lined-up enemy without a mouse, a pull-up at the last moment, fairer first waves, and recorded sounds. A simulated player is still not a person.
