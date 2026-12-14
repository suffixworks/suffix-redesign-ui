/* Text motion options page only. Each section (data-tm) plays its option once when it passes 90% of the
   screen height; Replay plays it again. The heading is split into the lines the browser actually drew
   (word by word with Intl.Segmenter, so Thai splits at word edges, never inside a letter cluster), each line
   gets a clipping box, and after the motion the heading goes back to its plain text so it can reflow.
   CSS holds the start state (.tm-on without .in) and the transitions (.go); --d is each item's delay.
   Reduced motion or no JS: nothing is touched and the text is simply there. */
(function () {
  var secs = [].slice.call(document.querySelectorAll('[data-tm]'));
  if (!secs.length) return;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lang = document.documentElement.lang || 'en', KEY = 'tm-seen';
  var LINE_MODES = { lines: 1, track: 1, wipe: 1, mix: 1, once: 1 };

  function segments(text) {
    if (window.Intl && Intl.Segmenter) {
      var out = [], it = new Intl.Segmenter(lang, { granularity: 'word' }).segment(text);
      for (var s of it) out.push(s.segment);
      return out;
    }
    return text.split(/(\s+)/);
  }

  function split(el) {
    if (!el._orig) el._orig = el.textContent;
    var text = el._orig;
    el.textContent = '';
    var spans = segments(text).map(function (t) { var s = document.createElement('span'); s.textContent = t; el.appendChild(s); return s; });
    var lines = [], top = null;
    spans.forEach(function (s) {
      var y = s.offsetTop;
      if (top === null || Math.abs(y - top) > 4) { lines.push(''); top = y; }
      lines[lines.length - 1] += s.textContent;
    });
    el.textContent = '';
    return lines.map(function (t) {
      var l = document.createElement('span'), i = document.createElement('span');
      l.className = 'tm-l'; i.className = 'tm-li'; i.textContent = t.replace(/\s+$/, '');
      l.appendChild(i); el.appendChild(l);
      return i;
    });
  }
  function unsplit(el) { if (el._orig) el.textContent = el._orig; }

  // prep: start state only (text hidden, lines split); run: switch transitions on and go to the end state
  function prep(sec) {
    var k = sec.dataset.tm, h = sec.querySelector('.tm-h'), rows = [].slice.call(sec.querySelectorAll('.tm-row'));
    clearTimeout(sec._t);
    sec.classList.remove('tm-on', 'go', 'in');
    unsplit(h);
    var items = [], d = 0;
    function at(el, ms) { el.style.setProperty('--d', ms + 'ms'); items.push(el); }

    if (LINE_MODES[k]) {
      var ls = split(h), step = k === 'wipe' ? 140 : k === 'track' ? 0 : 90;
      ls.forEach(function (li, i) { at(li, i * step); });
      d = (ls.length - 1) * step + (k === 'track' ? 500 : 350);
    } else {
      at(h, 0); d = k === 'now' ? 60 : 250;
    }
    var rowStep = k === 'rule' || k === 'mix' || k === 'once' ? 140 : k === 'wipe' ? 120 : 60;
    rows.forEach(function (r, i) { at(r, d + i * rowStep); });

    sec.classList.add('tm-on');
    sec._items = items; sec._total = d + rows.length * rowStep + 1400;
  }
  function play(sec) {
    if (!sec.classList.contains('tm-on')) prep(sec);
    var h = sec.querySelector('.tm-h'), items = sec._items;
    void sec.offsetWidth;                              // start state painted before transitions switch on
    sec.classList.add('go');
    setTimeout(function () { sec.classList.add('in'); }, 20);   // not rAF: it pauses in background tabs
    sec._t = setTimeout(function () {
      sec.classList.remove('tm-on', 'go', 'in');
      items.forEach(function (el) { el.style.removeProperty('--d'); });
      unsplit(h);
    }, sec._total);
  }

  var once = document.querySelector('[data-tm=once]'), seen = false;
  try { seen = sessionStorage.getItem(KEY) === '1'; } catch (e) {}
  function status() {
    var st = once && once.querySelector('.tm-status');
    if (st) st.textContent = seen ? st.dataset.seen : st.dataset.first;
  }
  status();

  secs.forEach(function (sec) {
    var b = sec.querySelector('.tm-replay');
    if (b) { if (reduced) b.disabled = true; else b.addEventListener('click', function () { prep(sec); play(sec); }); }
  });
  if (once) {
    once.querySelector('.tm-reload').addEventListener('click', function () { location.reload(); });
    once.querySelector('.tm-forget').addEventListener('click', function () {
      try { sessionStorage.removeItem(KEY); } catch (e) {}
      seen = false; status();
    });
  }
  if (reduced || !('IntersectionObserver' in window)) return;

  // watch the demo block (not the whole section, whose title row comes first) and play its section
  secs.forEach(function (s) { s.querySelector('.tm-demo')._sec = s; });
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      var sec = e.target._sec;
      if (sec === once) {
        if (seen) return;
        try { sessionStorage.setItem(KEY, '1'); } catch (x) {}
      }
      play(sec);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0 });
  secs.forEach(function (s) { if (!(s === once && seen)) prep(s); io.observe(s.querySelector('.tm-demo')); });
  // a resize while waiting would leave the split lines wrong: re-split the ones not yet played
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () {
    secs.forEach(function (s) { if (s.classList.contains('tm-on') && !s.classList.contains('go')) prep(s); });
  }, 150); });
})();
