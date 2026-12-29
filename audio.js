// Sound made on the spot with Web Audio: engine, wind, guns, missiles, explosions and cockpit warning tones.
export function createAudio() {
  let ctx = null, master, noiseBuf, n = {}, muted = false, vol = 0.5;
  const noise = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; };
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes; };
  const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filter = (type, f, q = 1) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  function wake() { // browsers only allow sound after a click or key press
    if (ctx) { ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    master = gain(vol); const comp = ctx.createDynamicsCompressor(); chain(master, comp, ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 6 + (Math.random() * 2 - 1) * 0.25; }
    n.jetF = filter('bandpass', 500, 0.7); n.jetG = gain(0); chain(noise(), n.jetF, n.jetG, master);
    n.rumbleG = gain(0); chain(noise(), filter('lowpass', 110), n.rumbleG, master);
    n.whine = osc('sine', 2400); n.whineG = gain(0); chain(n.whine, n.whineG, master);
    n.p1 = osc('sawtooth', 70); n.p2 = osc('sawtooth', 71.5); n.propF = filter('lowpass', 520); n.propG = gain(0); n.p1.connect(n.propF); chain(n.p2, n.propF, n.propG, master);
    n.windF = filter('bandpass', 900, 0.5); n.windG = gain(0); chain(noise(), n.windF, n.windG, master);
    n.gunLfo = osc('square', 30); n.gunAm = gain(0); n.gunG = gain(0); n.gunLfo.connect(n.gunAm.gain); chain(noise(), filter('bandpass', 900, 0.8), n.gunAm, n.gunG, master);
    n.tone = osc('square', 900); n.toneG = gain(0); chain(n.tone, filter('lowpass', 3000), n.toneG, master);
  }
  function burst(freq, q, vol, dur, sweep = 1) { if (!ctx || muted) return; const f = filter('bandpass', freq, q), g = gain(vol), s = noise(), t = ctx.currentTime; chain(s, f, g, master); f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.stop(t + dur + 0.05); }
  function beep(freq, dur, vol = 0.12, when = 0) { if (!ctx || muted) return; const o = ctx.createOscillator(), g = gain(0), t = ctx.currentTime + when; o.type = 'triangle'; o.frequency.value = freq; chain(o, g, master); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.02); }
  return { wake,
    toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : vol; return muted; }, mute(on) { muted = on; if (master) master.gain.value = on ? 0 : vol; },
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
    volume(v) { vol = v; if (master) master.gain.value = muted ? 0 : v; },
    launch() { burst(1800, 0.6, 0.5, 1.3, 0.2); }, flare() { burst(3000, 1, 0.12, 0.25, 0.5); }, hit() { burst(240, 1.2, 0.7, 0.14, 0.5); },
    explosion(dist) { const v = Math.min(1, 900 / Math.max(dist, 60)); if (v > 0.02) { burst(160, 0.4, 1.2 * v, 1.6, 0.25); burst(900, 0.5, 0.35 * v, 0.3, 0.3); } },
    flak() { burst(500, 0.8, 0.05, 0.12, 0.5); }, thunder() { burst(90, 0.3, 1.1, 2.8, 0.4); }, gear() { burst(300, 2, 0.2, 0.5, 0.6); },
    gate(last) { beep(880, 0.12); beep(last ? 1760 : 1320, 0.25, 0.12, 0.1); }, good() { beep(660, 0.15); beep(880, 0.15, 0.12, 0.14); beep(1320, 0.4, 0.12, 0.28); }, bad() { beep(300, 0.4, 0.15); beep(220, 0.6, 0.15, 0.3); } };
}
