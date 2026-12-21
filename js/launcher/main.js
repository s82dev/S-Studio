// Start screen: tools, recent projects, custom textures and the hero diorama.
import { $, el, icon, toast, download, pickFiles, confirmDialog, promptDialog, timeAgo, LOGO_SVG } from '../core/ui.js';
import { db, uid } from '../core/storage.js';
import { textures } from '../core/textures.js';
import { TOOLS, TOOLS_EN } from '../core/tools.js';
import { t as t_, lang, applyI18n, langSelect } from '../core/i18n.js';
import { openPackManager } from '../core/packs-ui.js';

for (const id of ['nav-logo', 'foot-logo']) $('#' + id).innerHTML = LOGO_SVG;
applyI18n();
$('#nav-lang').append(langSelect());
const tr = tool => (lang === 'en' ? { ...tool, ...TOOLS_EN[tool.id] } : tool);
$('#btn-packs').onclick = async () => {
  if (!textures.base.size) await textures.init();
  openPackManager();
};

// ------------------------------------------------------------------ tools
$('#tools').append(...TOOLS.map(tr).map((t, i) => {
  const ready = t.status !== 'soon';
  const card = el(ready ? 'a.tool' : 'div.tool', { class: `${i < 2 ? 'big' : ''} ${ready ? '' : 'soon'}`, href: ready ? t.href : undefined },
    t.short ? el('div.short', { text: t.short }) : null,
    el('div.ico', { html: icon(t.icon) }),
    el('h3', { text: t.title }),
    el('p', { text: t.tagline }),
    t.features ? el('ul', {}, t.features.map(f => el('li', { text: f }))) : null,
    ready ? null : el('span.badge.status', { text: t_('tool.soon') }));
  return card;
}));

// ------------------------------------------------------------------ projects
let menuEl = null;
const closeMenu = () => { menuEl?.remove(); menuEl = null; };
document.addEventListener('click', closeMenu);

function openMenu(x, y, items) {
  closeMenu();
  menuEl = el('div.menu', {}, items.map(([label, ic, fn, danger]) =>
    el('button', { class: danger ? 'danger' : '', html: `${icon(ic)}${label}`, onclick: e => { e.stopPropagation(); closeMenu(); fn(); } })));
  menuEl.style.left = `${Math.min(x, innerWidth - 180)}px`;
  menuEl.style.top = `${y}px`;
  document.body.append(menuEl);
}

async function renderProjects() {
  const list = $('#project-list');
  let projects = [];
  try { projects = await db.all('projects'); } catch { /* IDB unavailable */ }
  projects.sort((a, b) => b.updated - a.updated);
  list.replaceChildren(el('a.card.new', { href: 'studio-3d.html?new=1', html: `${icon('plus')}<span>${t_('card.newProject')}</span>` }));
  for (const p of projects) {
    const more = el('button.btn.icon.sm.ghost', { title: t_('menu.more'), html: icon('settings') });
    more.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      const r = more.getBoundingClientRect();
      openMenu(r.left - 120, r.bottom + 4, [
        [t_('menu.open'), 'export', () => { location.href = `studio-3d.html?id=${p.id}`; }],
        [t_('menu.rename'), 'edit', async () => {
          const name = await promptDialog('Projekt umbenennen', p.name);
          if (name) { p.data.name = name; await db.put('projects', { ...p, name }); renderProjects(); }
        }],
        [t_('menu.duplicate'), 'copy', async () => {
          await db.put('projects', { ...p, id: uid('proj'), name: `${p.name} Kopie`, created: Date.now(), updated: Date.now() });
          renderProjects();
        }],
        [t_('menu.save'), 'download', () => download(`${p.name}.sstudio.json`, JSON.stringify(p.data, null, 2), 'application/json')],
        [t_('menu.delete'), 'trash', async () => {
          if (await confirmDialog(`„${p.name}“ endgültig löschen? Das kann nicht rückgängig gemacht werden.`, { okText: 'Löschen' })) {
            await db.delete('projects', p.id); renderProjects();
          }
        }, true],
      ]);
    };
    list.append(el('a.card', { href: `studio-3d.html?id=${p.id}` },
      el('div.shot', {}, p.thumb ? el('img', { src: p.thumb, alt: '' }) : null),
      el('div.body', {}, el('div.meta', {}, el('b', { text: p.name }), el('small', { text: `${t_('card.elements', { n: p.count ?? 0 })} · ${timeAgo(p.updated)}` })), more)));
  }
}

$('#btn-import').onclick = async () => {
  const [file] = await pickFiles({ accept: '.json' });
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.elements)) throw new Error('Kein S-Studio-Projekt');
    const id = uid('proj');
    const name = data.name || file.name.replace(/\.(sstudio\.)?json$/i, '');
    await db.put('projects', { id, name, created: Date.now(), updated: Date.now(), data, count: 0 });
    location.href = `studio-3d.html?id=${id}`;
  } catch (err) { toast(`Datei konnte nicht geöffnet werden: ${err.message}`, true); }
};

// ------------------------------------------------------------------ resource packs
async function renderPacks() {
  const list = $('#pack-list');
  let packs = [];
  try { packs = await db.all('packs'); } catch { /* IDB unavailable */ }
  packs = packs.filter(p => p.made).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  list.replaceChildren(el('a.card.new', { href: 'studio-pack.html?new=1', html: `${icon('plus')}<span>${t_('card.newPack')}</span>` }));
  for (const p of packs) {
    const n = Object.keys(p.files || {}).length;
    const first = Object.values(p.files || {})[0];
    const src = p.icon || (first ? URL.createObjectURL(first) : 'assets/pack/pack.png');
    list.append(el('a.card.pack-card', { href: `studio-pack.html?id=${encodeURIComponent(p.id)}` },
      el('div.shot', {}, el('img', { src, alt: '', onerror: e => { e.target.style.visibility = 'hidden'; } })),
      el('div.body', {}, el('div.meta', {}, el('b', { text: p.name }), el('small', { text: `${t_('card.textures', { n })} · ${p.updated ? timeAgo(p.updated) : ''}` })))));
  }
}

// ------------------------------------------------------------------ custom textures
async function renderTextures() {
  await textures.loadCustom();
  const list = $('#texture-list');
  list.replaceChildren();
  if (!textures.customMeta.length) {
    list.append(el('div.empty-note', { text: t_('tex.empty') }));
    return;
  }
  for (const m of textures.customMeta) {
    const src = textures.custom.get(m.key);
    const c = el('canvas', { width: src.width, height: src.height });
    c.getContext('2d').drawImage(src, 0, 0);
    list.append(el('a.tex-card', { href: `studio-texture.html?key=${encodeURIComponent(m.key)}`, title: m.key }, c, el('span', { text: m.name })));
  }
}

// ------------------------------------------------------------------ hero diorama
async function hero() {
  const canvas = $('#hero-canvas');
  let THREE, models, blocks;
  try {
    THREE = await import('three');
    models = await import('../studio3d/models.js');
    blocks = await import('../core/blocks.js');
  } catch { canvas.replaceWith(el('div.empty-note', { text: t_('hero.no3d') })); return; }

  const scene_ = [
    ...[-1, 0, 1].flatMap(x => [-1, 0, 1].map(z => ['grass_block', [x, 0, z]])),
    ['oak_log', [0, 1, 0]], ['oak_log', [0, 2, 0]], ['oak_log', [0, 3, 0]],
    ...[[-1, 3, 0], [1, 3, 0], [0, 3, -1], [0, 3, 1], [-1, 3, -1], [1, 3, 1], [-1, 3, 1], [1, 3, -1], [0, 4, 0], [-1, 4, 0], [1, 4, 0], [0, 4, 1], [0, 4, -1]].map(p => ['oak_leaves', p]),
    ['crafting_table', [1, 1, -1]], ['poppy', [-1, 1, 1]], ['dandelion', [1, 1, 1]], ['oak_stairs', [-1, 1, -1], { facing: 'south' }],
    ['short_grass', [0, 1, 1]], ['glass', [-1, 1, 0]],
  ];
  // the registry is built from the manifest; only the textures we need are loaded
  await textures.initPartial([]);
  const reg = blocks.buildBlockRegistry(new Set(textures.manifest.block));
  const byId = new Map(reg.map(d => [d.id, d]));
  const needed = new Set();
  for (const [id, , props] of scene_) {
    const def = byId.get('minecraft:' + id);
    if (!def) continue;
    blocks.getModel(def, props).elements.forEach(e => Object.values(e.faces).forEach(f => { if (f) { needed.add(f.t); if (f.overlay) needed.add(f.overlay); } }));
  }
  await textures.initPartial([...needed]);
  if (!textures.base.size) { canvas.replaceWith(el('div.empty-note', { text: t_('hero.noTex') })); return; }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(4, 10, 6);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(12.5, 9.5, 12.5);
  camera.lookAt(0, 2.1, 0);

  const group = new THREE.Group();
  for (const [id, pos, props] of scene_) {
    const def = byId.get('minecraft:' + id);
    if (!def) continue;
    const { geometry, materials } = models.buildBlock(def, props || {});
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.position.set(pos[0] - 0.5, pos[1] - 0.5, pos[2] - 0.5);
    group.add(mesh);
  }
  const title = models.buildText({ text: 'S-STUDIO', color: '#ff9a4d', background: 0, shadow: true, alignment: 'center' });
  const label = new THREE.Mesh(title.geometry, title.materials[0]);
  label.scale.setScalar(2.4);
  label.position.set(0, 5.4, 0);
  group.add(label);
  scene.add(group);

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  const t0 = performance.now();
  renderer.setAnimationLoop(() => {
    const t = (performance.now() - t0) / 1000;
    group.rotation.y = t * 0.25;
    group.position.y = Math.sin(t * 0.8) * 0.08;
    label.quaternion.copy(camera.quaternion).premultiply(group.quaternion.clone().invert());
    renderer.render(scene, camera);
  });
}

$('#foot-info').textContent = t_('foot.info', { n: TOOLS.filter(x => x.status !== 'soon').length });
renderProjects();
renderPacks();
renderTextures();
hero();
