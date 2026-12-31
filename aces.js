// The enemy pilots with names: paint, way of flying, and what they say on the radio. Data only: `way` is read by pilot() in battle.js, missions.js says who turns up where, main.js lets them talk.
// Every line is a recording (assets/home/aces.mp3, tools/lines_aces.json): change the words and it has to be made again.
export const ACES = {
  Magpie: { scheme: 'splinter', way: {}, note: 'Patient. Turns better than you and waits.',
    in: 'There you are. I was told you were worth the petrol.', hit: 'Careful. That was a warning.', hurt: 'Better. Much better.', out: 'Well. There it is, then.', won: 'You were good. Somebody should have told you sooner.' },
  Heron: { scheme: 'arctic', way: { high: true }, note: 'Strikes from above and climbs away. Do not follow: wait for the next dive.',
    in: 'Look up, little Kestrel. No. Higher.', hit: 'You never look up. None of you ever look up.', hurt: 'You climbed after me. Nobody does that.', out: 'Low again. I always hated being low.', won: 'All that sky, and you stayed at the bottom of it.' },
  'Red Kite': { scheme: 'racer', way: { close: true }, note: 'No missiles, only the gun, and only from very close.',
    in: 'No missiles, no tricks. Come here and fight me!', hit: 'Did that hurt? That was meant to hurt!', hurt: 'Yes! Finally! Somebody who can shoot!', out: 'Good! Good! Tell them it was close!', won: 'Is that all? I had only just warmed up!' },
  Petrel: { scheme: 'ocean', way: { low: true }, note: 'Lives just above the ground and wants you to follow.',
    in: 'Down here, Kestrel, in the weeds. Are you frightened of the ground?', hit: 'Too high and too slow. Like all the others.', hurt: 'That’s my wing you’re shooting at. I liked that wing.', out: 'I told them. One day, too low.', won: 'Flat as a plate, and you still couldn’t follow me.' },
  Nightjar: { scheme: 'night', way: { flee: true }, note: 'Slips away when hurt, and comes back when you have stopped looking.',
    in: 'Don’t turn round.', hit: 'Quiet, now. Nearly over.', hurt: 'You can see me. How can you see me?', flee: 'Lost me already?', out: 'It’s so bright.', won: 'You never saw me. They never do.' },
  Jackdaw: { scheme: 'tiger', way: { far: true }, note: 'Fires from a long way off. Get in close and stay there.',
    in: 'I could hit you from here, you know. I think I will.', hit: 'Told you. I did tell you.', hurt: 'No, no, no. That’s not how this goes!', out: 'That’s not fair. I wasn’t ready!', won: 'And that’s how far away I was. Look it up.' }
};
/** Makes an enemy one of them. Before the aircraft is drawn: the paint is chosen here. */
export function christen(ac, name) { const A = ACES[name]; ac.ace = true; ac.name = name; ac.scheme = A.scheme; ac.ai.way = A.way; if (A.way.close) ac.stores.aam = 0; return ac; }
