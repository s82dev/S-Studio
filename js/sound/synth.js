// Retro sound-effect synthesizer (renders mono Float32 samples) + random generators.
import { SAMPLE_RATE } from '../core/audio.js';

export const DEFAULTS = {
  wave: 'square', attack: 0, sustain: 0.15, punch: 0, decay: 0.25,
  freq: 440, freqMin: 0, slide: 0, deltaSlide: 0,
  vibDepth: 0, vibSpeed: 6, arpMult: 1, arpTime: 0.1,
  duty: 0.5, dutySweep: 0, repeat: 0,
  lowpass: 1, lpSweep: 0, resonance: 0, highpass: 0,
  crush: 0, echo: 0, volume: 0.6,
};

/** Slider definitions: [key, label, min, max, step, unit, group] */
export const PARAMS = [
  ['attack', 'Anstieg', 0, 1, 0.005, 's', 'Hüllkurve'],
  ['sustain', 'Halten', 0, 1.5, 0.005, 's', 'Hüllkurve'],
  ['punch', 'Punch', 0, 1, 0.01, '', 'Hüllkurve'],
  ['decay', 'Abklingen', 0, 2, 0.005, 's', 'Hüllkurve'],
  ['freq', 'Tonhöhe', 30, 2400, 1, 'Hz', 'Tonhöhe'],
  ['freqMin', 'Untergrenze', 0, 1200, 1, 'Hz', 'Tonhöhe'],
  ['slide', 'Gleiten', -6, 6, 0.05, 'Okt/s', 'Tonhöhe'],
  ['deltaSlide', 'Gleit-Änderung', -12, 12, 0.1, '', 'Tonhöhe'],
  ['vibDepth', 'Vibrato-Tiefe', 0, 1, 0.01, '', 'Vibrato & Arpeggio'],
  ['vibSpeed', 'Vibrato-Tempo', 0, 30, 0.1, 'Hz', 'Vibrato & Arpeggio'],
  ['arpMult', 'Arpeggio', 0.5, 2.5, 0.01, '×', 'Vibrato & Arpeggio'],
  ['arpTime', 'Arpeggio nach', 0, 1, 0.005, 's', 'Vibrato & Arpeggio'],
  ['repeat', 'Wiederholen', 0, 1, 0.005, 's', 'Vibrato & Arpeggio'],
  ['duty', 'Pulsbreite', 0.05, 0.95, 0.01, '', 'Klangfarbe'],
  ['dutySweep', 'Puls-Änderung', -1, 1, 0.01, '', 'Klangfarbe'],
  ['lowpass', 'Tiefpass', 0, 1, 0.005, '', 'Filter'],
  ['lpSweep', 'Tiefpass-Änderung', -1, 1, 0.01, '', 'Filter'],
  ['resonance', 'Resonanz', 0, 1, 0.01, '', 'Filter'],
  ['highpass', 'Hochpass', 0, 1, 0.005, '', 'Filter'],
  ['crush', 'Bitcrusher', 0, 1, 0.01, '', 'Effekte'],
  ['echo', 'Echo', 0, 1, 0.01, '', 'Effekte'],
  ['volume', 'Lautstärke', 0, 1, 0.01, '', 'Effekte'],
];

export const WAVES = [['square', 'Rechteck'], ['saw', 'Sägezahn'], ['triangle', 'Dreieck'], ['sine', 'Sinus'], ['noise', 'Rauschen']];

/** Renders params → Float32Array. */
export function render(p0) {
  const p = { ...DEFAULTS, ...p0 };
  const sr = SAMPLE_RATE;
  const envLen = p.attack + p.sustain + p.decay;
  const echoTail = p.echo > 0 ? 0.35 : 0;
  const n = Math.max(1, Math.round((envLen + echoTail) * sr));
  const out = new Float32Array(n);
  let freq, slide, arpDone, duty;
  const reset = () => { freq = p.freq; slide = p.slide; arpDone = false; duty = p.duty; };
  reset();
  let phase = 0, noiseVal = Math.random() * 2 - 1, lastHalf = 0;
  // filters
  let lpLow = 0, lpBand = 0, hpPrev = 0, hpOut = 0;
  let lp = p.lowpass;
  const repeatLen = p.repeat > 0 ? Math.round(p.repeat * sr) : 0;
  let crushHold = 0, crushCount = 0;
  const envN = Math.round(envLen * sr);
  for (let i = 0; i < envN; i++) {
    const t = i / sr;
    if (repeatLen && i > 0 && i % repeatLen === 0) reset();
    // pitch
    slide += p.deltaSlide / sr;
    freq *= Math.pow(2, slide / sr);
    if (!arpDone && p.arpMult !== 1 && (repeatLen ? (i % repeatLen) / sr : t) >= p.arpTime) { freq *= p.arpMult; arpDone = true; }
    if (p.freqMin > 0 && freq < p.freqMin) break;
    freq = Math.min(freq, 8000);
    const f = freq * (1 + p.vibDepth * 0.5 * Math.sin(2 * Math.PI * p.vibSpeed * t));
    phase += f / sr;
    const ph = phase % 1;
    duty = Math.max(0.02, Math.min(0.98, duty + p.dutySweep / sr * 0.5));
    let s;
    switch (p.wave) {
      case 'square': s = ph < duty ? 0.6 : -0.6; break;
      case 'saw': s = (ph * 2 - 1) * 0.6; break;
      case 'triangle': s = (ph < 0.5 ? ph * 4 - 1 : 3 - ph * 4) * 0.8; break;
      case 'sine': s = Math.sin(ph * 2 * Math.PI) * 0.8; break;
      default: {
        const half = Math.floor(phase * 2);
        if (half !== lastHalf) { noiseVal = Math.random() * 2 - 1; lastHalf = half; }
        s = noiseVal * 0.7;
      }
    }
    // low pass (state variable filter)
    lp = Math.max(0.001, Math.min(1, lp + p.lpSweep / sr * 0.5));
    if (lp < 1) {
      const fc = 20 * Math.pow(1000, lp);
      const ff = Math.min(1.2, 2 * Math.sin(Math.PI * Math.min(fc, sr / 6) / sr));
      const q = 1 - p.resonance * 0.95;
      lpLow += ff * lpBand;
      const high = s - lpLow - q * lpBand;
      lpBand += ff * high;
      s = lpLow;
    }
    // high pass (one pole)
    if (p.highpass > 0) {
      const a = 1 - p.highpass * 0.98;
      hpOut = a * (hpOut + s - hpPrev);
      hpPrev = s;
      s = hpOut;
    }
    // envelope
    let env;
    if (t < p.attack) env = t / p.attack;
    else if (t < p.attack + p.sustain) env = 1 + p.punch * 2 * (1 - (t - p.attack) / Math.max(p.sustain, 1e-4));
    else env = 1 - (t - p.attack - p.sustain) / Math.max(p.decay, 1e-4);
    s *= Math.max(0, env);
    // bitcrusher (sample-rate reduction)
    if (p.crush > 0) {
      const hold = 1 + Math.round(p.crush * 24);
      if (crushCount++ % hold === 0) crushHold = Math.round(s * (16 - p.crush * 12)) / (16 - p.crush * 12);
      s = crushHold;
    }
    out[i] = s * p.volume;
  }
  if (p.echo > 0) {
    const d = Math.round(0.11 * sr);
    for (let i = d; i < n; i++) out[i] += out[i - d] * p.echo * 0.55;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0.99) for (let i = 0; i < n; i++) out[i] *= 0.99 / peak;
  return out;
}

// ------------------------------------------------------------------ generators
const r = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export const GENERATORS = [
  ['coin', 'Münze', () => ({ wave: pick(['square', 'square', 'sine']), freq: r(700, 1500), sustain: r(0.03, 0.12), decay: r(0.12, 0.35), punch: r(0.3, 0.6), arpMult: r(1.25, 1.6), arpTime: r(0.04, 0.1), duty: r(0.3, 0.6) })],
  ['laser', 'Laser', () => ({ wave: pick(['saw', 'square', 'sine']), freq: r(600, 1800), freqMin: r(80, 200), slide: r(-6, -2), sustain: r(0.06, 0.2), decay: r(0.05, 0.2), duty: r(0.1, 0.5), dutySweep: r(-0.5, 0.5), highpass: pick([0, r(0, 0.2)]) })],
  ['explosion', 'Explosion', () => ({ wave: 'noise', freq: r(40, 180), slide: r(-0.8, 0), sustain: r(0.15, 0.4), decay: r(0.4, 1.2), punch: r(0.3, 0.8), lowpass: r(0.45, 0.9), lpSweep: r(-0.4, 0), vibDepth: pick([0, r(0, 0.4)]), vibSpeed: r(4, 14), echo: pick([0, r(0.1, 0.4)]) })],
  ['powerup', 'Power-up', () => ({ wave: pick(['square', 'triangle', 'saw']), freq: r(200, 500), slide: r(1, 3.5), sustain: r(0.15, 0.4), decay: r(0.1, 0.4), repeat: pick([0, r(0.08, 0.2)]), vibDepth: pick([0, r(0.05, 0.25)]), vibSpeed: r(6, 14), duty: r(0.3, 0.6) })],
  ['hit', 'Treffer', () => ({ wave: pick(['noise', 'saw', 'square']), freq: r(150, 600), slide: r(-4, -1), sustain: r(0.01, 0.06), decay: r(0.06, 0.2), punch: r(0, 0.5), lowpass: r(0.6, 1), highpass: pick([0, r(0, 0.3)]) })],
  ['jump', 'Sprung', () => ({ wave: 'square', freq: r(220, 520), slide: r(1.5, 3.5), sustain: r(0.06, 0.18), decay: r(0.08, 0.2), duty: r(0.2, 0.6), lowpass: pick([1, r(0.6, 1)]) })],
  ['blip', 'Klick', () => ({ wave: pick(['square', 'sine']), freq: r(500, 1500), sustain: r(0.01, 0.05), decay: r(0.02, 0.08), duty: r(0.2, 0.5), highpass: r(0, 0.2) })],
  ['magic', 'Zauber', () => ({ wave: pick(['sine', 'triangle']), freq: r(500, 1100), slide: r(-0.5, 1.5), sustain: r(0.2, 0.5), decay: r(0.3, 0.8), vibDepth: r(0.1, 0.4), vibSpeed: r(8, 20), arpMult: r(1.2, 2), arpTime: r(0.05, 0.2), repeat: pick([0, r(0.1, 0.25)]), echo: r(0.2, 0.5), highpass: r(0.05, 0.2) })],
  ['monster', 'Monster', () => ({ wave: pick(['saw', 'noise']), freq: r(60, 180), slide: r(-0.6, 0.4), sustain: r(0.3, 0.7), decay: r(0.2, 0.5), vibDepth: r(0.2, 0.6), vibSpeed: r(5, 14), lowpass: r(0.4, 0.7), resonance: r(0.2, 0.7), crush: pick([0, r(0.1, 0.4)]) })],
  ['random', 'Zufall', () => {
    const o = {};
    for (const [k, , min, max] of PARAMS) o[k] = r(min, max);
    return { ...o, wave: pick(WAVES)[0], freqMin: 0, volume: 0.6, sustain: r(0.05, 0.4), decay: r(0.1, 0.6), attack: r(0, 0.1), lowpass: r(0.5, 1), highpass: r(0, 0.2), deltaSlide: r(-2, 2), crush: pick([0, r(0, 0.4)]), echo: pick([0, r(0, 0.4)]) };
  }],
];

/** Small random variation of every numeric parameter. */
export function mutate(p) {
  const o = { ...p };
  for (const [k, , min, max] of PARAMS) {
    if (k === 'volume' || Math.random() < 0.4) continue;
    const span = (max - min) * 0.06;
    o[k] = Math.max(min, Math.min(max, (o[k] ?? DEFAULTS[k]) + (Math.random() * 2 - 1) * span));
  }
  return o;
}
