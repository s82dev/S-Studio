// Resource pack manager dialog (shared by launcher and studios).
import { el, icon, openModal, toast, pickFiles, confirmDialog } from './ui.js';
import { textures } from './textures.js';

export function openPackManager() {
  const m = openModal({ title: 'Texturpakete', subtitle: 'Oben = höchste Priorität. Eigene Texturen aus dem Texture Studio liegen immer ganz oben.', wide: false });

  const zone = el('div.drop-zone', {},
    el('div', {}, el('b', { text: 'Resourcepack importieren' }), el('div.muted', { style: { fontSize: '12px' }, text: '.zip oder Ordner · liest alle Block- und Item-Texturen' })),
    el('div.row', {},
      el('button.btn.primary', { text: '.zip wählen', onclick: async () => importFiles(await pickFiles({ accept: '.zip', multiple: true })) }),
      el('button.btn', { text: 'Ordner', onclick: async () => importFolder(await pickFiles({ directory: true })) })));
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('over'); importFiles([...e.dataTransfer.files].filter(f => f.name.endsWith('.zip'))); });

  const list = el('div.pack-list');
  m.body.append(zone, list);

  async function importFiles(files) {
    for (const f of files) {
      try {
        toast(`Importiere ${f.name}…`);
        const r = await textures.importZip(f);
        toast(`${r.name}: ${r.count} Texturen geladen`);
      } catch (err) { toast(`${f.name}: ${err.message}`, true); }
    }
    render();
  }
  async function importFolder(files) {
    if (!files.length) return;
    try {
      const r = await textures.importFolder(files);
      toast(`${r.name}: ${r.count} Texturen geladen`);
    } catch (err) { toast(err.message, true); }
    render();
  }

  function render() {
    list.replaceChildren();
    const custom = textures.customMeta?.length || 0;
    if (custom) {
      list.append(el('div.pack', {}, el('div', { class: 'big', html: icon('brush'), style: { width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-2)' } }),
        el('div.info', {}, el('b', { text: 'Eigene Texturen' }), el('small', { text: `${custom} Texturen aus dem Texture Studio` }))));
    }
    textures.packs.forEach((p, i) => {
      const toggle = el('input', { type: 'checkbox', checked: p.enabled, title: 'Aktiv' });
      toggle.onchange = async () => { p.enabled = toggle.checked; await textures.savePacks(); };
      const move = dir => async () => {
        const j = i + dir;
        if (j < 0 || j >= textures.packs.length) return;
        [textures.packs[i], textures.packs[j]] = [textures.packs[j], textures.packs[i]];
        await textures.savePacks();
        render();
      };
      list.append(el('div.pack', {},
        p.icon ? el('img', { src: p.icon }) : el('div', { style: { width: '40px', height: '40px', borderRadius: '6px', background: 'var(--card)' } }),
        el('div.info', {}, el('b', { text: p.name }), el('small', { text: `${p.textures.size} Texturen${p.description ? ' · ' + p.description : ''}` })),
        toggle,
        el('button.btn.icon.sm.ghost', { html: icon('arrowUp'), title: 'Höher', disabled: i === 0, onclick: move(-1) }),
        el('button.btn.icon.sm.ghost', { html: icon('arrowDown'), title: 'Tiefer', disabled: i === textures.packs.length - 1, onclick: move(1) }),
        el('button.btn.icon.sm.ghost.danger', {
          html: icon('trash'), title: 'Entfernen', onclick: async () => {
            if (await confirmDialog(`Paket „${p.name}“ entfernen?`, { okText: 'Entfernen' })) { await textures.removePack(p.id); render(); }
          },
        })));
    });
    const m2 = textures.manifest;
    list.append(el('div.pack.base', {},
      el('img', { src: 'assets/pack/pack.png', onerror: e => { e.target.style.visibility = 'hidden'; } }),
      el('div.info', {}, el('b', { text: m2.name || 'Basis-Texturen' }),
        el('small', { text: textures.hasBase ? `${textures.base.size} Texturen · Basis (assets/pack)` : 'Nicht gebaut – siehe README: python tools/build_assets.py <pack.zip>' })),
      el('span.badge', { text: 'Basis' })));
  }

  m.foot.append(el('span.muted', { style: { fontSize: '12px' }, text: 'Pakete werden lokal im Browser gespeichert (IndexedDB).' }),
    el('button.btn.primary', { text: 'Fertig', onclick: () => m.close() }));
  render();
  return m;
}
