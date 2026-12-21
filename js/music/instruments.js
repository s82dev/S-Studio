// Note block instruments: Minecraft ids, colors and small Web Audio synth voices.

// base = frequency at note block pitch 0 (F#), per Minecraft's instrument ranges
export const INSTRUMENTS = [
  { id: 'harp', label: 'Harfe', color: '#4f9bff', base: 185.0 },
  { id: 'bass', label: 'Bass', color: '#3aa87a', base: 46.25 },
  { id: 'basedrum', label: 'Bassdrum', color: '#d9534f', base: 185.0, drum: true },
  { id: 'snare', label: 'Snare', color: '#e0a03a', base: 185.0, drum: true },
  { id: 'hat', label: 'Hi-Hat', color: '#b8b8b8', base: 185.0, drum: true },
  { id: 'guitar', label: 'Gitarre', color: '#a0612e', base: 92.5 },
  { id: 'flute', label: 'Flöte', color: '#e6d36a', base: 370.0 },
  { id: 'bell', label: 'Glocke', color: '#f2c94c', base: 740.0 },
  { id: 'chime', label: 'Glockenspiel', color: '#8fd3ff', base: 740.0 },
  { id: 'xylophone', label: 'Xylofon', color: '#f5f5f5', base: 740.0 },
  { id: 'iron_xylophone', label: 'Vibrafon', color: '#9fb4c7', base: 185.0 },
  { id: 'cow_bell', label: 'Kuhglocke', color: '#c58a5a', base: 370.0 },
  { id: 'didgeridoo', label: 'Didgeridoo', color: '#c0392b', base: 46.25 },
  { id: 'bit', label: 'Bit', color: '#5ad65a', base: 185.0 },
  { id: 'banjo', label: 'Banjo', color: '#d65aa0', base: 185.0 },
  { id: 'pling', label: 'Pling', color: '#b47cff', base: 185.0 },
];
export const INST = Object.fromEntries(INSTRUMENTS.map(i => [i.id, i]));

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** Note block pitch 0..24 → name like F♯3 (harp octave). */
export function pitchName(p) {
  const s = p + 6;
  return `${NAMES[s % 12]}${3 + Math.floor(s / 12)}`;
}
/** Minecraft playsound pitch for note block pitch 0..24. */
export const mcPitch = p => Math.round(Math.pow(2, (p - 12) / 12) * 10000) / 10000;

const noiseBuffers = new WeakMap();
function noise(ctx) {
  let b = noiseBuffers.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, b);
  }
  return b;
}

function env(ctx, t, attack, decay, peak = 0.3) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.max(attack, 0.002));
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}
function osc(ctx, type, f, t, dur, dest, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.detune.value = detune;
  o.connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
  return o;
}
function noiseSrc(ctx, t, dur, dest) {
  const s = ctx.createBufferSource();
  s.buffer = noise(ctx);
  s.connect(dest);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}
function filter(ctx, type, f, q = 1) {
  const b = ctx.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q;
  return b;
}

/** Schedules one note. */
export function playNote(ctx, dest, t, instId, p, vol = 1) {
  const inst = INST[instId] || INST.harp;
  const f = inst.base * Math.pow(2, p / 12);
  const v = 0.28 * vol;
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); nodes[nodes.length - 1].connect(dest); return nodes[0]; };
  switch (instId) {
    case 'basedrum': {
      const g = env(ctx, t, 0.002, 0.25, v * 2.2);
      g.connect(dest);
      const o = osc(ctx, 'sine', 160 * Math.pow(2, (p - 12) / 24), t, 0.3, g);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      break;
    }
    case 'snare': {
      const g = env(ctx, t, 0.002, 0.16, v * 1.6);
      noiseSrc(ctx, t, 0.2, chain(filter(ctx, 'bandpass', 1800 * Math.pow(2, (p - 12) / 24), 0.8), g));
      break;
    }
    case 'hat': {
      const g = env(ctx, t, 0.001, 0.05, v * 1.2);
      noiseSrc(ctx, t, 0.08, chain(filter(ctx, 'highpass', 7000 * Math.pow(2, (p - 12) / 24)), g));
      break;
    }
    case 'bass': case 'didgeridoo': {
      const g = env(ctx, t, 0.005, instId === 'bass' ? 0.45 : 0.7, v * 1.5);
      const lp = filter(ctx, 'lowpass', instId === 'bass' ? 900 : 600, instId === 'bass' ? 1 : 6);
      lp.connect(g); g.connect(dest);
      osc(ctx, instId === 'bass' ? 'triangle' : 'sawtooth', f, t, 0.8, lp);
      break;
    }
    case 'guitar': case 'banjo': {
      const g = env(ctx, t, 0.003, instId === 'guitar' ? 0.6 : 0.35, v);
      const fl = filter(ctx, instId === 'guitar' ? 'lowpass' : 'highpass', instId === 'guitar' ? 2200 : 600);
      fl.connect(g); g.connect(dest);
      osc(ctx, 'sawtooth', f, t, 0.7, fl);
      break;
    }
    case 'flute': {
      const g = env(ctx, t, 0.04, 0.5, v);
      g.connect(dest);
      const o = osc(ctx, 'sine', f, t, 0.6, g);
      const lfo = ctx.createOscillator(); const lg = ctx.createGain();
      lfo.frequency.value = 5.5; lg.gain.value = f * 0.01;
      lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + 0.65);
      break;
    }
    case 'bell': case 'chime': case 'xylophone': case 'iron_xylophone': {
      const dec = { bell: 1.4, chime: 1.8, xylophone: 0.3, iron_xylophone: 0.6 }[instId];
      const g = env(ctx, t, 0.002, dec, v);
      g.connect(dest);
      osc(ctx, instId === 'iron_xylophone' ? 'triangle' : 'sine', f, t, dec, g);
      const g2 = env(ctx, t, 0.002, dec * 0.4, v * 0.35);
      g2.connect(dest);
      osc(ctx, 'sine', f * (instId === 'chime' ? 3 : instId === 'xylophone' ? 4 : 2.76), t, dec, g2);
      break;
    }
    case 'cow_bell': {
      const g = env(ctx, t, 0.002, 0.3, v * 0.7);
      const bp = filter(ctx, 'bandpass', f * 1.5, 2);
      bp.connect(g); g.connect(dest);
      osc(ctx, 'square', f, t, 0.35, bp); osc(ctx, 'square', f * 1.48, t, 0.35, bp);
      break;
    }
    case 'bit': {
      const g = env(ctx, t, 0.002, 0.25, v * 0.6);
      g.connect(dest);
      osc(ctx, 'square', f, t, 0.3, g);
      break;
    }
    case 'pling': {
      const g = env(ctx, t, 0.002, 0.9, v);
      g.connect(dest);
      osc(ctx, 'sine', f, t, 1, g); osc(ctx, 'triangle', f * 2, t, 0.5, g, 4);
      break;
    }
    default: { // harp
      const g = env(ctx, t, 0.003, 0.8, v);
      g.connect(dest);
      osc(ctx, 'triangle', f, t, 0.9, g); osc(ctx, 'sine', f * 2, t, 0.4, g);
    }
  }
}
