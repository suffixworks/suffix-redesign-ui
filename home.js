/* Home page: (1) header is white-on-black while it sits over the black hero, normal once scrolled past;
   the hero title fit is in fit.js and the Overall count-up in count.js. */
(function () {
  var hero = document.getElementById('hero');
  var header = document.querySelector('.site-header');
  if (!hero || !header) return;

  var ticking = false;
  function update() {
    ticking = false;
    header.classList.toggle('on-dark', hero.getBoundingClientRect().bottom > header.offsetHeight);
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
  // Title fit: fit.js. Overall count-up: count.js.
})();
