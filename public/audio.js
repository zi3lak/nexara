// NEXARA audio engine: adaptive soundtrack (menu / calm / war moods with crossfades, shuffle bags, breathers),
// planet ambience bed, sampled + synthesized sound effects with stereo position, ducking and a shared reverb.
'use strict';
(function () {
  const LS = localStorage;
  const BASE = '/assets/audio/';
  const st = {
    music: LS.getItem('nx_music') !== '0',
    sfx: LS.getItem('nx_sound') !== '0',
    mvol: LS.getItem('nx_mvol') !== null ? +LS.getItem('nx_mvol') : 0.55,
    svol: LS.getItem('nx_svol') !== null ? +LS.getItem('nx_svol') : 0.8,
  };
  let ctx = null, analyser = null, master, comp, musicBus, musicLP, musicDuck, sfxBus, revSend, ambBus, reverb;
  let manifest = null, unlocked = false;
  const buffers = {};      // decoded sfx samples
  const lastPlay = {};     // per sound rate limit
  let voices = 0;

  // ---------- context & routing ----------
  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.25;
    master = ctx.createGain(); master.gain.value = 0.9;
    master.connect(comp); comp.connect(ctx.destination);
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048; comp.connect(analyser);
    // music: deck gains -> duck -> lowpass (menu/pause muffle) -> volume
    musicBus = ctx.createGain(); musicBus.gain.value = st.music ? st.mvol : 0;
    musicLP = ctx.createBiquadFilter(); musicLP.type = 'lowpass'; musicLP.frequency.value = 20000; musicLP.Q.value = 0.5;
    musicDuck = ctx.createGain();
    musicDuck.connect(musicLP); musicLP.connect(musicBus); musicBus.connect(master);
    // effects with a generated plate-like reverb send
    sfxBus = ctx.createGain(); sfxBus.gain.value = st.sfx ? st.svol : 0; sfxBus.connect(master);
    reverb = ctx.createConvolver(); reverb.buffer = impulse(2.4, 2.8);
    revSend = ctx.createGain(); revSend.gain.value = 0.32; revSend.connect(reverb); reverb.connect(sfxBus);
    ambBus = ctx.createGain(); ambBus.gain.value = 0; ambBus.connect(sfxBus);
    loadManifest();
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ramp(master.gain, 0, 0.6); else { ctx.resume(); ramp(master.gain, 0.9, 0.8); }
    });
    return true;
  }
  function impulse(sec, decay) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 90 ? i / 90 : 1);
    }
    return b;
  }
  function ramp(param, v, sec) {
    const t = ctx.currentTime; param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.linearRampToValueAtTime(v, t + sec);
  }
  // browsers allow audio only after a user gesture: unlock on the first one
  function unlock() {
    if (unlocked) return; if (!init()) return;
    unlocked = true; ctx.resume();
    if (wantMood) setMood(wantMood, true);
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach((e) => addEventListener(e, unlock, { capture: true, passive: true }));

  async function loadManifest() {
    try { manifest = await (await fetch(BASE + 'manifest.json', { cache: 'no-cache' })).json(); } catch (e) { manifest = { music: {}, sfx: {} }; return; }
    for (const [k, files] of Object.entries(manifest.sfx || {})) {
      buffers[k] = [];
      for (const f of [].concat(files)) {
        fetch(BASE + 'sfx/' + f).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => buffers[k].push(b)).catch(() => {});
      }
    }
    if (wantMood) setMood(wantMood, true);
  }

  // ---------- music: two decks, crossfade, shuffle bag per mood ----------
  const decks = [];
  let cur = null, mood = null, wantMood = 'menu', bags = {}, lastTrack = null, warUntil = 0, breather = 0, nowCb = null, sting = null;
  function deck() {
    const a = new Audio(); a.preload = 'auto'; a.crossOrigin = 'anonymous';
    const src = ctx.createMediaElementSource(a), g = ctx.createGain(); g.gain.value = 0;
    src.connect(g); g.connect(musicDuck);
    const d = { a, g, track: null };
    a.addEventListener('timeupdate', () => { if (d === cur && a.duration && a.duration - a.currentTime < 7 && !d.leaving) { d.leaving = true; next(); } });
    a.addEventListener('ended', () => { if (d === cur && !d.leaving) { d.leaving = true; next(); } });
    return d;
  }
  function pick(m) {
    const list = (manifest && manifest.music && manifest.music[m]) || [];
    if (!list.length) return null;
    if (!bags[m] || !bags[m].length) {
      bags[m] = list.slice().sort(() => Math.random() - 0.5);
      // the menu theme (first entry) always opens the menu playlist
      if (m === 'menu' && !bags._menuOpened) { bags._menuOpened = 1; bags[m] = [list[0], ...bags[m].filter((x) => x !== list[0])]; }
      if (bags[m].length > 1 && bags[m][0].file === lastTrack) bags[m].push(bags[m].shift());
    }
    return bags[m].shift();
  }
  function play(track, fade) {
    if (!track || !ctx) return;
    if (decks.length < 2) { decks.push(deck()); decks.push(deck()); }
    const d = decks[0] === cur ? decks[1] : decks[0], old = cur;
    d.a.src = BASE + 'music/' + track.file; d.track = track; d.leaving = false;
    d.a.currentTime = 0; d.a.play().catch(() => {});
    const t = ctx.currentTime;
    d.g.gain.cancelScheduledValues(t); d.g.gain.setValueAtTime(0.0001, t); d.g.gain.exponentialRampToValueAtTime(track.gain || 1, t + fade);
    if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(Math.max(0.0001, old.g.gain.value), t); old.g.gain.exponentialRampToValueAtTime(0.0001, t + fade); const oa = old.a; setTimeout(() => { if (oa !== cur.a) oa.pause(); }, fade * 1000 + 200); }
    cur = d; lastTrack = track.file;
    if (nowCb) nowCb(track);
  }
  function next() {
    if (!mood) return;
    // calm music sometimes breathes: a short pause with only the planet ambience, so the loop never feels endless
    if (mood === 'calm' && Math.random() < 0.3) {
      const d = cur; if (d) { const t = ctx.currentTime; d.g.gain.cancelScheduledValues(t); d.g.gain.setValueAtTime(Math.max(0.0001, d.g.gain.value), t); d.g.gain.exponentialRampToValueAtTime(0.0001, t + 6); }
      clearTimeout(breather);
      breather = setTimeout(() => { if (mood === 'calm') play(pick('calm'), 5); }, 6000 + 10000 + Math.random() * 14000);
      return;
    }
    play(pick(mood), mood === 'war' ? 3 : 6);
  }
  function setMood(m, force) {
    wantMood = m;
    if (!ctx || !manifest || !unlocked) return;
    if (m === mood && !force && cur) return;
    mood = m; clearTimeout(breather);
    play(pick(m), m === 'war' ? 2.5 : 4);
    ramp(ambBus.gain, m === 'menu' ? 0 : 0.22, 3);
    if (m !== 'menu') startAmbience();
  }
  // combat pulls the soundtrack into a war track; 45 s of quiet brings the colony music back
  function combat() {
    warUntil = performance.now() + 45000;
    if (mood === 'calm') setMood('war');
  }
  setInterval(() => { if (mood === 'war' && performance.now() > warUntil) setMood('calm'); }, 2000);

  let ambSrc = null;
  function startAmbience() {
    if (ambSrc || !buffers.ambience || !buffers.ambience.length) return;
    ambSrc = ctx.createBufferSource(); ambSrc.buffer = buffers.ambience[0]; ambSrc.loop = true;
    ambSrc.connect(ambBus); ambSrc.start();
  }
  function muffle(on) { if (ctx) { const t = ctx.currentTime; musicLP.frequency.cancelScheduledValues(t); musicLP.frequency.setValueAtTime(musicLP.frequency.value, t); musicLP.frequency.exponentialRampToValueAtTime(on ? 700 : 20000, t + 0.6); } }
  function duck(db, sec) {
    if (!ctx) return; const t = ctx.currentTime, v = Math.pow(10, -db / 20);
    musicDuck.gain.cancelScheduledValues(t); musicDuck.gain.setValueAtTime(musicDuck.gain.value, t);
    musicDuck.gain.linearRampToValueAtTime(v, t + 0.08); musicDuck.gain.linearRampToValueAtTime(1, t + sec);
  }
  function playSting(name) {
    if (!ctx || !manifest || !manifest.music.stings || !manifest.music.stings[name]) return;
    mood = null; clearTimeout(breather);
    if (cur) { const t = ctx.currentTime; cur.g.gain.cancelScheduledValues(t); cur.g.gain.setValueAtTime(Math.max(0.0001, cur.g.gain.value), t); cur.g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5); }
    ramp(ambBus.gain, 0, 2);
    if (!sting) { sting = new Audio(); const s = ctx.createMediaElementSource(sting); s.connect(musicDuck); }
    sting.src = BASE + 'music/' + manifest.music.stings[name].file; sting.currentTime = 0; sting.play().catch(() => {});
  }

  // ---------- sound effects ----------
  // view: function returning { x, y, w, h, z } of the camera in world pixels, for stereo position and distance
  let view = null;
  function spatial(wx, wy) {
    if (wx === undefined || !view) return { pan: 0, gain: 1 };
    const v = view(); const sx = (wx - v.x) * v.z, sy = (wy - v.y) * v.z;
    const nx = (sx - v.w / 2) / (v.w / 2), ny = (sy - v.h / 2) / (v.h / 2);
    const d = Math.hypot(nx, ny * 0.8);
    return { pan: Math.max(-0.85, Math.min(0.85, nx * 0.7)), gain: d < 1.1 ? 1 : 1 / (1 + (d - 1.1) * (d - 1.1) * 3), far: d > 1.1 };
  }
  function out(pan, gain, rev) {
    const g = ctx.createGain(); g.gain.value = gain;
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan; g.connect(p); p.connect(sfxBus); if (rev) { const s = ctx.createGain(); s.gain.value = rev; p.connect(s); s.connect(revSend); } }
    else { g.connect(sfxBus); }
    return g;
  }
  function ok(name, minMs, maxVoices) {
    if (!st.sfx || !ctx || !unlocked) return false;
    const now = performance.now(); if (now - (lastPlay[name] || 0) < minMs) return false;
    if (voices > (maxVoices || 24)) return false;
    lastPlay[name] = now; return true;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  function env(g, t, a, peak, dec, sus, rel) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * sus), t + a + dec);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec + rel);
    return t + a + dec + rel;
  }
  function osc(type, f, dst, t, end) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dst); o.start(t); o.stop(end + 0.05);
    voices++; o.onended = () => voices--; return o;
  }
  let noiseBuf = null;
  function noise(dst, t, end) {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(dst); s.start(t, Math.random()); s.stop(end + 0.05);
    voices++; s.onended = () => voices--; return s;
  }
  function filt(type, f, q, dst) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; b.connect(dst); return b; }
  function sample(name, pan, gain, rate, rev) {
    const list = buffers[name]; if (!list || !list.length) return false;
    const s = ctx.createBufferSource(); s.buffer = list[(Math.random() * list.length) | 0];
    s.playbackRate.value = rate || rnd(0.94, 1.06);
    s.connect(out(pan, gain, rev)); s.start(); voices++; s.onended = () => voices--;
    return true;
  }

  // synthesized voices: small, layered, every call slightly different
  const SYN = {
    click(o) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const e = env(g, t, 0.002, 0.22, 0.03, 0.2, 0.04);
      osc('sine', rnd(1750, 1900), g, t, e).frequency.exponentialRampToValueAtTime(1200, t + 0.05);
      const n = ctx.createGain(); n.connect(o); env(n, t, 0.001, 0.08, 0.012, 0.1, 0.01); noise(filt('highpass', 5000, 0.7, n), t, t + 0.03); },
    select(o) { const t = ctx.currentTime; [[880, 0], [1320, 0.055]].forEach(([f, d]) => { const g = ctx.createGain(); g.connect(o); const e = env(g, t + d, 0.004, 0.16, 0.08, 0.3, 0.18); osc('triangle', f * rnd(0.99, 1.01), g, t + d, e); }); },
    place(o) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const e = env(g, t, 0.003, 0.5, 0.09, 0.2, 0.12);
      const b = osc('sine', 150, g, t, e); b.frequency.exponentialRampToValueAtTime(55, t + 0.18);
      const h = ctx.createGain(); h.connect(o); const e2 = env(h, t + 0.05, 0.01, 0.12, 0.12, 0.3, 0.2); osc('triangle', 660, h, t + 0.05, e2).frequency.exponentialRampToValueAtTime(990, t + 0.2);
      const n = ctx.createGain(); n.connect(o); env(n, t, 0.002, 0.2, 0.05, 0.1, 0.05); noise(filt('bandpass', 1800, 1.2, n), t, t + 0.12); },
    road(o) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const e = env(g, t, 0.01, 0.25, 0.12, 0.3, 0.12);
      const f = filt('bandpass', 600, 6, g); f.frequency.exponentialRampToValueAtTime(3200, t + 0.22); noise(f, t, e);
      const s = ctx.createGain(); s.connect(o); const e2 = env(s, t, 0.01, 0.06, 0.1, 0.4, 0.1); osc('sawtooth', 220, filt('lowpass', 1400, 1, s), t, e2).frequency.exponentialRampToValueAtTime(440, t + 0.2); },
    flag(o) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const e = env(g, t, 0.002, 0.2, 0.3, 0.2, 0.5);
      const c = osc('sine', 1240, g, t, e), m = ctx.createOscillator(), mg = ctx.createGain(); m.frequency.value = 1240 * 1.41; mg.gain.value = 600; m.connect(mg); mg.connect(c.frequency); m.start(t); m.stop(e); },
    demolish(o) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const e = env(g, t, 0.005, 0.35, 0.25, 0.2, 0.3);
      noise(filt('lowpass', 900, 0.8, g), t, e); const s = ctx.createGain(); s.connect(o); const e2 = env(s, t, 0.005, 0.3, 0.2, 0.2, 0.2); osc('sine', 110, s, t, e2).frequency.exponentialRampToValueAtTime(40, t + 0.4); },
    err(o) { const t = ctx.currentTime; [[330, 0], [247, 0.09]].forEach(([f, d]) => { const g = ctx.createGain(); g.connect(o); const e = env(g, t + d, 0.004, 0.14, 0.06, 0.4, 0.08); const lp = filt('lowpass', 1600, 1, g); osc('square', f, lp, t + d, e); osc('square', f * 1.012, lp, t + d, e); }); },
    laser(o) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const f0 = rnd(1500, 2300); const e = env(g, t, 0.002, 0.11, 0.05, 0.3, 0.06);
      const bp = filt('bandpass', 1800, 2, g); const s = osc('sawtooth', f0, bp, t, e); s.frequency.exponentialRampToValueAtTime(f0 * 0.18, t + 0.11);
      const q = osc('square', f0 * 0.5, filt('lowpass', 2500, 1, g), t, e); q.frequency.exponentialRampToValueAtTime(f0 * 0.09, t + 0.11); },
    alarm(o) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const e = env(g, t, 0.03, 0.2, 0.7, 0.6, 0.35);
      const lp = filt('lowpass', 2200, 2, g); const a = osc('sawtooth', 440, lp, t, e), b = osc('sawtooth', 443, lp, t, e);
      for (let i = 0; i < 4; i++) { const ti = t + i * 0.22; const f = i % 2 ? 330 : 440; a.frequency.setValueAtTime(f, ti); b.frequency.setValueAtTime(f * 1.007, ti); } },
    chime(o) { const t = ctx.currentTime; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { const g = ctx.createGain(); g.connect(o); const e = env(g, t + i * 0.06, 0.004, 0.11, 0.25, 0.25, 0.7); osc('sine', f, g, t + i * 0.06, e); osc('triangle', f * 2.01, g, t + i * 0.06, e); }); },
    boom(o, big) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const e = env(g, t, 0.004, big ? 0.9 : 0.6, 0.35, 0.3, big ? 1.4 : 0.9);
      const lp = filt('lowpass', 1800, 0.6, g); lp.frequency.exponentialRampToValueAtTime(160, t + 1); noise(lp, t, e);
      const s = ctx.createGain(); s.connect(o); const e2 = env(s, t, 0.004, big ? 0.9 : 0.6, 0.3, 0.2, 0.6); osc('sine', 90, s, t, e2).frequency.exponentialRampToValueAtTime(28, t + 0.8); },
    capture(o) { const t = ctx.currentTime; [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { const g = ctx.createGain(); g.connect(o); const e = env(g, t + i * 0.07, 0.01, 0.12, 0.2, 0.4, 0.6); osc('sawtooth', f, filt('lowpass', 2400, 1, g), t + i * 0.07, e); });
      const n = ctx.createGain(); n.connect(o); const e = env(n, t, 0.25, 0.18, 0.2, 0.2, 0.3); const f = filt('bandpass', 400, 3, n); f.frequency.exponentialRampToValueAtTime(5000, t + 0.6); noise(f, t, e); },
    newsite(o) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const e = env(g, t, 0.01, 0.12, 0.15, 0.3, 0.25); osc('triangle', 300, g, t, e).frequency.exponentialRampToValueAtTime(600, t + 0.25); },
    chat(o) { const t = ctx.currentTime; [[1568, 0], [2093, 0.07]].forEach(([f, d]) => { const g = ctx.createGain(); g.connect(o); const e = env(g, t + d, 0.003, 0.08, 0.05, 0.3, 0.15); osc('sine', f, g, t + d, e); }); },
    hover(o) { const t = ctx.currentTime, g = ctx.createGain(); g.connect(o); const e = env(g, t, 0.002, 0.035, 0.02, 0.2, 0.03); osc('sine', rnd(2600, 2800), g, t, e); },
    win(o) { const t = ctx.currentTime; [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { const g = ctx.createGain(); g.connect(o); const e = env(g, t + i * 0.12, 0.01, 0.15, 0.3, 0.4, 1.2); osc('triangle', f, g, t + i * 0.12, e); }); },
  };
  // name -> [min interval ms, sample name or null, gain, reverb send, ducking dB]
  const MAP = {
    click: [30, null, 0.5, 0], hover: [60, null, 0.35, 0], select: [60, null, 0.6, 0.15], place: [80, null, 0.8, 0.2], road: [80, null, 0.6, 0.15], flag: [80, null, 0.5, 0.3],
    demolish: [120, null, 0.7, 0.2], err: [120, null, 0.6, 0], laser: [55, null, 0.5, 0.25], alarm: [2500, 'alarm', 0.75, 0.2, 6], chime: [300, 'built', 0.6, 0.3],
    boom: [90, 'explosion', 0.95, 0.35, 3], bigboom: [200, 'explosion', 1.2, 0.45, 6], capture: [400, 'capture', 0.7, 0.35, 4], newsite: [150, null, 0.45, 0.25], chat: [400, null, 0.45, 0.1], win: [3000, null, 0.9, 0.4],
  };
  function fx(name, wx, wy) {
    const m = MAP[name]; if (!m) return;
    if (!ok(name, m[0])) return;
    const sp = spatial(wx, wy); if (sp.gain < 0.03) return;
    const g = m[2] * sp.gain, rev = m[3] + (sp.far ? 0.25 : 0);
    if (m[4] && !sp.far) duck(m[4], 1.4);
    if (m[1] && sample(m[1], sp.pan, g * (name === 'bigboom' ? 1 : 0.9), name === 'bigboom' ? rnd(0.78, 0.86) : undefined, rev)) return;
    SYN[name === 'bigboom' ? 'boom' : name](out(sp.pan, g, rev), name === 'bigboom');
  }

  // ---------- settings ----------
  function setMusic(on) { st.music = on; LS.setItem('nx_music', on ? '1' : '0'); if (ctx) ramp(musicBus.gain, on ? st.mvol : 0, 0.8); }
  function setSfx(on) { st.sfx = on; LS.setItem('nx_sound', on ? '1' : '0'); if (ctx) ramp(sfxBus.gain, on ? st.svol : 0, 0.3); }
  function setMusicVol(v) { st.mvol = v; LS.setItem('nx_mvol', v); if (ctx && st.music) ramp(musicBus.gain, v, 0.15); }
  function setSfxVol(v) { st.svol = v; LS.setItem('nx_svol', v); if (ctx && st.sfx) ramp(sfxBus.gain, v, 0.15); }

  window.NXAudio = {
    state: st, fx, setMood, combat, muffle, duck, playSting, setMusic, setSfx, setMusicVol, setSfxVol,
    setView(fn) { view = fn; }, onTrack(cb) { nowCb = cb; },
    // output level in dBFS (RMS over the last 2048 samples), used by tests and the HUD meter
    level() { if (!analyser) return -Infinity; const b = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(b); let q = 0; for (const v of b) q += v * v; return 10 * Math.log10(q / b.length + 1e-12); },
    get mood() { return mood; }, get track() { return cur && cur.track; }, get ctx() { return ctx; },
  };
})();
