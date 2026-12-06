// Sound and music, all made in the browser with the Web Audio API: nothing to license.
//
// Sound effects are synthesised (noise bursts, thumps, engine rumble). By default the music is a recording from
// src/client/audio/ (see CREDITS.md). The fallback, and the "Game-made tunes" option, is two original pieces written as note
// data below: a 1940s-style swing tune for the campaign map, played through an "old radio" filter, and a driving rock
// loop for battles. To use a recording instead, drop a file in src/client/audio/ named music-map.mp3 / music-map.ogg or
// music-battle.mp3 / music-battle.ogg: it is used in place of the generated piece. List its source and licence in
// src/client/audio/CREDITS.md.

const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};

const settings = {
  music: Number(store.get('dc:vol:music', 0.5)),
  sfx: Number(store.get('dc:vol:sfx', 0.7)),
  mute: store.get('dc:mute', '0') === '1',
  source: store.get('dc:music-source', 'files'), // 'files' (recordings in src/client/audio/) or 'synth'
};

let ctx = null, master, musicBus, sfxBus, radio, noiseBuf;
let scene = null; // 'map' | 'battle'
let player = null; // the running music: { stop() }
const files = {}; // scene -> URL of a recording, if one exists

function init() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  // A limiter so a barrage of explosions can't clip.
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10; limit.knee.value = 6; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.25;
  master.connect(limit); limit.connect(ctx.destination);
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  musicBus.connect(master); sfxBus.connect(master);
  applyVolumes();
  // White noise, reused by every percussive sound.
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // The map music goes through a band-limited "wireless set" with a little crackle.
  radio = ctx.createBiquadFilter(); radio.type = 'bandpass'; radio.frequency.value = 1400; radio.Q.value = 0.55;
  const radioGain = ctx.createGain(); radioGain.gain.value = 2.6;
  radio.connect(radioGain); radioGain.connect(musicBus);
  for (const s of ['map', 'battle']) probe(s);
  if (scene) startMusic(scene);
}

// Browsers only allow sound after the player has clicked or pressed a key.
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => { init(); if (ctx?.state === 'suspended') ctx.resume(); }, { capture: true });

function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(settings.mute ? 0 : 1, t, 0.05);
  musicBus.gain.setTargetAtTime(settings.music * 0.55, t, 0.05);
  sfxBus.gain.setTargetAtTime(settings.sfx, t, 0.05);
}

async function probe(s) {
  for (const ext of ['mp3', 'ogg']) {
    const url = `/audio/music-${s}.${ext}`;
    try { const r = await fetch(url, { method: 'HEAD' }); if (r.ok) { files[s] = url; if (scene === s) startMusic(s); return; } } catch { /* none */ }
  }
}

// ---------- Scenes ----------

export function setScene(s) {
  if (s === scene) return;
  scene = s;
  if (ctx) startMusic(s);
}

function startMusic(s) {
  player?.stop();
  player = null;
  if (!s) return;
  if (files[s] && settings.source === 'files') {
    const el = new Audio(files[s]);
    el.loop = true;
    const src = ctx.createMediaElementSource(el);
    src.connect(musicBus);
    el.play().catch(() => {});
    player = { stop: () => { el.pause(); src.disconnect(); } };
    return;
  }
  player = sequencer(s === 'battle' ? ROCK : SWING);
}

// ---------- Synth building blocks ----------

function env(g, t, a, peak, dur, end = 0.0001) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(end, t + dur);
}

function noise(t, dur, { type = 'lowpass', freq = 1000, q = 0.7, peak = 0.5, attack = 0.002, sweepTo = null, out = sfxBus } = {}) {
  const n = ctx.createBufferSource(); n.buffer = noiseBuf;
  n.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const g = ctx.createGain(); env(g, t, attack, peak, dur);
  n.connect(f); f.connect(g); g.connect(out);
  n.start(t, Math.random()); n.stop(t + dur + 0.05);
}

function tone(t, dur, { type = 'sine', freq = 100, to = null, peak = 0.5, attack = 0.003, out = sfxBus, detune = 0, filter = null } = {}) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain(); env(g, t, attack, peak, dur);
  let node = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); node = f; }
  node.connect(g); g.connect(out);
  o.start(t); o.stop(t + dur + 0.05);
}

// ---------- Sound effects ----------

const SFX = {
  rifle: (t) => { noise(t, 0.12, { type: 'highpass', freq: 1500, peak: 0.35 }); tone(t, 0.06, { freq: 180, to: 60, peak: 0.25 }); },
  mg: (t) => { for (let i = 0; i < 6; i++) SFX.rifle(t + i * 0.075); },
  cannon: (t) => { noise(t, 0.5, { freq: 1800, sweepTo: 200, peak: 0.6 }); tone(t, 0.35, { freq: 110, to: 38, peak: 0.8 }); },
  antitank: (t) => { noise(t, 0.3, { freq: 2600, sweepTo: 400, peak: 0.5 }); tone(t, 0.2, { freq: 160, to: 60, peak: 0.6 }); },
  howitzer: (t) => { noise(t, 0.9, { freq: 900, sweepTo: 120, peak: 0.7 }); tone(t, 0.6, { freq: 70, to: 28, peak: 0.9 }); },
  whistle: (t) => tone(t, 0.6, { type: 'sine', freq: 1800, to: 500, peak: 0.08 }),
  explosion: (t) => { noise(t, 1.4, { freq: 1200, sweepTo: 80, peak: 0.9, attack: 0.005 }); tone(t, 0.8, { freq: 60, to: 22, peak: 1 }); noise(t + 0.05, 0.6, { type: 'highpass', freq: 3000, peak: 0.15 }); },
  thud: (t) => { noise(t, 0.25, { freq: 500, sweepTo: 150, peak: 0.35 }); },
  click: (t) => tone(t, 0.05, { type: 'square', freq: 880, to: 660, peak: 0.06, filter: 2500 }),
  ready: (t) => { tone(t, 0.12, { type: 'triangle', freq: 523, peak: 0.12 }); tone(t + 0.1, 0.2, { type: 'triangle', freq: 784, peak: 0.12 }); },
};

export function sfx(name, delay = 0) {
  if (!ctx || settings.mute || !SFX[name]) return;
  SFX[name](ctx.currentTime + delay + 0.01);
}

// An engine rumble for `ms` milliseconds (tanks and towed guns moving).
export function engine(ms, heavy = true) {
  if (!ctx || settings.mute) return;
  const t = ctx.currentTime + 0.01, dur = ms / 1000;
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = heavy ? 42 : 60;
  const lfo = ctx.createOscillator(); lfo.frequency.value = heavy ? 11 : 16;
  const lg = ctx.createGain(); lg.gain.value = 6; lfo.connect(lg); lg.connect(o.frequency);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.25);
  g.gain.setValueAtTime(0.22, t + Math.max(0.3, dur - 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
  o.connect(f); f.connect(g); g.connect(sfxBus);
  o.start(t); lfo.start(t); o.stop(t + dur + 0.3); lfo.stop(t + dur + 0.3);
  noise(t, dur + 0.2, { freq: 260, peak: 0.08, attack: 0.2 }); // track clatter
}

// Boots on sand.
export function footsteps(ms) {
  if (!ctx || settings.mute) return;
  for (let s = 0; s < ms; s += 190) noise(ctx.currentTime + s / 1000 + 0.01, 0.08, { type: 'bandpass', freq: 900 + Math.random() * 400, q: 1.2, peak: 0.07 });
}

// ---------- Music ----------

// Notes are MIDI numbers. A song: tempo, swing (0 = straight), bars of chords, and parts as functions of (bar, beat).
const N = (name) => { const m = /^([A-G])(b|#)?(-?\d)$/.exec(name); return 12 * (Number(m[3]) + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0); };
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

// Swing, in B-flat: a 16-bar tune over rhythm changes, with walking bass, brushed drums, piano comping and a clarinet line.
const SWING = {
  bpm: 138, swing: 0.62, bus: 'radio',
  chords: [
    ['Bb2', [0, 4, 7, 9]], ['G2', [0, 4, 7, 10]], ['C3', [0, 3, 7, 10]], ['F2', [0, 4, 7, 10]],
    ['Bb2', [0, 4, 7, 9]], ['G2', [0, 4, 7, 10]], ['C3', [0, 3, 7, 10]], ['F2', [0, 4, 7, 10]],
    ['Bb2', [0, 4, 7, 10]], ['Bb2', [0, 4, 7, 10]], ['Eb2', [0, 4, 7, 9]], ['E2', [0, 3, 6, 9]],
    ['F2', [0, 4, 7, 9]], ['D2', [0, 4, 7, 10]], ['G2', [0, 3, 7, 10]], ['F2', [0, 4, 7, 10]],
  ],
  // Melody: [bar, eighth (0-7), note, length in eighths]
  melody: [
    [0, 0, 'D5', 2], [0, 2, 'F5', 1], [0, 3, 'G5', 3], [0, 7, 'F5', 1], [1, 0, 'D5', 2], [1, 3, 'B4', 3],
    [2, 0, 'C5', 1], [2, 1, 'Eb5', 2], [2, 3, 'G5', 2], [2, 5, 'F5', 1], [2, 6, 'Eb5', 2], [3, 0, 'C5', 4], [3, 5, 'A4', 3],
    [4, 0, 'D5', 2], [4, 2, 'F5', 1], [4, 3, 'G5', 3], [4, 7, 'Bb5', 1], [5, 0, 'B5', 2], [5, 2, 'A5', 1], [5, 3, 'G5', 3],
    [6, 0, 'Eb5', 1], [6, 1, 'G5', 2], [6, 3, 'F5', 2], [6, 5, 'Eb5', 1], [6, 6, 'C5', 2], [7, 0, 'Bb4', 6],
    [8, 0, 'F5', 1], [8, 1, 'G5', 1], [8, 2, 'Ab5', 3], [8, 5, 'G5', 1], [8, 6, 'F5', 2], [9, 0, 'D5', 4], [9, 5, 'Bb4', 3],
    [10, 0, 'G5', 2], [10, 2, 'Bb5', 2], [10, 4, 'G5', 1], [10, 5, 'Eb5', 3], [11, 0, 'G5', 2], [11, 2, 'E5', 2], [11, 4, 'Db5', 4],
    [12, 0, 'D5', 2], [12, 2, 'F5', 2], [12, 4, 'A5', 4], [13, 0, 'F#5', 2], [13, 2, 'A5', 2], [13, 4, 'C6', 4],
    [14, 0, 'Bb5', 1], [14, 1, 'G5', 2], [14, 3, 'D5', 2], [14, 5, 'Eb5', 3], [15, 0, 'F5', 2], [15, 2, 'Eb5', 1], [15, 3, 'C5', 2], [15, 5, 'A4', 3],
  ],
  play(bar, eighth, t, len) {
    const [root, shape] = this.chords[bar % 16];
    const r = N(root), beat = eighth >> 1, off = eighth & 1;
    if (!off) {
      // Walking bass: root, chord tone, chord tone, then a step towards the next root.
      const next = N(this.chords[(bar + 1) % 16][0]);
      const walk = [r, r + shape[1], r + shape[2], next + (next > r ? -1 : 1)][beat];
      tone(t, len * 2.2, { type: 'triangle', freq: hz(walk), peak: 0.32, out: this.out, filter: 900 });
      // Brushes: ride on every beat, closed hat on 2 and 4.
      noise(t, 0.18, { type: 'highpass', freq: 6000, peak: 0.07, out: this.out });
      if (beat % 2) noise(t, 0.06, { type: 'highpass', freq: 8000, peak: 0.1, out: this.out });
    } else noise(t, 0.08, { type: 'highpass', freq: 7000, peak: 0.04, out: this.out });
    // Piano comping, Charleston rhythm: beat 1 and the "and" of 2.
    if (eighth === 0 || eighth === 3) for (const iv of shape) tone(t, len * (eighth ? 1.5 : 1), { type: 'square', freq: hz(r + 12 + iv), peak: 0.035, out: this.out, filter: 2200 });
    // Clarinet melody.
    for (const [b, e, n, l] of this.melody) if (b === bar % 16 && e === eighth) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(N(n));
      const vib = ctx.createOscillator(); vib.frequency.value = 5.5; const vg = ctx.createGain(); vg.gain.value = 4; vib.connect(vg); vg.connect(o.frequency);
      const g = ctx.createGain(); const d = l * len * 0.95;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.03); g.gain.setValueAtTime(0.14, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.out); o.start(t); vib.start(t); o.stop(t + d + 0.05); vib.stop(t + d + 0.05);
    }
  },
};

// Rock, in E minor: a palm-muted riff on distorted power chords over a straight rock beat.
const ROCK = {
  bpm: 152, swing: 0.5, bus: 'clean',
  riff: [['E2', 'E2', 'E2', 'G2', 'E2', 'E2', 'A2', 'G2'], ['E2', 'E2', 'E2', 'G2', 'E2', 'E2', 'Bb2', 'A2'],
    ['C3', 'C3', 'C3', 'C3', 'D3', 'D3', 'D3', 'D3'], ['E2', 'E2', 'G2', 'E2', 'A2', 'G2', 'D2', 'D2']],
  play(bar, eighth, t, len) {
    const section = Math.floor(bar / 4) % 4;
    const note = N(this.riff[bar % 4][eighth]);
    const open = eighth === 0 || (bar % 4 === 2) || (bar % 4 === 3 && eighth >= 6);
    // Power chord: root and fifth, slightly detuned saws through a fuzz.
    if (section > 0 || bar % 2 === 0 || eighth < 4) for (const [iv, dt] of [[0, -6], [7, 5], [12, 0]]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(note + iv); o.detune.value = dt;
      const g = ctx.createGain(); env(g, t, 0.005, 0.16, open ? len * 1.8 : len * 0.55);
      o.connect(g); g.connect(this.fuzzIn);
      o.start(t); o.stop(t + len * 2);
    }
    tone(t, len * 0.9, { type: 'triangle', freq: hz(note - 12), peak: 0.3, out: this.out, filter: 500 }); // bass
    // Drums.
    if (section > 0 || bar > 1) {
      if (eighth === 0 || eighth === 4 || (eighth === 5 && bar % 2)) tone(t, 0.25, { freq: 120, to: 40, peak: 0.9, out: this.out });
      if (eighth === 2 || eighth === 6) { noise(t, 0.2, { type: 'bandpass', freq: 1800, q: 0.6, peak: 0.5, out: this.out }); tone(t, 0.1, { freq: 220, to: 160, peak: 0.25, out: this.out }); }
      noise(t, 0.04, { type: 'highpass', freq: 9000, peak: 0.12, out: this.out });
      if (bar % 8 === 7 && eighth >= 4) noise(t, 0.12, { type: 'bandpass', freq: 900 + eighth * 200, peak: 0.4, out: this.out }); // fill
      if (bar % 8 === 0 && eighth === 0) noise(t, 1.5, { type: 'highpass', freq: 5000, peak: 0.25, out: this.out }); // crash
    }
  },
  setup() {
    // A soft-clipping fuzz with a speaker-like low-pass after it.
    this.fuzzIn = ctx.createGain(); this.fuzzIn.gain.value = 3;
    this.fuzz = ctx.createWaveShaper();
    const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * 4); }
    this.fuzz.curve = c;
    this.amp = ctx.createBiquadFilter(); this.amp.type = 'lowpass'; this.amp.frequency.value = 2800;
    const lvl = ctx.createGain(); lvl.gain.value = 0.12;
    this.fuzzIn.connect(this.fuzz); this.fuzz.connect(this.amp); this.amp.connect(lvl); lvl.connect(this.out);
  },
};

function sequencer(song) {
  const s = Object.create(song);
  s.out = ctx.createGain(); s.out.gain.value = 0;
  s.out.connect(song.bus === 'radio' ? radio : musicBus);
  s.out.gain.setTargetAtTime(1, ctx.currentTime, 0.6); // fade in
  s.setup?.();
  s.pass = 0;
  const beat = 60 / song.bpm, eighthLong = beat * song.swing, eighthShort = beat - eighthLong;
  let bar = 0, eighth = 0, next = ctx.currentTime + 0.3;
  const tick = () => {
    while (next < ctx.currentTime + 0.25) {
      const len = eighth % 2 ? eighthShort : eighthLong;
      s.play(bar, eighth, next, len);
      next += len;
      eighth += 1;
      if (eighth === 8) { eighth = 0; bar += 1; if (bar % 16 === 0) s.pass += 1; }
    }
  };
  tick();
  const id = setInterval(tick, 60);
  return { stop: () => { clearInterval(id); const g = s.out; g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); setTimeout(() => g.disconnect(), 2500); } };
}

// ---------- Controls ----------

export function installSoundControls() {
  const box = document.createElement('div');
  box.className = 'soundctl';
  box.innerHTML = `<button class="sc-toggle" title="Music and sound">${settings.mute ? '🔇' : '🔊'}</button>
    <div class="sc-panel hidden">
      <label>Music volume <input type="range" min="0" max="1" step="0.05" value="${settings.music}" data-k="music"></label>
      <label>Effects volume <input type="range" min="0" max="1" step="0.05" value="${settings.sfx}" data-k="sfx"></label>
      <label>Music <select data-k="source"><option value="files">Recorded tracks</option><option value="synth">Game-made tunes</option></select></label>
      <label class="check"><input type="checkbox" data-k="mute" ${settings.mute ? 'checked' : ''}> Mute everything</label>
      <p class="help">Recorded tracks are public domain, from FreePD. Game-made tunes and all sound effects are generated by the game. Credits: src/client/audio/CREDITS.md.</p>
    </div>`;
  document.body.appendChild(box);
  const panel = box.querySelector('.sc-panel'), btn = box.querySelector('.sc-toggle');
  btn.onclick = () => panel.classList.toggle('hidden');
  box.querySelectorAll('input[type=range]').forEach((r) => (r.oninput = () => { settings[r.dataset.k] = Number(r.value); store.set(`dc:vol:${r.dataset.k}`, r.value); applyVolumes(); }));
  const src = box.querySelector('[data-k=source]');
  src.value = settings.source;
  src.onchange = () => { settings.source = src.value; store.set('dc:music-source', src.value); if (ctx && scene) startMusic(scene); };
  box.querySelector('[data-k=mute]').onchange = (e) => { settings.mute = e.target.checked; store.set('dc:mute', settings.mute ? '1' : '0'); btn.textContent = settings.mute ? '🔇' : '🔊'; applyVolumes(); };
}
