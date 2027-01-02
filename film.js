// The opening film. It can play while the game is still loading, when the page stands still for seconds at a time. So picture, sound and voice are the file's own, and the words lie over it
// as animations of `opacity`, which the browser runs outside the page's thread as it does the video. Nothing in here needs the rest of the game, and nothing has to be called while it runs.
export const REEL = 'assets/film/opening.mp4';   // the film's file, 'assets/film/opening.mp4' once the finished one is there. Without one the lines are said over the duel behind the menu
const LONG = 47, RAMP = 0.2;
// when each piece of a line begins and ends, in seconds, and its words: together they are INTRO in main.js, spoken where SAYS in tools/film/sound.py puts them
export const CUES = [[0.8, 2.25, 'The north coast.'], [2.3, 9, 'Forty miles of rock, cold water and weather, and one airfield holding all of it.'],
  [10, 15, 'For three winters the raiders have come down the strait at first light.'], [15.1, 20.1, 'For three winters the pilots of Kestrel Field have gone up to meet them.'],
  [20.3, 24.65, 'The best of those pilots are taught here, by the ones who came back.'], [24.75, 27.8, 'Most who start the course don’t finish it.'],
  [28, 32.25, 'At the end of it ten names go on a board in the briefing room.'], [32.35, 37.2, 'Those ten fly the one sortie that can end this.'],
  [37.7, 39.65, 'Operation Northlight.'], [39.75, 42.4, 'Your name is not on the board yet.']];
// ready: it can play to its end without a stop (rejected if it cannot be had). play(): only inside a click or a key. done: { whole, at } when it has ended, was stopped, or has hung for 8 s. video: for volume and mute.
export function film(src, size) {
  const box = document.createElement('div'), v = document.createElement('video'), off = new AbortController(), on = { signal: off.signal }; let over, same = 0, last = -1, went = false;
  box.id = 'film'; box.dataset.size = size || ''; v.playsInline = true; v.preload = 'auto'; v.src = src; box.append(v);
  const words = CUES.map(([a, z, text]) => { const p = document.createElement('p'), k = (s, opacity) => ({ opacity, offset: s / LONG }); p.textContent = text; box.append(p);
    const w = p.animate([k(0, 0), k(a, 0), k(a + RAMP, 1), k(z - RAMP, 1), k(z, 0), k(LONG, 0)], { duration: LONG * 1000, fill: 'both' }); w.pause(); return w; });
  const keep = () => { const t = v.currentTime * 1000, runs = !v.paused && !v.ended && v.readyState > 2; for (const w of words) if (!runs) { w.pause(); w.currentTime = t; } else if (w.playState !== 'running' || Math.abs(w.currentTime - t) > 150) w.startTime = performance.now() - t; };   // not the timeline's own time: that is the last frame's, seconds old while the game loads, and the words then ran ahead
  const done = new Promise(ok => { over = ok; }), finish = whole => { if (off.signal.aborted) return; off.abort(); clearInterval(watch); over({ whole, at: v.currentTime }); v.pause(); words.forEach(w => w.pause()); box.classList.remove('on'); setTimeout(() => { v.removeAttribute('src'); box.remove(); }, 900); };
  const ready = new Promise((ok, no) => { v.addEventListener('canplaythrough', ok, on); v.addEventListener('loadedmetadata', () => setTimeout(ok, 3000), on); v.addEventListener('error', no, on); }); ready.catch(() => {});   // a phone fetches no more than the beginning before it is touched
  for (const e of ['playing', 'pause', 'waiting', 'seeked', 'timeupdate']) v.addEventListener(e, keep, on); v.addEventListener('ended', () => finish(true), on); v.addEventListener('error', () => finish(false), on);
  const each = () => { if (off.signal.aborted) return; keep(); requestAnimationFrame(each); }; requestAnimationFrame(each);   // and before every picture the page itself draws: the first one after it has stood still then has the right words
  document.addEventListener('visibilitychange', () => { if (went) document.hidden ? v.pause() : v.play().catch(() => finish(false)); }, on);
  const watch = setInterval(() => { same = went && !document.hidden && v.currentTime === last ? same + 1 : 0; last = v.currentTime; if (same >= 8) finish(false); }, 1000);
  document.body.append(box);
  return { video: v, ready, done, play() { went = true; box.classList.add('on'); v.play().catch(() => finish(false)); }, stop: () => finish(false) };
}

// The trailer behind "Watch the trailer" in the menu (made by tools/film/trailer.py). Fetched only when asked for: the wide one, or the tall one where the screen stands upright. Settles when it is over or has been closed.
export function trailer(stamp, sound) {
  const box = document.createElement('dialog'), v = document.createElement('video'), note = document.createElement('p'), shut = document.createElement('button');
  box.id = 'trailer'; box.setAttribute('aria-label', 'Trailer'); note.setAttribute('role', 'status'); note.textContent = 'Loading the trailer'; shut.className = 'btn'; shut.type = 'button'; shut.textContent = 'Close';
  v.playsInline = true; v.volume = sound.volume; v.muted = sound.muted; v.src = `assets/film/trailer_${innerHeight > innerWidth ? 'tall' : 'wide'}.mp4${stamp}`; box.append(v, note, shut); document.body.append(box); box.showModal();
  const play = () => v.play().catch(e => { if (e.name === 'NotAllowedError') { v.controls = true; note.textContent = ''; } }), away = () => document.hidden ? v.pause() : play();
  v.onplaying = () => { note.textContent = ''; }; v.onwaiting = () => { note.textContent = 'Loading the trailer'; }; v.onerror = () => { note.textContent = 'The trailer did not load. Check your connection and try again.'; };
  v.onended = shut.onclick = () => box.close(); box.onclick = e => { if (e.target === box) box.close(); }; box.onkeydown = e => e.stopPropagation(); document.addEventListener('visibilitychange', away); play();   // the keys are the trailer's while it is up: Esc closes it, and 1 to 7 must not turn the page behind it
  return new Promise(ok => { box.onclose = () => { document.removeEventListener('visibilitychange', away); v.onerror = v.onwaiting = null; v.removeAttribute('src'); v.load(); box.remove(); ok(); }; });
}
