/* Culture page — an abstract network drawn in ASCII on <canvas>, in the same character language as the
   home logo. A soft, slowly drifting form (a few metaballs) holds the network: nodes sprout from existing
   ones, links draw out toward them, some close loops, and signals hop from node to node along the links.
   Once the network is full, the oldest nodes let go and new ones grow, so it keeps spreading without ever
   filling up. The pointer pulls the form and the growth toward it.
   Links pick their glyph from their direction (- / | \), nodes grow . o O and hubs become @; faint dots
   show the body of the form. Ink and paper come from the page tokens.
   Decorative only: the canvas is aria-hidden. Runs at ~30fps, only while on screen and the tab is visible.
   Under prefers-reduced-motion one finished network is drawn and nothing moves. */
(function () {
  var cv = document.querySelector('canvas.net');
  if (!cv) return;
  var ctx = cv.getContext('2d');
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var css = function (n, d) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d; };
  var INK = css('--color-text', '#0a0a0a'), PAPER = css('--color-surface', '#fff');

  var W, H, cw, ch, cols, rows, font, MAX, grid, alpha;
  var nodes = [], edges = [], pulses = [], t = 0, lastSpawn = 0, lastPulse = 0, pointer = null;
  var blobs = [
    { x: .38, y: .52, r: .20, ax: .10, ay: .10, px: 31, py: 23, o: 0 },
    { x: .62, y: .46, r: .17, ax: .12, ay: .14, px: 41, py: 29, o: 2 },
    { x: .50, y: .55, r: .14, ax: .22, ay: .08, px: 53, py: 37, o: 4 },
    { x: .24, y: .40, r: .10, ax: .08, ay: .16, px: 47, py: 43, o: 1 },
    { x: .78, y: .62, r: .11, ax: .07, ay: .12, px: 59, py: 33, o: 3 }
  ];

  function size() {
    var r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var fs = W < 640 ? 10 : 12;
    font = fs + 'px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
    ctx.font = font; ctx.textBaseline = 'top';
    cw = Math.ceil(ctx.measureText('M').width); ch = Math.round(fs * 1.3);
    cols = Math.floor(W / cw); rows = Math.floor(H / ch);
    grid = new Array(cols * rows); alpha = new Float32Array(cols * rows);
    MAX = Math.max(28, Math.min(150, Math.round(cols * rows / 55)));
  }

  // the form: sum of metaballs in a square space (y scaled by the aspect), drifting slowly
  function field(x, y) {                        // x, y in cells
    var u = x / cols, v = (y / rows) * (H / W), s = 0;
    for (var i = 0; i < blobs.length; i++) {
      var b = blobs[i], bx = b.x + Math.sin(t / b.px + b.o) * b.ax, by = (b.y + Math.cos(t / b.py + b.o) * b.ay) * (H / W);
      var dx = u - bx, dy = v - by; s += (b.r * b.r) / (dx * dx + dy * dy + 1e-4);
    }
    if (pointer) { var px = u - pointer.x / W, py = v - pointer.y / W; s += .012 / (px * px + py * py + 1e-4); }
    return s;
  }

  function dist(a, b) { var dx = (a.x - b.x) * cw / ch, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function addEdge(a, b, now) { edges.push({ a: a, b: b, born: now, die: 0 }); a.deg++; b.deg++; }

  function spawn(now) {
    var live = nodes.filter(function (n) { return !n.die; });
    if (live.length < 4 || (live.length < MAX * .6 && Math.random() < .04)) {
      var c = { x: cols / 2, y: rows / 2 };
      for (var k = 0; k < 40; k++) { var cx = Math.random() * cols, cy = Math.random() * rows; if (field(cx, cy) > field(c.x, c.y)) c = { x: cx, y: cy }; }
      if (!live.some(function (n) { return dist(n, c) < 12; })) { nodes.push({ x: c.x, y: c.y, born: now, die: 0, deg: 0 }); return; }
      if (!live.length) return;
    }
    // parents: few links first; toward the pointer when it is there
    var target = pointer ? { x: pointer.x / cw, y: pointer.y / ch } : null;
    for (var tries = 0; tries < 24; tries++) {
      var p = live[Math.floor(Math.random() * live.length)];
      if (p.deg > 4 && Math.random() < .8) continue;
      if (target && Math.random() < .6) p = live.reduce(function (m, n) { return dist(n, target) < dist(m, target) ? n : m; }, live[0]);
      var ang = target && Math.random() < .5 ? Math.atan2(target.y - p.y, (target.x - p.x) * cw / ch) + (Math.random() - .5) * 1.4 : Math.random() * Math.PI * 2;
      var len = 3 + Math.random() * 9;
      var q = { x: p.x + Math.cos(ang) * len * ch / cw, y: p.y + Math.sin(ang) * len, born: now, die: 0, deg: 0 };
      if (q.x < 1 || q.y < 1 || q.x > cols - 2 || q.y > rows - 2 || field(q.x, q.y) < 1) continue;
      if (live.some(function (n) { return dist(n, q) < 2.6; })) continue;
      nodes.push(q); addEdge(p, q, now);
      // sometimes also link to another close node, so the tree becomes a network
      if (Math.random() < .4) {
        var near = live.filter(function (n) { return n !== p && dist(n, q) < 9; }).sort(function (a, b) { return dist(a, q) - dist(b, q); })[0];
        if (near) addEdge(q, near, now + 250);
      }
      return;
    }
  }

  function retire(now) {
    var live = nodes.filter(function (n) { return !n.die; });
    live.forEach(function (n) { if (field(n.x, n.y) < .8) n.die = now; });     // the form moved away
    if (live.length > MAX) live.sort(function (a, b) { return a.born - b.born; })[0].die = now;
    edges.forEach(function (e) { if (!e.die && (e.a.die || e.b.die)) e.die = now; });
    nodes = nodes.filter(function (n) { return !n.die || now - n.die < 1400; });
    edges = edges.filter(function (e) { return !e.die || now - e.die < 1400; });
  }

  function pulse(now) {
    var ready = edges.filter(function (e) { return !e.die && now - e.born > 700; });
    if (!ready.length) return;
    var e = ready[Math.floor(Math.random() * ready.length)];
    pulses.push({ e: e, from: Math.random() < .5 ? e.a : e.b, start: now, hops: 2 + Math.floor(Math.random() * 4) });
  }

  // ---------- drawing into the character grid ----------
  function put(x, y, c, a) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= cols || y >= rows) return;
    var i = y * cols + x; if (a >= alpha[i]) { alpha[i] = a; grid[i] = c; }
  }
  function glyph(dx, dy) {                       // direction in cells → link glyph
    var a = Math.abs(Math.atan2(dy * ch, dx * cw)) * 180 / Math.PI;
    if (a < 22.5 || a > 157.5) return '-';
    if (a > 67.5 && a < 112.5) return '|';
    return (dx > 0) === (dy < 0) ? '/' : '\\';
  }
  function line(a, b, p, al) {
    var dx = b.x - a.x, dy = b.y - a.y, n = Math.max(Math.abs(dx), Math.abs(dy)), g = glyph(dx, dy);
    for (var s = 1; s < n * p; s++) put(a.x + dx * s / n, a.y + dy * s / n, g, al);
  }
  function fade(o, now) { return o.die ? Math.max(0, 1 - (now - o.die) / 1400) : 1; }

  function draw(now) {
    alpha.fill(0);
    // body of the form: sparse faint dots, a stable pattern per cell
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
      var h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      if (h % 100 < 16) { var f = field(x, y); if (f > 1) put(x, y, f > 2.4 && h % 3 === 0 ? ':' : '.', Math.min(.38, .08 + (f - 1) * .18)); }
    }
    edges.forEach(function (e) {
      var p = Math.min(1, Math.max(0, (now - e.born) / 650));
      if (p > 0) line(e.a, e.b, p, .5 * fade(e, now));
    });
    nodes.forEach(function (n) {
      var age = now - n.born, f = fade(n, now);
      put(n.x, n.y, age < 180 ? '.' : age < 380 ? 'o' : n.deg >= 3 ? '@' : 'O', f);
    });
    pulses = pulses.filter(function (q) {
      var from = q.from, to = q.e.a === from ? q.e.b : q.e.a, len = Math.max(1, dist(from, to));
      var k = (now - q.start) / (len * 55);                       // ~18 cells a second
      if (k >= 1) {
        if (--q.hops <= 0) return false;
        var next = edges.filter(function (e) { return e !== q.e && !e.die && (e.a === to || e.b === to); });
        if (!next.length) return false;
        q.e = next[Math.floor(Math.random() * next.length)]; q.from = to; q.start = now; return true;
      }
      put(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, '*', 1);
      var k2 = Math.max(0, k - 1.2 / len);
      put(from.x + (to.x - from.x) * k2, from.y + (to.y - from.y) * k2, '+', .7);
      return true;
    });
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK; ctx.font = font;
    var ox = (W - cols * cw) / 2, oy = (H - rows * ch) / 2, last = -1;
    for (var i = 0; i < grid.length; i++) {
      var a = alpha[i]; if (a < .02) continue;
      var q = Math.round(a * 10) / 10; if (q !== last) { ctx.globalAlpha = q; last = q; }
      ctx.fillText(grid[i], ox + (i % cols) * cw, oy + Math.floor(i / cols) * ch);
    }
    ctx.globalAlpha = 1;
  }

  function step(now) {
    t = now / 1000;
    // grows quickly while it is small, then settles into a slow turnover
    var live = 0; for (var i = 0; i < nodes.length; i++) if (!nodes[i].die) live++;
    if (now - lastSpawn > (live < MAX * .7 ? 45 : 140)) { lastSpawn = now; spawn(now); retire(now); }
    if (now - lastPulse > 180) { lastPulse = now; pulse(now); }
    draw(now);
  }

  // ---------- running ----------
  size();
  if (reduced) {                                   // one grown network, no motion
    var still = function () { size(); nodes = []; edges = []; pulses = []; t = 0;
      for (var i = 0; i < MAX * 6 && nodes.length < MAX; i++) spawn(-1e6);
      draw(0); };
    still(); window.addEventListener('resize', still); return;
  }
  var visible = false, running = false, lastFrame = 0;
  function loop(now) {
    if (!visible || document.hidden) { running = false; return; }
    if (now - lastFrame > 33) { lastFrame = now; step(now); }
    requestAnimationFrame(loop);
  }
  function kick() { if (!running && visible && !document.hidden) { running = true; requestAnimationFrame(loop); } }
  new IntersectionObserver(function (es) { visible = es[0].isIntersecting; kick(); }).observe(cv);
  document.addEventListener('visibilitychange', kick);
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { var oc = cols, or = rows; size();
    var sx = cols / oc, sy = rows / or; nodes.forEach(function (n) { n.x *= sx; n.y *= sy; }); }, 120); });
  cv.addEventListener('pointermove', function (e) { var r = cv.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top }; });
  cv.addEventListener('pointerleave', function () { pointer = null; });
})();
