// Prints the generated block/item registry (handy when tuning the rules in js/core/blocks.js).
// Usage: node tools/check_blocks.js [category]
import { readFileSync } from 'node:fs';
import { buildBlockRegistry, buildItemRegistry, getModel } from '../js/core/blocks.js';

const manifest = JSON.parse(readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8'));
const blocks = buildBlockRegistry(new Set(manifest.block));
const items = buildItemRegistry(manifest.item);
const only = process.argv[2];

const byCat = {};
for (const b of blocks) (byCat[b.category] ||= []).push(b);
for (const [cat, list] of Object.entries(byCat)) {
  if (only && cat !== only) continue;
  console.log(`\n## ${cat} (${list.length})`);
  console.log(list.map(b => `${b.id.slice(10)}[${b.shape}${b.props ? ' ' + Object.keys(b.props).join(',') : ''}]`).join('  '));
}

// every face texture must exist
const names = new Set(manifest.block);
const missing = new Set();
for (const b of blocks) {
  for (const el of getModel(b).elements) {
    for (const f of Object.values(el.faces)) if (f && !names.has(f.t.slice(6))) missing.add(`${b.id} → ${f.t}`);
  }
}
console.log(`\nTotal: ${blocks.length} blocks, ${items.length} items`);
if (missing.size) console.log('Missing textures:\n  ' + [...missing].join('\n  '));
