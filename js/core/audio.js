// Audio helpers shared by the Sound and Music makers: playback, WAV/OGG encoding, waveform drawing.

export const SAMPLE_RATE = 44100;
let ctx = null;
let current = null;

export function audioContext() {
  if (!ctx) ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** Plays mono samples; returns a stop function. */
export function playSamples(samples, { volume = 1, onEnd } = {}) {
  stopPlayback();
  const ac = audioContext();
  const buf = ac.createBuffer(1, samples.length || 1, SAMPLE_RATE);
  buf.copyToChannel(samples, 0);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const g = ac.createGain();
  g.gain.value = volume;
  src.connect(g).connect(ac.destination);
  src.onended = () => { if (current === src) current = null; onEnd?.(); };
  src.start();
  current = src;
  return () => { try { src.stop(); } catch { /* already stopped */ } };
}
export function stopPlayback() { try { current?.stop(); } catch { /* ignore */ } current = null; }

/** 16-bit PCM WAV. */
export function encodeWav(samples, rate = SAMPLE_RATE) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Blob([buf], { type: 'audio/wav' });
}

let oggModule = null;
/** Ogg Vorbis (what Minecraft needs). Uses a WASM encoder from the CDN. */
export async function encodeOgg(samples, rate = SAMPLE_RATE, quality = 5) {
  if (!oggModule) {
    try { oggModule = await import('https://cdn.jsdelivr.net/npm/wasm-media-encoders@0.7.0/+esm'); }
    catch { throw new Error('OGG-Encoder konnte nicht geladen werden (Internetverbindung?)'); }
  }
  const enc = await oggModule.createOggEncoder();
  enc.configure({ channels: 1, sampleRate: rate, vbrQuality: quality });
  const parts = [];
  const step = rate; // encode in 1 s chunks
  for (let i = 0; i < samples.length; i += step) parts.push(new Uint8Array(enc.encode([samples.subarray(i, i + step)])));
  parts.push(new Uint8Array(enc.finalize()));
  return new Blob(parts, { type: 'audio/ogg' });
}

/** Decodes any audio file (mp3, wav, ogg …) to mono samples at SAMPLE_RATE. */
export async function decodeFile(file) {
  const ac = audioContext();
  const buf = await ac.decodeAudioData(await file.arrayBuffer());
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * SAMPLE_RATE), SAMPLE_RATE);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

export function drawWave(canvas, samples, { color = '#ff9a4d', progress = -1 } = {}) {
  const dpr = devicePixelRatio || 1;
  const w = canvas.clientWidth * dpr, h = canvas.clientHeight * dpr;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.08)';
  g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  if (!samples?.length) return;
  g.fillStyle = color;
  const per = samples.length / w;
  for (let x = 0; x < w; x++) {
    let mn = 1, mx = -1;
    const a = Math.floor(x * per), b = Math.min(samples.length, Math.floor((x + 1) * per) + 1);
    for (let i = a; i < b; i++) { const s = samples[i]; if (s < mn) mn = s; if (s > mx) mx = s; }
    if (mx < mn) continue;
    g.fillRect(x, h / 2 - mx * h / 2, 1, Math.max(1, (mx - mn) * h / 2));
  }
  if (progress >= 0) { g.fillStyle = '#fff'; g.fillRect(progress * w, 0, 2 * dpr, h); }
}

export const fmtSeconds = n => `${(n / SAMPLE_RATE).toFixed(2)} s`;
