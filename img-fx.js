/* Picture motion options page only. Each section (data-fx) plays its effect on both pictures when the row
   passes 90% of the screen height, once; Replay plays it again. CSS holds the start and end states;
   this script adds the overlays some effects need (strips, curtain, ASCII cells) and runs the ASCII one. */
(function () {
  var secs = [].slice.call(document.querySelectorAll('[data-fx]'));
  if (!secs.length) return;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var G = '#%@*+=-:/\\|<>', CELL = 14;
  var css = function (n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); };

  function setup(sec) {
    var fx = sec.dataset.fx;
    [].forEach.call(sec.querySelectorAll('.ph'), function (ph) {
      var old = ph.querySelector('.fx-o'); if (old) old.remove();
      var o;
      if (fx === 'strips') {
        // two strips per grid column the picture spans, so a seam always falls on the column line
        var colW = document.body.clientWidth / (parseInt(css('--cols'), 10) || 4);
        var n = Math.max(1, Math.round(ph.parentElement.offsetWidth / colW)) * 2;
        o = document.createElement('div'); o.className = 'fx-o fx-strips';
        for (var i = 0; i < n; i++) { var s = document.createElement('i'); s.style.transitionDelay = i * 70 + 'ms'; o.appendChild(s); }
      } else if (fx === 'curtain') {
        o = document.createElement('div'); o.className = 'fx-o fx-curtain';
      } else if (fx === 'glyphs') {
        o = document.createElement('canvas'); o.className = 'fx-o fx-glyphs';
      }
      if (!o) return;
      o.setAttribute('aria-hidden', 'true'); ph.appendChild(o);
      if (fx === 'glyphs') cover(o);
    });
  }

  function ctx(c) {
    var ph = c.parentElement, w = ph.clientWidth, h = ph.clientHeight, dpr = window.devicePixelRatio || 1;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    var x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { x: x, w: w, h: h };
  }
  function cover(c) { var k = ctx(c); k.x.fillStyle = css('--color-surface') || '#fff'; k.x.fillRect(0, 0, k.w, k.h); }

  // every cell clears at its own random moment within 0.7s, flickering a glyph for 0.18s first
  function dissolve(c) {
    var k = ctx(c), x = k.x, nx = Math.ceil(k.w / CELL), ny = Math.ceil(k.h / CELL), N = nx * ny, t0 = new Float32Array(N);
    for (var i = 0; i < N; i++) t0[i] = Math.random() * 700;
    var bg = css('--color-surface') || '#fff', ink = css('--color-text') || '#000', begin = performance.now();
    x.font = '11px ui-monospace, Menlo, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    (function frame(now) {
      var t = now - begin; x.clearRect(0, 0, k.w, k.h);
      for (var i = 0; i < N; i++) {
        var d = t - t0[i]; if (d >= 180) continue;
        var cx = (i % nx) * CELL, cy = Math.floor(i / nx) * CELL;
        x.fillStyle = bg; x.fillRect(cx, cy, CELL, CELL);
        if (d > 0) { x.globalAlpha = .55; x.fillStyle = ink; x.fillText(G.charAt((Math.random() * G.length) | 0), cx + CELL / 2, cy + CELL / 2 + .5); x.globalAlpha = 1; }
      }
      if (t < 900) requestAnimationFrame(frame); else x.clearRect(0, 0, k.w, k.h);
    })(begin);
  }

  function play(sec) {
    sec.classList.remove('go', 'in');
    setup(sec);
    void sec.offsetWidth;                                  // commit the start state before moving
    sec.classList.add('go', 'in');
    if (sec.dataset.fx === 'glyphs') [].forEach.call(sec.querySelectorAll('.fx-glyphs'), dissolve);
  }

  if (reduced || !('IntersectionObserver' in window)) { secs.forEach(function (s) { s.classList.add('in'); }); return; }
  secs.forEach(setup);
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target); play(e.target.closest('[data-fx]'));
    });
  }, { rootMargin: '0px 0px -10% 0px' });
  secs.forEach(function (s) {
    io.observe(s.querySelector('.fx-row'));
    s.querySelector('.fx-replay').addEventListener('click', function () {
      play(s); s.querySelector('.fx-row').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  });
})();
