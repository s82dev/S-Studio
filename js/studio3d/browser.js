// Asset browser dock: collections (tabs), search and lazy thumbnails.
import { el } from '../core/ui.js';
import { BLOCK_CATEGORIES } from '../core/blocks.js';
import { blockThumb, textureThumb } from './thumbs.js';

const PAGE = 240;

export class AssetBrowser {
  constructor({ dock, tabs, grid, search, modeSeg, toggle }, registry, { onAdd, onReplace, getCurrent }) {
    this.dock = dock;
    this.tabsEl = tabs;
    this.grid = grid;
    this.search = search;
    this.registry = registry;
    this.onAdd = onAdd;
    this.onReplace = onReplace;
    this.getCurrent = getCurrent;
    this.category = 'all';
    this.mode = 'add';
    this.limit = PAGE;

    this.observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const img = e.target;
        this.observer.unobserve(img);
        const def = img._def;
        const url = blockThumb(def, u => { if (u) { img.src = u; img.classList.remove('ph'); } });
        if (url) { img.src = url; img.classList.remove('ph'); }
      }
    }, { root: grid, rootMargin: '200px' });

    search.addEventListener('input', () => { this.limit = PAGE; this.render(); });
    search.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') search.blur(); });
    modeSeg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => this.setMode(b.dataset.mode)));
    this.modeSeg = modeSeg;
    toggle.addEventListener('click', () => dock.classList.toggle('collapsed'));
    grid.addEventListener('scroll', () => {
      if (grid.scrollTop + grid.clientHeight > grid.scrollHeight - 300 && this.limit < this.lastCount) {
        this.limit += PAGE;
        this.render(true);
      }
    });
    this.renderTabs();
    this.render();
  }

  setMode(mode) {
    this.mode = mode;
    this.modeSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  }

  /** Opens the dock focused on a kind, in replace mode (from the inspector). */
  openFor(kind) {
    this.dock.classList.remove('collapsed');
    this.setMode('replace');
    if (kind === 'item' && this.category !== 'items') this.setCategory('items');
    if (kind === 'block' && this.category === 'items') this.setCategory('all');
    this.search.focus();
    this.search.select();
  }

  setCategory(id) {
    this.category = id;
    this.limit = PAGE;
    this.renderTabs();
    this.render();
    this.grid.scrollTop = 0;
  }

  renderTabs() {
    const counts = {};
    for (const d of this.registry.blocks) counts[d.category] = (counts[d.category] || 0) + 1;
    counts.items = this.registry.items.length;
    counts.all = this.registry.blocks.length;
    counts.custom = this.registry.custom().length;
    this.tabsEl.replaceChildren(...BLOCK_CATEGORIES.filter(c => c.id !== 'custom' || counts.custom).map(c =>
      el('button', { class: this.category === c.id ? 'on' : '', onclick: () => this.setCategory(c.id) },
        c.label, el('span.badge', { text: counts[c.id] || 0 }))));
  }

  list() {
    const q = this.search.value.trim().toLowerCase().replace(/^minecraft:/, '');
    let list;
    if (this.category === 'items') list = this.registry.items;
    else if (this.category === 'custom') list = this.registry.custom();
    else if (this.category === 'all') list = q ? [...this.registry.blocks, ...this.registry.items] : this.registry.blocks;
    else list = this.registry.blocks.filter(d => d.category === this.category);
    if (q) {
      const words = q.split(/\s+/);
      list = list.filter(d => {
        const hay = `${d.id} ${d.name}`.toLowerCase().replace(/_/g, ' ');
        return words.every(w => hay.includes(w) || d.id.includes(w));
      });
    }
    return list;
  }

  render(append = false) {
    const list = this.list();
    this.lastCount = list.length;
    const cur = this.getCurrent();
    if (!append) {
      this.grid.replaceChildren();
      this.rendered = 0;
    }
    if (!list.length) {
      this.grid.append(el('div.dock-empty', { text: 'Nichts gefunden.' }));
      return;
    }
    const frag = document.createDocumentFragment();
    for (let i = this.rendered; i < Math.min(list.length, this.limit); i++) {
      const def = list[i];
      let img;
      if (def.kind === 'item') img = el('img.flat', { src: textureThumb(def.tex, def.tint), loading: 'lazy' });
      else {
        img = el('img.ph');
        img._def = def;
        this.observer.observe(img);
      }
      const isItem = def.kind === 'item' || this.category === 'items';
      frag.append(el('div.asset', {
        class: cur === def.id ? 'current' : '',
        title: `${def.name}\n${def.id}`,
        onclick: () => (this.mode === 'replace' ? this.onReplace : this.onAdd)(def, isItem ? 'item' : 'block'),
      }, img, el('span', { text: def.name })));
    }
    this.rendered = Math.min(list.length, this.limit);
    this.grid.append(frag);
  }
}
