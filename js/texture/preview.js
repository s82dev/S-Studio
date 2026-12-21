// Small live 3D preview of the texture being edited (cube / tiled floor / item).
import * as THREE from 'three';

export class Preview {
  constructor(canvas) {
    this.canvas = canvas;
    this.shape = 'cube';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.3));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(3, 6, 4);
    this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    this.camera.position.set(2.6, 2.1, 2.6);
    this.camera.lookAt(0, 0, 0);

    this.source = document.createElement('canvas');
    this.source.width = this.source.height = 16;
    this.texture = new THREE.CanvasTexture(this.source);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.tileTexture = this.texture.clone();
    this.tileTexture.wrapS = this.tileTexture.wrapT = THREE.RepeatWrapping;
    this.tileTexture.repeat.set(3, 3);

    const mat = new THREE.MeshLambertMaterial({ map: this.texture, alphaTest: 0.05, transparent: true, side: THREE.DoubleSide });
    this.meshes = {
      cube: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat),
      tile: new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: this.tileTexture, alphaTest: 0.05, transparent: true })),
      item: new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), mat),
    };
    this.group = new THREE.Group();
    Object.values(this.meshes).forEach(m => this.group.add(m));
    this.scene.add(this.group);
    this.setShape('cube');

    // drag to rotate, otherwise slow auto-rotation
    let drag = null;
    this.spin = 0.6;
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); this.spin = 0; });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      this.group.rotation.y += (e.clientX - drag.x) * 0.012;
      this.group.rotation.x = Math.max(-1.2, Math.min(1.2, this.group.rotation.x + (e.clientY - drag.y) * 0.012));
      drag = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerup', () => { drag = null; setTimeout(() => { if (!drag) this.spin = 0.6; }, 2500); });

    const clock = new THREE.Clock();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    this.renderer.setAnimationLoop(() => {
      this.group.rotation.y += clock.getDelta() * this.spin;
      this.renderer.render(this.scene, this.camera);
    });
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setShape(shape) {
    this.shape = shape;
    for (const [k, m] of Object.entries(this.meshes)) m.visible = k === shape;
    this.group.rotation.set(0, this.group.rotation.y, 0);
  }

  update(canvas) {
    if (this.source.width !== canvas.width || this.source.height !== canvas.height) {
      this.source.width = canvas.width; this.source.height = canvas.height;
      this.texture.dispose(); this.tileTexture.dispose();
    }
    const ctx = this.source.getContext('2d');
    ctx.clearRect(0, 0, this.source.width, this.source.height);
    ctx.drawImage(canvas, 0, 0);
    this.texture.needsUpdate = true;
    this.tileTexture.needsUpdate = true;
  }
}
