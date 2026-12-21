// Sound Maker: retro sound effects or imported audio → OGG for resource packs.
import { $, $$, el, icon, toast, download, pickFiles, LOGO_SVG } from '../core/ui.js';
import { uid } from '../core/storage.js';
import { textures } from '../core/textures.js';
import { SAMPLE_RATE, playSamples, stopPlayback, encodeWav, encodeOgg, decodeFile, drawWave } from '../core/audio.js';
import { openLibrary, choosePack, autosaver, loadStart, rememberOpen } from '../core/library.js';
import { slug } from '../core/datapack.js';
import { DEFAULTS, PARAMS, WAVES, GENERATORS, render, mutate } from './synth.js';

$('#brand-logo').innerHTML = LOGO_SVG;
$$('[data-icon]').forEach(n => { n.innerHTML = icon(n.dataset.icon) + n.innerHTML; });

const VANILLA_EVENTS = ['entity.experience_orb.pickup', 'entity.player.levelup', 'entity.item.pickup', 'entity.generic.explode', 'entity.player.hurt',
  'entity.arrow.hit_player', 'entity.player.attack.crit', 'ui.button.click', 'block.chest.open', 'block.glass.break', 'block.anvil.land',
  'entity.creeper.primed', 'entity.zombie.ambient', 'entity.villager.yes', 'entity.villager.no', 'entity.cat.ambient', 'entity.chicken.egg',
  'item.totem.use', 'entity.firework_rocket.launch', 'entity.ender_dragon.growl', 'block.note_block.harp', 'block.note_block.pling', 'entity.lightning_bolt.thunder'];

const newSound = (params = GENERATORS[0][2]()) => ({
  id: uid('sounds'), name: 'Neuer Sound', kind: 'synth', params: { ...DEFAULTS, ...params },
  file: null, mc: { mode: 'new', event: '', subtitle: '', volume: 1, pitch: 1 }, created: Date.now(), updated: Date.now(),
});

// ------------------------------------------------------------------ state
let sound = null;
let samples = new Float32Array(0);
let fileSamples = null;              // decoded imported audio
const historyList = [];
const saver = autosaver('sounds', () => sound);

async function open(s) {
  sound = s;
  sound.mc ||= { mode: 'new', event: '', subtitle: '', volume: 1, pitch: 1 };
  fileSamples = null;
  if (sound.kind === 'file' && sound.file?.blob) {
    try { fileSamples = await decodeFile(sound.file.blob); } catch { toast('Audiodatei konnte nicht gelesen werden', true); }
  }
  rememberOpen('sounds', sound);
  $('#name').value = sound.name;
  document.title = `${sound.name} · Sound Maker`;
  renderParams();
  renderMc();
  regenerate({ play: false });
}

function processFile() {
  if (!fileSamples) return new Float32Array(0);
  const f = sound.file;
  const a = Math.floor((f.start || 0) * SAMPLE_RATE);
  const b = Math.min(fileSamples.length, f.end ? Math.floor(f.end * SAMPLE_RATE) : fileSamples.length);
  let s = fileSamples.slice(a, Math.max(a + 1, b));
  if (f.speed && f.speed !== 1) {
    const out = new Float32Array(Math.floor(s.length / f.speed));
    for (let i = 0; i < out.length; i++) { const x = i * f.speed, j = Math.floor(x), t = x - j; out[i] = (s[j] || 0) * (1 - t) + (s[j + 1] || 0) * t; }
    s = out;
  }
  if (f.reverse) s.reverse();
  const fade = Math.floor((f.fadeOut || 0) * SAMPLE_RATE);
  for (let i = 0; i < s.length; i++) {
    let g = f.gain ?? 1;
    if (fade && i > s.length - fade) g *= (s.length - i) / fade;
    s[i] = Math.max(-1, Math.min(1, s[i] * g));
  }
  return s;
}

function regenerate({ play = true, save = true } = {}) {
  samples = sound.kind === 'file' ? processFile() : render(sound.params);
  drawWave($('#wave'), samples);
  $('#info').textContent = `${(samples.length / SAMPLE_RATE).toFixed(2)} s · ${SAMPLE_RATE} Hz · mono`;
  if (play) playNow();
  if (save) saver.later();
}

function playNow() {
  const start = performance.now();
  const dur = samples.length / SAMPLE_RATE * 1000;
  playSamples(samples);
  cancelAnimationFrame(playNow.raf);
  const step = () => {
    const p = (performance.now() - start) / dur;
    drawWave($('#wave'), samples, { progress: p <= 1 ? p : -1 });
    if (p <= 1) playNow.raf = requestAnimationFrame(step);
  };
  step();
}

// ------------------------------------------------------------------ generators & history
function setParams(params, label) {
  if (sound.kind === 'file') { sound.kind = 'synth'; sound.file = null; fileSamples = null; }
  sound.params = { ...DEFAULTS, ...params };
  historyList.unshift({ params: { ...sound.params }, label });
  historyList.length = Math.min(historyList.length, 14);
  renderParams();
  regenerate();
  renderHistory();
}
$('#generators').append(...GENERATORS.map(([id, label, gen]) => el('button', { text: label, title: `Zufälliger „${label}“-Sound`, onclick: () => setParams(gen(), label) })));
$('#btn-mutate').onclick = () => setParams(mutate(sound.params), 'Variiert');

function renderHistory() {
  const host = $('#history');
  host.replaceChildren();
  if (!historyList.length) { host.append(el('div.hint', { text: 'Erzeugte Sounds erscheinen hier – zum Zurückholen anklicken.' })); return; }
  historyList.forEach((h, i) => {
    const c = el('canvas');
    const b = el('button', { onclick: () => { sound.params = { ...h.params }; renderParams(); regenerate(); } }, c, el('span', { text: `${h.label} ${historyList.length - i}` }));
    host.append(b);
    requestAnimationFrame(() => drawWave(c, render(h.params), { color: '#9097a3' }));
  });
}

// ------------------------------------------------------------------ parameter panels
function slider(label, value, min, max, step, unit, onInput) {
  const out = el('output');
  const input = el('input', { type: 'range', min, max, step, value });
  const show = () => { out.textContent = `${(+input.value).toFixed(step < 0.01 ? 3 : step < 1 ? 2 : 0)}${unit ? ' ' + unit : ''}`; };
  input.oninput = () => { show(); onInput(+input.value, false); };
  input.onchange = () => onInput(+input.value, true);
  show();
  return el('div.slider', {}, el('span', { text: label }), input, out);
}

function renderParams() {
  const host = $('#params');
  host.replaceChildren();
  if (sound.kind === 'file') {
    const f = sound.file;
    const dur = fileSamples ? fileSamples.length / SAMPLE_RATE : 0;
    const upd = (k, v, done) => { f[k] = v; regenerate({ play: done, save: done }); };
    host.append(el('div.pgroup.imported', {}, el('div.label', { text: `Importierte Datei · ${dur.toFixed(2)} s` }),
      slider('Lautstärke', f.gain ?? 1, 0, 3, 0.01, '×', (v, d) => upd('gain', v, d)),
      slider('Start', f.start || 0, 0, dur, 0.01, 's', (v, d) => upd('start', v, d)),
      slider('Ende', f.end || dur, 0, dur, 0.01, 's', (v, d) => upd('end', v, d)),
      slider('Tempo', f.speed || 1, 0.5, 2, 0.01, '×', (v, d) => upd('speed', v, d)),
      slider('Ausblenden', f.fadeOut || 0, 0, 3, 0.01, 's', (v, d) => upd('fadeOut', v, d)),
      el('label.check', {}, el('input', { type: 'checkbox', checked: !!f.reverse, onchange: e => upd('reverse', e.target.checked, true) }), 'Rückwärts'),
      el('div.hint', { text: 'Tipp: Mit „Erzeugen“ links wechselst du zurück zum Synthesizer.' })));
    return;
  }
  const p = sound.params;
  const wave = el('div.seg', {}, WAVES.map(([id, label]) => el('button', { text: label, class: p.wave === id ? 'on' : '', onclick: () => { p.wave = id; renderParams(); regenerate(); } })));
  host.append(el('div.pgroup', {}, el('div.label', { text: 'Wellenform' }), wave));
  const groups = {};
  for (const [k, label, min, max, step, unit, group] of PARAMS) {
    if (!groups[group]) { groups[group] = el('div.pgroup', {}, el('div.label', { text: group })); host.append(groups[group]); }
    groups[group].append(slider(label, p[k] ?? DEFAULTS[k], min, max, step, unit, (v, done) => { p[k] = v; regenerate({ play: done, save: done }); }));
  }
}

// ------------------------------------------------------------------ minecraft panel
function soundPath() { return `sfx/${slug(sound.name)}`; }
function eventId() {
  return sound.mc.mode === 'replace' ? `minecraft:${(sound.mc.event || 'entity.experience_orb.pickup').replace(/^minecraft:/, '')}` : `sstudio:sfx.${slug(sound.name)}`;
}
function playsoundCmd() {
  return `playsound ${eventId()} master @a ~ ~ ~ ${sound.mc.volume ?? 1} ${sound.mc.pitch ?? 1}`;
}

function renderMc() {
  const host = $('#mc-panel');
  host.replaceChildren();
  const mc = sound.mc;
  const mode = el('div.seg', {}, [['new', 'Neuer Sound'], ['replace', 'Vanilla ersetzen']].map(([id, label]) =>
    el('button', { text: label, class: mc.mode === id ? 'on' : '', onclick: () => { mc.mode = id; renderMc(); saver.later(); } })));
  const sec = el('section.block', {}, el('div.label', { text: 'In Minecraft' }), mode);
  if (mc.mode === 'replace') {
    const ev = el('input.input.mono', { value: mc.event || 'entity.experience_orb.pickup', list: 'events', spellcheck: false });
    ev.onchange = () => { mc.event = ev.value.trim().replace(/^minecraft:/, ''); renderMc(); saver.later(); };
    sec.append(el('div.hint', { text: 'Ersetzt diesen Vanilla-Sound für alle mit dem Pack:' }), ev, el('datalist#events', {}, VANILLA_EVENTS.map(v => el('option', { value: v }))));
  } else {
    const sub = el('input.input', { value: mc.subtitle || '', placeholder: 'Untertitel (optional)', spellcheck: false });
    sub.onchange = () => { mc.subtitle = sub.value; saver.later(); };
    sec.append(el('div.hint.mono', { text: eventId() }), sub);
  }
  host.append(sec);

  const cmd = el('div.cmd-box', { text: playsoundCmd() });
  host.append(el('section.block', {}, el('div.label', { text: 'Abspielen im Spiel' }),
    slider('Lautstärke', mc.volume ?? 1, 0, 4, 0.05, '', v => { mc.volume = v; cmd.textContent = playsoundCmd(); saver.later(); }),
    slider('Tonhöhe', mc.pitch ?? 1, 0.5, 2, 0.05, '', (v, done) => { mc.pitch = v; cmd.textContent = playsoundCmd(); if (done) previewPitch(v); saver.later(); }),
    cmd,
    el('button.btn.sm', { html: `${icon('copy')}Befehl kopieren`, onclick: () => navigator.clipboard.writeText(cmd.textContent).then(() => toast('Kopiert')) }),
    el('div.hint', { text: 'Der Sound funktioniert, sobald das Resourcepack aktiv ist. Tonhöhe 1 = original, Minecraft erlaubt 0,5 bis 2.' })));

  host.append(el('section.block', {}, el('div.label', { text: 'Ins Resourcepack' }),
    el('div.hint.mono', { text: `assets/sstudio/sounds/${soundPath()}.ogg` }),
    el('button.btn.primary', { html: `${icon('package')}Ins Pack speichern`, onclick: toPack })));
}

function previewPitch(pitch) {
  // Minecraft pitch changes speed and pitch together
  const out = new Float32Array(Math.floor(samples.length / pitch));
  for (let i = 0; i < out.length; i++) out[i] = samples[Math.floor(i * pitch)] || 0;
  playSamples(out);
}

// ------------------------------------------------------------------ export
async function toOgg() {
  toast('Kodiere OGG…');
  return encodeOgg(samples);
}
$('#btn-wav').onclick = () => download(`${slug(sound.name)}.wav`, encodeWav(samples));
$('#btn-ogg').onclick = async () => { try { download(`${slug(sound.name)}.ogg`, await toOgg()); } catch (err) { toast(err.message, true); } };

async function toPack() {
  const path = `assets/sstudio/sounds/${soundPath()}.ogg`;
  const id = await choosePack({ title: 'Sound ins Resourcepack', subtitle: 'Speichert die OGG-Datei und den Eintrag in sounds.json', files: [path, `sounds.json → ${eventId()}`] });
  if (!id) return;
  try {
    const ogg = await toOgg();
    const prev = sound.packed?.[id];
    if (prev) {
      await textures.setPackExtra(id, prev.path !== path ? { [prev.path]: null } : {});
      if (prev.event !== eventId()) await textures.setPackSounds(id, { [prev.event]: null });
    }
    await textures.setPackExtra(id, { [path]: ogg });
    const def = { sounds: [`sstudio:${soundPath()}`] };
    if (sound.mc.mode === 'replace') def.replace = true;
    if (sound.mc.mode === 'new' && sound.mc.subtitle) def.subtitle = sound.mc.subtitle;
    await textures.setPackSounds(id, { [eventId()]: def });
    sound.packed = { ...(sound.packed || {}), [id]: { path, event: eventId() } };
    saver.later();
    toast(`In „${textures.pack(id).name}“ gespeichert`);
  } catch (err) { toast(err.message, true); }
}
$('#btn-pack').onclick = toPack;

// ------------------------------------------------------------------ top bar
$('#name').onchange = e => { sound.name = e.target.value.trim() || 'Sound'; document.title = `${sound.name} · Sound Maker`; renderMc(); saver.later(); };
$('#name').onkeydown = e => e.stopPropagation();
$('#btn-play').onclick = playNow;
$('#btn-new').onclick = async () => { await saver.now(); const s = newSound(); await open(s); playNow(); };
$('#btn-library').onclick = async () => {
  await saver.now();
  openLibrary({ store: 'sounds', title: 'Meine Sounds', current: sound.id, describe: s => s.kind === 'file' ? 'Importierte Datei' : `Synth · ${s.params.wave}`, onOpen: open, onNew: () => $('#btn-new').click(), newLabel: 'Neuer Sound' });
};
$('#btn-import').onclick = async () => {
  const [f] = await pickFiles({ accept: 'audio/*,.ogg,.mp3,.wav' });
  if (!f) return;
  try {
    const decoded = await decodeFile(f);
    if (decoded.length > SAMPLE_RATE * 600) throw new Error('Datei ist länger als 10 Minuten');
    sound.kind = 'file';
    sound.file = { blob: encodeWav(decoded), name: f.name, gain: 1, start: 0, end: 0, speed: 1, fadeOut: 0, reverse: false };
    sound.name = f.name.replace(/\.[^.]+$/, '');
    $('#name').value = sound.name;
    fileSamples = decoded;
    renderParams();
    renderMc();
    regenerate();
    toast(`${f.name} geladen`);
  } catch (err) { toast(`Datei konnte nicht geladen werden: ${err.message}`, true); }
};

window.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select') || document.querySelector('.modal-backdrop')) return;
  if (e.code === 'Space') { e.preventDefault(); playNow(); }
  else if (e.key.toLowerCase() === 'm') $('#btn-mutate').click();
  else if (e.key === 'Escape') stopPlayback();
});
new ResizeObserver(() => drawWave($('#wave'), samples)).observe($('#wave'));

// ------------------------------------------------------------------ start
await open(await loadStart('sounds', () => newSound()));
renderHistory();
