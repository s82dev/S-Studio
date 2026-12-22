// Pixel editor engine: image buffer, tools, history, zoom/pan and rendering.

export const TOOLS = [
  { id: 'pencil', label: 'Stift', key: 'b', icon: 'pencil' },
  { id: 'eraser', label: 'Radierer', key: 'e', icon: 'eraser' },
  { id: 'fill', label: 'Füllen (Shift: alle gleichen Farben)', key: 'g', icon: 'bucket' },
  { id: 'picker', label: 'Pipette (oder Alt)', key: 'i', icon: 'picker' },
  { id: 'line', label: 'Linie', key: 'l', icon: 'line' },
  { id: 'rect', label: 'Rechteck (Shift: gefüllt)', key: 'u', icon: 'square' },
];

export class Painter extends EventTarget {
  constructor(canvas, wrap) {
    super();
    this.canvas = canvas;
    this.wrap = wrap;
    this.ctx = canvas.getContext('2d');
    this.tool = 'pencil';
    this.color = [255, 122, 26, 255];
    this.brush = 1;
    this.mirror = false;
    this.tile = false;     // tiling mode: 3×3 view, painting wraps around the edges
    this.showGrid = true;
    this.zoom = 16;
    this.pan = { x: 0, y: 0 };
    this.hover = null;
    this.preview = null; // pixels shown while dragging line/rect
    this.history = [];
    this.redoStack = [];
    this.setSize(16, 16);
    this.bind();
    new ResizeObserver(() => { this.resize(); }).observe(wrap);
  }

  // ------------------------------------------------------------- document
  setSize(w, h, data) {
    this.w = w; this.h = h;
    this.data = data ? new Uint8ClampedArray(data) : new Uint8ClampedArray(w * h * 4);
    this.history = []; this.redoStack = [];
    this.fit();
    this.changed(false);
  }

  loadCanvas(src) {
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0);
    this.setSize(c.width, c.height, x.getImageData(0, 0, c.width, c.height).data);
  }

  toCanvas() {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(this.data), this.w, this.h), 0, 0);
    return c;
  }

  changed(dirty = true) {
    this.render();
    this.dispatchEvent(new CustomEvent('change', { detail: { dirty } }));
  }

  snapshot() {
    this.history.push(this.data.slice());
    if (this.history.length > 200) this.history.shift();
    this.redoStack = [];
  }
  undo() { if (!this.history.length) return; this.redoStack.push(this.data.slice()); this.data = this.history.pop(); this.changed(); }
  redo() { if (!this.redoStack.length) return; this.history.push(this.data.slice()); this.data = this.redoStack.pop(); this.changed(); }

  wrapXY(x, y) { return [((x % this.w) + this.w) % this.w, ((y % this.h) + this.h) % this.h]; }
  get(x, y) { if (this.tile) [x, y] = this.wrapXY(x, y); const i = (y * this.w + x) * 4; return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]]; }
  set(x, y, c, buf = this.data) {
    if (this.tile) [x, y] = this.wrapXY(x, y);
    else if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = c[3];
  }

  /** Unique colors of the image, most frequent first. */
  palette(max = 40) {
    const counts = new Map();
    for (let i = 0; i < this.data.length; i += 4) {
      if (this.data[i + 3] === 0) continue;
      const k = (this.data[i] << 24 | this.data[i + 1] << 16 | this.data[i + 2] << 8 | this.data[i + 3]) >>> 0;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, max)
      .map(([k]) => [k >>> 24, (k >>> 16) & 255, (k >>> 8) & 255, k & 255]);
  }

  // ---------------------------------------------------------------- tools
  stamp(x, y, c, buf) {
    const r = this.brush;
    const o = Math.floor((r - 1) / 2);
    for (let dy = 0; dy < r; dy++) for (let dx = 0; dx < r; dx++) {
      this.set(x - o + dx, y - o + dy, c, buf);
      if (this.mirror) this.set(this.w - 1 - (x - o + dx), y - o + dy, c, buf);
    }
  }

  line(x0, y0, x1, y1, fn) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      fn(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  fill(x, y, c, global) {
    if (this.tile) [x, y] = this.wrapXY(x, y);
    const target = this.get(x, y);
    const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
    if (same(target, c)) return;
    if (global) {
      for (let yy = 0; yy < this.h; yy++) for (let xx = 0; xx < this.w; xx++) if (same(this.get(xx, yy), target)) this.set(xx, yy, c);
      return;
    }
    const stack = [[x, y]];
    const seen = new Uint8Array(this.w * this.h);
    while (stack.length) {
      let [px, py] = stack.pop();
      if (this.tile) [px, py] = this.wrapXY(px, py);
      if (px < 0 || py < 0 || px >= this.w || py >= this.h || seen[py * this.w + px]) continue;
      seen[py * this.w + px] = 1;
      if (!same(this.get(px, py), target)) continue;
      this.set(px, py, c);
      stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
    }
  }

  shapePixels(a, b, filled) {
    const out = [];
    if (this.tool === 'line') this.line(a.x, a.y, b.x, b.y, (x, y) => out.push([x, y]));
    else {
      const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (filled || x === x0 || x === x1 || y === y0 || y === y1) out.push([x, y]);
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- seamless helpers
  /** Shifts the image by half its size (wrapping), so the edges meet in the middle. */
  offsetHalf() {
    this.snapshot();
    const { w, h } = this, src = this.data.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = (((y + h / 2) % h) * w + ((x + w / 2) % w)) * 4, di = (y * w + x) * 4;
      for (let k = 0; k < 4; k++) this.data[di + k] = src[si + k];
    }
    this.changed();
  }

  /**
   * Makes the texture tile: near the edges each pixel fades into the copy shifted by half,
   * whose opposite edges were neighbours in the original – so the seam disappears (band = share of the size).
   */
  makeSeamless(band = 0.25) {
    this.snapshot();
    const { w, h } = this, src = this.data.slice();
    const bw = Math.max(1, Math.round(w * band)), bh = Math.max(1, Math.round(h * band));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = Math.min(x, w - 1 - x), dy = Math.min(y, h - 1 - y);
      // edge pixel → fully the shifted copy, whose edges are neighbours in the original image
      const t = Math.max(dx < bw ? 1 - dx / bw : 0, dy < bh ? 1 - dy / bh : 0);
      if (t <= 0) continue;
      const si = (((y + h / 2) % h) * w + ((x + w / 2) % w)) * 4, di = (y * w + x) * 4;
      for (let k = 0; k < 4; k++) this.data[di + k] = Math.round(src[di + k] * (1 - t) + src[si + k] * t);
    }
    this.changed();
  }

  // ---------------------------------------------------------------- input
  toPixel(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left - this.pan.x) / this.zoom);
    const y = Math.floor((e.clientY - r.top - this.pan.y) / this.zoom);
    const n = this.tile ? 1 : 0; // tiling: the neighbouring copies are paintable too
    return { x, y, inside: x >= -n * this.w && y >= -n * this.h && x < (1 + n) * this.w && y < (1 + n) * this.h };
  }

  bind() {
    const cv = this.canvas;
    let drag = null;
    let spaceDown = false;
    window.addEventListener('keydown', e => { if (e.code === 'Space' && !e.target.closest('input,textarea')) { spaceDown = true; e.preventDefault(); } });
    window.addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; });
    cv.addEventListener('contextmenu', e => e.preventDefault());

    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      const p = this.toPixel(e);
      if (e.button === 1 || spaceDown) {
        drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, px: this.pan.x, py: this.pan.y };
        this.wrap.classList.add('panning');
        return;
      }
      const erase = e.button === 2;
      const tool = e.altKey ? 'picker' : erase ? 'eraser' : this.tool;
      if (tool === 'picker') {
        if (p.inside) this.dispatchEvent(new CustomEvent('pick', { detail: this.get(p.x, p.y) }));
        return;
      }
      if (!p.inside && tool === 'fill') return;
      this.snapshot();
      const color = tool === 'eraser' ? [0, 0, 0, 0] : this.color;
      if (tool === 'fill') { this.fill(p.x, p.y, color, e.shiftKey); this.changed(); this.dispatchEvent(new Event('used')); return; }
      if (tool === 'line' || tool === 'rect') { drag = { mode: 'shape', start: p, tool, color }; this.preview = this.shapePixels(p, p, e.shiftKey); this.render(); return; }
      drag = { mode: 'paint', last: p, color };
      this.stamp(p.x, p.y, color);
      this.changed();
    });

    cv.addEventListener('pointermove', e => {
      const p = this.toPixel(e);
      this.hover = p.inside ? p : null;
      this.dispatchEvent(new CustomEvent('hover', { detail: this.hover }));
      if (!drag) { this.render(); return; }
      if (drag.mode === 'pan') {
        this.pan.x = drag.px + e.clientX - drag.sx;
        this.pan.y = drag.py + e.clientY - drag.sy;
        this.render();
      } else if (drag.mode === 'paint') {
        this.line(drag.last.x, drag.last.y, p.x, p.y, (x, y) => this.stamp(x, y, drag.color));
        drag.last = p;
        this.changed();
      } else if (drag.mode === 'shape') {
        let end = p;
        if (e.shiftKey && drag.tool === 'line') {
          // snap to 0/45/90 degrees
          const dx = p.x - drag.start.x, dy = p.y - drag.start.y;
          if (Math.abs(dx) > Math.abs(dy) * 2) end = { x: p.x, y: drag.start.y };
          else if (Math.abs(dy) > Math.abs(dx) * 2) end = { x: drag.start.x, y: p.y };
          else { const d = Math.max(Math.abs(dx), Math.abs(dy)); end = { x: drag.start.x + Math.sign(dx) * d, y: drag.start.y + Math.sign(dy) * d }; }
        }
        drag.end = end;
        this.preview = this.shapePixels(drag.start, end, e.shiftKey && drag.tool === 'rect');
        this.render();
      }
    });

    const end = () => {
      if (drag?.mode === 'shape' && this.preview) {
        for (const [x, y] of this.preview) this.stamp(x, y, drag.color);
        this.preview = null;
        this.changed();
      }
      if (drag && drag.mode !== 'pan') this.dispatchEvent(new Event('used'));
      drag = null;
      this.wrap.classList.remove('panning');
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => { this.hover = null; this.render(); this.dispatchEvent(new CustomEvent('hover', { detail: null })); });

    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      this.zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
  }

  // ------------------------------------------------------------ view
  zoomAt(factor, cx, cy) {
    const z = Math.max(1, Math.min(96, this.zoom * factor));
    const k = z / this.zoom;
    this.pan.x = cx - (cx - this.pan.x) * k;
    this.pan.y = cy - (cy - this.pan.y) * k;
    this.zoom = z;
    this.render();
    this.dispatchEvent(new Event('view'));
  }

  zoomBy(f) { this.zoomAt(f, this.canvas.clientWidth / 2, this.canvas.clientHeight / 2); }

  fit() {
    const W = this.wrap.clientWidth || 600, H = (this.wrap.clientHeight || 600) - 40;
    const k = this.tile ? 3 : 1;
    this.zoom = Math.max(1, Math.floor(Math.min(W / (this.w * k), H / (this.h * k)) * 0.85));
    this.pan.x = Math.round((W - this.w * this.zoom) / 2);
    this.pan.y = Math.round((H - this.h * this.zoom) / 2);
    this.render();
    this.dispatchEvent(new Event('view'));
  }

  resize() {
    const dpr = devicePixelRatio || 1;
    this.canvas.width = this.wrap.clientWidth * dpr;
    this.canvas.height = this.wrap.clientHeight * dpr;
    if (!this._fitted && this.wrap.clientWidth) { this._fitted = true; this.fit(); }
    this.render();
  }

  render() {
    const { ctx, canvas, zoom: z, pan, w, h } = this;
    const dpr = devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    // checkerboard behind transparent pixels
    const cs = Math.max(4, z / 2);
    ctx.save();
    ctx.beginPath(); ctx.rect(pan.x, pan.y, w * z, h * z); ctx.clip();
    ctx.fillStyle = '#2a2c33'; ctx.fillRect(pan.x, pan.y, w * z, h * z);
    ctx.fillStyle = '#34373f';
    for (let y = 0; y < h * z; y += cs) for (let x = (Math.floor(y / cs) % 2) * cs; x < w * z; x += cs * 2) ctx.fillRect(pan.x + x, pan.y + y, cs, cs);
    ctx.restore();

    // image (+ shape preview)
    let buf = this.data;
    if (this.preview) {
      buf = this.data.slice();
      for (const [x, y] of this.preview) this.stamp(x, y, this._previewColor(), buf);
    }
    if (!this._img || this._img.width !== w || this._img.height !== h) {
      this._img = document.createElement('canvas'); this._img.width = w; this._img.height = h;
    }
    this._img.getContext('2d').putImageData(new ImageData(buf, w, h), 0, 0);
    if (this.tile) {
      // 8 neighbouring copies, slightly darker, so seams between blocks are easy to spot
      for (let ty = -1; ty <= 1; ty++) for (let tx = -1; tx <= 1; tx++) {
        if (!tx && !ty) continue;
        const ox = pan.x + tx * w * z, oy = pan.y + ty * h * z;
        ctx.fillStyle = '#2a2c33'; ctx.fillRect(ox, oy, w * z, h * z);
        ctx.drawImage(this._img, ox, oy, w * z, h * z);
        ctx.fillStyle = 'rgba(10,11,14,0.28)'; ctx.fillRect(ox, oy, w * z, h * z);
      }
    }
    ctx.drawImage(this._img, pan.x, pan.y, w * z, h * z);

    // pixel grid
    if (this.showGrid && z >= 6) {
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x++) { ctx.moveTo(Math.round(pan.x + x * z) + 0.5, pan.y); ctx.lineTo(Math.round(pan.x + x * z) + 0.5, pan.y + h * z); }
      for (let y = 0; y <= h; y++) { ctx.moveTo(pan.x, Math.round(pan.y + y * z) + 0.5); ctx.lineTo(pan.x + w * z, Math.round(pan.y + y * z) + 0.5); }
      ctx.stroke();
      // 8px helper lines on 16+ textures
      if (w >= 16) {
        ctx.strokeStyle = 'rgba(255,122,26,0.22)';
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) { ctx.moveTo(Math.round(pan.x + x * z) + 0.5, pan.y); ctx.lineTo(Math.round(pan.x + x * z) + 0.5, pan.y + h * z); }
        for (let y = 0; y <= h; y += 8) { ctx.moveTo(pan.x, Math.round(pan.y + y * z) + 0.5); ctx.lineTo(pan.x + w * z, Math.round(pan.y + y * z) + 0.5); }
        ctx.stroke();
      }
    }
    if (this.mirror) {
      ctx.strokeStyle = 'rgba(79,155,255,0.6)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(pan.x + (w * z) / 2 + 0.5, pan.y - 8); ctx.lineTo(pan.x + (w * z) / 2 + 0.5, pan.y + h * z + 8); ctx.stroke();
      ctx.setLineDash([]);
    }
    // border + hover
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(pan.x - 0.5, pan.y - 0.5, w * z + 1, h * z + 1);
    if (this.hover) {
      const o = Math.floor((this.brush - 1) / 2);
      const size = ['pencil', 'eraser'].includes(this.tool) ? this.brush : 1;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pan.x + (this.hover.x - (size > 1 ? o : 0)) * z, pan.y + (this.hover.y - (size > 1 ? o : 0)) * z, size * z, size * z);
      if (this.tile) {
        // where the pixel really lands inside the texture
        const [hx, hy] = this.wrapXY(this.hover.x, this.hover.y);
        if (hx !== this.hover.x || hy !== this.hover.y) {
          ctx.strokeStyle = 'rgba(255,122,26,.9)';
          ctx.strokeRect(pan.x + (hx - (size > 1 ? o : 0)) * z, pan.y + (hy - (size > 1 ? o : 0)) * z, size * z, size * z);
        }
      }
    }
  }

  _previewColor() { return this.color; }
}
