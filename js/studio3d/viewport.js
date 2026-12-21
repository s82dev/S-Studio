// Renderer, camera, controls, picking and the transform gizmo.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { SceneHelpers, AxisGizmo } from './grid.js';

export class Viewport extends EventTarget {
  constructor(container, editor, gizmoCanvas) {
    super();
    this.container = container;
    this.editor = editor;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.append(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#16181c');

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.02, 600);
    this.camera.position.set(3.6, 2.8, 4.4);

    // Minecraft-like flat lighting: top brightest, sides darker
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.25));
    const sun = new THREE.DirectionalLight(0xffffff, 1.15);
    sun.position.set(3, 10, 6);
    this.scene.add(sun);
    const back = new THREE.DirectionalLight(0xffffff, 0.35);
    back.position.set(-5, 3, -8);
    this.scene.add(back);

    this.helpers = new SceneHelpers(this.scene);
    this.scene.add(editor.world);

    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.target.set(0.5, 0.5, 0.5);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.12;
    this.orbit.zoomSpeed = 1.2;
    this.orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };

    this.gizmo = new TransformControls(this.camera, this.renderer.domElement);
    this.gizmo.setSize(0.85);
    this.scene.add(this.gizmo);
    this.mode = 'translate';
    this.space = 'local';
    this.snap = 1 / 16;
    this.rotSnap = 15;
    this.applySnap();

    // multi-selection drag: apply the primary's delta to every other selected node
    let dragStart = null;
    this.gizmo.addEventListener('dragging-changed', e => {
      this.orbit.enabled = !e.value;
      if (e.value) {
        const sel = editor.selection.filter(n => n !== editor.primary);
        editor.world.updateMatrixWorld(true);
        dragStart = { primary: editor.primary.object.matrixWorld.clone(), others: sel.map(n => ({ n, m: n.object.matrixWorld.clone() })) };
      } else {
        dragStart = null;
        editor.commit();
        editor.emit('transform');
      }
    });
    this.gizmo.addEventListener('objectChange', () => {
      if (dragStart?.others.length) {
        editor.primary.object.updateMatrixWorld(true);
        const delta = editor.primary.object.matrixWorld.clone().multiply(dragStart.primary.clone().invert());
        for (const { n, m } of dragStart.others) {
          const world = delta.clone().multiply(m);
          const parentInv = n.object.parent.matrixWorld.clone().invert();
          parentInv.multiply(world).decompose(n.object.position, n.object.quaternion, n.object.scale);
        }
      }
      editor.emit('transform');
    });

    // picking (click without drag)
    const ray = new THREE.Raycaster();
    let down = null;
    this.renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, b: e.button }; });
    this.renderer.domElement.addEventListener('pointerup', e => {
      if (!down || down.b !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
      if (this.gizmo.dragging || this.gizmo.axis) return;
      const r = this.renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
      const meshes = [];
      editor.nodes.forEach(n => { if (n.mesh && isVisible(n)) meshes.push(n.mesh); });
      const hit = ray.intersectObjects(meshes, false)[0];
      let node = hit?.object.userData.node || null;
      // groups: first click selects the top-most group, the next click drills down (Alt = element directly)
      if (node && !e.altKey) {
        const chain = [];
        for (let p = node; p; p = p.parent) chain.unshift(p);
        let idx = -1;
        chain.forEach((n, i) => { if (editor.selection.includes(n)) idx = i; });
        node = chain[Math.min(idx + 1, chain.length - 1)];
      }
      if (node) editor.select([node], { toggle: e.shiftKey || e.ctrlKey });
      else if (!e.shiftKey && !e.ctrlKey) editor.select([]);
    });

    this.axisGizmo = new AxisGizmo(gizmoCanvas, dir => this.lookAlong(dir));

    editor.addEventListener('selection', () => this.attachGizmo());
    editor.addEventListener('change', () => this.attachGizmo());

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.renderer.setAnimationLoop(() => this.render());
  }

  attachGizmo() {
    const p = this.editor.primary;
    if (p && this.mode !== 'select' && isVisible(p)) this.gizmo.attach(p.object);
    else this.gizmo.detach();
  }

  setMode(mode) {
    this.mode = mode;
    if (mode !== 'select') this.gizmo.setMode(mode);
    this.attachGizmo();
    this.dispatchEvent(new Event('state'));
  }

  setSpace(space) {
    this.space = space;
    this.gizmo.setSpace(space);
    this.dispatchEvent(new Event('state'));
  }

  setSnap(step) {
    this.snap = step;
    this.applySnap();
    this.dispatchEvent(new Event('state'));
  }

  applySnap() {
    this.gizmo.setTranslationSnap(this.snap || null);
    this.gizmo.setScaleSnap(this.snap || null);
    this.gizmo.setRotationSnap(this.snap ? THREE.MathUtils.degToRad(this.rotSnap) : null);
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.orbit.update();
    this.helpers.update(this.camera);
    // group outlines follow their children
    this.renderer.render(this.scene, this.camera);
    this.axisGizmo.draw(this.camera);
  }

  lookAlong(dir) {
    const t = this.orbit.target;
    const dist = this.camera.position.distanceTo(t);
    const d = new THREE.Vector3(...dir).normalize();
    this.camera.position.copy(t).addScaledVector(d, dist);
    if (Math.abs(d.y) > 0.99) this.camera.position.z += 0.001;
    this.camera.lookAt(t);
  }

  /** Frames the selection (or everything). */
  focus(nodes) {
    const box = new THREE.Box3();
    this.editor.world.updateMatrixWorld(true);
    (nodes?.length ? nodes : this.editor.roots).forEach(n => box.expandByObject(n.object));
    if (box.isEmpty()) box.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1));
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    const dir = this.camera.position.clone().sub(this.orbit.target).normalize();
    this.orbit.target.copy(center);
    this.camera.position.copy(center).addScaledVector(dir, Math.max(size * 1.4, 2.5));
  }

  resetCamera() {
    this.orbit.target.set(0.5, 0.5, 0.5);
    this.camera.position.set(3.6, 2.8, 4.4);
  }

  /** Square PNG data URL of the current scene without helpers. */
  thumbnail(size = 256) {
    const vis = { h: this.helpers.root.visible, g: this.gizmo.visible };
    this.helpers.root.visible = false;
    this.gizmo.visible = false;
    const outlines = [];
    this.editor.nodes.forEach(n => { if (n.outline?.visible) { outlines.push(n.outline); n.outline.visible = false; } });
    const cam = this.camera.clone();
    cam.aspect = 1; cam.updateProjectionMatrix();
    const old = this.renderer.getSize(new THREE.Vector2());
    this.renderer.setSize(size, size, false);
    this.renderer.render(this.scene, cam);
    const url = this.renderer.domElement.toDataURL('image/webp', 0.85);
    this.renderer.setSize(old.x, old.y, false);
    this.helpers.root.visible = vis.h;
    this.gizmo.visible = vis.g;
    outlines.forEach(o => { o.visible = true; });
    this.resize();
    return url;
  }
}

function isVisible(n) { for (let p = n; p; p = p.parent) if (!p.visible) return false; return true; }
