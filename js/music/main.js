// Music Maker: note block sequencer → datapack (playsound per tick), OGG or music disc in a pack.
import { $, $$, el, icon, toast, download, confirmDialog, LOGO_SVG } from '../core/ui.js';
import { uid } from '../core/storage.js';
import { textures } from '../core/textures.js';
import { SAMPLE_RATE, audioContext, encodeOgg } from '../core/audio.js';
import { openLibrary, choosePack, autosaver, loadStart, rememberOpen } from '../core/library.js';
import { buildDatapack, fnId, slug } from '../core/datapack.js';
import { INSTRUMENTS, INST, pitchName, mcPitch, playNote } from './instruments.js';

$('#brand-logo').innerHTML = LOGO_SVG;
$$('[data-icon]').forEach(n => { n.innerHTML = icon(n.dataset.icon) + n.innerHTML; });

const ROWS = 25, CW = 22, RH = 18;
const DISCS = ['13', 'cat', 'blocks', 'chirp', 'far', 'mall', 'mellohi', 'stal', 'strad', 'ward', '11', 'wait', 'otherside', 'pigstep', '5', 'relic', 'creator', 'creator_music_box', 'precipice'];

function demoNotes() {
  // original little groove: C – G – Am – F
  const chords = [[6, 10, 13], [13, 17, 20], [15, 18, 22], [11, 15, 18]];
  const bass = [6, 13, 15, 11];
  const notes = [];
  chords.forEach((c, bar) => {
    const s0 = bar * 8;
    [0, 1, 2, 1, 0, 1, 2, 1].forEach((k, i) => notes.push({ s: s0 + i, p: c[k] + (i === 2 || i === 6 ? 0 : 0), i: 'harp' }));
    notes.push({ s: s0, p: bass[bar], i: 'bass' }, { s: s0 + 4, p: bass[bar], i: 'bass' });
    notes.push({ s: s0, p: 6, i: 'basedrum' }, { s: s0 + 4, p: 6, i: 'basedrum' }, { s: s0 + 2, p: 12, i: 'snare' }, { s: s0 + 6, p: 12, i: 'snare' });
    for (let i = 1; i < 8; i += 2) notes.push({ s: s0 + i, p: 18, i: 'hat' });
  });
  notes.push({ s: 28, p: 22, i: 'bell' }, { s: 30, p: 25 - 1, i: 'bell' });
  return notes;
}
const newSong = (demo = true) => ({
  id: uid('songs'), name: demo ? 'Mein Song' : 'Neuer Song', tempo: 3, length: 32, loop: true, inst: 'harp',
  notes: demo ? demoNotes() : [], mc: { mode: 'new', disc: 'cat' }, created: Date.now(), updated: Date.now(),
});

// ------------------------------------------------------------------ state
let song = null;
let undoStack = [], redoStack = [], lastSnap = '';
const saver = autosaver('songs', () => song);

function open(s) {
  song = s;
  song.mc ||= { mode: 'new', disc: 'cat' };
  undoStack = []; redoStack = [];
  lastSnap = JSON.stringify(song.notes);
  rememberOpen('songs', song);
  $('#name').value = song.name;
  document.title = `${song.name} · Music Maker`;
  $('#tempo').value = song.tempo;
  $('#length').value = song.length;
  $('#btn-loop').classList.toggle('on', song.loop);
  renderInstruments();
  drawAll();
  renderSide();
  renderHistory();
}

function commit() {
  const s = JSON.stringify(song.notes);
  if (s === lastSnap) return;
  undoStack.push(lastSnap); redoStack = []; lastSnap = s;
  if (undoStack.length > 200) undoStack.shift();
  saver.later();
  renderHistory();
  renderInstruments();
  renderSide();
}
function undo() { if (!undoStack.length) return; redoStack.push(lastSnap); lastSnap = undoStack.pop(); song.notes = JSON.parse(lastSnap); drawAll(); saver.later(); renderHistory(); renderInstruments(); }
function redo() { if (!redoStack.length) return; undoStack.push(lastSnap); lastSnap = redoStack.pop(); song.notes = JSON.parse(lastSnap); drawAll(); saver.later(); renderHistory(); renderInstruments(); }
function renderHistory() { $('#btn-undo').disabled = !undoStack.length; $('#btn-redo').disabled = !redoStack.length; }

// ------------------------------------------------------------------ transport controls
$('#tempo').append(...[1, 2, 3, 4, 5, 6, 8].map(t => el('option', { value: t, text: `${t} Tick${t > 1 ? 's' : ''} · ${(20 / t).toFixed(t === 3 || t === 6 ? 1 : 0)} Noten/s` })));
$('#tempo').onchange = e => { song.tempo = +e.target.value; saver.later(); renderSide(); };
$('#length').onchange = e => { song.length = Math.max(8, Math.min(1024, Math.round(+e.target.value / 8) * 8 || 32)); e.target.value = song.length; song.notes = song.notes.filter(n => n.s < song.length); commit(); drawAll(); };
$('#btn-loop').onclick = () => { song.loop = !song.loop; $('#btn-loop').classList.toggle('on', song.loop); saver.later(); renderSide(); };
$('#btn-clear').onclick = async () => { if (await confirmDialog('Alle Noten entfernen?', { okText: 'Leeren' })) { song.notes = []; commit(); drawAll(); } };

function renderInstruments() {
  const host = $('#instruments');
  host.replaceChildren();
  const counts = {};
  song.notes.forEach(n => { counts[n.i] = (counts[n.i] || 0) + 1; });
  INSTRUMENTS.forEach((inst, k) => {
    host.append(el('button', { class: song.inst === inst.id ? 'on' : '', title: `minecraft:block.note_block.${inst.id}`, onclick: () => { song.inst = inst.id; renderInstruments(); drawGrid(); previewNote(12); } },
      el('i', { style: { background: inst.color } }), inst.label, counts[inst.id] ? el('span.cnt', { text: counts[inst.id] }) : null, k < 9 ? el('kbd', { text: k + 1 }) : null));
  });
}

// ------------------------------------------------------------------ piano roll
const grid = $('#grid'), keys = $('#keys');
let playhead = -1;
function drawAll() { drawKeys(); drawGrid(); }

function drawKeys() {
  const dpr = devicePixelRatio || 1;
  keys.width = 54 * dpr; keys.height = ROWS * RH * dpr;
  keys.style.height = `${ROWS * RH}px`;
  const g = keys.getContext('2d');
  g.scale(dpr, dpr);
  for (let r = 0; r < ROWS; r++) {
    const p = ROWS - 1 - r;
    const name = pitchName(p);
    const black = name.includes('♯');
    g.fillStyle = black ? '#1b1d22' : '#e9ebef';
    g.fillRect(0, r * RH, 54, RH - 1);
    g.fillStyle = black ? '#9097a3' : '#20232a';
    g.font = '10px Consolas, monospace';
    g.fillText(name, 6, r * RH + 12.5);
    g.fillStyle = black ? '#626976' : '#8a8f99';
    g.fillText(p, 38, r * RH + 12.5);
  }
}

function drawGrid() {
  const dpr = devicePixelRatio || 1;
  const W = song.length * CW, H = ROWS * RH;
  if (grid.width !== W * dpr || grid.height !== H * dpr) { grid.width = W * dpr; grid.height = H * dpr; grid.style.width = `${W}px`; grid.style.height = `${H}px`; }
  const g = grid.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#121317';
  g.fillRect(0, 0, W, H);
  for (let r = 0; r < ROWS; r++) {
    if (pitchName(ROWS - 1 - r).includes('♯')) { g.fillStyle = '#0e0f12'; g.fillRect(0, r * RH, W, RH); }
    if ((ROWS - 1 - r) === 12) { g.fillStyle = 'rgba(255,122,26,.05)'; g.fillRect(0, r * RH, W, RH); }
  }
  for (let s = 0; s <= song.length; s++) {
    g.fillStyle = s % 16 === 0 ? '#3a3f4a' : s % 4 === 0 ? '#262a32' : '#1a1c21';
    g.fillRect(s * CW, 0, 1, H);
  }
  for (let r = 0; r <= ROWS; r++) { g.fillStyle = '#1a1c21'; g.fillRect(0, r * RH, W, 1); }
  // notes: current instrument on top, others dimmed
  const sorted = [...song.notes].sort((a, b) => (a.i === song.inst) - (b.i === song.inst));
  const stacked = {};
  for (const n of sorted) {
    const x = n.s * CW, y = (ROWS - 1 - n.p) * RH;
    const k = `${n.s},${n.p}`;
    const off = (stacked[k] = (stacked[k] ?? -1) + 1);
    g.globalAlpha = n.i === song.inst ? 1 : 0.55;
    g.fillStyle = INST[n.i]?.color || '#fff';
    g.beginPath();
    g.roundRect(x + 2 + off * 2, y + 2 + off * 2, CW - 4, RH - 4, 4);
    g.fill();
    g.globalAlpha = 1;
  }
  if (playhead >= 0) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(playhead * CW, 0, CW, H); g.fillStyle = '#ff7a1a'; g.fillRect(playhead * CW, 0, 2, H); }
  $('#pos').textContent = `${song.notes.length} Noten · ${(song.length * song.tempo / 20).toFixed(1)} s`;
}

function cellAt(e) {
  const r = grid.getBoundingClientRect();
  const s = Math.floor((e.clientX - r.left) / CW), row = Math.floor((e.clientY - r.top) / RH);
  if (s < 0 || s >= song.length || row < 0 || row >= ROWS) return null;
  return { s, p: ROWS - 1 - row };
}
let paint = null;
grid.addEventListener('contextmenu', e => e.preventDefault());
grid.addEventListener('pointerdown', e => {
  const c = cellAt(e);
  if (!c) return;
  grid.setPointerCapture(e.pointerId);
  const has = song.notes.some(n => n.s === c.s && n.p === c.p && n.i === song.inst);
  paint = e.button === 2 ? 'erase' : has ? 'erase' : 'add';
  apply(c);
});
grid.addEventListener('pointermove', e => { if (paint) { const c = cellAt(e); if (c) apply(c); } });
grid.addEventListener('pointerup', () => { if (paint) { paint = null; commit(); } });
function apply(c) {
  const idx = song.notes.findIndex(n => n.s === c.s && n.p === c.p && (paint === 'erase' ? (n.i === song.inst || true) : n.i === song.inst));
  if (paint === 'add' && !song.notes.some(n => n.s === c.s && n.p === c.p && n.i === song.inst)) {
    song.notes.push({ s: c.s, p: c.p, i: song.inst });
    previewNote(c.p);
  } else if (paint === 'erase') {
    // remove the current instrument's note first, otherwise any note in that cell
    let j = song.notes.findIndex(n => n.s === c.s && n.p === c.p && n.i === song.inst);
    if (j < 0) j = idx;
    if (j >= 0) song.notes.splice(j, 1);
  }
  drawGrid();
}
keys.addEventListener('pointerdown', e => {
  const r = keys.getBoundingClientRect();
  const row = Math.floor((e.clientY - r.top) / RH);
  if (row >= 0 && row < ROWS) previewNote(ROWS - 1 - row);
});
function previewNote(p) {
  const ac = audioContext();
  playNote(ac, ac.destination, ac.currentTime + 0.01, song.inst, p);
}

// ------------------------------------------------------------------ playback
let playing = null;
function play() {
  if (playing) { stop(); return; }
  const ac = audioContext();
  const master = ac.createGain();
  master.gain.value = 0.9;
  master.connect(ac.destination);
  const stepDur = song.tempo * 0.05;
  const t0 = ac.currentTime + 0.08;
  let next = 0;
  const byStep = new Map();
  song.notes.forEach(n => { if (!byStep.has(n.s)) byStep.set(n.s, []); byStep.get(n.s).push(n); });
  playing = { master };
  const timer = setInterval(() => {
    const now = ac.currentTime;
    while (t0 + next * stepDur < now + 0.2) {
      const s = next % song.length;
      if (!song.loop && next >= song.length) { setTimeout(stop, 300); clearInterval(timer); break; }
      (byStep.get(s) || []).forEach(n => playNote(ac, master, t0 + next * stepDur, n.i, n.p));
      next++;
    }
  }, 40);
  const raf = () => {
    if (!playing) return;
    const cur = Math.floor((ac.currentTime - t0) / stepDur);
    const ph = cur < 0 ? 0 : song.loop ? cur % song.length : Math.min(cur, song.length - 1);
    if (ph !== playhead) {
      playhead = ph;
      drawGrid();
      const sc = $('#roll-scroll');
      const x = ph * CW;
      if (x < sc.scrollLeft || x > sc.scrollLeft + sc.clientWidth - CW) sc.scrollLeft = Math.max(0, x - 40);
    }
    playing.raf = requestAnimationFrame(raf);
  };
  playing.timer = timer;
  raf();
  $('#btn-play').innerHTML = `${icon('square')}Stopp`;
}
function stop() {
  if (!playing) return;
  clearInterval(playing.timer);
  cancelAnimationFrame(playing.raf);
  playing.master.gain.setTargetAtTime(0, audioContext().currentTime, 0.03);
  playing = null;
  playhead = -1;
  drawGrid();
  $('#btn-play').innerHTML = `${icon('play')}Abspielen`;
}
$('#btn-play').onclick = play;

// ------------------------------------------------------------------ export
const songSlug = () => slug(song.name);

function datapackFunctions() {
  const base = `music/${songSlug()}`;
  const steps = [...new Set(song.notes.map(n => n.s))].sort((a, b) => a - b);
  const fns = {};
  const play = [`# ${song.name} – erstellt mit S-Studio`, `function ${fnId(`${base}/stop`)}`];
  for (const s of steps) {
    play.push(`schedule function ${fnId(`${base}/s${s}`)} ${s * song.tempo + 1}t append`);
    fns[`${base}/s${s}`] = song.notes.filter(n => n.s === s).map(n =>
      `execute as @a at @s run playsound minecraft:block.note_block.${n.i} record @s ~ ~ ~ 1 ${mcPitch(n.p)}`).join('\n');
  }
  if (song.loop) {
    play.push(`schedule function ${fnId(`${base}/play`)} ${song.length * song.tempo + 1}t append`);
  }
  fns[`${base}/play`] = play.join('\n');
  fns[`${base}/stop`] = [...steps.map(s => `schedule clear ${fnId(`${base}/s${s}`)}`), `schedule clear ${fnId(`${base}/play`)}`].join('\n');
  return fns;
}

$('#btn-dp').onclick = () => {
  if (!song.notes.length) { toast('Der Song hat noch keine Noten', true); return; }
  download(`${songSlug()}_datapack.zip`, buildDatapack({ description: `§6${song.name} §7· S-Studio Musik`, functions: datapackFunctions() }));
  toast('Datapack heruntergeladen – in den Ordner datapacks deiner Welt legen');
};

async function renderAudio() {
  const stepDur = song.tempo * 0.05;
  const dur = song.length * stepDur + 2;
  const off = new OfflineAudioContext(1, Math.ceil(dur * SAMPLE_RATE), SAMPLE_RATE);
  const master = off.createGain();
  master.gain.value = 0.9;
  master.connect(off.destination);
  song.notes.forEach(n => playNote(off, master, 0.02 + n.s * stepDur, n.i, n.p));
  const data = (await off.startRendering()).getChannelData(0);
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (peak > 0.98) for (let i = 0; i < data.length; i++) data[i] *= 0.98 / peak;
  return data;
}
$('#btn-ogg').onclick = async () => {
  try { toast('Rendere Audio…'); download(`${songSlug()}.ogg`, await encodeOgg(await renderAudio())); }
  catch (err) { toast(err.message, true); }
};

function eventId() { return song.mc.mode === 'disc' ? `minecraft:music_disc.${song.mc.disc}` : `sstudio:music.${songSlug()}`; }
async function toPack() {
  const path = `assets/sstudio/sounds/music/${songSlug()}.ogg`;
  const id = await choosePack({ title: 'Song ins Resourcepack', subtitle: song.mc.mode === 'disc' ? `Ersetzt die Musik-Disc „${song.mc.disc}“` : 'Als eigener Sound', files: [path, `sounds.json → ${eventId()}`] });
  if (!id) return;
  try {
    toast('Rendere Audio…');
    const ogg = await encodeOgg(await renderAudio());
    const prev = song.packed?.[id];
    if (prev && prev.event !== eventId()) await textures.setPackSounds(id, { [prev.event]: null });
    if (prev && prev.path !== path) await textures.setPackExtra(id, { [prev.path]: null });
    await textures.setPackExtra(id, { [path]: ogg });
    await textures.setPackSounds(id, { [eventId()]: { ...(song.mc.mode === 'disc' ? { replace: true } : {}), sounds: [{ name: `sstudio:music/${songSlug()}`, stream: true }] } });
    song.packed = { ...(song.packed || {}), [id]: { path, event: eventId() } };
    saver.later();
    toast(`In „${textures.pack(id).name}“ gespeichert`);
  } catch (err) { toast(err.message, true); }
}
$('#btn-pack').onclick = toPack;

// ------------------------------------------------------------------ side panel
function renderSide() {
  const host = $('#side');
  host.replaceChildren();
  const base = `music/${songSlug()}`;
  const cmd = el('div.cmd-box', { text: `/function ${fnId(`${base}/play`)}\n/function ${fnId(`${base}/stop`)}` });
  host.append(el('section.block', {}, el('div.label', { text: 'Im Spiel mit Notenblock-Klängen' }),
    el('div.hint', { text: 'Das Datapack spielt den Song mit den echten Minecraft-Notenblock-Sounds für jeden Spieler ab – ohne Resourcepack.' }),
    el('button.btn.primary', { html: `${icon('download')}Datapack herunterladen`, onclick: () => $('#btn-dp').click() }),
    cmd,
    el('div.hint', { text: `Zip in .minecraft/saves/<Welt>/datapacks legen, dann /reload.${song.loop ? ' Der Song läuft in Schleife, bis /function …/stop.' : ''}` })));

  const mode = el('div.seg', {}, [['new', 'Eigener Sound'], ['disc', 'Musik-Disc ersetzen']].map(([id, label]) =>
    el('button', { text: label, class: song.mc.mode === id ? 'on' : '', onclick: () => { song.mc.mode = id; saver.later(); renderSide(); } })));
  const sec = el('section.block', {}, el('div.label', { text: 'Als Audio im Resourcepack' }), mode);
  if (song.mc.mode === 'disc') {
    const disc = el('select.select', {}, DISCS.map(d => el('option', { value: d, text: `Disc „${d}“` })));
    disc.value = song.mc.disc;
    disc.onchange = () => { song.mc.disc = disc.value; saver.later(); renderSide(); };
    sec.append(disc, el('div.hint', { text: 'Wer das Pack nutzt, hört deinen Song, wenn diese Disc in einer Jukebox läuft.' }));
  } else {
    sec.append(el('div.cmd-box', { text: `playsound ${eventId()} record @a` }));
  }
  sec.append(el('button.btn', { html: `${icon('package')}Ins Pack speichern`, onclick: toPack }));
  host.append(sec);

  const counts = {};
  song.notes.forEach(n => { counts[n.i] = (counts[n.i] || 0) + 1; });
  const used = INSTRUMENTS.filter(i => counts[i.id]);
  host.append(el('section.block', {}, el('div.label', { text: 'Instrumente im Song' }),
    used.length ? used.map(i => el('div.inst-count', {}, el('i', { style: { background: i.color } }), el('span', { text: `${i.label} · ${i.id}` }), el('span.mono', { text: counts[i.id] })))
      : el('div.hint', { text: 'Noch keine Noten.' }),
    el('div.hint', { text: 'Tipp: Bei echten Notenblöcken bestimmt der Block darunter das Instrument (z. B. Holz = Bass, Gold = Glocke, Lehm = Flöte).' })));
}

// ------------------------------------------------------------------ top bar & keys
$('#name').onchange = e => { song.name = e.target.value.trim() || 'Song'; document.title = `${song.name} · Music Maker`; saver.later(); renderSide(); };
$('#name').onkeydown = e => e.stopPropagation();
$('#btn-undo').onclick = undo;
$('#btn-redo').onclick = redo;
$('#btn-new').onclick = async () => { stop(); await saver.now(); const s = newSong(false); s.name = 'Neuer Song'; await import('../core/storage.js').then(m => m.db.put('songs', s)); open(s); };
$('#btn-library').onclick = async () => {
  stop();
  await saver.now();
  openLibrary({ store: 'songs', title: 'Meine Songs', current: song.id, describe: s => `${s.notes.length} Noten · ${(s.length * s.tempo / 20).toFixed(1)} s`, onOpen: open, onNew: () => $('#btn-new').click(), newLabel: 'Neuer Song' });
};
window.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select') || document.querySelector('.modal-backdrop')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.code === 'Space') { e.preventDefault(); play(); }
  else if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (!ctrl && /^[1-9]$/.test(e.key)) { song.inst = INSTRUMENTS[+e.key - 1].id; renderInstruments(); drawGrid(); }
});

// ------------------------------------------------------------------ start
open(await loadStart('songs', () => newSong(true)));
