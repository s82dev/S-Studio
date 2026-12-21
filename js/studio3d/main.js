// 3D Studio entry point: wires the editor, viewport and panels together.
import { $, $$, el, icon, toast, download, pickFiles, confirmDialog, LOGO_SVG, timeAgo } from '../core/ui.js';
import { textures } from '../core/textures.js';
import { Registry } from '../core/registry.js';
import { db, uid, getSetting, setSetting } from '../core/storage.js';
import { openPackManager } from '../core/packs-ui.js';
import { Editor, FORMAT } from './editor.js';
import { Viewport } from './viewport.js';
import { Outliner } from './outliner.js';
import { Inspector } from './inspector.js';
import { AssetBrowser } from './browser.js';
import { openExportDialog } from './export-dialog.js';
import { generateCommands } from './export.js';

$('#loading-logo').innerHTML = LOGO_SVG;
$('#brand-logo').innerHTML = LOGO_SVG;
$$('[data-icon]').forEach(s => { s.innerHTML = icon(s.dataset.icon); });

// ------------------------------------------------------------------ boot
await textures.init((p, label) => {
  $('#loading-bar').style.width = `${Math.round(p * 100)}%`;
  $('#loading-text').textContent = `Lade ${label}…`;
});
if (!textures.hasBase) toast('Keine Basis-Texturen gefunden – siehe README (tools/build_assets.py)', true);

const registry = new Registry();
const editor = new Editor(registry);
const viewport = new Viewport($('#viewport'), editor, $('#axis-gizmo'));
new Outliner($('#outliner'), editor, registry);

const browser = new AssetBrowser({
  dock: $('#dock'), tabs: $('#dock-tabs'), grid: $('#dock-grid'), search: $('#dock-search'),
  modeSeg: $('#dock-mode'), toggle: $('#dock-toggle'),
}, registry, {
  onAdd: (def, kind) => addElement(kind, kind === 'item' ? { item: def.id } : { block: def.id, name: def.name }),
  onReplace: (def, kind) => replaceSelection(def, kind),
  getCurrent: () => { const p = editor.primary; return p?.type === 'block' ? p.block : p?.type === 'item' ? p.item : null; },
});
new Inspector($('#inspector'), editor, registry, { onPickAsset: kind => browser.openFor(kind) });

// handy for debugging and future plugins: window.sstudio.editor / .viewport / .registry
window.sstudio = { editor, viewport, registry, textures };

registry.addEventListener('change', () => { editor.rebuildAll(); browser.renderTabs(); browser.render(); editor.emit('change'); });
editor.addEventListener('selection', () => browser.render());
editor.addEventListener('focus', () => viewport.focus(editor.selection));

// ------------------------------------------------------------------ actions
function insertionParent() {
  const p = editor.primary;
  if (!p) return null;
  return p.type === 'group' ? p : p.parent;
}

function addElement(type, data = {}) {
  const pos = type === 'block' ? [0, 0, 0] : type === 'item' ? [0.5, 0.5, 0.5] : type === 'text' ? [0.5, 1.1, 0.5] : [0, 0, 0];
  const node = editor.create(type, { ...data, transform: { pos } }, { parent: insertionParent() });
  if (viewport.mode === 'select') viewport.setMode('translate');
  return node;
}

function replaceSelection(def, kind) {
  const targets = editor.selection.filter(n => n.type === 'block' || n.type === 'item');
  if (!targets.length) { addElement(kind, kind === 'item' ? { item: def.id } : { block: def.id, name: def.name }); return; }
  for (const n of targets) {
    if (n.type === 'block' && def.kind !== 'item') {
      const wasDefaultName = n.name === registry.block(n.block)?.name;
      editor.update(n, { block: def.id, props: {}, ...(wasDefaultName ? { name: def.name } : {}) }, { commit: false });
    } else if (n.type === 'item') {
      const wasDefaultName = n.name === registry.item(n.item)?.name;
      editor.update(n, { item: def.id, ...(wasDefaultName ? { name: def.name } : {}) }, { commit: false });
    }
  }
  editor.commit();
  browser.render();
}

const actions = {
  undo: () => editor.undo(),
  redo: () => editor.redo(),
  delete: () => editor.selection.length && editor.remove(editor.selection),
  duplicate: () => editor.selection.length && editor.duplicate(editor.selection),
  group: () => editor.selection.length && editor.group(editor.selection),
  ungroup: () => editor.primary?.type === 'group' && editor.ungroup(editor.primary),
  focus: () => viewport.focus(editor.selection),
  selectAll: () => editor.select([...editor.nodes.values()].filter(n => !n.parent)),
  hide: () => editor.selection.forEach(n => editor.setVisible(n, !n.visible)),
  export: () => openExportDialog(editor),
};

// ------------------------------------------------------------------ toolbar
$('#btn-undo').innerHTML = icon('undo');
$('#btn-redo').innerHTML = icon('redo');
$('#btn-undo').onclick = actions.undo;
$('#btn-redo').onclick = actions.redo;
editor.addEventListener('history', () => {
  $('#btn-undo').disabled = !editor.canUndo();
  $('#btn-redo').disabled = !editor.canRedo();
});

const MODE_ICON = { select: 'cursor', translate: 'move', rotate: 'rotate', scale: 'scale' };
$$('#tool-seg button').forEach(b => {
  b.innerHTML = icon(MODE_ICON[b.dataset.mode]);
  b.onclick = () => viewport.setMode(b.dataset.mode);
});
$('#btn-space').onclick = () => viewport.setSpace(viewport.space === 'local' ? 'world' : 'local');
$('#snap-icon').innerHTML = icon('magnet');
$('#snap-step').onchange = e => { viewport.setSnap(+e.target.value); setSetting('snap', +e.target.value); };
viewport.addEventListener('state', () => {
  $$('#tool-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === viewport.mode));
  $('#btn-space').innerHTML = `${icon(viewport.space === 'local' ? 'local' : 'globe')}${viewport.space === 'local' ? 'Lokal' : 'Welt'}`;
});
viewport.setMode('translate');
viewport.setSpace('local');
const snap = await getSetting('snap', 1 / 16);
$('#snap-step').value = String(snap);
viewport.setSnap(snap);

$('#packs-icon').innerHTML = icon('package');
$('#export-icon').innerHTML = icon('export');
$('#btn-packs').onclick = () => openPackManager();
$('#btn-export').onclick = actions.export;

$$('[data-add]').forEach(b => { b.onclick = () => addElement(b.dataset.add, b.dataset.add === 'item' ? {} : {}); });
$('#btn-group').onclick = () => (editor.primary?.type === 'group' && editor.selection.length === 1 ? actions.ungroup : actions.group)();
$('#btn-dup').onclick = actions.duplicate;
$('#btn-del').onclick = actions.delete;
$('#btn-focus').onclick = actions.focus;
editor.addEventListener('selection', () => {
  const g = editor.primary?.type === 'group' && editor.selection.length === 1;
  $('#btn-group').innerHTML = `${icon('group')}${g ? 'Auflösen' : 'Gruppieren'}`;
});

// view toggles (persisted)
const view = { grid: true, pixel: true, origin: true, axes: true, compass: true, ...(await getSetting('view', {})) };
const applyView = () => {
  viewport.helpers.set(view);
  $$('[data-view]').forEach(b => b.classList.toggle('active', !!view[b.dataset.view]));
  setSetting('view', view);
};
$$('[data-view]').forEach(b => { b.onclick = () => { view[b.dataset.view] = !view[b.dataset.view]; applyView(); }; });
applyView();

// stats
const updateStats = () => {
  const n = editor.leaves().length;
  const len = n ? generateCommands(editor, { mode: 'passengers', version: '1.21.5', tag: 'sstudio' }).length : 0;
  $('#count').textContent = editor.nodes.size;
  $('#vp-stats').innerHTML = `<b>${n}</b> Entitäten · <span class="${len > 32500 ? 'warn' : ''}"><b>${len.toLocaleString('de-DE')}</b> Zeichen</span>`;
};
editor.addEventListener('change', updateStats);
editor.addEventListener('transform', () => { clearTimeout(updateStats.t); updateStats.t = setTimeout(updateStats, 150); });

// ------------------------------------------------------------------ keyboard
window.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select, [contenteditable]')) return;
  const k = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); actions.undo(); return; }
  if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); actions.redo(); return; }
  if (ctrl && k === 'd') { e.preventDefault(); actions.duplicate(); return; }
  if (ctrl && k === 'g') { e.preventDefault(); (e.shiftKey ? actions.ungroup : actions.group)(); return; }
  if (ctrl && k === 's') { e.preventDefault(); downloadProject(); return; }
  if (ctrl && k === 'a') { e.preventDefault(); actions.selectAll(); return; }
  if (ctrl && k === 'e') { e.preventDefault(); actions.export(); return; }
  if (ctrl) return;
  const map = {
    q: () => viewport.setMode('select'), w: () => viewport.setMode('translate'), e: () => viewport.setMode('rotate'), r: () => viewport.setMode('scale'),
    x: () => viewport.setSpace(viewport.space === 'local' ? 'world' : 'local'),
    f: actions.focus, h: actions.hide, delete: actions.delete, backspace: actions.delete,
    escape: () => editor.select([]),
    b: () => addElement('block'), i: () => addElement('item'), t: () => addElement('text'),
    g: () => { view.grid = !view.grid; applyView(); },
    '/': () => { browser.dock.classList.remove('collapsed'); browser.search.focus(); },
  };
  if (map[k]) { e.preventDefault(); map[k](); }
  // arrow keys nudge the selection by the snap step (Shift = 1 block, PageUp/Down = Y)
  const step = e.shiftKey ? 1 : (viewport.snap || 1 / 16);
  const nudge = { arrowleft: [-step, 0, 0], arrowright: [step, 0, 0], arrowup: [0, 0, -step], arrowdown: [0, 0, step], pageup: [0, step, 0], pagedown: [0, -step, 0] }[k];
  if (nudge && editor.selection.length) {
    e.preventDefault();
    editor.selection.forEach(n => { n.object.position.x += nudge[0]; n.object.position.y += nudge[1]; n.object.position.z += nudge[2]; });
    editor.emit('transform');
    editor.commit();
  }
});

// ------------------------------------------------------------------ project persistence
const params = new URLSearchParams(location.search);
let projectId = params.get('id');
let created = Date.now();

async function loadProject() {
  if (projectId) {
    const rec = await db.get('projects', projectId).catch(() => null);
    if (rec) {
      created = rec.created || rec.updated;
      editor.load(rec.data);
      editor.name = rec.name;
      $('#project-name').value = rec.name;
      setTimeout(() => viewport.focus(), 50);
      return;
    }
  }
  projectId = uid('proj');
  history.replaceState(null, '', `?id=${projectId}`);
  editor.name = 'Neues Projekt';
  const tpl = params.get('template');
  editor.load({ name: editor.name, elements: tpl === 'empty' ? [] : [{ type: 'block', block: 'minecraft:grass_block', name: 'Grass Block' }] });
  $('#project-name').value = editor.name;
}

let saveTimer = null;
function scheduleSave() {
  $('#save-state').textContent = 'Ungespeichert…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 900);
}
async function saveNow() {
  clearTimeout(saveTimer);
  try {
    const thumb = viewport.thumbnail(256);
    await db.put('projects', { id: projectId, name: editor.name, created, updated: Date.now(), thumb, data: editor.serialize(), count: editor.leaves().length });
    $('#save-state').textContent = `Gespeichert ${timeAgo(Date.now())}`;
  } catch (err) {
    console.error(err);
    $('#save-state').textContent = 'Speichern fehlgeschlagen';
  }
}
let ready = false;
editor.addEventListener('dirty', () => { if (ready) scheduleSave(); });
window.addEventListener('beforeunload', () => { if (saveTimer) saveNow(); });

$('#project-name').onchange = e => { editor.name = e.target.value.trim() || 'Unbenannt'; e.target.value = editor.name; scheduleSave(); };
$('#project-name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); e.stopPropagation(); };

function downloadProject() {
  const name = (editor.name || 'projekt').replace(/[^\w\-äöüÄÖÜß ]+/g, '').trim() || 'projekt';
  download(`${name}.sstudio.json`, JSON.stringify(editor.serialize(), null, 2), 'application/json');
  saveNow();
}

async function openProjectFile(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.format !== FORMAT && !Array.isArray(data.elements)) throw new Error('Unbekanntes Format');
    if (editor.nodes.size && !(await confirmDialog('Aktuelles Projekt durch die Datei ersetzen? (Das aktuelle bleibt in der Projektliste gespeichert.)', { okText: 'Öffnen' }))) return;
    await saveNow();
    projectId = uid('proj');
    created = Date.now();
    history.replaceState(null, '', `?id=${projectId}`);
    editor.load(data);
    editor.name = data.name || file.name.replace(/\.(sstudio\.)?json$/i, '');
    $('#project-name').value = editor.name;
    viewport.focus();
    scheduleSave();
    toast(`„${editor.name}“ geöffnet`);
  } catch (err) { toast(`Datei konnte nicht geöffnet werden: ${err.message}`, true); }
}

$('#btn-download').onclick = downloadProject;
$('#btn-open').onclick = async () => { const [f] = await pickFiles({ accept: '.json' }); if (f) openProjectFile(f); };
$('#btn-new').onclick = async () => { await saveNow(); location.href = 'studio-3d.html?new=1'; };

// drag & drop: projects (.json) or resource packs (.zip)
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', async e => {
  e.preventDefault();
  for (const f of e.dataTransfer.files) {
    if (f.name.endsWith('.json')) openProjectFile(f);
    else if (f.name.endsWith('.zip')) {
      try { toast(`Importiere ${f.name}…`); const r = await textures.importZip(f); toast(`${r.name}: ${r.count} Texturen`); }
      catch (err) { toast(err.message, true); }
    }
  }
});

await loadProject();
ready = true;
updateStats();
$('#loading').remove();
