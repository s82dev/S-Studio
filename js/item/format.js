// Item Maker data model and Minecraft export (/give with item components + resource pack files).
//
// item = {
//   id, name, base: 'paper', texture: dataURL (PNG), size: 16, handheld: false,
//   display: { name: '&6Feuerschwert', lore: '&7Zeile 1\n&7Zeile 2' },
//   rarity: '', glint: false, stack: 64, durability: 0, unbreakable: false, fireproof: false, wearable: false,
//   attrs: { damage: '', speed: '', move: '', health: '' },
//   food: null | { nutrition, saturation, always, seconds },
//   enchants: [{ id: 'sharpness', level: 5 }],
//   version: '1.21.5' | '1.21.2', packed: { packId: [paths] },
// }
import { uid } from '../core/storage.js';
import { parseSection } from '../core/mctext.js';
import { slug } from '../core/datapack.js';

export const NAMESPACE = 'sstudio';
export const VERSIONS = [['1.21.5', 'Minecraft 1.21.5 und neuer'], ['1.21.2', 'Minecraft 1.21.2 – 1.21.4']];
export const RARITIES = [['', 'Standard'], ['common', 'Gewöhnlich (weiß)'], ['uncommon', 'Ungewöhnlich (gelb)'], ['rare', 'Selten (türkis)'], ['epic', 'Episch (lila)']];
export const RARITY_COLOR = { common: '#FFFFFF', uncommon: '#FFFF55', rare: '#55FFFF', epic: '#FF55FF' };

/** Base items with a note on what their vanilla behaviour adds. */
export const BASE_ITEMS = [
  ['paper', 'Papier – tut nichts (reine Deko)'],
  ['stick', 'Stock – tut nichts'],
  ['diamond_sword', 'Schwert – Schlagen, Schwungangriff'],
  ['diamond_axe', 'Axt – Schlagen, Holz schälen'],
  ['diamond_pickaxe', 'Spitzhacke – abbauen'],
  ['mace', 'Streitkolben – Fallangriff'],
  ['trident', 'Dreizack – werfen'],
  ['bow', 'Bogen – schießen'],
  ['crossbow', 'Armbrust – schießen'],
  ['snowball', 'Schneeball – werfen'],
  ['ender_pearl', 'Enderperle – teleportieren'],
  ['apple', 'Apfel – essen'],
  ['golden_apple', 'Goldener Apfel – essen mit Effekten'],
  ['potion', 'Trank – trinken'],
  ['totem_of_undying', 'Totem – rettet vor dem Tod'],
  ['shield', 'Schild – blocken'],
  ['carrot_on_a_stick', 'Karottenrute – Rechtsklick erkennbar'],
  ['compass', 'Kompass – zeigt zum Spawn'],
  ['fishing_rod', 'Angel – angeln'],
  ['firework_rocket', 'Rakete – Elytra-Boost'],
];

/** Vanilla items that already have durability – Minecraft forbids stacking them. */
const DAMAGEABLE = /(sword|axe|pickaxe|shovel|hoe|helmet|chestplate|leggings|boots|^mace|trident|bow|crossbow|shield|fishing_rod|on_a_stick|shears|flint_and_steel|elytra|brush|wolf_armor)$/;
export const isDamageable = item => item.durability > 0 || DAMAGEABLE.test(item.base.replace(/^minecraft:/, ''));

export const ENCHANTS = [
  ['sharpness', 'Schärfe', 5], ['smite', 'Bann', 5], ['bane_of_arthropods', 'Nemesis der Gliederfüßer', 5], ['knockback', 'Rückstoß', 2],
  ['fire_aspect', 'Verbrennung', 2], ['looting', 'Plünderung', 3], ['sweeping_edge', 'Schwungkraft', 3], ['efficiency', 'Effizienz', 5],
  ['silk_touch', 'Behutsamkeit', 1], ['fortune', 'Glück', 3], ['unbreaking', 'Haltbarkeit', 3], ['mending', 'Reparatur', 1],
  ['power', 'Stärke', 5], ['punch', 'Schlag', 2], ['flame', 'Flamme', 1], ['infinity', 'Unendlichkeit', 1],
  ['protection', 'Schutz', 4], ['fire_protection', 'Feuerschutz', 4], ['feather_falling', 'Federfall', 4], ['thorns', 'Dornen', 3],
  ['respiration', 'Atmung', 3], ['aqua_affinity', 'Wasseraffinität', 1], ['depth_strider', 'Wasserläufer', 3], ['frost_walker', 'Eisläufer', 2],
  ['soul_speed', 'Seelenläufer', 3], ['swift_sneak', 'Huschen', 3], ['loyalty', 'Treue', 3], ['riptide', 'Sog', 3], ['channeling', 'Entladung', 1],
  ['impaling', 'Harpune', 5], ['multishot', 'Mehrfachschuss', 1], ['piercing', 'Durchschuss', 4], ['quick_charge', 'Schnellladen', 3],
  ['density', 'Dichte', 5], ['breach', 'Bresche', 4], ['wind_burst', 'Windstoß', 3], ['lure', 'Köder', 3], ['luck_of_the_sea', 'Glück des Meeres', 3],
  ['binding_curse', 'Fluch der Bindung', 1], ['vanishing_curse', 'Fluch des Verschwindens', 1],
];
export const ENCHANT = Object.fromEntries(ENCHANTS.map(([id, label, max]) => [id, { id, label, max }]));

/** Attribute fields: value as the player sees it → modifier amount. */
export const ATTRS = [
  { key: 'damage', label: 'Angriffsschaden', attr: 'attack_damage', op: 'add_value', slot: 'mainhand', toAmount: v => v - 1, hint: 'Herzen × 2, z. B. 7 wie Diamantschwert' },
  { key: 'speed', label: 'Angriffe / Sekunde', attr: 'attack_speed', op: 'add_value', slot: 'mainhand', toAmount: v => v - 4, hint: 'Schwert 1,6 · Axt 1,0' },
  { key: 'move', label: 'Lauftempo +%', attr: 'movement_speed', op: 'add_multiplied_base', slot: 'mainhand', toAmount: v => v / 100, hint: 'in der Hand, z. B. 20' },
  { key: 'health', label: 'Extra-Herzen', attr: 'max_health', op: 'add_value', slot: 'mainhand', toAmount: v => v * 2, hint: 'in der Hand' },
];

export function newItem(o = {}) {
  return {
    id: uid('items'), name: 'Neues Item', base: 'paper', texture: '', size: 16, handheld: false,
    display: { name: '', lore: '' }, rarity: '', glint: false, stack: 64, durability: 0, unbreakable: false, fireproof: false, wearable: false,
    attrs: {}, food: null, enchants: [], version: '1.21.5', created: Date.now(), updated: Date.now(), ...o,
  };
}

/** Starting points. tex = vanilla texture key to load into the editor. */
export const TEMPLATES = [
  { id: 'sword', label: 'Feuerschwert', tex: 'item/golden_sword', make: () => ({
    name: 'Feuerschwert', base: 'diamond_sword', handheld: true, rarity: 'epic', glint: true, fireproof: true, stack: 1,
    display: { name: '&6&lFeuerschwert', lore: '&7Geschmiedet im Nether\n&cBrennt bei jedem Treffer' },
    attrs: { damage: 9, speed: 1.6 }, enchants: [{ id: 'fire_aspect', level: 2 }],
  }) },
  { id: 'apple', label: 'Zauberapfel', tex: 'item/apple', make: () => ({
    name: 'Zauberapfel', base: 'apple', rarity: 'rare', glint: true,
    display: { name: '&bZauberapfel', lore: '&7Macht richtig satt' }, food: { nutrition: 10, saturation: 12, always: true, seconds: 1.6 },
  }) },
  { id: 'wand', label: 'Zauberstab', tex: 'item/blaze_rod', make: () => ({
    name: 'Zauberstab', base: 'carrot_on_a_stick', handheld: true, rarity: 'epic', unbreakable: true, stack: 1,
    display: { name: '&dZauberstab', lore: '&7Rechtsklick: Magie\n&8(per Datapack auswertbar)' }, attrs: { move: 20 },
  }) },
  { id: 'coin', label: 'Münze', tex: 'item/gold_nugget', make: () => ({
    name: 'Münze', base: 'paper', stack: 99, display: { name: '&eGoldmünze', lore: '&7Währung' },
  }) },
  { id: 'hat', label: 'Hut', tex: 'item/leather_helmet', make: () => ({
    name: 'Hut', base: 'paper', wearable: true, stack: 1, display: { name: '&aSchicker Hut', lore: '' },
  }) },
  { id: 'empty', label: 'Leer', tex: null, make: () => ({}) },
];

export const itemSlug = item => slug(item.name);

// ------------------------------------------------------------------ text components
const q = s => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const KEYS = ['color', 'bold', 'italic', 'underlined', 'strikethrough', 'obfuscated'];

/** "&6Hallo &lWelt" → { text:'', italic:false, color?, extra:[…] } (plain object). */
export function component(str, { color } = {}) {
  const segs = parseSection(str || '');
  const root = { text: '', italic: false };
  if (color) root.color = color;
  root.extra = segs.map(s => { const o = { text: s.text }; for (const k of KEYS) if (s[k]) o[k] = s[k]; return o; });
  if (!root.extra.length) root.extra = [{ text: '' }];
  if (root.extra.length === 1 && Object.keys(root.extra[0]).length === 1) { root.text = root.extra[0].text; delete root.extra; }
  return root;
}
/** Plain object → SNBT compound (1.21.5+ text components). */
function snbt(v) {
  if (Array.isArray(v)) return `[${v.map(snbt).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${k}:${snbt(x)}`).join(',')}}`;
  if (typeof v === 'string') return q(v);
  return String(v);
}
/** JSON text inside a single-quoted SNBT string (1.21.2–1.21.4). */
const jsonStr = obj => `'${JSON.stringify(obj).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const text = (item, obj) => item.version === '1.21.2' ? jsonStr(obj) : snbt(obj);

// ------------------------------------------------------------------ give command
const num = v => v !== '' && v != null && isFinite(+v);
const r3 = v => Math.round(v * 1000) / 1000;

export function components(item) {
  const c = [];
  const old = item.version === '1.21.2';
  const s = itemSlug(item);
  c.push(`item_model=${q(`${NAMESPACE}:${s}`)}`);
  if (item.display?.name?.trim()) c.push(`custom_name=${text(item, component(item.display.name))}`);
  else c.push(`item_name=${text(item, { text: item.name })}`);
  const lore = (item.display?.lore || '').split('\n').filter(l => l.trim());
  if (lore.length) c.push(`lore=[${lore.map(l => text(item, component(l, { color: 'gray' }))).join(',')}]`);
  if (item.rarity) c.push(`rarity=${q(item.rarity)}`);
  if (item.glint) c.push('enchantment_glint_override=true');
  if (!isDamageable(item) && item.stack && item.stack !== 64) c.push(`max_stack_size=${Math.max(1, Math.min(99, item.stack | 0))}`);
  if (item.durability > 0) c.push(`max_damage=${item.durability | 0}`, 'max_stack_size=1');
  if (item.unbreakable) c.push('unbreakable={}');
  if (item.fireproof) c.push('damage_resistant={types:"#minecraft:is_fire"}');
  if (item.wearable) c.push('equippable={slot:"head"}');
  const ench = (item.enchants || []).filter(e => e.id);
  if (ench.length) {
    const map = `{${ench.map(e => `${q('minecraft:' + e.id)}:${Math.max(1, Math.min(255, e.level | 0))}`).join(',')}}`;
    c.push(`enchantments=${old ? `{levels:${map}}` : map}`);
  }
  const mods = ATTRS.filter(a => num(item.attrs?.[a.key])).map(a =>
    `{type:"minecraft:${a.attr}",amount:${r3(a.toAmount(+item.attrs[a.key]))},operation:"${a.op}",id:"${NAMESPACE}:${s}_${a.key}",slot:"${a.slot}"}`);
  if (mods.length) c.push(`attribute_modifiers=${old ? `{modifiers:[${mods.join(',')}]}` : `[${mods.join(',')}]`}`);
  if (item.food) {
    const f = item.food;
    c.push(`food={nutrition:${Math.max(0, f.nutrition | 0)},saturation:${r3(+f.saturation || 0)}${f.always ? ',can_always_eat:true' : ''}}`);
    c.push(`consumable={consume_seconds:${r3(Math.max(0.05, +f.seconds || 1.6))}}`);
  }
  return c;
}

export function giveCommand(item, count = 1) {
  const base = item.base.includes(':') ? item.base : `minecraft:${item.base}`;
  return `give @p ${base}[${components(item).join(',')}]${count > 1 ? ' ' + count : ''}`;
}

// ------------------------------------------------------------------ resource pack
export function packPaths(item) {
  const s = itemSlug(item);
  return {
    texture: `assets/${NAMESPACE}/textures/item/${s}.png`,
    model: `assets/${NAMESPACE}/models/item/${s}.json`,
    items: `assets/${NAMESPACE}/items/${s}.json`,
  };
}

/** { path: text | Blob } for the pack. pngBlob = the texture. */
export function packFiles(item, pngBlob) {
  const s = itemSlug(item);
  const p = packPaths(item);
  return {
    [p.texture]: pngBlob,
    [p.model]: JSON.stringify({ parent: item.handheld ? 'minecraft:item/handheld' : 'minecraft:item/generated', textures: { layer0: `${NAMESPACE}:item/${s}` } }, null, 2),
    [p.items]: JSON.stringify({ model: { type: 'minecraft:model', model: `${NAMESPACE}:item/${s}` } }, null, 2),
  };
}

/** Lines for the tooltip preview (besides name and lore). */
export function tooltipExtras(item) {
  const out = [];
  for (const e of item.enchants || []) if (ENCHANT[e.id]) out.push({ text: `${ENCHANT[e.id].label} ${roman(e.level)}`, color: e.id.endsWith('curse') ? '#FF5555' : '#AAAAAA' });
  const mods = ATTRS.filter(a => num(item.attrs?.[a.key]));
  if (mods.length) {
    out.push({ text: '' }, { text: 'In der Haupthand:', color: '#AAAAAA' });
    for (const a of mods) {
      const v = +item.attrs[a.key];
      const label = { damage: `${v} Angriffsschaden`, speed: `${v} Angriffsgeschwindigkeit`, move: `+${v}% Bewegungsgeschwindigkeit`, health: `+${v * 2} Maximale Gesundheit` }[a.key];
      out.push({ text: ` ${label}`, color: a.key === 'damage' || a.key === 'speed' ? '#00AA00' : '#5555FF' });
    }
  }
  if (item.unbreakable) out.push({ text: 'Unzerstörbar', color: '#5555FF' });
  if (item.durability > 0 && !item.unbreakable) out.push({ text: `Haltbarkeit: ${item.durability} / ${item.durability}`, color: '#FFFFFF' });
  return out;
}
const roman = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);
