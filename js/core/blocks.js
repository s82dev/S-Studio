// Block & item registry.
//
// Minecraft resource packs only ship textures here (no models), so the block list
// is derived from texture names with a set of rules plus explicit overrides.
// Each block definition carries a `shape` and face textures; models are built as
// Minecraft-style "elements" (from/to in 0..16 pixel space), see getModel().
//
// To add a block by hand: push an entry to MANUAL_BLOCKS.
// To add a new shape: add a function to SHAPES.

// ---------------------------------------------------------------- categories
export const BLOCK_CATEGORIES = [
  { id: 'all', label: 'Alle' },
  { id: 'building', label: 'Bau' },
  { id: 'wood', label: 'Holz' },
  { id: 'colored', label: 'Farbig' },
  { id: 'natural', label: 'Natur' },
  { id: 'minerals', label: 'Erze & Metall' },
  { id: 'functional', label: 'Funktional' },
  { id: 'plants', label: 'Pflanzen' },
  { id: 'shapes', label: 'Stufen & Formen' },
  { id: 'items', label: 'Items' },
  { id: 'custom', label: 'Eigene' },
];

// ---------------------------------------------------------------- biome tints
const T = { grass: '#91bd59', foliage: '#77ab2f', spruce: '#619961', birch: '#80a755', mangrove: '#92c648', water: '#3f76e4', lily: '#208030', stem: '#e0c71c' };

const TINTED = {
  grass_block_top: T.grass, short_grass: T.grass, fern: T.grass, tall_grass_bottom: T.grass, tall_grass_top: T.grass,
  large_fern_bottom: T.grass, large_fern_top: T.grass, bush: T.grass, sugar_cane: T.grass,
  oak_leaves: T.foliage, jungle_leaves: T.foliage, acacia_leaves: T.foliage, dark_oak_leaves: T.foliage, vine: T.foliage,
  spruce_leaves: T.spruce, birch_leaves: T.birch, mangrove_leaves: T.mangrove, lily_pad: T.lily,
  poplar_leaves: T.foliage,
};

// ---------------------------------------------------------------- helpers
export const prettyName = id => id.replace(/^minecraft:/, '').split('_').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ');
const COLORS = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
const COLOR_RE = new RegExp(`^(${COLORS.join('|')})_`);
const WOODS = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak', 'mangrove', 'cherry', 'pale_oak', 'bamboo', 'crimson', 'warped', 'poplar'];

/** Texture names that are never blocks on their own. */
const EXCLUDE = new RegExp([
  '^destroy_', '^debug', '_overlay$', '_particle$', '_emissive$', '^fire_', '^soul_fire_', '_stage_?\\d+$', 'bed_', '^straw_bed',
  '^water_', '^lava_', '^nether_portal$', '_door_(top|bottom)$', '_sign$', '_shelf$', '_pot$', '^potted_', 'pane_top$',
  '^test_', '_bars$', 'chain$', '^((exposed_|weathered_|oxidized_)?copper_lantern|lantern|soul_lantern)$', '(^|_)torch(_off)?$',
  'candle', 'lightning_rod', 'item_frame$', 'shulker_box$', '_slab$', '_slab_side$',
  '_snow$', '^redstone_dust', '^frosted_ice', '^brittle_ice', '^icicle', 'dripstone_(up|down)', 'spike_(up|down)', '^bamboo_(stage|large|small|single|stalk|fence)',
  '^dried_ghast', '^sniffer_egg', '^turtle_egg',
  '_(on|off|lit|powered|triggered|crafting|ominous|active|inactive|awake|dormant|bloom|honey|open|conditional|occupied|empty|moist|inner|outer|base|tip|tendril.*|saw|lock|pivot|round|compost|ready|inside|outside|corner|data|load|save|eye|sticky|vertical|ejecting|sides)$',
  // non-cube blocks (prefix match)
  '^(anvil|chipped_anvil|damaged_anvil|bell|brewing_stand|cake|cauldron|composter|hopper|lectern|grindstone|campfire|soul_campfire|scaffolding|conduit|beacon|dragon_egg|heavy_core|end_rod|flower_pot|ladder|glow_lichen|sculk_vein|lever|tripwire|repeater|comparator|big_dripleaf|small_dripleaf|pitcher_crop|spore_blossom|sea_pickle|frogspawn|resin_clump|pink_petals|wildflowers|cocoa|sculk_shrieker|calibrated_sculk_sensor|mushroom_block_inside|sunflower|pale_hanging_moss|leaf_litter|shelf_mushroom|attached|melon_stem|azalea_plant|pumpkin_stem|cave_vines|structure_block|jigsaw|redstone_lamp|rail_corner|kelp|seagrass|tall_seagrass|twisting_vines|weeping_vines|chorus_flower_dead|copper_grate|pale_moss_carpet|creaking_heart_top|daylight_detector_inverted|vault|trial_spawner|crafter|cartography_table|hanging_roots|mangrove_propagule_hanging)(_.*)?$',
  // exact names whose prefix is shared with real blocks
  '^(azalea|flowering_azalea|bamboo|vine)$',
  '_fan$', '_side\\d$', '_side_(small|tall)$', '_\\d$',
].join('|'));

const CROSS = /(_sapling|_tulip|_mushroom|_fungus|_roots|_coral|^dead_bush|^short_grass|^fern|^bush|^short_dry_grass|^tall_dry_grass|^firefly_bush|^cobweb|^poppy|^dandelion|^golden_dandelion|^allium|^azure_bluet|^blue_orchid|^cornflower|^lily_of_the_valley|^oxeye_daisy|^wither_rose|^torchflower|^open_eyeblossom|^closed_eyeblossom|^cactus_flower|^sugar_cane|^nether_sprouts|_amethyst_bud|^amethyst_cluster|^mangrove_propagule|^red_shrub|^twisting_vines_plant|^weeping_vines_plant)$/;
const DOUBLE_PLANTS = ['tall_grass', 'large_fern', 'lilac', 'rose_bush', 'peony'];
const CROPS = { wheat: 7, carrots: 3, potatoes: 3, beetroots: 3, nether_wart: 2, sweet_berry_bush: 3, torchflower_crop: 1 };

/** Partial-height cubes: name → height in pixels. */
const HEIGHTS = { enchanting_table: 12, stonecutter: 9, daylight_detector: 6, dirt_path: 15, farmland: 15, end_portal_frame: 13, sculk_sensor: 8 };

/** Blocks that need explicit textures or IDs. Keys are texture base names. */
const OVERRIDES = {
  grass_block: { tex: { up: { t: 'grass_block_top', tint: T.grass }, down: 'dirt', side: { t: 'grass_block_side', overlay: 'grass_block_side_overlay', tint: T.grass } } },
  podzol: { tex: { down: 'dirt' } },
  mycelium: { tex: { down: 'dirt' } },
  dirt_path: { tex: { down: 'dirt' } },
  farmland: { tex: { up: 'farmland', side: 'dirt', down: 'dirt' } },
  crimson_nylium: { tex: { up: 'crimson_nylium', down: 'netherrack' } },
  warped_nylium: { tex: { up: 'warped_nylium', down: 'netherrack' } },
  crafting_table: { tex: { down: 'oak_planks', north: 'crafting_table_front', west: 'crafting_table_front' } },
  fletching_table: { tex: { down: 'birch_planks' } },
  bookshelf: { tex: { up: 'oak_planks', down: 'oak_planks' } },
  chiseled_bookshelf: { tex: { front: 'chiseled_bookshelf_empty' } },
  dispenser: { tex: { up: 'furnace_top', down: 'furnace_top', side: 'furnace_side' } },
  dropper: { tex: { up: 'furnace_top', down: 'furnace_top', side: 'furnace_side' } },
  piston: { tex: { up: 'piston_top' } },
  respawn_anchor: { tex: { up: 'respawn_anchor_top_off', side: 'respawn_anchor_side0' } },
  carved_pumpkin: { tex: { up: 'pumpkin_top', down: 'pumpkin_top', side: 'pumpkin_side', front: 'carved_pumpkin' } },
  jack_o_lantern: { tex: { up: 'pumpkin_top', down: 'pumpkin_top', side: 'pumpkin_side', front: 'jack_o_lantern' } },
  daylight_detector: { tex: { down: 'daylight_detector_side' } },
  end_portal_frame: { tex: { down: 'end_stone' } },
  stonecutter: { tex: {} },
  enchanting_table: { tex: {} },
  snow: { id: 'snow_block' },
  magma: { id: 'magma_block' },
  dried_kelp: { id: 'dried_kelp_block' },
  quartz_block: { tex: { up: 'quartz_block_top', down: 'quartz_block_bottom', side: 'quartz_block_side' } },
  smooth_stone: {},
  beehive: { tex: { up: 'beehive_end', down: 'beehive_end' } },
  creaking_heart: { tex: { up: 'creaking_heart_top', down: 'creaking_heart_top' }, props: { axis: ['y', 'x', 'z'] } },
  cactus: { shape: 'cactus' },
  chorus_plant: { render: 'cutout' },
  chorus_flower: { render: 'cutout' },
  spawner: { render: 'cutout' },
  mangrove_roots: { render: 'cutout' },
  honey_block: { render: 'translucent' },
  slime_block: { render: 'translucent' },
  ice: { render: 'translucent' },
  frosted_ice: { render: 'translucent' },
};

/** Hand-written extra blocks (not derivable from textures). */
const MANUAL_BLOCKS = [
  { id: 'snow', shape: 'layers', tex: { all: 'snow' }, props: { layers: ['1', '2', '3', '4', '5', '6', '7', '8'] }, category: 'natural' },
  { id: 'sticky_piston', tex: { up: 'piston_top_sticky', side: 'piston_side', down: 'piston_bottom' }, category: 'functional' },
  { id: 'observer', tex: { up: 'observer_top', down: 'observer_top', north: 'observer_front', south: 'observer_back', side: 'observer_side' }, props: { facing: ['north', 'east', 'south', 'west'] }, category: 'functional' },
  { id: 'cartography_table', tex: { up: 'cartography_table_top', down: 'dark_oak_planks', north: 'cartography_table_side3', south: 'cartography_table_side1', east: 'cartography_table_side3', west: 'cartography_table_side2' }, category: 'functional' },
  { id: 'crafter', tex: { up: 'crafter_top', down: 'crafter_bottom', north: 'crafter_north', south: 'crafter_south', east: 'crafter_east', west: 'crafter_west' }, props: { orientation: ['north_up', 'east_up', 'south_up', 'west_up'] }, category: 'functional' },
  { id: 'trial_spawner', tex: { up: 'trial_spawner_top_inactive', down: 'trial_spawner_bottom', side: 'trial_spawner_side_inactive' }, render: 'cutout', category: 'functional' },
  { id: 'vault', tex: { up: 'vault_top', down: 'vault_bottom', north: 'vault_front_off', side: 'vault_side_off' }, render: 'cutout', props: { facing: ['north', 'east', 'south', 'west'] }, category: 'functional' },
  { id: 'redstone_lamp', tex: { all: 'redstone_lamp' }, props: { lit: ['false', 'true'] }, litTex: 'redstone_lamp_on', category: 'functional' },
  { id: 'structure_block', tex: { all: 'structure_block' }, category: 'functional' },
  { id: 'jigsaw', tex: { up: 'jigsaw_top', down: 'jigsaw_bottom', north: 'jigsaw_top', side: 'jigsaw_side' }, category: 'functional' },
  { id: 'copper_grate', tex: { all: 'copper_grate' }, render: 'cutout', category: 'minerals' },
  { id: 'exposed_copper_grate', tex: { all: 'exposed_copper_grate' }, render: 'cutout', category: 'minerals' },
  { id: 'weathered_copper_grate', tex: { all: 'weathered_copper_grate' }, render: 'cutout', category: 'minerals' },
  { id: 'oxidized_copper_grate', tex: { all: 'oxidized_copper_grate' }, render: 'cutout', category: 'minerals' },
  { id: 'pale_moss_carpet', shape: 'carpet', tex: { all: 'pale_moss_carpet' }, category: 'natural' },
  { id: 'rail', shape: 'flat', tex: { all: 'rail' }, category: 'functional' },
  { id: 'kelp', shape: 'cross', tex: { all: 'kelp' }, category: 'plants' },
  { id: 'kelp_plant', shape: 'cross', tex: { all: 'kelp_plant' }, category: 'plants' },
  { id: 'seagrass', shape: 'cross', tex: { all: 'seagrass' }, category: 'plants' },
  { id: 'twisting_vines', shape: 'cross', tex: { all: 'twisting_vines' }, category: 'plants' },
  { id: 'weeping_vines', shape: 'cross', tex: { all: 'weeping_vines' }, category: 'plants' },
  { id: 'cave_vines', shape: 'cross', tex: { all: 'cave_vines' }, category: 'plants' },
  { id: 'hanging_roots', shape: 'cross', tex: { all: 'hanging_roots' }, category: 'plants' },
  { id: 'pale_hanging_moss', shape: 'cross', tex: { all: 'pale_hanging_moss' }, category: 'plants' },
  { id: 'lily_pad', shape: 'flat', tex: { all: { t: 'lily_pad', tint: T.lily } }, category: 'plants' },
  { id: 'suspicious_sand', tex: { all: 'suspicious_sand_0' }, props: { dusted: ['0', '1', '2', '3'] }, dustTex: 'suspicious_sand', category: 'natural' },
  { id: 'suspicious_gravel', tex: { all: 'suspicious_gravel_0' }, props: { dusted: ['0', '1', '2', '3'] }, dustTex: 'suspicious_gravel', category: 'natural' },
  { id: 'water', shape: 'liquid', tex: { all: { t: 'water_still', tint: T.water } }, render: 'translucent', category: 'natural' },
  { id: 'lava', shape: 'liquid', tex: { all: 'lava_still' }, category: 'natural' },
];

/** Material table for derived slabs, stairs, walls, fences & pressure plates. */
const VARIANTS = [
  // [prefix, texture or tex map, kinds]
  ...WOODS.map(w => [w === 'bamboo' ? 'bamboo' : w, `${w}_planks`, ['slab', 'stairs', 'fence', 'pressure_plate']]),
  ['bamboo_mosaic', 'bamboo_mosaic', ['slab', 'stairs']],
  ['stone', 'stone', ['slab', 'stairs', 'pressure_plate']],
  ['cobblestone', 'cobblestone', ['slab', 'stairs', 'wall']],
  ['mossy_cobblestone', 'mossy_cobblestone', ['slab', 'stairs', 'wall']],
  ['stone_brick', 'stone_bricks', ['slab', 'stairs', 'wall']],
  ['mossy_stone_brick', 'mossy_stone_bricks', ['slab', 'stairs', 'wall']],
  ['smooth_stone', { up: 'smooth_stone', down: 'smooth_stone', side: 'smooth_stone_slab_side' }, ['slab']],
  ['granite', 'granite', ['slab', 'stairs', 'wall']], ['polished_granite', 'polished_granite', ['slab', 'stairs']],
  ['diorite', 'diorite', ['slab', 'stairs', 'wall']], ['polished_diorite', 'polished_diorite', ['slab', 'stairs']],
  ['andesite', 'andesite', ['slab', 'stairs', 'wall']], ['polished_andesite', 'polished_andesite', ['slab', 'stairs']],
  ['cobbled_deepslate', 'cobbled_deepslate', ['slab', 'stairs', 'wall']],
  ['polished_deepslate', 'polished_deepslate', ['slab', 'stairs', 'wall']],
  ['deepslate_brick', 'deepslate_bricks', ['slab', 'stairs', 'wall']],
  ['deepslate_tile', 'deepslate_tiles', ['slab', 'stairs', 'wall']],
  ['brick', 'bricks', ['slab', 'stairs', 'wall']],
  ['mud_brick', 'mud_bricks', ['slab', 'stairs', 'wall']],
  ['sandstone', { up: 'sandstone_top', down: 'sandstone_bottom', side: 'sandstone' }, ['slab', 'stairs', 'wall']],
  ['smooth_sandstone', 'sandstone_top', ['slab', 'stairs']],
  ['cut_sandstone', { up: 'sandstone_top', down: 'sandstone_top', side: 'cut_sandstone' }, ['slab']],
  ['red_sandstone', { up: 'red_sandstone_top', down: 'red_sandstone_bottom', side: 'red_sandstone' }, ['slab', 'stairs', 'wall']],
  ['smooth_red_sandstone', 'red_sandstone_top', ['slab', 'stairs']],
  ['cut_red_sandstone', { up: 'red_sandstone_top', down: 'red_sandstone_top', side: 'cut_red_sandstone' }, ['slab']],
  ['prismarine', 'prismarine', ['slab', 'stairs', 'wall']],
  ['prismarine_brick', 'prismarine_bricks', ['slab', 'stairs']],
  ['dark_prismarine', 'dark_prismarine', ['slab', 'stairs']],
  ['nether_brick', 'nether_bricks', ['slab', 'stairs', 'wall', 'fence']],
  ['red_nether_brick', 'red_nether_bricks', ['slab', 'stairs', 'wall']],
  ['blackstone', { up: 'blackstone_top', down: 'blackstone_top', side: 'blackstone' }, ['slab', 'stairs', 'wall']],
  ['polished_blackstone', 'polished_blackstone', ['slab', 'stairs', 'wall', 'pressure_plate']],
  ['polished_blackstone_brick', 'polished_blackstone_bricks', ['slab', 'stairs', 'wall']],
  ['end_stone_brick', 'end_stone_bricks', ['slab', 'stairs', 'wall']],
  ['purpur', 'purpur_block', ['slab', 'stairs']],
  ['quartz', { up: 'quartz_block_top', down: 'quartz_block_bottom', side: 'quartz_block_side' }, ['slab', 'stairs']],
  ['smooth_quartz', 'quartz_block_bottom', ['slab', 'stairs']],
  ['tuff', 'tuff', ['slab', 'stairs', 'wall']], ['polished_tuff', 'polished_tuff', ['slab', 'stairs', 'wall']],
  ['tuff_brick', 'tuff_bricks', ['slab', 'stairs', 'wall']],
  ['resin_brick', 'resin_bricks', ['slab', 'stairs', 'wall']],
  ...['', 'exposed_', 'weathered_', 'oxidized_'].map(p => [`${p}cut_copper`, `${p}cut_copper`, ['slab', 'stairs']]),
  ['light_weighted', 'gold_block', ['pressure_plate']], ['heavy_weighted', 'iron_block', ['pressure_plate']],
];

// ---------------------------------------------------------------- shapes
const box = (from, to, faces) => ({ from, to, faces });
const ALL = ['down', 'up', 'north', 'south', 'west', 'east'];
const pick = (tex, names) => Object.fromEntries(names.map(n => [n, tex[n]]));

/** shape(tex, props) → elements. `tex` already has all six faces resolved. */
export const SHAPES = {
  cube: t => [box([0, 0, 0], [16, 16, 16], t)],
  height: (t, p, h) => [box([0, 0, 0], [16, h, 16], t)],
  slab: (t, p) => p.type === 'double' ? [box([0, 0, 0], [16, 16, 16], t)]
    : p.type === 'top' ? [box([0, 8, 0], [16, 16, 16], t)] : [box([0, 0, 0], [16, 8, 16], t)],
  stairs: t => [box([0, 0, 0], [16, 8, 16], t), box([8, 8, 0], [16, 16, 16], t)],
  carpet: t => [box([0, 0, 0], [16, 1, 16], t)],
  trapdoor: (t, p) => p.half === 'top' ? [box([0, 13, 0], [16, 16, 16], t)] : [box([0, 0, 0], [16, 3, 16], t)],
  pressure_plate: t => [box([1, 0, 1], [15, 1, 15], t)],
  fence: t => [box([6, 0, 6], [10, 16, 10], t)],
  wall: t => [box([4, 0, 4], [12, 16, 12], t)],
  layers: (t, p) => [box([0, 0, 0], [16, 2 * (+p.layers || 1), 16], t)],
  liquid: t => [box([0, 0, 0], [16, 14.2, 16], t)],
  flat: t => [box([0, 1, 0], [16, 1, 16], pick(t, ['up', 'down']))],
  cactus: t => [
    box([0, 0, 0], [16, 16, 16], pick(t, ['up', 'down'])),
    box([1, 0, 1], [15, 16, 15], pick(t, ['north', 'south', 'west', 'east'])),
  ],
  cross: t => {
    const f = t.north;
    const r = { origin: [8, 8, 8], axis: 'y', angle: 45, rescale: true };
    return [
      { ...box([0.8, 0, 8], [15.2, 16, 8], { north: f, south: f }), rotation: r },
      { ...box([8, 0, 0.8], [8, 16, 15.2], { west: f, east: f }), rotation: r },
    ];
  },
  crop: t => {
    const f = t.north;
    return [
      box([4, -1, 0], [4, 15, 16], { west: f, east: f }), box([12, -1, 0], [12, 15, 16], { west: f, east: f }),
      box([0, -1, 4], [16, 15, 4], { north: f, south: f }), box([0, -1, 12], [16, 15, 12], { north: f, south: f }),
    ];
  },
};

/** Six face textures from a texture map with shorthands (all/side/front/back). */
function resolveFaces(tex) {
  const side = tex.side || tex.all;
  return {
    up: tex.up || tex.all || side,
    down: tex.down || tex.up || tex.all || side,
    north: tex.north || tex.front || side,
    south: tex.south || tex.back || side,
    west: tex.west || side,
    east: tex.east || side,
  };
}

const faceRef = (v, tint) => {
  if (!v) return null;
  if (typeof v === 'object') return { ...v, t: 'block/' + v.t.replace(/^block\//, ''), overlay: v.overlay ? 'block/' + v.overlay : undefined };
  const name = v.replace(/^block\//, '');
  return { t: 'block/' + name, tint: tint ?? TINTED[name] };
};

/** Rotation (Minecraft blockstate x/y, degrees) for a definition + props. */
function stateRotation(def, p) {
  let x = 0, y = 0;
  if (p.axis === 'x') { x = 90; y = 90; } else if (p.axis === 'z') { x = 90; }
  if (def.shape === 'stairs') {
    y = { east: 0, south: 90, west: 180, north: 270 }[p.facing] ?? 0;
    if (p.half === 'top') x = 180;
  } else if (p.facing) {
    y = { north: 0, east: 90, south: 180, west: 270 }[p.facing] ?? 0;
    if (def.shape === 'trapdoor') y = (y + 180) % 360;
  } else if (p.orientation) {
    y = { north: 0, east: 90, south: 180, west: 270 }[p.orientation.split('_')[0]] ?? 0;
  }
  return { x, y };
}

/** Minecraft-style model for a block definition and its block state. */
export function getModel(def, props = {}) {
  const p = { ...defaultProps(def), ...props };
  let tex = def.tex;
  if (def.litTex && p.lit === 'true') tex = { ...tex, all: def.litTex };
  if (def.dustTex && p.dusted) tex = { all: `${def.dustTex}_${p.dusted}` };
  if (def.halfTex && p.half === 'upper') tex = { all: def.halfTex };
  const faces = resolveFaces(tex);
  const resolved = Object.fromEntries(ALL.map(f => [f, faceRef(faces[f], def.tint)]));
  const shape = SHAPES[def.shape] || SHAPES.cube;
  const elements = shape(resolved, p, def.height);
  return { elements, ...stateRotation(def, p), render: def.render || 'solid' };
}

export function defaultProps(def) {
  return Object.fromEntries(Object.entries(def.props || {}).map(([k, v]) => [k, v[0]]));
}

// ---------------------------------------------------------------- category rules
function categorize(id, shape) {
  if (['slab', 'stairs', 'wall', 'fence', 'pressure_plate', 'trapdoor', 'carpet'].includes(shape) && !/moss_carpet/.test(id)) return 'shapes';
  if (['cross', 'crop', 'double'].includes(shape)) return 'plants';
  if (/(_leaves|ice)$/.test(id)) return 'natural';
  if (new RegExp(`^(${COLORS.join('|')})_(wool|carpet|concrete|concrete_powder|terracotta|glazed_terracotta|stained_glass)$|^(terracotta|glass|tinted_glass)$`).test(id)) return 'colored';
  if (/(_planks|_log|_wood|_stem|_hyphae|^bamboo_block|^bamboo_mosaic|^stripped_)/.test(id) && !/mushroom_stem/.test(id)) return 'wood';
  if (/(_ore$|^raw_|^(diamond|gold|iron|emerald|lapis|redstone|coal|netherite|amethyst)_block$|^ancient_debris|^budding_amethyst|copper|^cinnabar|sulfur)/.test(id)) return 'minerals';
  if (/(crafting_table|furnace|smoker|dispenser|dropper|observer|piston|barrel|loom|_table$|stonecutter|jukebox|note_block|bookshelf|lodestone|respawn_anchor|beehive|bee_nest|crafter|command_block|structure_block|jigsaw|target|redstone_lamp|^tnt$|spawner|vault|daylight_detector|sculk_sensor|sculk_catalyst|end_portal_frame|creaking_heart|copper_bulb|rail$|^sponge|^wet_sponge)/.test(id)) return 'functional';
  if (/(dirt|grass_block|podzol|mycelium|farmland|^mud$|^sand$|^red_sand$|gravel|suspicious|^clay$|snow|ice$|^ice|moss|netherrack|nylium|soul_s|magma|end_stone$|sculk|leaves|roots|mushroom|wart_block|shroomlight|coral_block|melon|pumpkin|lantern|hay_block|bone_block|kelp|honey|slime|cactus|chorus|froglight|resin_block|obsidian|bedrock|^calcite$|dripstone_block|^basalt|smooth_basalt|^water$|^lava$|^glowstone$)/.test(id)) return 'natural';
  return 'building';
}

// ---------------------------------------------------------------- registry
/**
 * Builds the block list from the available block texture names.
 * @param {Set<string>} names texture names without 'block/' prefix
 */
export function buildBlockRegistry(names) {
  const has = n => names.has(n);
  const defs = new Map();
  const add = def => {
    const short = def.id.replace(/^minecraft:/, '');
    def.id = 'minecraft:' + short;
    if (defs.has(def.id)) return;
    def.shape ||= 'cube';
    def.category ||= categorize(short, def.shape);
    def.name ||= prettyName(short);
    defs.set(def.id, def);
  };
  const texOk = tex => Object.values(tex).every(v => has(typeof v === 'object' ? v.t : v));

  // manual entries first (they win)
  for (const m of MANUAL_BLOCKS) if (texOk(m.tex)) add({ ...m });

  // bases from texture names
  const bases = new Set();
  for (const n of names) {
    const base = n.replace(/_(top|bottom|side|front|back|end)$/, '');
    if (!EXCLUDE.test(base)) bases.add(base);
  }

  for (const base of [...bases].sort()) {
    if (EXCLUDE.test(base) && !OVERRIDES[base]) continue;
    const o = OVERRIDES[base] || {};
    const id = o.id || base;

    // plants
    if (CROSS.test(base) && has(base)) { add({ id, shape: 'cross', tex: { all: base }, render: 'cutout' }); continue; }

    const t = {};
    if (has(base)) t.all = base;
    if (has(base + '_side')) t.side = base + '_side';
    if (has(base + '_top')) t.up = base + '_top';
    else if (has(base + '_end')) t.up = base + '_end';
    if (has(base + '_bottom')) t.down = base + '_bottom';
    if (has(base + '_front')) t.front = base + '_front';
    if (has(base + '_back')) t.back = base + '_back';
    Object.assign(t, o.tex || {});
    if (!t.all && !t.side) continue;
    if (!t.all) t.all = t.side;

    const def = { id, tex: t, ...o, tex: t };
    if (/_leaves$/.test(base)) { def.render = 'cutout'; }
    if (/glass$/.test(base)) def.render = /stained|tinted/.test(base) ? 'translucent' : 'cutout';
    if (/_trapdoor$/.test(base)) { def.shape = 'trapdoor'; def.render = 'cutout'; def.props = { facing: ['north', 'east', 'south', 'west'], half: ['bottom', 'top'] }; }
    if (HEIGHTS[base]) { def.shape = 'height'; def.height = HEIGHTS[base]; }
    if (/rail$/.test(base)) { def.shape = 'flat'; def.render = 'cutout'; }
    const pillar = t.up && t.up !== t.all && !t.front && !def.shape?.match?.(/height/) &&
      /(_log|_stem|pillar|basalt|hay_block|bone_block|bamboo_block|froglight|^deepslate$|^muddy_mangrove_roots|^chiseled_.*_top|creaking_heart|^dried_kelp|quartz_pillar|purpur_pillar)/.test(base);
    if (pillar) def.props = { axis: ['y', 'x', 'z'] };
    if (t.front && !def.props) def.props = { facing: ['north', 'east', 'south', 'west'] };
    if (/glazed_terracotta$/.test(base)) def.props = { facing: ['north', 'east', 'south', 'west'] };
    add(def);

    // wood blocks from logs (all sides bark)
    const log = base.match(/^(stripped_)?(.+)_(log|stem)$/);
    if (log && base !== 'mushroom_stem') add({ id: `${log[1] || ''}${log[2]}_${log[3] === 'stem' ? 'hyphae' : 'wood'}`, tex: { all: base }, props: { axis: ['y', 'x', 'z'] } });

    // carpets from wool + moss
    if (/_wool$/.test(base)) add({ id: base.replace('_wool', '_carpet'), shape: 'carpet', tex: { all: base } });
    if (base === 'moss_block') add({ id: 'moss_carpet', shape: 'carpet', tex: { all: base } });
  }

  // double-high plants
  for (const n of DOUBLE_PLANTS) {
    if (!has(n + '_bottom') || !has(n + '_top')) continue;
    add({
      id: n, shape: 'cross', render: 'cutout', category: 'plants',
      tex: { all: n + '_bottom' }, props: { half: ['lower', 'upper'] }, halfTex: n + '_top',
    });
  }

  // crops (last stage, crop shape)
  for (const [n, max] of Object.entries(CROPS)) {
    const tex = `${n}_stage${max}`;
    if (!has(tex)) continue;
    const isCross = n === 'sweet_berry_bush' || n === 'torchflower_crop';
    add({ id: n, shape: isCross ? 'cross' : 'crop', render: 'cutout', tex: { all: tex }, props: { age: [String(max)] } });
  }

  // derived variants
  const TYPE = { slab: { type: ['bottom', 'top', 'double'] }, stairs: { facing: ['north', 'east', 'south', 'west'], half: ['bottom', 'top'] } };
  for (const [prefix, tex, kinds] of VARIANTS) {
    const tmap = typeof tex === 'string' ? { all: tex } : { ...tex, all: tex.side };
    if (!texOk(tmap)) continue;
    for (const kind of kinds) {
      const id = kind === 'pressure_plate' && prefix.endsWith('weighted') ? `${prefix}_pressure_plate` : `${prefix}_${kind}`;
      add({ id, shape: kind, tex: tmap, props: TYPE[kind], render: 'solid' });
    }
  }

  return [...defs.values()].sort((a, b) => a.name.localeCompare(b.name));
}


// ---------------------------------------------------------------- items
const ITEM_EXCLUDE = /(_overlay$|_pulling_\d$|^broken_elytra$|_(charged|firework|arrow|cast|standby|open_front|open_back)$|^empty_armor_slot|_template_|^bundle_open|^light_\d\d$|^clock_\d\d$|^compass_\d\d$|^recovery_compass_\d\d$|_\d\d$)/;
const ITEM_KEEP = { clock_00: 'clock', compass_16: 'compass', recovery_compass_16: 'recovery_compass', light_15: 'light', crossbow_standby: 'crossbow' };
const ITEM_TINT = { leather_helmet: '#a06540', leather_chestplate: '#a06540', leather_leggings: '#a06540', leather_boots: '#a06540', leather_horse_armor: '#a06540', wolf_armor: '#a06540' };

export function buildItemRegistry(names) {
  const out = [];
  for (const n of names) {
    const id = ITEM_KEEP[n] || (ITEM_EXCLUDE.test(n) ? null : n);
    if (!id) continue;
    out.push({ id: 'minecraft:' + id, name: prettyName(id), category: 'items', kind: 'item', tex: 'item/' + n, tint: ITEM_TINT[id] });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
