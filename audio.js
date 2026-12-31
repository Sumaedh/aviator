// Sound made on the spot with Web Audio: engine, wind, guns, missiles, explosions and cockpit warning tones. Speech and music are recordings.
export function createAudio() {
  let ctx = null, master, duck, radioIn, radioOut, voiceOut, line = null, voices = 'all', noiseBuf, n = {}, muted = false, vol = 0.5;
  const noise = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; };
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes; };
  const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filter = (type, f, q = 1) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  function wake() { // browsers only allow sound after a click or key press
    if (ctx) { ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    master = gain(muted ? 0 : vol); duck = gain(1); const comp = ctx.createDynamicsCompressor(); chain(master, duck, comp, ctx.destination);
    // A cockpit radio: only the middle of the voice gets through, pushed until it breaks up a little.
    const push = ctx.createWaveShaper(), peak = filter('peaking', 1700, 0.9); peak.gain.value = 4; push.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6) * 1.15);
    radioIn = gain(1); radioOut = gain(muted ? 0 : vol); 
    // Voices do not go through `comp`: at 12 to 1 it flattened every rise and fall, and a loud engine pressed them down.
    const lead = ctx.createDynamicsCompressor(); lead.threshold.value = -12; lead.knee.value = 12; lead.ratio.value = 2.5; lead.attack.value = 0.01; lead.release.value = 0.2; voiceOut = gain(muted ? 0 : vol); chain(voiceOut, lead, ctx.destination); chain(radioIn, filter('highpass', 300), filter('highpass', 260), peak, push, filter('lowpass', 3500), filter('lowpass', 4100), radioOut, lead);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 6 + (Math.random() * 2 - 1) * 0.25; }
    n.jetF = filter('bandpass', 500, 0.7); n.jetG = gain(0); chain(noise(), n.jetF, n.jetG, master);
    n.rumbleG = gain(0); chain(noise(), filter('lowpass', 110), n.rumbleG, master);
    n.whine = osc('sine', 2400); n.whineG = gain(0); chain(n.whine, n.whineG, master);
    n.p1 = osc('sawtooth', 70); n.p2 = osc('sawtooth', 71.5); n.propF = filter('lowpass', 520); n.propG = gain(0); n.p1.connect(n.propF); chain(n.p2, n.propF, n.propG, master);
    n.windF = filter('bandpass', 900, 0.5); n.windG = gain(0); chain(noise(), n.windF, n.windG, master);
    n.gunLfo = osc('square', 30); n.gunAm = gain(0); n.gunG = gain(0); n.gunLfo.connect(n.gunAm.gain); chain(noise(), filter('bandpass', 900, 0.8), n.gunAm, n.gunG, master);
    n.tone = osc('square', 900); n.toneG = gain(0); chain(n.tone, filter('lowpass', 3000), n.toneG, master); room(); read('radio'); read('hale'); if (want) tune(want);
  }
  // Every spoken line is a recording (tools/voices.py) in one of six books, each a file and where every line starts in it and how long it runs. The words are the key, so a caption and its voice cannot drift apart. `radio` is what is said in flight, `hale` his walk round the aircraft and the opening, both there from the start; `aces` is the six enemy aces, fetched when a level has one; `voice` is fetched the first time the pilot goes home, `pub` the first time he goes to the pub, both heard in a small room.
  const STAMP = new URL(import.meta.url).search, told = [], tales = {};   // a book and its list have to be of one release
  const read = name => tales[name] ||= Promise.all([fetch(`assets/home/${name}.mp3${STAMP}`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)), fetch(`assets/home/${name}.json${STAMP}`).then(r => r.json())]).then(([tape, spots]) => { told.push({ tape, spots, air: /radio|aces|calls/.test(name), open: name === 'hale' }); }).catch(e => { tales[name] = null; console.warn('voices not loaded, subtitles only:', name, e); });
  let voiceIn = null, wet = null, ear = null, spread = null, told_ = 0, tick = 0, tock = false, spit = 0.4, hum = null;
  function room() { const b = ctx.createBuffer(2, ctx.sampleRate * 0.32, ctx.sampleRate), echo = ctx.createConvolver(); wet = gain(0.1); for (const ear of [0, 1]) { const d = b.getChannelData(ear); for (let i = Math.round(ctx.sampleRate * 0.012); i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * 7); } echo.buffer = b; voiceIn = gain(1.7); voiceIn.connect(voiceOut); ear = ctx.createAnalyser(); ear.fftSize = 1024; ear.smoothingTimeConstant = 0.3; spread = new Uint8Array(ear.frequencyBinCount); voiceIn.connect(ear); chain(voiceIn, echo, filter('lowpass', 3800), wet, voiceOut); hum = gain(0); chain(noise(), filter('lowpass', 240), hum, master); }
  function atHome(on, pub) { if (!ctx) return; hum.gain.setTargetAtTime(on ? 0.05 : 0, ctx.currentTime, on ? 0.5 : 0.3); if (on) return Promise.all([read(pub ? 'pub' : 'voice'), pub && clip('cheer'), pub && clip('murmur')]); tune(null, 3); crowd(0, 0.5); storm(0); }
  // The pub: people talking, a cheer (tools/pubsound.py), the wind when the power is cut, and small things made on the spot.
  const clips = {}, clip = name => clips[name] ||= fetch(`assets/home/pub_${name}.mp3`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).catch(e => { clips[name] = null; console.warn('no sound:', name, e); });
  let many = null, loud = 0, blow = null;
  async function crowd(v, time = 0.4) { loud = v; if (!v) { many?.g.gain.setTargetAtTime(0, ctx.currentTime, time / 3); many?.s.stop(ctx.currentTime + time * 2); many = null; return; } if (!many) { const b = await clip('murmur'); if (!b || !loud || many) return; const s = ctx.createBufferSource(), g = gain(0); s.buffer = b; s.loop = true; chain(s, g, voiceOut); s.start(); many = { s, g }; } hushed(time); }
  const hushed = (time = 0.3) => many?.g.gain.setTargetAtTime(loud * (line ? 0.5 : 1), ctx.currentTime, time);
  async function cheer(v) { const b = await clip('cheer'); if (!b || !ctx || muted) return; const s = ctx.createBufferSource(); s.buffer = b; chain(s, gain(v), voiceOut); s.start(); }
  function storm(v) { if (!ctx) return; if (!v) { blow?.g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); blow?.s.forEach(s => s.stop(ctx.currentTime + 2)); blow = null; return; } if (!blow) { const n = noise(), r = noise(), f = filter('bandpass', 420, 1.6), g = gain(0), o = ctx.createOscillator(), a = gain(160), o2 = ctx.createOscillator(), rain = gain(0.05); o.frequency.value = 0.13; o2.frequency.value = 0.31; o.connect(a); o2.connect(a); a.connect(f.frequency); chain(n, f, g); chain(r, filter('highpass', 2600), rain, g); g.connect(master); o.start(); o2.start(); blow = { s: [n, r, o, o2], g }; } blow.g.gain.setTargetAtTime(v, ctx.currentTime, 0.12); }
  // Music under a scene (written and played by tools/score.py): one cue at a time, drawn back while somebody speaks. Null lets it die away.
  let air = null, want = null, due = null; const swell = (quick = 0.9) => (hushed(quick), air) && air.g.gain.setTargetAtTime(line ? 0.15 : 0.42, ctx.currentTime, quick);
  async function tune(name, fade = 2) { want = name; if (air) { air.g.gain.setTargetAtTime(0, ctx.currentTime, fade / 4); air.s.stop(ctx.currentTime + fade); air = null; } if (!name || !ctx) return;
    try { const b = await ctx.decodeAudioData(await (await fetch(`assets/home/score_${name}.mp3`)).arrayBuffer()); if (want !== name || air) return; const s = ctx.createBufferSource(), g = gain(line ? 0.15 : 0.42); s.buffer = b; chain(s, g, radioOut); s.start(); air = { s, g }; } catch (e) { console.warn('no music:', name, e); } }
  // Music in a fight (tools/score_fight.py): two layers of one piece going round side by side. `heat` 0 nothing, up to about 0.45 only the pulse underneath, from there on the whole band comes in. Fetched at the first fight. Once a frame.
  const ROUND = 160 / 3; let band = null, score = 1;
  function fight(heat) { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; if (!score) heat = 0;
    if (!band) { if (heat <= 0) return; const b = band = { out: gain(0), on: null, cold: 0 }; b.out.connect(ctx.destination); Promise.all(['chase', 'fight'].map(async n => ctx.decodeAudioData(await (await fetch(`assets/home/score_${n}.mp3`)).arrayBuffer()))).then(tapes => { b.tapes = tapes; }).catch(e => console.warn('no fight music:', e)); }
    if (!band.tapes || (!band.on && heat <= 0)) return;
    if (!band.on) { band.on = band.tapes.map(tape => { const s = ctx.createBufferSource(), g = gain(0); s.buffer = tape; s.loop = true; s.loopStart = 0.1; s.loopEnd = 0.1 + ROUND; chain(s, g, band.out); s.start(t + 0.05, 0.1); return { s, g }; }); band.out.gain.value = 0; }
    if (heat > 0) band.cold = t; else if (t - band.cold > 9) { for (const { s } of band.on) s.stop(); band.on = null; return; }   // over: the next fight starts from the first bar
    const full = Math.max(0, Math.min(1, (heat - 0.45) / 0.3)), [low, all] = band.on; low.g.gain.setTargetAtTime(heat > 0 ? 0.9 : 0, t, heat > 0 ? 0.8 : 2.2); all.g.gain.setTargetAtTime(full, t, full > 0 ? 0.35 : 1.8); band.out.gain.setTargetAtTime(muted ? 0 : vol * score * (line ? 0.35 : 0.85), t, 0.15); }
  // What the mouth of whoever speaks at home should be doing: [how far open, how wide], from how loud the voice is and where in its range. Null when there is nothing to hear.
  function lips() { if (!line || !ear) return null; ear.getByteFrequencyData(spread); const hz = ctx.sampleRate / ear.fftSize, band = (a, b) => { let s = 0; const i0 = Math.round(a / hz), i1 = Math.round(b / hz); for (let i = i0; i < i1; i++) s += spread[i]; return s / (i1 - i0) / 255; }, low = band(250, 900), high = band(1800, 3200); return [Math.min(1, Math.max(0, (low - 0.35) * 2.2)), Math.max(-1, Math.min(1, (high - low * 0.75) * 4))]; }
  function hearth(dt, fire) { if ((tick -= dt) < 0) { tick += 1; burst((tock = !tock) ? 2600 : 2300, 9, 0.05, 0.03); } if (fire && (spit -= dt) < 0) { spit = 0.04 + Math.random() * 0.5; burst(900 + Math.random() * 2600, 2, 0.03 + Math.random() * 0.08, 0.02 + Math.random() * 0.04); } }   // the clock and the fire
  function glide(type, notes, cut, vol) { if (!ctx || muted) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = gain(0), end = notes[notes.length - 1][0]; o.type = type; for (const [at, f] of notes) at ? o.frequency.linearRampToValueAtTime(f, t + at) : o.frequency.setValueAtTime(f, t); g.gain.linearRampToValueAtTime(vol, t + end * 0.3); g.gain.setValueAtTime(vol, t + end * 0.7); g.gain.linearRampToValueAtTime(0, t + end); chain(o, filter('lowpass', cut), g, master); o.start(t); o.stop(t + end + 0.1); }
  const effect = name => ({ siren: () => glide('sawtooth', [[0, 210], [1.6, 480], [2.6, 480], [4.4, 230]], 700, 0.1), engines: () => { for (const f of [54, 57, 61.5]) glide('sawtooth', [[0, f], [1.5, f * 1.03], [3.4, f * 0.98]], 190, 0.3); },
    blast: () => { burst(70, 0.3, 1.5, 3, 0.4); burst(420, 0.5, 0.7, 0.9, 0.2); for (let i = 0; i < 9; i++) beep(2400 + Math.random() * 3800, 0.25 + Math.random() * 0.4, 0.03, 0.05 + Math.random() * 0.8); }, set: () => ctx && click(),
    murmur: () => ctx && crowd(0.34), low: () => ctx && crowd(0.12, 0.6), quiet: () => ctx && crowd(0, 0.5), cheer: () => ctx && cheer(0.55), toast: () => ctx && cheer(0.3), storm: () => storm(0.16), gust: () => { storm(0.5); burst(300, 0.6, 0.5, 2.4, 0.5); }, calm: () => storm(0.16),
    hook: () => { beep(3100, 0.09, 0.05); beep(4700, 0.16, 0.03, 0.02); burst(1900, 4, 0.16, 0.05); }, down: () => { burst(190, 1.4, 0.5, 0.09, 0.6); beep(2350, 0.12, 0.03, 0.01); }, clink: () => { for (let i = 0; i < 5; i++) { const f = 2100 + Math.random() * 2300; beep(f, 0.35, 0.035, i * 0.045); beep(f * 2.31, 0.2, 0.02, i * 0.045); } }, pour: () => { burst(700, 1.5, 0.14, 2.2, 2.4); burst(2400, 1, 0.05, 2, 0.7); },
    door: () => { burst(95, 0.7, 1.3, 0.28, 0.5); burst(700, 0.8, 0.5, 0.12, 0.5); for (let i = 0; i < 4; i++) burst(1500 + 400 * i, 5, 0.12, 0.05 + 0.03 * i); }, shut: () => { burst(110, 0.8, 0.7, 0.2, 0.5); burst(1400, 4, 0.14, 0.05); } })[name]?.();
  function burst(freq, q, vol, dur, sweep = 1) { if (!ctx || muted) return; const f = filter('bandpass', freq, q), g = gain(vol), s = noise(), t = ctx.currentTime; chain(s, f, g, master); f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.stop(t + dur + 0.05); }
  function beep(freq, dur, vol = 0.12, when = 0) { if (!ctx || muted) return; const o = ctx.createOscillator(), g = gain(0), t = ctx.currentTime + when; o.type = 'triangle'; o.frequency.value = freq; chain(o, g, master); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.02); }
  // Says a line and returns how long it takes, 0 when it stays silent. What is said in flight goes over the radio, with its hiss and the click of the switch.
  function say(text, wireless) { hush(); const own = told.find(b => b.spots[text]); if (voices === 'off' || muted || !ctx) return 0;
    if (!own || ctx.state !== 'running') { const asked = performance.now(); due = text; Promise.all(Object.values(tales)).then(() => { const own = told.find(b => b.spots[text]); if (own && due === text && ctx.state === 'running' && performance.now() - asked < (own.air ? 2500 : 15000)) say(text, wireless); }); return 0; }   // the first line after the first click: said as soon as its recording has come
    const t = ctx.currentTime, [at, secs] = own.spots[text], s = ctx.createBufferSource(), l = line = { s }; s.buffer = own.tape; s.connect(own.air || wireless ? radioIn : voiceIn); wet.gain.value = own.open ? 0 : 0.1; s.start(t + 0.07, at, secs); duck.gain.setTargetAtTime(own.air ? 0.28 : 0.4, t, 0.05); swell(0.2);
    if (own.air) { l.hiss = noise(); chain(l.hiss, filter('highpass', 900), gain(0.05), radioOut); click(); }
    s.onended = () => { l.hiss?.stop(); if (line !== l) return; line = null; if (own.air) click(); swell(); duck.gain.setTargetAtTime(1, ctx.currentTime, 0.15); }; return secs + 0.07; }
  function click() { const s = noise(), g = gain(0.5), t = ctx.currentTime; chain(s, filter('bandpass', 1500, 0.7), g, radioOut); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); s.stop(t + 0.08); }   // the press of the transmit switch
  function hush() { due = null; if (line) { const l = line; line = null; l.s.stop(); swell(); duck.gain.setTargetAtTime(1, ctx.currentTime, 0.1); } }
  function hold(on) { for (const s of [line?.s, line?.hiss, air?.s]) if (s) s.playbackRate.value = on ? 0 : 1; }   // a pause stops the radio, or whoever speaks at home and the music under it, mid-word
  const level = () => { if (master) master.gain.value = radioOut.gain.value = voiceOut.gain.value = muted ? 0 : vol; if (muted) hush(); };
  return { wake, say, lips, fight, music(v) { score = { off: 0, quiet: 0.45 }[v] ?? 1; }, won() { if (score) { fight(0); band?.on?.forEach(({ g }) => g.gain.setTargetAtTime(0, ctx.currentTime, 0.12)); tune('won', 0.3); } else this.good(); }, atHome, bring: name => ctx && read(name), notice: () => { beep(740, 0.16, 0.1); beep(740, 0.16, 0.1, 0.24); beep(988, 0.3, 0.12, 0.48); }, tune, hearth, effect, hush, hold, talking: () => !!line, voice(v) { voices = v; if (v === 'off') hush(); },
    mute(on) { muted = on; level(); },
    // Called every frame with what the player's aircraft is doing.
    update(ac, f) {
      if (!ctx) return; const t = ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.08), live = ac && ac.alive && !f.paused ? 1 : 0, jet = ac && !ac.spec.power, cock = f.cockpit ? 0.7 : 1;
      const thr = ac ? ac.thr : 0, ab = ac ? ac.ab : 0, V = ac ? ac.vel.length() : 0;
      set(n.jetG.gain, live && jet ? (0.05 + 0.14 * thr + 0.2 * ab) * cock : 0); set(n.jetF.frequency, 350 + 900 * thr + 500 * ab);
      set(n.rumbleG.gain, live ? (jet ? 0.15 * thr + 0.6 * ab : 0.25 * thr) * cock : 0); set(n.whineG.gain, live && jet ? 0.012 + 0.02 * thr : 0); set(n.whine.frequency, 1500 + 2400 * thr);
      set(n.propG.gain, live && !jet ? (0.05 + 0.1 * thr) * cock : 0); if (ac) { set(n.p1.frequency, 48 + 62 * thr + V * 0.08); set(n.p2.frequency, 49.5 + 63 * thr + V * 0.08); set(n.propF.frequency, 300 + 700 * thr); }
      set(n.windG.gain, live ? Math.min(0.35, (V / 320) ** 2 * 0.3 + Math.max(0, f.g - 4) * 0.03) : 0); set(n.windF.frequency, 500 + V * 3);
      const firing = live && f.firing; set(n.gunG.gain, firing ? 0.5 : 0); n.gunAm.gain.value = firing ? 0.5 : 0; if (ac) n.gunLfo.frequency.value = jet ? 55 : 19;
      // One warning tone at a time, most urgent first.
      const ph = (rate) => Math.floor(t * rate) % 2 === 0; let on = false, freq = 900;
      if (live && f.missile) { on = ph(14); freq = 2300; } else if (live && f.pullUp) { on = true; freq = ph(5) ? 1250 : 850; } else if (live && f.stall) { on = ph(9); freq = 420; } else if (live && f.lock >= 1) { on = true; freq = 1500; } else if (live && f.lock > 0) { on = ph(7); freq = 1100; }
      n.tone.frequency.value = freq; n.toneG.gain.value = on && !muted ? 0.035 : 0;
    },
    volume(v) { vol = v; level(); },
    launch() { burst(1800, 0.6, 0.5, 1.3, 0.2); }, flare() { burst(3000, 1, 0.12, 0.25, 0.5); }, hit() { burst(240, 1.2, 0.7, 0.14, 0.5); },
    mark() { const t = ctx?.currentTime || 0; if (t - told_ < 0.05) return; told_ = t; burst(2900, 5, 0.5, 0.05, 0.7); }, kill(big) { burst(62, 0.5, big ? 2.2 : 1.5, big ? 1.1 : 0.6, 0.5); burst(1300, 1.5, 0.5, 0.12, 0.3); beep(1245, 0.09, 0.07, 0.05); beep(1865, big ? 0.5 : 0.28, 0.07, 0.13); },   // a round striking home; and the thump and two notes that say he is finished
    explosion(dist) { const v = Math.min(1, 900 / Math.max(dist, 60)); if (v > 0.02) { burst(160, 0.4, 1.2 * v, 1.6, 0.25); burst(900, 0.5, 0.35 * v, 0.3, 0.3); } },
    flak() { burst(500, 0.8, 0.05, 0.12, 0.5); }, thunder() { burst(90, 0.3, 1.1, 2.8, 0.4); }, gear() { burst(300, 2, 0.2, 0.5, 0.6); },
    gate(last) { beep(880, 0.12); beep(last ? 1760 : 1320, 0.25, 0.12, 0.1); }, good() { beep(660, 0.15); beep(880, 0.15, 0.12, 0.14); beep(1320, 0.4, 0.12, 0.28); }, bad() { beep(300, 0.4, 0.15); beep(220, 0.6, 0.15, 0.3); } };
}
