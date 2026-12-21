// Export dialog: command preview, version/mode options, copy & download.
import { el, openModal, toast, download } from '../core/ui.js';
import { getSetting, setSetting } from '../core/storage.js';
import { MC_VERSIONS, generateCommands, killCommand } from './export.js';

const COMMAND_BLOCK_LIMIT = 32500;

export async function openExportDialog(editor) {
  const saved = await getSetting('export', {});
  const opts = { mode: 'passengers', version: MC_VERSIONS[0].id, tag: 'sstudio', pos: '~ ~ ~', ...saved };

  const m = openModal({ title: 'Exportieren', subtitle: 'Befehle für Minecraft Java Edition (block_display, item_display, text_display)', wide: true });

  const sel = (key, options) => {
    const s = el('select.select', {}, options.map(([v, l]) => el('option', { value: v, text: l, selected: opts[key] === v })));
    s.onchange = () => { opts[key] = s.value; update(); };
    return s;
  };
  const inp = (key, ph) => {
    const i = el('input.input.mono', { value: opts[key], placeholder: ph });
    i.oninput = () => { opts[key] = i.value; update(); };
    return i;
  };

  const out = el('textarea.input.cmd-out', { readonly: true, spellcheck: false });
  const meta = el('div.cmd-meta');
  const kill = el('input.input.mono', { readonly: true });

  m.body.append(
    el('div.export-grid', {},
      el('div.col', {}, el('label', { text: 'Format' }), sel('mode', [['passengers', 'Ein Befehl (Passengers)'], ['function', '.mcfunction (ein summon pro Zeile)']])),
      el('div.col', {}, el('label', { text: 'Version' }), sel('version', MC_VERSIONS.map(v => [v.id, v.label]))),
      el('div.col', {}, el('label', { text: 'Tag' }), inp('tag', 'sstudio')),
      el('div.col', {}, el('label', { text: 'Position' }), inp('pos', '~ ~ ~')),
    ),
    meta, out,
    el('div.col', { style: { marginTop: '12px' } }, el('label.muted', { style: { fontSize: '11px' }, text: 'Entfernen-Befehl' }), kill),
  );

  function update() {
    setSetting('export', { mode: opts.mode, version: opts.version, tag: opts.tag, pos: opts.pos });
    const cmd = generateCommands(editor, { ...opts, tag: opts.tag.trim() });
    out.value = cmd || '# Keine sichtbaren Elemente.';
    const n = editor.leaves().length;
    const tooLong = opts.mode === 'passengers' && cmd.length > COMMAND_BLOCK_LIMIT;
    meta.replaceChildren(
      el('span', { text: `${n} Entit${n === 1 ? 'ät' : 'äten'}` }),
      el('span', { class: tooLong ? 'warn' : '', text: `${cmd.length.toLocaleString('de-DE')} Zeichen${tooLong ? ' – zu lang für Befehlsblöcke, nutze .mcfunction' : ''}` }));
    kill.value = killCommand(opts.tag.trim());
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(out.value); toast('Befehl kopiert'); }
    catch { out.select(); document.execCommand('copy'); toast('Befehl kopiert'); }
  };
  const fileName = (editor.name || 'model').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '') || 'model';
  m.foot.append(
    el('div.row', {},
      el('button.btn', { text: '.mcfunction herunterladen', onclick: () => download(`${fileName}.mcfunction`, generateCommands(editor, { ...opts, mode: 'function' }), 'text/plain') }),
    ),
    el('button.btn.primary', { text: 'Befehl kopieren', onclick: copy }),
  );
  update();
}
