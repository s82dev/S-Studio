// Scene helpers: infinite block grid (1/16 pixel lines near the camera), the
// highlighted origin block, colored axis lines and compass letters.
import * as THREE from 'three';

const gridVertex = /* glsl */`
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const gridFragment = /* glsl */`
  uniform vec3 uCamPos;
  uniform vec3 uMinor;
  uniform vec3 uMajor;
  uniform vec3 uChunk;
  uniform float uPixel;
  uniform float uFade;
  varying vec3 vWorld;

  float line(vec2 p, float size, float width) {
    vec2 c = p / size;
    vec2 g = abs(fract(c - 0.5) - 0.5) / (fwidth(c) * width);
    return 1.0 - min(min(g.x, g.y), 1.0);
  }

  void main() {
    vec2 p = vWorld.xz;
    float dist = length(uCamPos.xz - p);
    float height = abs(uCamPos.y);
    float fade = 1.0 - smoothstep(uFade * 0.35, uFade, dist);

    // 1/16 pixel grid: only when the camera is close
    float pixFade = (1.0 - smoothstep(1.5, 7.0, dist)) * (1.0 - smoothstep(4.0, 10.0, height)) * uPixel;
    float px = line(p, 1.0 / 16.0, 1.0) * pixFade * 0.45;
    float block = line(p, 1.0, 1.0);
    float chunk = line(p, 16.0, 1.4);

    vec3 col = uMinor;
    float a = px * 0.55;
    if (block > 0.0) { col = mix(col, uMajor, block); a = max(a, block * 0.85); }
    if (chunk > 0.0) { col = mix(col, uChunk, chunk); a = max(a, chunk); }
    a *= fade;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, a);
  }
`;

export class SceneHelpers {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = 'helpers';
    scene.add(this.root);

    // infinite grid on y = 0
    this.gridMat = new THREE.ShaderMaterial({
      vertexShader: gridVertex,
      fragmentShader: gridFragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uCamPos: { value: new THREE.Vector3() },
        uMinor: { value: new THREE.Color('#4a515e') },
        uMajor: { value: new THREE.Color('#5c6474') },
        uChunk: { value: new THREE.Color('#8a93a6') },
        uPixel: { value: 1 },
        uFade: { value: 60 },
      },
    });
    this.grid = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), this.gridMat);
    this.grid.renderOrder = -1;
    this.grid.frustumCulled = false;
    this.root.add(this.grid);

    // origin block: wireframe cube + 16x16 pixel raster on its floor
    this.origin = new THREE.Group();
    const cube = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    this.origin.add(cube);
    const pts = [];
    for (let i = 1; i < 16; i++) {
      const t = i / 16;
      pts.push(t, 0.001, 0, t, 0.001, 1, 0, 0.001, t, 1, 0.001, t);
    }
    const raster = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)),
      new THREE.LineBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.22 }));
    this.origin.add(raster);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0.0005, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.06, depthWrite: false }));
    this.origin.add(floor);
    this.root.add(this.origin);

    // axis lines (X red, Y green, Z blue), positive direction brighter
    this.axes = new THREE.Group();
    const axis = (from, to, color, opacity) => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from), new THREE.Vector3(...to)]);
      this.axes.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })));
    };
    const L = 64;
    axis([0, 0.002, 0], [L, 0.002, 0], 0xff5468, 0.95); axis([-L, 0.002, 0], [0, 0.002, 0], 0xff5468, 0.35);
    axis([0, 0.002, 0], [0, 0.002, L], 0x4f9bff, 0.95); axis([0, 0.002, -L], [0, 0.002, 0], 0x4f9bff, 0.35);
    axis([0, 0, 0], [0, L, 0], 0x6ee36e, 0.8);
    this.root.add(this.axes);

    // compass letters on the ground
    this.compass = new THREE.Group();
    const letter = (txt, x, z, color) => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const ctx = c.getContext('2d');
      ctx.font = 'bold 92px Inter, Segoe UI, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = color; ctx.fillText(txt, 64, 68);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.8 }));
      m.position.set(x, 0.003, z);
      this.compass.add(m);
    };
    letter('N', 0.5, -3.5, '#ff9a4d'); letter('S', 0.5, 4.5, '#9097a3');
    letter('E', 4.5, 0.5, '#9097a3'); letter('W', -3.5, 0.5, '#9097a3');
    this.root.add(this.compass);
  }

  update(camera) {
    this.gridMat.uniforms.uCamPos.value.copy(camera.position);
  }

  set({ grid, pixel, origin, axes, compass }) {
    if (grid !== undefined) this.grid.visible = grid;
    if (pixel !== undefined) this.gridMat.uniforms.uPixel.value = pixel ? 1 : 0;
    if (origin !== undefined) this.origin.visible = origin;
    if (axes !== undefined) this.axes.visible = axes;
    if (compass !== undefined) this.compass.visible = compass;
  }
}

/** Small orientation widget (top right): click an axis to look along it. */
export class AxisGizmo {
  constructor(canvas, onPick) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onPick = onPick;
    this.hits = [];
    canvas.addEventListener('click', e => {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) * (canvas.width / r.width), y = (e.clientY - r.top) * (canvas.height / r.height);
      const hit = this.hits.find(h => Math.hypot(h.x - x, h.y - y) < 14);
      if (hit) this.onPick(hit.dir);
    });
  }

  draw(camera) {
    const { ctx, canvas } = this;
    const s = canvas.width, c = s / 2, R = s * 0.34;
    ctx.clearRect(0, 0, s, s);
    const inv = camera.quaternion.clone().invert();
    const axes = [
      { dir: [1, 0, 0], label: 'X', color: '#ff5468' }, { dir: [-1, 0, 0], label: '', color: '#ff5468' },
      { dir: [0, 1, 0], label: 'Y', color: '#6ee36e' }, { dir: [0, -1, 0], label: '', color: '#6ee36e' },
      { dir: [0, 0, 1], label: 'Z', color: '#4f9bff' }, { dir: [0, 0, -1], label: '', color: '#4f9bff' },
    ].map(a => {
      const v = new THREE.Vector3(...a.dir).applyQuaternion(inv);
      return { ...a, x: c + v.x * R, y: c - v.y * R, z: v.z };
    }).sort((a, b) => a.z - b.z);

    this.hits = axes;
    for (const a of axes) {
      if (a.label) {
        ctx.strokeStyle = a.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(a.x, a.y); ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.label ? 11 : 8, 0, Math.PI * 2);
      ctx.fillStyle = a.label ? a.color : 'rgba(20,22,26,.9)';
      ctx.fill();
      if (!a.label) { ctx.strokeStyle = a.color; ctx.lineWidth = 2; ctx.stroke(); }
      if (a.label) {
        ctx.fillStyle = '#0f1013'; ctx.font = 'bold 12px Inter, Segoe UI, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(a.label, a.x, a.y + 0.5);
      }
    }
  }
}
