// Sound made on the spot with Web Audio: engine, wind, guns, missiles, explosions and cockpit warning tones. Speech is the one recording.
// The radio lines, all in one file: what is said, and where it starts and how long it runs, in seconds. The words are the key, so a subtitle and its voice cannot drift apart.
const VOICE = {
  'Kestrel Tower. The runway is yours. Full power.': [0.00, 3.53],
  'Shoot at where they will be, not where they are.': [3.68, 2.98],
  'Wheels up. Two gates over the bay, then tea.': [6.81, 3.14],
  'All Kestrels, scramble! Bombers inbound for the field.': [10.10, 3.73],
  'Closer. Fill the windscreen, then fire.': [13.98, 2.89],
  'Vector north. Keep them off the runway.': [17.02, 2.51],
  'Deck is clear. The catapult will do the rest.': [19.68, 2.62],
  'Two contacts, high, coming south. Cleared to engage.': [22.45, 3.66],
  'I am ten minutes out. Until then, they are yours.': [26.26, 3.22],
  'Raid to the north, low. Keep them off the ship.': [29.63, 2.90],
  'Trucks on the coast road. Rockets or bombs, you choose.': [32.68, 3.75],
  'Stay below the ridge. It cannot shoot what it cannot see.': [36.58, 3.49],
  'Their screens have gone dark. Come home.': [40.22, 2.38],
  'Lightning is not flak. I keep telling myself.': [42.75, 3.09],
  'Nothing on the scope. They are in there somewhere.': [45.99, 2.71],
  'Fox two!': [48.85, 0.89],
  'Aircraft in the open. Make every pass count.': [49.89, 3.15],
  'Splash one!': [53.19, 0.99],
  'I have read about you. Let us find out how much is true.': [54.33, 4.05],
  'He turns better than you. Do not fight his fight.': [58.53, 3.06],
  'Good kill, lead!': [61.74, 1.21],
  'Kestrel Tower. Welcome home. The lights are on.': [63.10, 3.42],
  'Gear down. Today of all days, gear down.': [66.67, 3.76],
  'Nice shooting!': [70.58, 1.05]
};
export function createAudio() {
  let ctx = null, master, duck, radioIn, radioOut, tape = null, line = null, said = null, voices = 'all', noiseBuf, n = {}, muted = false, vol = 0.5;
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
    const push = ctx.createWaveShaper(), peak = filter('peaking', 1700, 0.9); peak.gain.value = 7; push.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3.2) * 0.62);
    radioIn = gain(1); radioOut = gain(muted ? 0 : vol); chain(radioIn, filter('highpass', 380), filter('highpass', 300), peak, push, filter('lowpass', 3100), filter('lowpass', 3600), radioOut, comp);
    fetch('assets/radio.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => ctx.decodeAudioData(b)).then(b => { tape = b; }).catch(e => console.warn('radio voices not loaded, subtitles only:', e));
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 6 + (Math.random() * 2 - 1) * 0.25; }
    n.jetF = filter('bandpass', 500, 0.7); n.jetG = gain(0); chain(noise(), n.jetF, n.jetG, master);
    n.rumbleG = gain(0); chain(noise(), filter('lowpass', 110), n.rumbleG, master);
    n.whine = osc('sine', 2400); n.whineG = gain(0); chain(n.whine, n.whineG, master);
    n.p1 = osc('sawtooth', 70); n.p2 = osc('sawtooth', 71.5); n.propF = filter('lowpass', 520); n.propG = gain(0); n.p1.connect(n.propF); chain(n.p2, n.propF, n.propG, master);
    n.windF = filter('bandpass', 900, 0.5); n.windG = gain(0); chain(noise(), n.windF, n.windG, master);
    n.gunLfo = osc('square', 30); n.gunAm = gain(0); n.gunG = gain(0); n.gunLfo.connect(n.gunAm.gain); chain(noise(), filter('bandpass', 900, 0.8), n.gunAm, n.gunG, master);
    n.tone = osc('square', 900); n.toneG = gain(0); chain(n.tone, filter('lowpass', 3000), n.toneG, master); room(); read('hale');
  }
  // Indoors nobody speaks through a radio: the lines of acts.js are in a file of their own (tools/voices.py), fetched the first time the pilot goes home, and heard in a small room. Hale's walk round the aircraft and the opening are in a small one, `hale`, there from the start.
  const told = [], tales = {}; const read = name => tales[name] ||= Promise.all([fetch(`assets/home/${name}.mp3`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)), fetch(`assets/home/${name}.json`).then(r => r.json())]).then(([tape, spots]) => { told.push({ tape, spots }); }).catch(e => { tales[name] = null; console.warn('voices not loaded, subtitles only:', name, e); });
  let voiceIn = null, ear = null, spread = null, tick = 0, tock = false, spit = 0.4, hum = null;
  function room() { const b = ctx.createBuffer(1, ctx.sampleRate * 0.32, ctx.sampleRate), d = b.getChannelData(0), wet = gain(0.16), echo = ctx.createConvolver(); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * 7); echo.buffer = b; voiceIn = gain(1.7); voiceIn.connect(radioOut); ear = ctx.createAnalyser(); ear.fftSize = 1024; ear.smoothingTimeConstant = 0.3; spread = new Uint8Array(ear.frequencyBinCount); voiceIn.connect(ear); chain(voiceIn, echo, filter('lowpass', 3800), wet, radioOut); hum = gain(0); chain(noise(), filter('lowpass', 240), hum, master); }
  function atHome(on) { if (!ctx) return; hum.gain.setTargetAtTime(on ? 0.05 : 0, ctx.currentTime, on ? 0.5 : 0.3); if (on) read('voice'); }
  // What the mouth of whoever speaks at home should be doing: [how far open, how wide], from how loud the voice is and where in its range. Null when there is nothing to hear.
  function lips() { if (!line || !ear) return null; ear.getByteFrequencyData(spread); const hz = ctx.sampleRate / ear.fftSize, band = (a, b) => { let s = 0; const i0 = Math.round(a / hz), i1 = Math.round(b / hz); for (let i = i0; i < i1; i++) s += spread[i]; return s / (i1 - i0) / 255; }, low = band(250, 900), high = band(1800, 3200); return [Math.min(1, Math.max(0, (low - 0.35) * 2.2)), Math.max(-1, Math.min(1, (high - low * 0.75) * 4))]; }
  function hearth(dt, fire) { if ((tick -= dt) < 0) { tick += 1; burst((tock = !tock) ? 2600 : 2300, 9, 0.05, 0.03); } if (fire && (spit -= dt) < 0) { spit = 0.04 + Math.random() * 0.5; burst(900 + Math.random() * 2600, 2, 0.03 + Math.random() * 0.08, 0.02 + Math.random() * 0.04); } }   // the clock and the fire
  function glide(type, notes, cut, vol) { if (!ctx || muted) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = gain(0), end = notes[notes.length - 1][0]; o.type = type; for (const [at, f] of notes) at ? o.frequency.linearRampToValueAtTime(f, t + at) : o.frequency.setValueAtTime(f, t); g.gain.linearRampToValueAtTime(vol, t + end * 0.3); g.gain.setValueAtTime(vol, t + end * 0.7); g.gain.linearRampToValueAtTime(0, t + end); chain(o, filter('lowpass', cut), g, master); o.start(t); o.stop(t + end + 0.1); }
  const effect = name => ({ siren: () => glide('sawtooth', [[0, 210], [1.6, 480], [2.6, 480], [4.4, 230]], 700, 0.1), engines: () => { for (const f of [54, 57, 61.5]) glide('sawtooth', [[0, f], [1.5, f * 1.03], [3.4, f * 0.98]], 190, 0.3); },
    blast: () => { burst(70, 0.3, 1.5, 3, 0.4); burst(420, 0.5, 0.7, 0.9, 0.2); for (let i = 0; i < 9; i++) beep(2400 + Math.random() * 3800, 0.25 + Math.random() * 0.4, 0.03, 0.05 + Math.random() * 0.8); }, set: () => ctx && click() })[name]?.();
  function burst(freq, q, vol, dur, sweep = 1) { if (!ctx || muted) return; const f = filter('bandpass', freq, q), g = gain(vol), s = noise(), t = ctx.currentTime; chain(s, f, g, master); f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.stop(t + dur + 0.05); }
  function beep(freq, dur, vol = 0.12, when = 0) { if (!ctx || muted) return; const o = ctx.createOscillator(), g = gain(0), t = ctx.currentTime + when; o.type = 'triangle'; o.frequency.value = freq; chain(o, g, master); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.02); }
  // Says a line and returns how long it takes, 0 when it stays silent. A recorded line goes over the radio; any other is read by the device's own voice, if that is wanted.
  function say(text, wireless) { hush(); if (voices === 'off' || muted) return 0; const at = VOICE[text], own = told.find(b => b.spots[text]);
    if (own && ctx.state === 'running') { const s = ctx.createBufferSource(), l = { s }, [at, secs] = own.spots[text]; s.buffer = own.tape; s.connect(wireless ? radioIn : voiceIn); s.start(ctx.currentTime + 0.05, at, secs); duck.gain.setTargetAtTime(0.4, ctx.currentTime, 0.05); line = l; s.onended = () => { if (line !== l) return; line = null; duck.gain.setTargetAtTime(1, ctx.currentTime, 0.15); }; return secs + 0.05; }
    if (!at) { if (voices !== 'all' || !window.speechSynthesis) return 0; const v = narrator(); if (!v) return 0; said = new SpeechSynthesisUtterance(text); said.voice = v; said.lang = v.lang; said.rate = 1.02; said.pitch = 0.85; said.volume = Math.min(1, vol * 1.6); const u = said; u.onend = u.onerror = () => { if (said === u) said = null; }; speechSynthesis.speak(u); return 0.4 + text.length * 0.066; }
    if (!tape || ctx.state !== 'running') return 0; const t = ctx.currentTime, s = ctx.createBufferSource(), hiss = noise(), hg = gain(0.05), l = { s, hiss }; s.buffer = tape; chain(s, radioIn); chain(hiss, filter('highpass', 900), hg, radioOut);
    click(); s.start(t + 0.09, at[0], at[1]); duck.gain.setTargetAtTime(0.4, t, 0.05); line = l; s.onended = () => { hiss.stop(); if (line !== l) return; line = null; click(); duck.gain.setTargetAtTime(1, ctx.currentTime, 0.15); }; return at[1] + 0.09; }
  function click() { const s = noise(), g = gain(0.5), t = ctx.currentTime; chain(s, filter('bandpass', 1500, 0.7), g, radioOut); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); s.stop(t + 0.08); }   // the press of the transmit switch
  function hush() { if (line) { const l = line; line = null; l.s.stop(); duck.gain.setTargetAtTime(1, ctx.currentTime, 0.1); } if (said) { said = null; speechSynthesis.cancel(); } }
  // The most natural English voice the device has, a man's where the name tells.
  function narrator() { const score = v => (/natural|neural|premium|enhanced|siri/i.test(v.name) ? 4 : 0) + (/^google/i.test(v.name) ? 2 : 0) + (/en[-_]GB/i.test(v.lang) ? 1 : 0) + (/\bmale|ryan|thomas|guy|george|daniel|arthur|oliver|david|mark/i.test(v.name) ? 3 : 0); return speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)).sort((a, b) => score(b) - score(a))[0]; }
  function hold(on) { if (line) for (const s of [line.s, line.hiss]) if (s) s.playbackRate.value = on ? 0 : 1; }   // a paused flight stops the radio mid-word
  const level = () => { if (master) master.gain.value = radioOut.gain.value = muted ? 0 : vol; if (muted) hush(); };
  if (window.speechSynthesis) speechSynthesis.getVoices();   // the first call only starts the list loading
  return { wake, say, lips, atHome, hearth, effect, hush, hold, talking: () => !!(line || said), voice(v) { voices = v; if (v === 'off') hush(); },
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
    explosion(dist) { const v = Math.min(1, 900 / Math.max(dist, 60)); if (v > 0.02) { burst(160, 0.4, 1.2 * v, 1.6, 0.25); burst(900, 0.5, 0.35 * v, 0.3, 0.3); } },
    flak() { burst(500, 0.8, 0.05, 0.12, 0.5); }, thunder() { burst(90, 0.3, 1.1, 2.8, 0.4); }, gear() { burst(300, 2, 0.2, 0.5, 0.6); },
    gate(last) { beep(880, 0.12); beep(last ? 1760 : 1320, 0.25, 0.12, 0.1); }, good() { beep(660, 0.15); beep(880, 0.15, 0.12, 0.14); beep(1320, 0.4, 0.12, 0.28); }, bad() { beep(300, 0.4, 0.15); beep(220, 0.6, 0.15, 0.3); } };
}
