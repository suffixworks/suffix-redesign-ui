/* Motion on scroll, played once per element as it comes into view (top past 90% of the screen height):
   - blocks: every grid cell in <main> rises 12px and fades in; a cell that is itself a grid of 3+ items
     (a logo wall, a list of stats, a work's text column) hands the motion to its items instead. Items that
     arrive together follow one another 60ms apart (at most 8 steps).
   - pictures: fade in once loaded (chosen from the picture motion options page).
   - headings (H1/H2 and the big type styles, 26px and up, plain text): split into the lines the browser drew
     (word edges via Intl.Segmenter, so Thai never splits inside a letter cluster); each line rises from behind
     an invisible edge, 90ms apart; then the heading goes back to plain text.
   - rows with a rule on top (a grid row with a border-top): the rule draws left to right, then the row's cells
     fade in, without the rise. The drawn rule is a temporary element on <body>, so nothing inside the row changes.
   - labels (the small serif type: a team role, a category, a section label) rise line by line like the headings.
   The head marks <html> with .rvjs (only when motion is allowed) and keeps <main> hidden until this script
   has set up the start state, so nothing flashes; without JS, with reduced motion, or if this script does
   not arrive within 2.5s, everything is simply shown. All content is in the HTML for search engines. */
(function () {
  var html = document.documentElement, main = document.querySelector('main');
  if (!html.classList.contains('rvjs')) return;                 // reduced motion, or the 2.5s fallback fired
  function show() { html.classList.remove('rvjs'); }
  if (!main || !('IntersectionObserver' in window)) return show();

  var STEP = 60, MAX_STEPS = 8, LINE_STEP = 90, RULE_LEAD = 350;
  var SKIP = '.ascii-wrap,.fx-row,.tm-demo,.sr-only,.ink-layer,script,style';
  var kinds = new Map();                                         // element -> {block, pic, lines, rule}
  function mark(el, k) { var o = kinds.get(el) || {}; o[k] = true; kinds.set(el, o); }

  // blocks: outermost grid cells, skipping things with motion of their own (hero ASCII logo, picture-option rows)
  var gridCache = new Map();
  function isGrid(el) {
    if (!el || el === document.body) return false;
    if (!gridCache.has(el)) gridCache.set(el, /grid/.test(getComputedStyle(el).display));
    return gridCache.get(el);
  }
  // rule rows: outermost grids with a rule on top (document order puts a row before anything inside it)
  var ruleRows = new Set();
  [].forEach.call(main.querySelectorAll('*'), function (el) {
    if (el.closest(SKIP) || !isGrid(el) || !el.getClientRects().length) return;
    var cs = getComputedStyle(el);
    if (!(parseFloat(cs.borderTopWidth) > 0) || cs.borderTopStyle === 'none') return;
    for (var a = el.parentElement; a && a !== main; a = a.parentElement) if (ruleRows.has(a)) return;
    ruleRows.add(el); mark(el, 'rule');
    el._bc = el.style.borderTopColor; el._ink = cs.borderTopColor; el._bw = cs.borderTopWidth;
    el.style.borderTopColor = 'transparent';                     // drawn in when the row plays
  });
  function rowOf(el) { for (var a = el.parentElement; a && a !== main; a = a.parentElement) if (ruleRows.has(a)) return a; return null; }

  var chosen = new Set();
  [].forEach.call(main.querySelectorAll('*'), function (el) {
    if (!isGrid(el.parentElement) || ruleRows.has(el) || el.closest(SKIP)) return;
    for (var a = el.parentElement; a && a !== main; a = a.parentElement) if (chosen.has(a)) return;
    if (!el.getClientRects().length) return;                     // not displayed
    if (isGrid(el) && el.children.length >= 3) return;           // its items move instead
    chosen.add(el); el.classList.add('rv'); mark(el, 'block');
    if (rowOf(el)) el.classList.add('rv-fade');                  // inside a rule row: fade only, after the rule
  });

  // pictures: anything of real size except the client logos
  [].forEach.call(main.querySelectorAll('img'), function (img) {
    if (img.closest('.logo-cell,[data-fx]') || img.getBoundingClientRect().width < 120) return;
    img.classList.add('pic'); mark(img, 'pic');
  });

  // headings and labels that rise line by line (labels: the small serif type, e.g. a team role, a category)
  var heads = [];
  [].forEach.call(main.querySelectorAll('h1,h2,.t-display,.t-headline,.t-headline-sm,.t-label,.lbl'), function (el) {
    if (el.closest(SKIP + ',[data-count]') || !el.getClientRects().length || !el.textContent.trim()) return;
    var cs = getComputedStyle(el), label = el.matches('.t-label,.lbl');
    if (!label && parseFloat(cs.fontSize) < 26) return;
    if (!/^(block|list-item|table-cell)$/.test(cs.display)) return;   // inline or flex: lines cannot be stacked inside
    if (![].every.call(el.childNodes, function (n) { return n.nodeType === 3; })) return;   // links, spans: leave as a block
    var o = kinds.get(el);
    if (o && o.block) { delete o.block; el.classList.remove('rv', 'rv-fade'); }
    else { var c = el.parentElement && el.parentElement.closest('.rv'); if (c) c.classList.add('rv-fade'); }
    mark(el, 'lines'); heads.push(el);
  });
  var lang = html.lang || 'en';
  function words(text) {
    if (window.Intl && Intl.Segmenter) { var out = []; for (var s of new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)) out.push(s.segment); return out; }
    return text.split(/(\s+)/);
  }
  function split(el) {
    if (el._orig == null) el._orig = el.textContent;
    el.textContent = '';
    var spans = words(el._orig).map(function (t) { var s = document.createElement('span'); s.textContent = t; el.appendChild(s); return s; });
    var lines = [], top = null;
    spans.forEach(function (s) {
      if (top === null || Math.abs(s.offsetTop - top) > 4) { lines.push(''); top = s.offsetTop; }
      lines[lines.length - 1] += s.textContent;
    });
    el.textContent = '';
    lines.forEach(function (t) {
      var l = document.createElement('span'), i = document.createElement('span');
      l.className = 'rv-l'; i.className = 'rv-li'; i.textContent = t.replace(/\s+$/, '');
      l.appendChild(i); el.appendChild(l);
    });
    el.classList.add('rvl');
  }
  function unsplit(el) { el.classList.remove('rvl', 'rvl-in'); if (el._orig != null) el.textContent = el._orig; }
  heads.forEach(split);
  // a resize before a heading plays would leave its lines wrong: split it again
  var rz;
  window.addEventListener('resize', function () {
    clearTimeout(rz);
    rz = setTimeout(function () { heads.forEach(function (h) { if (kinds.has(h)) { unsplit(h); split(h); } }); }, 150);
  });

  show();                                                        // start state is set; let <main> paint

  function rise(el) {
    [].forEach.call(el.querySelectorAll('.rv-li'), function (li, i) { li.style.setProperty('--d', i * LINE_STEP + 'ms'); });
    void el.offsetWidth;
    el.classList.add('rvl-in');
    setTimeout(function () { unsplit(el); }, el.children.length * LINE_STEP + 900);
  }

  function drawRule(row) {
    var r = row.getBoundingClientRect(), i = document.createElement('i');
    i.className = 'rv-rule'; i.setAttribute('aria-hidden', 'true');
    i.style.cssText = 'left:' + (r.left + window.scrollX) + 'px;top:' + (r.top + window.scrollY) + 'px;width:' + r.width + 'px;height:' + row._bw + ';background:' + row._ink;
    document.body.appendChild(i);
    void i.offsetWidth;
    i.classList.add('in');
    row._drawn = Date.now();
    setTimeout(function () { row.style.borderTopColor = row._bc; i.remove(); }, 700);
  }

  // anything inside a rule row waits until its rule has drawn
  function play(el) {
    var k = kinds.get(el); if (!k) return; kinds.delete(el);
    var row = k.rule ? null : rowOf(el);
    if (row && kinds.has(row)) { io.unobserve(row); play(row); }
    var wait = row && row._drawn ? row._drawn + RULE_LEAD - Date.now() : 0;
    if (wait > 0) setTimeout(function () { run(el, k); }, wait); else run(el, k);
  }
  function run(el, k) {
    if (k.rule) drawRule(el);
    if (k.lines) rise(el);
    if (k.block) {
      el.classList.add('in');
      setTimeout(function () { el.classList.remove('rv', 'in'); }, 750);
    }
    if (k.pic) {
      var go = function () {
        el.classList.add('in');
        setTimeout(function () { el.classList.remove('pic', 'in'); }, 950);
      };
      if (el.complete && el.naturalWidth) go();
      else { el.addEventListener('load', go, { once: true }); el.addEventListener('error', go, { once: true }); }
    }
  }

  // things arriving together play top-to-bottom, left-to-right, a step apart
  function playBatch(list, stagger) {
    list.map(function (el) { return [el, el.getBoundingClientRect()]; })
      .sort(function (a, b) { return Math.round(a[1].top) - Math.round(b[1].top) || a[1].left - b[1].left; })
      .forEach(function (p, i) {
        if (!stagger || !i) return play(p[0]);
        setTimeout(function () { play(p[0]); }, Math.min(i, MAX_STEPS) * STEP);
      });
  }

  var io = new IntersectionObserver(function (es) {
    var now = [], past = [];
    es.forEach(function (e) {
      var top = e.rootBounds ? e.rootBounds.top : 0;
      if (e.isIntersecting) now.push(e.target);
      else if (e.boundingClientRect.bottom <= top) past.push(e.target);   // already scrolled by: just show
      else return;
      io.unobserve(e.target);
    });
    past.forEach(play);
    if (now.length) playBatch(now, true);
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0 });
  kinds.forEach(function (_, el) { io.observe(el); });


  // at the very bottom of the page the last 10% of the screen can never reach the trigger line
  function atEnd() {
    if (!kinds.size) return window.removeEventListener('scroll', atEnd);
    if (window.innerHeight + window.scrollY < document.documentElement.scrollHeight - 4) return;
    var rest = [];
    kinds.forEach(function (_, el) { if (el.getBoundingClientRect().top < window.innerHeight) { io.unobserve(el); rest.push(el); } });
    if (rest.length) playBatch(rest, true);
  }
  window.addEventListener('scroll', atEnd, { passive: true });

  // a jump (an anchor link, a restored scroll position) can carry things from below the screen to above it
  // without the observer ever seeing them cross: show whatever is now above the screen
  var jt = 0;
  function skipped() {
    if (jt) return;
    jt = setTimeout(function () {
      jt = 0;
      var gone = [];
      kinds.forEach(function (_, el) { if (el.getBoundingClientRect().bottom <= 0) gone.push(el); });
      gone.forEach(function (el) { io.unobserve(el); play(el); });
      if (!kinds.size) window.removeEventListener('scroll', skipped);
    }, 120);
  }
  window.addEventListener('scroll', skipped, { passive: true });
  setTimeout(atEnd, 150);
})();
