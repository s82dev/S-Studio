// Minecraft command export for block_display / item_display / text_display.
import * as THREE from 'three';
import { defaultProps } from '../core/blocks.js';

export const MC_VERSIONS = [
  { id: '1.21.5', label: 'Java 1.21.5+ / 26.x', snbtText: true, itemCount: 'count' },
  { id: '1.20.5', label: 'Java 1.20.5 – 1.21.4', snbtText: false, itemCount: 'count' },
  { id: '1.19.4', label: 'Java 1.19.4 – 1.20.4', snbtText: false, itemCount: 'Count:1b' },
];

const f = n => {
  const v = Math.abs(n) < 1e-6 ? 0 : Math.round(n * 1e5) / 1e5;
  return `${v}f`;
};

/** World matrix of a node relative to the scene root, as row-major float list. */
function matrixNBT(node, offset) {
  node.object.updateWorldMatrix(true, false);
  const m = node.object.matrixWorld.clone();
  if (offset) m.premultiply(new THREE.Matrix4().makeTranslation(offset[0], offset[1], offset[2]));
  const e = m.elements;
  const row = [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], e[3], e[7], e[11], e[15]];
  return `[${row.map(f).join(',')}]`;
}

const entityType = n => n.type === 'item' ? 'minecraft:item_display' : n.type === 'text' ? 'minecraft:text_display' : 'minecraft:block_display';

function textComponent(n, ver) {
  const comp = { text: n.text ?? '' };
  if (n.color && n.color.toLowerCase() !== '#ffffff') comp.color = n.color.toLowerCase();
  if (ver.snbtText) {
    const parts = Object.entries(comp).map(([k, v]) => `${k}:${JSON.stringify(v)}`);
    return `{${parts.join(',')}}`;
  }
  return `'${JSON.stringify(comp).replace(/'/g, "\\'")}'`;
}

export function entityNBT(n, opts, withId) {
  const ver = MC_VERSIONS.find(v => v.id === opts.version) || MC_VERSIONS[0];
  const p = [];
  if (withId) p.push(`id:"${entityType(n)}"`);
  if (n.type === 'block') {
    const def = opts.registry?.block(n.block);
    const props = Object.entries({ ...(def ? defaultProps(def) : {}), ...(n.props || {}) });
    const pstr = props.length ? `,Properties:{${props.map(([k, v]) => `${k}:"${v}"`).join(',')}}` : '';
    p.push(`block_state:{Name:"${n.block}"${pstr}}`);
  } else if (n.type === 'item') {
    p.push(`item:{id:"${n.item}",${ver.itemCount === 'count' ? 'count:1' : 'Count:1b'}}`);
    if (n.display && n.display !== 'none') p.push(`item_display:"${n.display}"`);
  } else if (n.type === 'text') {
    p.push(`text:${textComponent(n, ver)}`);
    if (n.alignment && n.alignment !== 'center') p.push(`alignment:"${n.alignment}"`);
    if (n.lineWidth && n.lineWidth !== 200) p.push(`line_width:${n.lineWidth}`);
    if (n.background !== 0x40000000) p.push(`background:${n.background | 0}`);
    if (n.shadow) p.push('shadow:1b');
    if (n.seeThrough) p.push('see_through:1b');
  }
  if (n.type === 'text' && n.billboard && n.billboard !== 'fixed') p.push(`billboard:"${n.billboard}"`);
  p.push(`transformation:${matrixNBT(n, opts.offset)}`);
  if (n.brightness) p.push(`brightness:{block:${n.brightness.block | 0},sky:${n.brightness.sky | 0}}`);
  if (n.glow) {
    p.push('Glowing:1b');
    if (n.glowColor) p.push(`glow_color_override:${parseInt(n.glowColor.slice(1), 16)}`);
  }
  if (opts.tag) p.push(`Tags:["${opts.tag}"]`);
  if (n.nbt?.trim()) p.push(n.nbt.trim().replace(/^,|,$/g, ''));
  return `{${p.join(',')}}`;
}

/**
 * opts: { mode: 'passengers'|'function', version, tag, pos: '~ ~ ~', offset: [x,y,z] }
 */
export function generateCommands(editor, opts) {
  opts = { registry: editor.registry, ...opts };
  const leaves = editor.leaves();
  if (!leaves.length) return '';
  const pos = opts.pos?.trim() || '~ ~ ~';
  if (opts.mode === 'function') {
    return leaves.map(n => `summon ${entityType(n)} ${pos} ${entityNBT(n, opts, false)}`).join('\n');
  }
  if (leaves.length === 1) return `summon ${entityType(leaves[0])} ${pos} ${entityNBT(leaves[0], opts, false)}`;
  const tagRoot = opts.tag ? `Tags:["${opts.tag}","${opts.tag}_root"],` : '';
  return `summon minecraft:block_display ${pos} {${tagRoot}Passengers:[${leaves.map(n => entityNBT(n, opts, true)).join(',')}]}`;
}

export function killCommand(tag) {
  return tag ? `kill @e[tag=${tag}]` : '';
}
