/* Count-up for any [data-count] group: each .cnt counts from 0 to data-n, each .bar grows with it
   (bar i follows counter i + 1, the first counter being the total). Runs once per group, when its
   top has been scrolled up past 60% of the screen height, so it starts while you are looking at it. Final values are in the HTML; nothing moves under prefers-reduced-motion. */
(function () {
  var groups = [].slice.call(document.querySelectorAll('[data-count]'));
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!groups.length || reduced || !('IntersectionObserver' in window)) return;
  var ease = function (x) { return 1 - Math.pow(1 - x, 4); };

  function run(cnts, bars) {
    var t0 = performance.now(), dur = 1600, gap = 90;
    (function step(now) {
      var done = true;
      cnts.forEach(function (el, i) {
        var p = Math.min(1, Math.max(0, (now - t0 - i * gap) / dur)), k = ease(p);
        el.textContent = String(Math.round((parseInt(el.dataset.n, 10) || 0) * k));
        var bar = bars[i - (cnts.length - bars.length)];
        if (bar) bar.style.setProperty('--p', k.toFixed(4));
        if (p < 1) done = false;
      });
      if (!done) requestAnimationFrame(step);
    })(t0);
  }

  groups.forEach(function (g) {
    var cnts = [].slice.call(g.querySelectorAll('.cnt'));
    var bars = [].slice.call(g.querySelectorAll('.bar'));
    cnts.forEach(function (el) { el.textContent = '0'; });
    bars.forEach(function (b) { b.style.setProperty('--p', '0'); });
    var io = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { io.disconnect(); run(cnts, bars); }
    }, { rootMargin: '0px 0px -40% 0px', threshold: 0 });
    io.observe(g);
  });
})();
