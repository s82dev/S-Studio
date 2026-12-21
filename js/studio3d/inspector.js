// Properties panel (right side).
import { el, icon } from '../core/ui.js';
import { defaultProps } from '../core/blocks.js';
import { readTransform, applyTransform } from './editor.js';
import { blockThumb, textureThumb } from './thumbs.js';

const TYPE_LABEL = { block: 'block_display', item: 'item_display', text: 'text_display', group: 'Gruppe' };
const DISPLAY_CONTEXTS = ['none', 'thirdperson_lefthand', 'thirdperson_righthand', 'firstperson_lefthand', 'firstperson_righthand', 'head', 'gui', 'ground', 'fixed'];

export class Inspector {
  constructor(root, editor, registry, { onPickAsset }) {
    this.root = root;
    this.editor = editor;
    this.registry = registry;
    this.onPickAsset = onPickAsset;
    this.inputs = null;
    this.open = { state: true, text: true, transform: true, adv: false };
    editor.addEventListener('selection', () => this.render());
    editor.addEventListener('change', e => { if (!e.detail?.silent) this.render(); });
    editor.addEventListener('transform', () => this.syncTransform());
    editor.addEventListener('history', () => this.render());
    this.render();
  }

  section(key, title, body, right) {
    const d = el('details.insp-section', { open: this.open[key] ?? true },
      el('summary', {}, el('span', { html: icon('chevron') }), title, right ? el('span.right', {}, right) : null),
      el('div.insp-body', {}, body));
    d.addEventListener('toggle', () => { this.open[key] = d.open; });
    return d;
  }

  render() {
    const { editor } = this;
    const sel = editor.selection;
    this.root.replaceChildren();
    this.inputs = null;
    if (!sel.length) {
      this.root.append(el('div.empty', { html: `Nichts ausgewählt.<br><br><span class="kbd">Klick</span> im Viewport oder in der Liste wählt ein Element aus.` }));
      return;
    }
    const n = editor.primary;

    // identity
    const thumb = this.makeThumb(n);
    const nameInput = el('input.input', { value: sel.length > 1 ? `${sel.length} Elemente` : n.name, disabled: sel.length > 1 });
    nameInput.onchange = () => editor.update(n, { name: nameInput.value.trim() || n.name });
    const sub = n.type === 'block' ? n.block : n.type === 'item' ? n.item : TYPE_LABEL[n.type];
    this.root.append(el('div.ident', {}, thumb, el('div.meta', {}, nameInput, el('div.sub', { text: sel.length > 1 ? 'Mehrfachauswahl' : sub }))));

    if (sel.length === 1) {
      if (n.type === 'block') this.root.append(this.blockSection(n));
      if (n.type === 'item') this.root.append(this.itemSection(n));
      if (n.type === 'text') this.root.append(this.textSection(n));
    }
    this.root.append(this.transformSection(n));
    if (sel.length === 1 && n.type !== 'group') this.root.append(this.advancedSection(n));
    if (n.type === 'group' && sel.length === 1) {
      this.root.append(this.section('group', 'Gruppe', [
        el('div.muted', { style: { fontSize: '12px' }, text: `${n.children.length} direkte Elemente. Die Gruppe ist der Drehpunkt ihrer Kinder.` }),
        el('div.mini-actions', {}, el('button.btn', { text: 'Gruppe auflösen', onclick: () => editor.ungroup(n) })),
      ]));
    }
  }

  makeThumb(n) {
    const def = n.type === 'block' ? this.registry.block(n.block) : n.type === 'item' ? this.registry.item(n.item) : null;
    if (def && def.kind !== 'item') {
      const img = el('img.big-thumb');
      const url = blockThumb(def, u => { img.src = u; });
      if (url) img.src = url;
      return img;
    }
    const box = el('div.big-thumb');
    if (def) box.append(el('img', { src: textureThumb(def.tex, def.tint), style: { width: '32px', height: '32px', imageRendering: 'pixelated' } }));
    else box.innerHTML = icon(n.type === 'text' ? 'text' : n.type === 'group' ? 'folder' : 'cube');
    return box;
  }

  blockSection(n) {
    const def = this.registry.block(n.block);
    const rows = [
      el('div.mini-actions', {}, el('button.btn', { html: `${icon('search')} Block ändern`, onclick: () => this.onPickAsset('block') })),
    ];
    if (def?.props) {
      const cur = { ...defaultProps(def), ...n.props };
      for (const [k, values] of Object.entries(def.props)) {
        const s = el('select.select', {}, values.map(v => el('option', { value: v, text: v, selected: cur[k] === v })));
        s.onchange = () => this.editor.update(n, { props: { ...cur, [k]: s.value } });
        rows.push(el('div.field', {}, el('label', { text: k }), s));
      }
    } else if (def) {
      rows.push(el('div.muted', { style: { fontSize: '12px' }, text: 'Keine Blockzustände.' }));
    }
    if (!def) rows.push(el('div', { style: { color: 'var(--danger)', fontSize: '12px' }, text: 'Unbekannter Block – wird mit Fehlertextur gezeigt.' }));
    return this.section('state', 'Block', rows);
  }

  itemSection(n) {
    const ctx = el('select.select', {}, DISPLAY_CONTEXTS.map(v => el('option', { value: v, text: v, selected: n.display === v })));
    ctx.onchange = () => this.editor.update(n, { display: ctx.value });
    return this.section('state', 'Item', [
      el('div.mini-actions', {}, el('button.btn', { html: `${icon('search')} Item ändern`, onclick: () => this.onPickAsset('item') })),
      el('div.field', {}, el('label', { text: 'Anzeige' }), ctx),
    ]);
  }

  textSection(n) {
    const ed = this.editor;
    const ta = el('textarea.input', { rows: 3, value: n.text });
    ta.oninput = () => ed.update(n, { text: ta.value }, { commit: false, silent: true });
    ta.onchange = () => ed.commit();
    const color = el('input', { type: 'color', value: n.color || '#ffffff' });
    color.oninput = () => ed.update(n, { color: color.value }, { commit: false, silent: true });
    color.onchange = () => ed.commit();

    const bg = n.background >>> 0;
    const bgColor = el('input', { type: 'color', value: '#' + (bg & 0xffffff).toString(16).padStart(6, '0') });
    const bgAlpha = el('input', { type: 'range', min: 0, max: 255, value: (bg >>> 24) & 255, style: { flex: 1 } });
    const setBg = commit => {
      const v = ((+bgAlpha.value & 255) << 24) | parseInt(bgColor.value.slice(1), 16);
      ed.update(n, { background: v | 0 }, { commit, silent: true });
    };
    bgColor.oninput = () => setBg(false); bgAlpha.oninput = () => setBg(false);
    bgColor.onchange = () => setBg(true); bgAlpha.onchange = () => setBg(true);

    const align = el('div.seg', {}, ['left', 'center', 'right'].map(a => el('button', {
      class: n.alignment === a ? 'on' : '', text: { left: 'Links', center: 'Mitte', right: 'Rechts' }[a],
      onclick: () => ed.update(n, { alignment: a }),
    })));
    const lw = el('input.input', { type: 'number', min: 1, value: n.lineWidth || 200 });
    lw.onchange = () => ed.update(n, { lineWidth: Math.max(1, +lw.value || 200) });
    const bill = el('select.select', {}, ['fixed', 'vertical', 'horizontal', 'center'].map(v => el('option', { value: v, text: v, selected: n.billboard === v })));
    bill.onchange = () => ed.update(n, { billboard: bill.value });
    const cb = (key, label) => {
      const c = el('input', { type: 'checkbox', checked: !!n[key] });
      c.onchange = () => ed.update(n, { [key]: c.checked });
      return el('label.check', {}, c, label);
    };
    return this.section('text', 'Text', [
      ta,
      el('div.field', {}, el('label', { text: 'Farbe' }), el('div.color-row', {}, color)),
      el('div.field', {}, el('label', { text: 'Hintergrund' }), el('div.color-row', {}, bgColor, bgAlpha)),
      el('div.field', {}, el('label', { text: 'Ausrichtung' }), align),
      el('div.field', {}, el('label', { text: 'Zeilenbreite' }), lw),
      el('div.field', {}, el('label', { text: 'Billboard' }), bill),
      el('div.row', { style: { gap: '14px' } }, cb('shadow', 'Schatten'), cb('seeThrough', 'Durchsichtig')),
    ]);
  }

  transformSection(n) {
    const t = readTransform(n.object);
    this.inputs = {};
    const row = (key, label, step) => el('div.vec', {}, el('span', { text: label }),
      ['x', 'y', 'z'].map((axis, i) => {
        const input = el('input', { type: 'number', step, value: t[key][i] });
        const lab = el('b', { class: axis, text: axis.toUpperCase() });
        input.onchange = () => this.setValue(key, i, +input.value);
        input.onkeydown = e => e.stopPropagation();
        this.scrub(lab, input, key, i, step);
        (this.inputs[key] ||= [])[i] = input;
        return el('div.num', {}, lab, input);
      }));
    const ed = this.editor;
    const each = fn => { ed.selection.forEach(s => fn(s.object)); ed.commit(); ed.emit('transform'); };
    return this.section('transform', 'Transformation', [
      row('pos', 'Position', 0.0625),
      row('rot', 'Rotation', 15),
      row('scale', 'Skalierung', 0.0625),
      el('div.mini-actions', {},
        el('button.btn', { text: 'Zurücksetzen', title: 'Rotation & Skalierung zurücksetzen', onclick: () => each(o => { o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); }) }),
        el('button.btn', { text: 'Auf Raster', title: 'Position auf 1/16 runden', onclick: () => each(o => o.position.set(...o.position.toArray().map(v => Math.round(v * 16) / 16))) }),
        el('button.btn', { text: 'Zentrieren', title: 'Block mittig über den Ursprung setzen', onclick: () => each(o => o.position.set(-0.5 * o.scale.x + 0.5, o.position.y, -0.5 * o.scale.z + 0.5)) }),
      ),
    ], el('button.btn.ghost.icon.sm', { title: 'Auf Kamera fokussieren', html: icon('focus'), onclick: e => { e.preventDefault(); this.editor.emit('focus'); } }));
  }

  /** Drag on the X/Y/Z badge to scrub values. */
  scrub(label, input, key, i, step) {
    label.addEventListener('pointerdown', e => {
      e.preventDefault();
      label.setPointerCapture(e.pointerId);
      const start = e.clientX, startVal = +input.value;
      const move = ev => {
        const fine = ev.shiftKey ? 0.25 : 1;
        const v = startVal + Math.round((ev.clientX - start) / 6 * fine) * step;
        input.value = Math.round(v * 10000) / 10000;
        this.setValue(key, i, +input.value, false);
      };
      const up = () => { label.removeEventListener('pointermove', move); label.removeEventListener('pointerup', up); this.editor.commit(); };
      label.addEventListener('pointermove', move);
      label.addEventListener('pointerup', up);
    });
  }

  setValue(key, i, value, commit = true) {
    if (!Number.isFinite(value)) return;
    const ed = this.editor;
    for (const s of ed.selection) {
      const t = readTransform(s.object);
      t[key][i] = value;
      applyTransform(s.object, t);
    }
    if (commit) ed.commit();
    ed.emit('transform');
  }

  syncTransform() {
    if (!this.inputs || !this.editor.primary) return;
    const t = readTransform(this.editor.primary.object);
    for (const key of ['pos', 'rot', 'scale']) {
      this.inputs[key]?.forEach((inp, i) => { if (document.activeElement !== inp) inp.value = t[key][i]; });
    }
  }

  advancedSection(n) {
    const ed = this.editor;
    const bOn = el('input', { type: 'checkbox', checked: !!n.brightness });
    const bBlock = el('input.input', { type: 'number', min: 0, max: 15, value: n.brightness?.block ?? 15, style: { width: '60px' } });
    const bSky = el('input.input', { type: 'number', min: 0, max: 15, value: n.brightness?.sky ?? 15, style: { width: '60px' } });
    const setB = () => ed.update(n, { brightness: bOn.checked ? { block: clamp(+bBlock.value), sky: clamp(+bSky.value) } : null });
    bOn.onchange = setB; bBlock.onchange = setB; bSky.onchange = setB;

    const gOn = el('input', { type: 'checkbox', checked: !!n.glow });
    const gCol = el('input', { type: 'color', value: n.glowColor || '#ffffff' });
    gOn.onchange = () => ed.update(n, { glow: gOn.checked });
    gCol.onchange = () => ed.update(n, { glowColor: gCol.value });

    const nbt = el('textarea.input.mono', { rows: 2, placeholder: 'view_range:2f,shadow_radius:0.5f', value: n.nbt || '', style: { fontSize: '11.5px' } });
    nbt.onchange = () => ed.update(n, { nbt: nbt.value });
    nbt.onkeydown = e => e.stopPropagation();
    return this.section('adv', 'Erweitert', [
      el('label.check', {}, bOn, 'Helligkeit überschreiben'),
      el('div.row', {}, el('span.muted', { text: 'Block', style: { fontSize: '12px' } }), bBlock, el('span.muted', { text: 'Himmel', style: { fontSize: '12px' } }), bSky),
      el('div.row', {}, el('label.check', { style: { flex: 1 } }, gOn, 'Leuchten (Glowing)'), gCol),
      el('div.label', { text: 'Zusätzliches NBT' }),
      nbt,
    ]);
  }
}

const clamp = v => Math.max(0, Math.min(15, v | 0));
