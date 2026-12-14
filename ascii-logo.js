/* SUFF/X — embossed ASCII logo on <canvas>.
   The logo faces the viewer and stands up like a pressed, rounded relief.
   A point light glides back and forth across it; moving the pointer over the hero takes the light,
   leaving hands it back. Each character cell is shaded from the relief's surface normal
   (diffuse + specular highlight); a thin side wall gives it depth, and the pointer tilts the
   wall (the logo leans toward it) while also carrying the light.
   opts.onLight(x, y, fx) reports the light (canvas px, fx = 0…1 across) so the page can follow it.
   Decorative only: the canvas is aria-hidden and holds no text Google can read.
   Every screen shows the full SUFFIX logo, centred; narrow screens use smaller cells to keep it legible.
   The glide stops after IDLE ms without pointer movement (saves CPU/battery) and starts again on
   the next move. Pauses when off screen or in a hidden tab. Under prefers-reduced-motion the light does not move
   by itself; it still follows the pointer. */
(function () {
  var RAMP = '.,-~:;=!*#$@';
  var VARIANTS = {
    full: { src: '/suffix-redesign-ui/img/logo-full.png', frac: 0.86 },
    mark: { src: '/suffix-redesign-ui/img/logo-mark.png', frac: 0.62 }
  };
  var IDLE = 20000;              // ms of no pointer movement before the light stops gliding on its own
  var SX = 3, SY = 5;            // mask samples per character cell (cells are ~0.62 as wide as tall)

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }

  // tight box around the dark (logo) pixels, so the PNG's padding does not count
  function bounds(img) {
    var c = document.createElement('canvas'), W = 400, H = Math.round(400 * img.naturalHeight / img.naturalWidth);
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.drawImage(img, 0, 0, W, H);
    var d = x.getImageData(0, 0, W, H).data, x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {
      var o = (j * W + i) * 4;
      if ((d[o + 3] / 255) * (1 - (d[o] + d[o + 1] + d[o + 2]) / 765) > 0.4) {
        if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
      }
    }
    return { x: x0 / W, y: y0 / H, w: (x1 - x0 + 1) / W, h: (y1 - y0 + 1) / H };
  }

  function AsciiLogo(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts || {};
    this.ink = this.opts.ink || '#0a0a0a';
    this.images = {};
    this.visible = true;
    this.t = 0;                   // sweep clock (s); only runs while the pointer is away
    this.active = performance.now(); // last pointer activity (or page start)
    this.pointer = null;          // pointer position in canvas px, or null
    this.light = null;            // current light {x, y}; eases toward its target
    this.ext = null;              // extrusion (px): the face is lifted toward the viewer by this much
    this.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.tick = this.tick.bind(this);
  }

  AsciiLogo.prototype.start = function () {
    var self = this;
    var fontReady = document.fonts && document.fonts.load ? document.fonts.load("10px 'SUFFIX Helvetica'").catch(function () {}) : Promise.resolve();
    return fontReady.then(function () {
      self.layout();
      window.addEventListener('resize', function () { self.layout(); });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { self.visible = es[0].isIntersecting; self.kick(); }).observe(self.canvas);
      }
      document.addEventListener('visibilitychange', function () { self.kick(); });
      self.bindPointer();
    });
  };

  AsciiLogo.prototype.variantFor = function () { return 'full'; };

  AsciiLogo.prototype.ensureImage = function (name) {
    var self = this;
    if (self.images[name]) return Promise.resolve(self.images[name]);
    return loadImage(VARIANTS[name].src).then(function (img) {
      self.images[name] = { img: img, box: bounds(img) };
      return self.images[name];
    });
  };

  AsciiLogo.prototype.layout = function () {
    var self = this;
    var w = this.canvas.parentElement.clientWidth;
    var name = this.variantFor(w);
    this.ensureImage(name).then(function (im) {
      var v = VARIANTS[name], box = im.box;
      var fs = w < 640 ? 5 : (w >= 1200 ? 10 : 8);
      var cw = Math.round(fs * 0.62 * 10) / 10;
      var cols = Math.max(20, Math.floor(w / cw));
      var lw = cols * cw * v.frac;
      var lh = lw * (box.h * im.img.naturalHeight) / (box.w * im.img.naturalWidth);
      var pad = 4;
      var rows = Math.ceil(lh / fs) + pad * 2;
      var h = rows * fs;
      var x0 = (w - cols * cw) / 2;

      // 1 · coverage per cell from a mask drawn at SX×SY samples per cell
      var mc = document.createElement('canvas'), MW = cols * SX, MH = rows * SY;
      mc.width = MW; mc.height = MH;
      var mx = mc.getContext('2d');
      var sx = MW / (cols * cw), sy = MH / h;           // px → mask samples
      var lx = (w - lw) / 2 - x0, ly = (h - lh) / 2;
      var iw = im.img.naturalWidth, ih = im.img.naturalHeight;
      mx.drawImage(im.img, box.x * iw, box.y * ih, box.w * iw, box.h * ih, lx * sx, ly * sy, lw * sx, lh * sy);
      var md = mx.getImageData(0, 0, MW, MH).data;
      var n = cols * rows, inside = new Uint8Array(n), i, j, a, b;
      for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
        var cov = 0;
        for (b = 0; b < SY; b++) for (a = 0; a < SX; a++) {
          var o = ((j * SY + b) * MW + i * SX + a) * 4;
          cov += (md[o + 3] / 255) * (1 - (md[o] + md[o + 1] + md[o + 2]) / 765);
        }
        inside[j * cols + i] = cov / (SX * SY) > 0.42 ? 1 : 0;
      }

      // 2 · distance to the edge (px, two-pass chamfer with the cell's real width and height)
      var D = new Float32Array(n), dd = Math.hypot(cw, fs), INF = 1e9;
      for (i = 0; i < n; i++) D[i] = inside[i] ? INF : 0;
      function relax(k, k2, c) { if (D[k2] + c < D[k]) D[k] = D[k2] + c; }
      for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
        var k = j * cols + i; if (!D[k]) continue;
        if (i > 0) relax(k, k - 1, cw); else D[k] = Math.min(D[k], cw);
        if (j > 0) { relax(k, k - cols, fs); if (i > 0) relax(k, k - cols - 1, dd); if (i < cols - 1) relax(k, k - cols + 1, dd); }
        else D[k] = Math.min(D[k], fs);
      }
      for (j = rows - 1; j >= 0; j--) for (i = cols - 1; i >= 0; i--) {
        var k3 = j * cols + i; if (!D[k3]) continue;
        if (i < cols - 1) relax(k3, k3 + 1, cw);
        if (j < rows - 1) { relax(k3, k3 + cols, fs); if (i < cols - 1) relax(k3, k3 + cols + 1, dd); if (i > 0) relax(k3, k3 + cols - 1, dd); }
      }

      // 3 · rounded ("pillow") height: a quarter circle from the edge up to the stroke's middle
      var maxD = 0;
      for (i = 0; i < n; i++) if (D[i] > maxD) maxD = D[i];
      var B = Math.max(fs, maxD * 0.95), H0 = B * 0.9;
      var Hf = new Float32Array(n);
      for (i = 0; i < n; i++) if (inside[i]) { var u = Math.min(1, D[i] / B); Hf[i] = H0 * Math.sqrt(1 - (1 - u) * (1 - u)); }

      // 4 · surface normals from the height field (screen space: x right, y down, z toward the viewer)
      var NX = new Float32Array(n), NY = new Float32Array(n), NZ = new Float32Array(n);
      for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
        var q = j * cols + i; if (!inside[q]) continue;
        var hl = i > 0 ? Hf[q - 1] : 0, hr = i < cols - 1 ? Hf[q + 1] : 0;
        var hu = j > 0 ? Hf[q - cols] : 0, hd = j < rows - 1 ? Hf[q + cols] : 0;
        var gx = -(hr - hl) / (2 * cw), gy = -(hd - hu) / (2 * fs), gl = Math.hypot(gx, gy, 1);
        NX[q] = gx / gl; NY[q] = gy / gl; NZ[q] = 1 / gl;
      }

      var dpr = Math.min(2, window.devicePixelRatio || 1);
      self.canvas.style.height = h + 'px';
      self.canvas.width = Math.round(w * dpr);
      self.canvas.height = Math.round(h * dpr);
      self.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      self.g = { fs: fs, cw: cw, cols: cols, rows: rows, w: w, h: h, x0: x0, inside: inside, H: Hf, H0: H0,
                 NX: NX, NY: NY, NZ: NZ, Lz: Math.max(110, w * 0.2), cx: w / 2, cy: h / 2 };
      self.atlas = self.buildAtlas(fs, cw, dpr);
      if (!self.light) self.light = self.sweep(0);
      if (!self.ext) self.ext = self.extFor(null);
      if (self.reduced && !self.pointer) self.light = { x: w * 0.3, y: -h * 0.1 };
      self.draw();
      self.kick();
    });
  };

  // where the light sits on its own: a slow back-and-forth glide across the logo, slightly arcing
  AsciiLogo.prototype.sweep = function (t) {
    var g = this.g, p = t * Math.PI * 2 / 9;
    return { x: g.w / 2 - Math.cos(p) * g.w * 0.62, y: g.h * 0.28 - Math.sin(p * 2) * g.h * 0.22 };
  };

  // how far the side walls reach: resting view from slightly above-left; the pointer tilts it
  AsciiLogo.prototype.extFor = function (p) {
    var g = this.g, dx = 0.35, dy = 0.45;
    if (p) { dx = Math.max(-1, Math.min(1, (g.cx - p.x) / (g.w * 0.5))); dy = Math.max(-1, Math.min(1, (g.cy - p.y) / (g.h * 0.9))); }
    return { x: dx * g.cw * 3.2, y: dy * g.fs * 2.2 };
  };

  AsciiLogo.prototype.frame = function () {
    var g = this.g, L = this.light, E = this.ext, cols = g.cols, rows = g.rows, out = new Int8Array(cols * rows);
    var Lz = g.Lz, inside = g.inside, Hf = g.H;
    var el = Math.hypot(E.x, E.y) || 1, ewx = E.x / el, ewy = E.y / el;
    var steps = Math.max(1, Math.ceil(Math.max(Math.abs(E.x) / g.cw, Math.abs(E.y) / g.fs)));
    for (var j = 0; j < rows; j++) {
      var py = (j + 0.5) * g.fs;
      for (var i = 0; i < cols; i++) {
        var q = j * cols + i, px = g.x0 + (i + 0.5) * g.cw;
        var vx = L.x - px, vy = L.y - py;
        if (inside[q]) {
          // top face: diffuse + specular glint from the light
          var vz = Lz - Hf[q], vl = Math.hypot(vx, vy, vz);
          var lx = vx / vl, ly = vy / vl, lz = vz / vl;
          var nx = g.NX[q], ny = g.NY[q], nz = g.NZ[q];
          var diff = Math.max(0, nx * lx + ny * ly + nz * lz);
          var hz = lz + 1, hl = Math.hypot(lx, ly, hz);
          var spec = Math.pow(Math.max(0, (nx * lx + ny * ly + nz * hz) / hl), 22);
          var I = 0.24 + 0.5 * diff + 0.8 * spec;
          out[q] = 3 + Math.min(8, Math.floor(Math.max(0, I) * 9));        // never blank: the logo always reads
          continue;
        }
        // side wall: this cell sits between the face and where the face would be pushed back along E
        out[q] = -1;
        for (var t = 1; t <= steps; t++) {
          var si = Math.floor((px - E.x * t / steps - g.x0) / g.cw), sj = Math.floor((py - E.y * t / steps) / g.fs);
          if (si >= 0 && sj >= 0 && si < cols && sj < rows && inside[sj * cols + si]) {
            var r = Math.hypot(vx, vy) || 1;
            var wl = Math.max(0, (ewx * vx + ewy * vy) / r);              // wall faces the light?
            out[q] = wl > 0.6 ? 2 : wl > 0.25 ? 1 : 0;
            break;
          }
        }
      }
    }
    return out;
  };

  AsciiLogo.prototype.buildAtlas = function (fs, cw, dpr) {
    var c = document.createElement('canvas'), aw = Math.ceil(cw * dpr), ah = Math.ceil(fs * dpr);
    c.width = aw * RAMP.length; c.height = ah;
    var x = c.getContext('2d');
    x.scale(dpr, dpr);
    x.fillStyle = this.ink;
    x.font = fs + "px 'SUFFIX Helvetica', 'Helvetica Neue', Helvetica, Arial, sans-serif";
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (var i = 0; i < RAMP.length; i++) x.fillText(RAMP[i], (i + 0.5) * aw / dpr, fs * 0.55);
    return { c: c, aw: aw, ah: ah };
  };

  AsciiLogo.prototype.draw = function () {
    if (!this.g) return;
    var g = this.g, ctx = this.ctx, out = this.frame(), A = this.atlas, cols = g.cols;
    ctx.clearRect(0, 0, g.w, g.h);
    for (var q = 0; q < out.length; q++) {
      var c = out[q]; if (c < 0) continue;
      ctx.drawImage(A.c, c * A.aw, 0, A.aw, A.ah, g.x0 + (q % cols) * g.cw, Math.floor(q / cols) * g.fs, g.cw, g.fs);
    }
    if (this.opts.onLight) this.opts.onLight(this.light.x, this.light.y, Math.max(0, Math.min(1, this.light.x / g.w)));
    if (this.opts.onAngle) {   // light direction around the logo's centre, in degrees
      var deg = Math.atan2(g.cy - this.light.y, this.light.x - g.cx) * 180 / Math.PI;
      this.opts.onAngle(Math.round((deg + 360) % 360));
    }
  };

  AsciiLogo.prototype.idle = function () { return !this.pointer && performance.now() - this.active > IDLE; };
  AsciiLogo.prototype.running = function () { return this.visible && !document.hidden && (!this.reduced || !!this.pointer) && !this.idle(); };

  AsciiLogo.prototype.kick = function () {
    if (this.running() && !this.raf) { this.last = 0; this.acc = 0; this.raf = requestAnimationFrame(this.tick); }
  };

  AsciiLogo.prototype.tick = function (now) {
    this.raf = null;
    if (!this.running() || !this.g) { if (this.g && this.idle()) this.draw(); return; }
    var dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now; this.acc += dt;
    if (!this.pointer) this.t += dt;
    var target = this.pointer || this.sweep(this.t);
    var k = this.reduced ? 1 : 1 - Math.exp(-dt * (this.pointer ? 9 : 3));
    this.light.x += (target.x - this.light.x) * k;
    this.light.y += (target.y - this.light.y) * k;
    var et = this.extFor(this.pointer);
    this.ext.x += (et.x - this.ext.x) * k;
    this.ext.y += (et.y - this.ext.y) * k;
    if (this.acc >= 1 / 30) { this.acc = 0; this.draw(); }
    this.raf = requestAnimationFrame(this.tick);
  };

  // the whole hero is the touch area, so the light follows the pointer over the title too
  AsciiLogo.prototype.bindPointer = function () {
    var self = this, c = this.canvas, area = c.closest('.hero') || c.parentElement;
    area.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      self.pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      self.active = performance.now();
      self.kick();
    });
    function leave() { self.pointer = null; self.active = performance.now(); self.kick(); }   // the glide picks up from where the light is
    area.addEventListener('pointerleave', leave);
    area.addEventListener('pointercancel', leave);
  };

  window.AsciiLogo = AsciiLogo;
})();
