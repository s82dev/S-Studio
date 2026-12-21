// Editor document: element tree, Three.js objects, selection and undo history.
import * as THREE from 'three';
import { buildBlock, buildItem, buildText } from './models.js';
import { uid } from '../core/storage.js';

export const FORMAT = 's-studio/3d';

const DEFAULTS = {
  block: () => ({ block: 'minecraft:stone', props: {} }),
  item: () => ({ item: 'minecraft:diamond_sword', display: 'none' }),
  text: () => ({ text: 'S-Studio', color: '#ffffff', background: 0x40000000, alignment: 'center', lineWidth: 200, shadow: false, seeThrough: false, billboard: 'fixed' }),
  group: () => ({}),
};

const DATA_KEYS = ['block', 'props', 'item', 'display', 'text', 'color', 'background', 'alignment', 'lineWidth', 'shadow', 'seeThrough', 'billboard', 'brightness', 'glow', 'glowColor', 'nbt'];

const outlineMat = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9 });
const outlineMatChild = new THREE.LineBasicMaterial({ color: 0xff9a4d, depthTest: false, transparent: true, opacity: 0.7 });

export class Editor extends EventTarget {
  /** registry: { block(id) → def, item(id) → itemDef|blockDef } */
  constructor(registry) {
    super();
    this.registry = registry;
    this.world = new THREE.Group();
    this.world.name = 'world';
    this.roots = [];
    this.nodes = new Map();
    this.selection = [];
    this.history = [];
    this.historyIndex = -1;
    this.restoring = false;
    this.name = 'Unbenanntes Projekt';
  }

  // ----------------------------------------------------------------- events
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  // ------------------------------------------------------------------ nodes
  create(type, data = {}, { parent = null, select = true, commit = true } = {}) {
    const node = {
      id: data.id || uid('el'),
      type,
      name: data.name || this.defaultName(type, data),
      visible: data.visible !== false,
      children: [],
      parent: null,
      ...DEFAULTS[type](),
      ...pickData(data),
    };
    node.object = new THREE.Group();
    node.object.userData.node = node;
    applyTransform(node.object, data.transform);
    this.nodes.set(node.id, node);
    this.attach(node, parent, data.index);
    this.rebuild(node);
    (data.children || []).forEach(c => this.create(c.type, c, { parent: node, select: false, commit: false }));
    if (select) this.select([node]);
    if (commit) this.commit();
    this.emit('change');
    return node;
  }

  defaultName(type, data) {
    if (type === 'block') return this.registry.block(data.block || 'minecraft:stone')?.name || 'Block';
    if (type === 'item') return this.registry.item(data.item || 'minecraft:diamond_sword')?.name || 'Item';
    if (type === 'text') return 'Text';
    return 'Gruppe';
  }

  attach(node, parent, index) {
    const list = parent ? parent.children : this.roots;
    if (index == null || index < 0 || index > list.length) list.push(node); else list.splice(index, 0, node);
    node.parent = parent;
    (parent ? parent.object : this.world).add(node.object);
  }

  detach(node) {
    const list = node.parent ? node.parent.children : this.roots;
    const i = list.indexOf(node);
    if (i >= 0) list.splice(i, 1);
    node.object.removeFromParent();
    node.parent = null;
  }

  /** Moves a node into a new parent (keeps its world transform). */
  reparent(node, parent, index) {
    for (let p = parent; p; p = p.parent) if (p === node) return; // no cycles
    const world = node.object.matrixWorld.clone();
    this.detach(node);
    this.attach(node, parent, index);
    const parentWorld = parent ? parent.object.matrixWorld : new THREE.Matrix4();
    const local = parentWorld.clone().invert().multiply(world);
    local.decompose(node.object.position, node.object.quaternion, node.object.scale);
    this.emit('change');
  }

  /** (Re)creates the mesh of a node after its data changed. */
  rebuild(node) {
    if (node.mesh) {
      node.object.remove(node.mesh);
      if (node.meshDisposable) { node.mesh.geometry.dispose(); node.mesh.material.forEach?.(m => { m.map?.dispose(); m.dispose(); }); }
      node.mesh = null;
    }
    if (node.outline) { node.object.remove(node.outline); node.outline.geometry.dispose(); node.outline = null; }

    let built = null;
    if (node.type === 'block') {
      const def = this.registry.block(node.block);
      if (def) built = buildBlock(def, node.props);
    } else if (node.type === 'item') {
      const def = this.registry.item(node.item);
      if (def?.kind === 'item') built = buildItem(def.tex, def.tint);
      else if (def) { built = buildBlock(def, {}); built = { ...built, offset: -0.5 }; }
    } else if (node.type === 'text') {
      built = buildText(node);
    }
    if (built) {
      const mesh = new THREE.Mesh(built.geometry, built.materials.length === 1 ? built.materials[0] : built.materials);
      if (built.offset) mesh.position.setScalar(built.offset);
      mesh.userData.node = node;
      if (node.type === 'text') mesh.renderOrder = 2;
      node.mesh = mesh;
      node.meshDisposable = !!built.disposable;
      node.object.add(mesh);

      const box = built.geometry.boundingBox.clone();
      if (built.offset) box.translate(new THREE.Vector3().setScalar(built.offset));
      const pad = 0.004;
      box.expandByScalar(pad);
      const g = new THREE.BoxGeometry(box.max.x - box.min.x, box.max.y - box.min.y, Math.max(box.max.z - box.min.z, 0.002));
      g.translate((box.max.x + box.min.x) / 2, (box.max.y + box.min.y) / 2, (box.max.z + box.min.z) / 2);
      node.outline = new THREE.LineSegments(new THREE.EdgesGeometry(g), outlineMat);
      node.outline.renderOrder = 10;
      node.outline.visible = false;
      g.dispose();
      node.object.add(node.outline);
    }
    node.object.visible = node.visible;
  }

  rebuildAll() { this.nodes.forEach(n => this.rebuild(n)); this.updateOutlines(); }

  remove(nodes) {
    const set = new Set(nodes);
    for (const n of nodes) {
      // skip nodes whose ancestor is removed anyway
      let p = n.parent, skip = false;
      while (p) { if (set.has(p)) skip = true; p = p.parent; }
      if (skip) continue;
      this.detach(n);
      walk([n], x => this.nodes.delete(x.id));
    }
    this.selection = this.selection.filter(n => this.nodes.has(n.id));
    this.emit('selection');
    this.updateOutlines();
    this.commit();
    this.emit('change');
  }

  duplicate(nodes) {
    const tops = topLevel(nodes);
    const copies = tops.map(n => {
      const data = serializeNode(n, true);
      const parentList = n.parent ? n.parent.children : this.roots;
      return this.create(n.type, { ...data, name: n.name + ' Kopie', index: parentList.indexOf(n) + 1 }, { parent: n.parent, select: false, commit: false });
    });
    this.select(copies);
    this.commit();
    return copies;
  }

  group(nodes) {
    const tops = topLevel(nodes);
    if (!tops.length) return null;
    const parent = tops[0].parent;
    this.world.updateMatrixWorld(true);
    const box = new THREE.Box3();
    tops.forEach(n => box.expandByObject(n.object));
    const pivot = box.isEmpty() ? new THREE.Vector3() : new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
    pivot.x = Math.round(pivot.x * 16) / 16; pivot.y = Math.round(pivot.y * 16) / 16; pivot.z = Math.round(pivot.z * 16) / 16;
    if (parent) parent.object.worldToLocal(pivot);
    const list = parent ? parent.children : this.roots;
    const g = this.create('group', { transform: { pos: pivot.toArray() }, index: list.indexOf(tops[0]) }, { parent, select: false, commit: false });
    g.object.updateMatrixWorld(true);
    tops.forEach(n => { n.object.updateMatrixWorld(true); this.reparent(n, g); });
    this.select([g]);
    this.commit();
    return g;
  }

  ungroup(groupNode) {
    if (groupNode?.type !== 'group') return;
    const parent = groupNode.parent;
    const list = parent ? parent.children : this.roots;
    let idx = list.indexOf(groupNode);
    const kids = [...groupNode.children];
    kids.forEach(k => { k.object.updateMatrixWorld(true); this.reparent(k, parent, ++idx); });
    this.detach(groupNode);
    this.nodes.delete(groupNode.id);
    this.select(kids);
    this.commit();
  }

  setVisible(node, visible) {
    node.visible = visible;
    node.object.visible = visible;
    this.commit();
    this.emit('change');
  }

  /** Updates node data (not transform) and rebuilds its mesh. */
  update(node, patch, { commit = true, silent = false } = {}) {
    Object.assign(node, patch);
    if (patch.name === undefined || Object.keys(patch).length > 1) this.rebuild(node);
    this.updateOutlines();
    if (commit) this.commit();
    this.emit('change', { node, silent });
  }

  // -------------------------------------------------------------- selection
  select(nodes, { add = false, toggle = false } = {}) {
    let sel = add || toggle ? [...this.selection] : [];
    for (const n of nodes) {
      const i = sel.indexOf(n);
      if (toggle && i >= 0) sel.splice(i, 1);
      else if (i < 0) sel.push(n);
    }
    this.selection = sel;
    this.updateOutlines();
    this.emit('selection');
  }

  get primary() { return this.selection[this.selection.length - 1] || null; }

  updateOutlines() {
    const childOf = new Set();
    this.selection.forEach(s => walk(s.children, c => childOf.add(c)));
    this.nodes.forEach(n => {
      if (!n.outline) return;
      const sel = this.selection.includes(n);
      n.outline.visible = sel || childOf.has(n);
      n.outline.material = sel ? outlineMat : outlineMatChild;
    });
  }

  // ---------------------------------------------------------------- history
  commit() {
    if (this.restoring) return;
    const snap = JSON.stringify(this.serialize());
    if (this.history[this.historyIndex] === snap) return;
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(snap);
    if (this.history.length > 100) this.history.shift();
    this.historyIndex = this.history.length - 1;
    this.emit('history');
    this.emit('dirty');
  }

  canUndo() { return this.historyIndex > 0; }
  canRedo() { return this.historyIndex < this.history.length - 1; }
  undo() { if (this.canUndo()) this.restore(this.historyIndex - 1); }
  redo() { if (this.canRedo()) this.restore(this.historyIndex + 1); }

  restore(index) {
    this.restoring = true;
    this.historyIndex = index;
    const selIds = this.selection.map(n => n.id);
    this.load(JSON.parse(this.history[index]), { keepHistory: true });
    this.select(selIds.map(id => this.nodes.get(id)).filter(Boolean));
    this.restoring = false;
    this.emit('history');
    this.emit('dirty');
  }

  // ---------------------------------------------------------- serialization
  serialize() {
    return { format: FORMAT, version: 1, name: this.name, elements: this.roots.map(n => serializeNode(n)) };
  }

  load(data, { keepHistory = false } = {}) {
    const wasRestoring = this.restoring;
    this.restoring = true;
    [...this.roots].forEach(n => this.detach(n));
    this.nodes.clear();
    this.selection = [];
    if (data?.name) this.name = data.name;
    for (const el of data?.elements || []) this.create(el.type, el, { select: false, commit: false });
    this.restoring = wasRestoring;
    if (!keepHistory) { this.history = []; this.historyIndex = -1; this.commit(); }
    this.updateOutlines();
    this.emit('selection');
    this.emit('change');
  }

  /** Leaf display nodes (no groups), in tree order. */
  leaves({ visibleOnly = true } = {}) {
    const out = [];
    const rec = (list, parentVisible) => list.forEach(n => {
      const vis = parentVisible && n.visible;
      if (n.type === 'group') rec(n.children, vis);
      else if (vis || !visibleOnly) out.push(n);
    });
    rec(this.roots, true);
    return out;
  }
}

// ---------------------------------------------------------------- helpers
function pickData(data) {
  const out = {};
  for (const k of DATA_KEYS) if (data[k] !== undefined) out[k] = k === 'props' ? { ...data[k] } : data[k];
  return out;
}

const r4 = v => Math.round(v * 10000) / 10000;

export function readTransform(obj) {
  const e = new THREE.Euler().setFromQuaternion(obj.quaternion, 'XYZ');
  return {
    pos: obj.position.toArray().map(r4),
    rot: [e.x, e.y, e.z].map(v => r4(THREE.MathUtils.radToDeg(v))),
    scale: obj.scale.toArray().map(r4),
  };
}

export function applyTransform(obj, t = {}) {
  if (t.pos) obj.position.fromArray(t.pos);
  if (t.rot) obj.rotation.set(...t.rot.map(THREE.MathUtils.degToRad), 'XYZ');
  if (t.scale) obj.scale.fromArray(t.scale);
}

function serializeNode(n, newIds = false) {
  const out = { id: newIds ? uid('el') : n.id, type: n.type, name: n.name, visible: n.visible, transform: readTransform(n.object) };
  for (const k of DATA_KEYS) if (n[k] !== undefined) out[k] = n[k];
  if (n.children.length) out.children = n.children.map(c => serializeNode(c, newIds));
  return out;
}

export function walk(list, fn) { list.forEach(n => { fn(n); walk(n.children, fn); }); }

function topLevel(nodes) {
  const set = new Set(nodes);
  return nodes.filter(n => { for (let p = n.parent; p; p = p.parent) if (set.has(p)) return false; return true; });
}
