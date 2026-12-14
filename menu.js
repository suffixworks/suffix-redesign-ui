/* Hamburger menu: full-screen overlay under the sticky header.
   Esc or a link closes it; the page behind is inert while it is open. */
(function () {
  var btn = document.querySelector('.burger');
  var menu = document.getElementById('menu');
  var header = document.querySelector('.site-header');
  var behind = [document.querySelector('main'), document.querySelector('footer')];
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var timer;

  function setHeaderHeight() {
    document.documentElement.style.setProperty('--hh', header.offsetHeight + 'px');
  }
  function labels(open) {
    var th = document.documentElement.lang === 'th';
    btn.setAttribute('aria-label', open ? (th ? 'ปิดเมนู' : 'Close menu') : (th ? 'เปิดเมนู' : 'Open menu'));
  }

  function open() {
    clearTimeout(timer);
    setHeaderHeight();
    menu.hidden = false;
    requestAnimationFrame(function () { menu.classList.add('is-open'); });
    btn.setAttribute('aria-expanded', 'true');
    labels(true);
    document.body.classList.add('menu-open');
    behind.forEach(function (el) { if (el) el.inert = true; });
    var first = menu.querySelector('a');
    if (first) first.focus({ preventScroll: true });
  }

  function close(returnFocus) {
    menu.classList.remove('is-open');
    btn.setAttribute('aria-expanded', 'false');
    labels(false);
    document.body.classList.remove('menu-open');
    behind.forEach(function (el) { if (el) el.inert = false; });
    timer = setTimeout(function () { menu.hidden = true; }, reduced ? 0 : 220);
    if (returnFocus) btn.focus();
  }

  btn.addEventListener('click', function () {
    btn.getAttribute('aria-expanded') === 'true' ? close(true) : open();
  });
  menu.addEventListener('click', function (e) {
    if (e.target.closest('a')) close(false);
  });
  document.addEventListener('keydown', function (e) {
    if (btn.getAttribute('aria-expanded') !== 'true') return;
    if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
    if (e.key === 'Tab') {
      var links = menu.querySelectorAll('a');
      var last = links[links.length - 1];
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); btn.focus(); }
      else if (e.shiftKey && document.activeElement === btn) { e.preventDefault(); last.focus(); }
    }
  });
  document.querySelectorAll('.lang button').forEach(function (b) {
    b.addEventListener('click', function () { labels(btn.getAttribute('aria-expanded') === 'true'); });
  });
  window.addEventListener('resize', setHeaderHeight);
  setHeaderHeight();
  labels(false);
})();
