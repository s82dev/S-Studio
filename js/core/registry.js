// Live block/item registry built from the currently loaded textures.
import { textures } from './textures.js';
import { buildBlockRegistry, buildItemRegistry, getModel } from './blocks.js';

export class Registry extends EventTarget {
  constructor() {
    super();
    this.blocks = [];
    this.items = [];
    this.blockMap = new Map();
    this.itemMap = new Map();
    this.rebuild();
    textures.addEventListener('change', () => { this.rebuild(); this.dispatchEvent(new Event('change')); });
  }

  rebuild() {
    // custom-only texture names are not real Minecraft blocks, they only override
    this.blocks = buildBlockRegistry(new Set(textures.names('block', { includeCustom: false })));
    this.items = buildItemRegistry(textures.names('item', { includeCustom: false }));
    this.blockMap = new Map(this.blocks.map(b => [b.id, b]));
    this.itemMap = new Map(this.items.map(i => [i.id, i]));
  }

  block(id) { return this.blockMap.get(id) || null; }
  /** Item definition; blocks double as items (rendered as block model). */
  item(id) { return this.itemMap.get(id) || this.blockMap.get(id) || null; }

  /** Blocks and items that use at least one texture from the Texture Studio. */
  custom() {
    const keys = textures.custom;
    if (!keys.size) return [];
    const out = this.blocks.filter(b => getModel(b).elements.some(e => Object.values(e.faces).some(f => f && keys.has(f.t))));
    return out.concat(this.items.filter(i => keys.has(i.tex)));
  }
}
