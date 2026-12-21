// Element tree (left panel) with selection, rename, visibility and drag & drop.
import { el, icon } from '../core/ui.js';
import { blockThumb, textureThumb } from './thumbs.js';

const TYPE_ICON = { block: 'cube', item: 'item', text: 'text', group: 'folder' };

export class Outliner {
  constructor(root, editor, registry) {
    this.root = root;
    this.editor = editor;
    this.registry = registry;
    this.collapsed = new Set();
    this.dragged = null;
    editor.addEventListener('change', () => this.render());
    editor.addEventListener('selection', () => this.render());
    this.render();
  }

  render() {
    const { editor } = this;
    this.root.replaceChildren();
    if (!editor.roots.length) {
      this.root.append(el('div.empty', { html: 'Noch keine Elemente.<br>Wähle unten einen Block oder klicke auf <b>+ Block</b>.' }));
      return;
    }
    const frag = document.createDocumentFragment();
    const rec = (list, depth) => list.forEach(n => {
      frag.append(this.row(n, depth));
      if (n.type === 'group' && !this.collapsed.has(n.id)) rec(n.children, depth + 1);
    });
    rec(editor.roots, 0);
    this.root.append(frag);
    this.root.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
  }

  thumbFor(n) {
    if (n.type === 'block') {
      const def = this.registry.block(n.block);
      if (!def) return null;
      const img = el('img.thumb');
      const url = blockThumb(def, u => { img.src = u; });
      if (url) img.src = url;
      return img;
    }
    if (n.type === 'item') {
      const def = this.registry.item(n.item);
      if (!def) return null;
      if (def.kind === 'item') return el('img.thumb', { src: textureThumb(def.tex, def.tint) });
      const img = el('img.thumb');
      const url = blockThumb(def, u => { img.src = u; });
      if (url) img.src = url;
      return img;
    }
    return null;
  }

  row(n, depth) {
    const { editor } = this;
    const selected = editor.selection.includes(n);
    const twisty = el('span.twisty', { class: this.collapsed.has(n.id) ? 'closed' : '', html: n.type === 'group' ? icon('chevron') : '' });
    twisty.onclick = e => {
      e.stopPropagation();
      if (this.collapsed.has(n.id)) this.collapsed.delete(n.id); else this.collapsed.add(n.id);
      this.render();
    };
    const label = el('span.nlabel', { text: n.name });
    const vis = el('button.vis', { title: 'Sichtbarkeit (H)', html: icon(n.visible ? 'eye' : 'eyeOff') });
    vis.onclick = e => { e.stopPropagation(); editor.setVisible(n, !n.visible); };

    const row = el('div.node', { class: `${selected ? 'selected' : ''} ${n.visible ? '' : 'hidden-node'}`, draggable: true },
      twisty, this.thumbFor(n) || el('span.ticon', { html: icon(TYPE_ICON[n.type]) }), label, vis);
    row.style.paddingLeft = `${4 + depth * 14}px`;

    row.onclick = e => {
      if (e.shiftKey && editor.primary) {
        // range select within the flat visible order
        const flat = [...this.root.querySelectorAll('.node')].map(r => r._node);
        const a = flat.indexOf(editor.primary), b = flat.indexOf(n);
        editor.select(flat.slice(Math.min(a, b), Math.max(a, b) + 1), { add: true });
      } else editor.select([n], { toggle: e.ctrlKey || e.metaKey });
    };
    row.ondblclick = () => this.rename(n, label);
    row._node = n;

    // drag & drop: top quarter = before, bottom quarter = after, middle (groups) = into
    row.addEventListener('dragstart', e => { this.dragged = n; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.id); });
    row.addEventListener('dragend', () => { this.dragged = null; });
    row.addEventListener('dragover', e => {
      if (!this.dragged || this.dragged === n) return;
      e.preventDefault();
      const r = row.getBoundingClientRect();
      const y = (e.clientY - r.top) / r.height;
      row.classList.remove('drop-before', 'drop-after', 'drop-into');
      row.classList.add(n.type === 'group' && y > 0.25 && y < 0.75 ? 'drop-into' : y < 0.5 ? 'drop-before' : 'drop-after');
    });
    row.addEventListener('dragleave', () => row.classList.remove('drop-before', 'drop-after', 'drop-into'));
    row.addEventListener('drop', e => {
      e.preventDefault();
      const where = row.classList.contains('drop-into') ? 'into' : row.classList.contains('drop-before') ? 'before' : 'after';
      row.classList.remove('drop-before', 'drop-after', 'drop-into');
      const moving = editor.selection.includes(this.dragged) ? editor.selection : [this.dragged];
      editor.world.updateMatrixWorld(true);
      for (const m of moving) {
        if (m === n) continue;
        if (where === 'into') editor.reparent(m, n);
        else {
          const list = n.parent ? n.parent.children : editor.roots;
          const from = list.indexOf(m);
          let idx = list.indexOf(n) + (where === 'after' ? 1 : 0);
          if (from >= 0 && from < idx) idx--;
          editor.reparent(m, n.parent, idx);
        }
      }
      editor.commit();
      editor.emit('change');
    });
    return row;
  }

  rename(n, label) {
    const input = el('input', { value: n.name });
    label.replaceChildren(input);
    input.focus(); input.select();
    const done = ok => {
      if (ok && input.value.trim()) this.editor.update(n, { name: input.value.trim() });
      else this.render();
    };
    input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
    input.onblur = () => done(true);
  }
}
