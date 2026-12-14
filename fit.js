/* Full-width titles: every [data-fit] heading gets the font-size at which its widest line (.fit,
   an inline-block that does not wrap) exactly fills the column. Used by the home hero title and the
   footer CTA. The CSS vw size is the no-JS fallback. */
(function () {
  var els = [].slice.call(document.querySelectorAll('[data-fit]'));
  if (!els.length) return;
  function size(el) {
    var fit = el.querySelector('.fit');
    if (!fit) return;
    var cs = getComputedStyle(el);
    var avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    el.style.fontSize = '100px';
    var w = fit.getBoundingClientRect().width;
    if (w > 0) el.style.fontSize = (100 * avail / w).toFixed(2) + 'px';
  }
  function all() { els.forEach(size); }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(all);
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(function (es) { es.forEach(function (e) { size(e.target); }); });
    els.forEach(function (el) { ro.observe(el); });
  } else window.addEventListener('resize', all);
})();
