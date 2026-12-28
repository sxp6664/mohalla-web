// Every sound is synthesised with the Web Audio API, as in the C++ engine: no sound files.
let ctx = null, master = null, muted = false, ambience = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.75;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ctx.destination);
  startAmbience();
}
export function toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.75, ctx.currentTime, 0.05); return muted; }

function noiseBuffer(sec = 1) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
let NOISE = null;
function noise(dur, { type = 'bandpass', f0 = 1000, f1 = f0, q = 1, gain = 0.5, attack = 0.005, pan = 0, at = 0 } = {}) {
  if (!ctx) return;
  NOISE = NOISE || noiseBuffer(2);
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource(); src.buffer = NOISE; src.loop = true;
  const flt = ctx.createBiquadFilter(); flt.type = type; flt.Q.value = q;
  flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  src.connect(flt); flt.connect(g);
  if (p) { p.pan.value = pan; g.connect(p); p.connect(master); } else g.connect(master);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}
function tone(freq, dur, { type = 'sine', gain = 0.3, f1 = freq, attack = 0.01, pan = 0, at = 0, vib = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  if (vib) { const l = ctx.createOscillator(); l.frequency.value = 7; const lg = ctx.createGain(); lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  o.connect(g);
  if (p) { p.pan.value = pan; g.connect(p); p.connect(master); } else g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  whoosh(v = 1, pitch = 1, pan = 0) { noise(0.32, { f0: 500 * pitch, f1: 2600 * pitch, q: 1.4, gain: 0.35 * v, attack: 0.06, pan }); },
  crash() {   // stones clattering: a burst plus scattered clicks
    noise(0.5, { type: 'lowpass', f0: 2400, f1: 300, q: 0.7, gain: 0.8, attack: 0.002 });
    tone(110, 0.25, { type: 'triangle', gain: 0.5, f1: 55 });
    for (let i = 0; i < 14; i++) noise(0.06, { f0: 1800 + Math.random() * 2500, q: 6, gain: 0.25, at: 0.04 + Math.random() * 0.55, pan: Math.random() * 1.4 - 0.7 });
  },
  thud(v = 1, pan = 0) { tone(150, 0.18, { type: 'sine', gain: 0.6 * v, f1: 60, pan }); noise(0.12, { type: 'lowpass', f0: 900, f1: 200, gain: 0.35 * v, pan }); },
  catch_(v = 1, pan = 0) { noise(0.07, { f0: 1400, q: 2, gain: 0.35 * v, pan }); tone(320, 0.06, { gain: 0.12 * v, pan }); },
  pickup() { tone(420 + Math.random() * 60, 0.09, { type: 'triangle', gain: 0.18 }); noise(0.08, { f0: 2500, q: 3, gain: 0.12 }); },
  stack(n) { const f = 300 * Math.pow(1.12, n); tone(f, 0.14, { type: 'triangle', gain: 0.3 }); noise(0.07, { f0: 2000, q: 4, gain: 0.25 }); },
  click() { tone(900, 0.04, { type: 'square', gain: 0.06 }); },
  whistle(v = 1) { tone(2350, 0.42, { type: 'sine', gain: 0.22 * v, vib: 60, attack: 0.02 }); tone(2350, 0.18, { type: 'sine', gain: 0.18 * v, vib: 60, at: 0.48 }); },
  cheer(v = 1) { noise(1.6, { f0: 900, f1: 1300, q: 0.6, gain: 0.32 * v, attack: 0.25 }); for (let i = 0; i < 6; i++) tone(500 + Math.random() * 500, 0.25, { type: 'sawtooth', gain: 0.025 * v, at: Math.random() * 0.8, f1: 700 + Math.random() * 400 }); },
  groan(v = 1) { noise(1.1, { f0: 600, f1: 250, q: 0.8, gain: 0.25 * v, attack: 0.15 }); tone(220, 0.8, { type: 'sawtooth', gain: 0.03 * v, f1: 140 }); },
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: 'triangle', gain: 0.22, at: i * 0.12 })); },
  sad() { [392, 349, 311].forEach((f, i) => tone(f, 0.45, { type: 'triangle', gain: 0.2, at: i * 0.22 })); },
  bounce(v = 1) { tone(240, 0.07, { gain: 0.18 * v, f1: 140 }); },
  charge(p) { tone(200 + p * 500, 0.05, { type: 'sine', gain: 0.03 }); },
};

// Lane ambience: soft wind, birds, a distant horn now and then.
function startAmbience() {
  if (ambience) return;
  NOISE = NOISE || noiseBuffer(2);
  const src = ctx.createBufferSource(); src.buffer = NOISE; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0.035;
  src.connect(f); f.connect(g); g.connect(master); src.start();
  ambience = setInterval(() => {
    if (!ctx || muted) return;
    const r = Math.random();
    if (r < 0.35) { const base = 2600 + Math.random() * 1600; for (let i = 0; i < 3; i++) tone(base, 0.07, { gain: 0.03, f1: base * 1.25, at: i * 0.11, pan: Math.random() * 1.6 - 0.8 }); }
    else if (r < 0.45) { tone(392, 0.35, { type: 'square', gain: 0.012, pan: Math.random() - 0.5 }); tone(370, 0.35, { type: 'square', gain: 0.012, at: 0.4 }); }   // distant horn
  }, 2600);
}
