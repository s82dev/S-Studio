// Shared helpers for the newer makers: saved-item library dialog, pack chooser, autosave.
import { el, icon, openModal, confirmDialog, promptDialog, toast } from './ui.js';
import { db, uid, setSetting, getSetting } from './storage.js';
import { textures } from './textures.js';

/** Dialog listing everything in `store`. describe(item) → subtitle text. */
export async function openLibrary({ store, title, describe = () => '', current, onOpen, onNew, newLabel = 'Neu' }) {
  const m = openModal({ title });
  const list = el('div.lib-list');
  m.body.append(list);
  async function render() {
    let all = [];
    try { all = (await db.all(store)).sort((a, b) => (b.updated || 0) - (a.updated || 0)); } catch { /* no IDB */ }
    list.replaceChildren();
    if (!all.length) list.append(el('div.muted', { text: 'Noch nichts gespeichert.' }));
    for (const it of all) {
      list.append(el('div.lib-row', { class: it.id === current ? 'on' : '' },
        el('div.meta', {}, el('b', { text: it.name }), el('small', { text: describe(it) })),
        el('button.btn.sm', { text: 'Öffnen', onclick: () => { m.close(); onOpen(it); } }),
        el('button.btn.icon.sm.ghost', { html: icon('copy'), title: 'Duplizieren', onclick: async () => {
          await db.put(store, { ...structuredClone(it), id: uid(store), name: `${it.name} Kopie`, updated: Date.now() });
          render();
        } }),
        el('button.btn.icon.sm.ghost.danger', { html: icon('trash'), title: 'Löschen', onclick: async () => {
          if (!(await confirmDialog(`„${it.name}“ endgültig löschen? Das kann nicht rückgängig gemacht werden.`, { okText: 'Löschen', danger: true }))) return;
          await db.delete(store, it.id);
          render();
        } })));
    }
  }
  m.foot.append(el('button.btn', { html: `${icon('plus')}${newLabel}`, onclick: () => { m.close(); onNew(); } }), el('button.btn.primary', { text: 'Fertig', onclick: () => m.close() }));
  render();
}

/** Asks which Pack-Maker pack to use. Resolves to the pack id or null. */
export async function choosePack({ title = 'Ins Resourcepack', subtitle = '', files = [] } = {}) {
  if (!textures.packs.length) await textures.loadPacks();
  const made = textures.packs.filter(p => p.made);
  return new Promise(resolve => {
    let result = null;
    const m = openModal({ title, subtitle, onClose: () => resolve(result) });
    const sel = el('select.select', {}, made.map(p => el('option', { value: p.id, text: p.name })), el('option', { value: '__new', text: '+ Neues Pack…' }));
    getSetting('lastPackTarget', null).then(last => { if (made.some(p => p.id === last)) sel.value = last; });
    m.body.append(el('div.lib-grid', {}, el('label', { text: 'Pack' }), sel));
    if (files.length) m.body.append(el('div.label', { text: 'Dateien', style: { margin: '12px 0 6px' } }), el('pre.files-box', { text: files.join('\n') }));
    m.foot.append(el('a.btn', { text: 'Pack Maker öffnen', href: 'studio-pack.html', target: '_blank' }), el('button.btn.primary', {
      text: 'Speichern', onclick: async () => {
        let id = sel.value;
        if (id === '__new') {
          const name = await promptDialog('Name des neuen Packs', 'Mein Resourcepack');
          if (!name) return;
          id = (await textures.createPack({ name, description: '§7Erstellt mit §6S-Studio' })).id;
          await textures.updatePack(id, { version: 'latest' });
        }
        setSetting('lastPackTarget', id);
        result = id;
        m.close();
      },
    }));
  });
}

/** Debounced IndexedDB autosave. */
export function autosaver(store, get, delay = 600) {
  let t;
  const now = async () => {
    const it = get();
    if (!it) return;
    it.updated = Date.now();
    try { await db.put(store, structuredClone(it)); } catch (err) { toast(`Speichern fehlgeschlagen: ${err.message}`, true); }
  };
  const later = () => { clearTimeout(t); t = setTimeout(now, delay); };
  window.addEventListener('beforeunload', () => { clearTimeout(t); now(); });
  return { later, now };
}

/** Loads ?id=… or the last opened item of a store, else creates one with make(). */
export async function loadStart(store, make) {
  const params = new URLSearchParams(location.search);
  let it = null;
  try {
    const wanted = params.get('id') || await getSetting(`${store}.last`, null);
    if (wanted && !params.has('new')) it = await db.get(store, wanted);
    if (!it && !params.has('new')) it = (await db.all(store)).sort((a, b) => (b.updated || 0) - (a.updated || 0))[0] || null;
  } catch { /* no IDB */ }
  if (!it) { it = make(); await db.put(store, it).catch(() => {}); }
  return it;
}
export function rememberOpen(store, it) {
  setSetting(`${store}.last`, it.id);
  history.replaceState(null, '', `?id=${encodeURIComponent(it.id)}`);
}
