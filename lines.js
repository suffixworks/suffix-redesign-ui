/* Column lines stop only where they would cross letters.
   For every grid cell (an item of a grid or subgrid) whose text actually crosses a column line, a plain
   block in the colour of the area is laid under the cell: across its content width, and down/up through
   the gaps to the neighbouring cell or the nearest rule, so the line stops for the whole cell and no
   short pieces are left in between. Cells whose letters stay clear of the lines are left alone.
   A cell holding a picture is always covered, so no line shows in the space around it.
   Covers sit at z-index -1 inside whatever paints the lines (page, footer, menu), so they are under the
   text and over the lines. Without JS the lines simply run through. */
(function () {
  var COLS = function () { return parseInt(getComputedStyle(document.documentElement).getPropertyValue('--cols'), 10) || 4; };
  var layers = [];

  // reveal.js lifts blocks 12px while they fade in; measure where they will rest, not where they are now
  function shiftY(el) {
    var y = 0;
    for (var a = el; a && a.nodeType === 1 && a !== document.body; a = a.parentElement)
      if (a.classList.contains('rv')) { var t = getComputedStyle(a).transform; if (t && t !== 'none') y += new DOMMatrixReadOnly(t).m42; }
    return y;
  }
  function box(el) {
    var r = el.getBoundingClientRect(), y = shiftY(el);
    return y ? { left: r.left, right: r.right, width: r.width, height: r.height, top: r.top - y, bottom: r.bottom - y } : r;
  }

  function linesPainter(el) {
    // the first ancestor that paints anything decides: column lines (repeating gradient) or a solid fill
    for (var a = el; a && a.nodeType === 1; a = a.parentElement) {
      var cs = getComputedStyle(a);
      if (/gradient/.test(cs.backgroundImage) && cs.backgroundRepeat !== 'no-repeat') return a;
      if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') return null;
    }
    return null;
  }
  function isGrid(el) { return el && /grid/.test(getComputedStyle(el).display); }
  function cellOf(el) {
    for (var a = el; a && a !== document.body; a = a.parentElement) if (isGrid(a.parentElement)) return a;
    return el;
  }
  function overlaps(a, b) { return a.left < b.right - 1 && a.right > b.left + 1; }
  function hasRule(el, side) { return parseFloat(getComputedStyle(el)['border' + side + 'Width']) > 0; }

  // a neighbour the cover may run straight through: plain text across the same columns or wider,
  // with no rule on the side facing the cell, no columns of its own and no picture
  function passable(s, bx, dir) {
    var r = box(s);
    return r.left <= bx.left + 1 && r.right >= bx.right - 1 && !isGrid(s) &&
      !hasRule(s, dir < 0 ? 'Bottom' : 'Top') && !s.querySelector('img,canvas,video,iframe') && !/^(IMG|CANVAS|VIDEO|IFRAME|FIGURE)$/.test(s.tagName);
  }

  // how far the cover may run up (dir -1) or down (dir 1): through plain neighbours (a label above a
  // title, say) to the next neighbour that has structure of its own, else out through wrappers to the
  // edge of the grid row (.g), a rule, or the painter itself. A row with nothing after it (the last row
  // of a section) does not stop the cover: it runs on through the section's padding to whatever comes
  // next (the next section, the footer), so no piece of line is left below the cell.
  function sibling(el, dir) {
    for (var s = dir < 0 ? el.previousElementSibling : el.nextElementSibling; s; s = dir < 0 ? s.previousElementSibling : s.nextElementSibling)
      if (box(s).height && !/^(SCRIPT|STYLE)$/.test(s.tagName) && !s.classList.contains('ink-layer') && !s.classList.contains('rv-rule')) return true;
    return false;
  }
  function reach(cell, painter, dir) {
    var bx = box(cell), edge = dir < 0 ? bx.top : bx.bottom, node = cell, pastRow = false;
    if (hasRule(cell, dir < 0 ? 'Top' : 'Bottom')) return edge;
    while (node && node !== painter) {
      var p = node.parentElement, kids = [].slice.call(p.children), i = kids.indexOf(node), stop = null;
      for (var k = i + dir; k >= 0 && k < kids.length; k += dir) {
        var s = kids[k], r = box(s);
        if (!r.height || !overlaps(r, bx) || (dir < 0 ? r.bottom > edge + 1 : r.top < edge - 1)) continue;
        if (!pastRow && passable(s, bx, dir)) { edge = dir < 0 ? r.top : r.bottom; continue; }
        stop = dir < 0 ? r.bottom : r.top; break;
      }
      if (stop !== null) return stop;
      var pr = box(p), pcs = getComputedStyle(p);
      if (p === painter || hasRule(p, dir < 0 ? 'Top' : 'Bottom'))
        return dir < 0 ? pr.top + parseFloat(pcs.borderTopWidth) : pr.bottom - parseFloat(pcs.borderBottomWidth);
      if (p.classList.contains('g') && !pastRow) {
        edge = dir < 0 ? pr.top : pr.bottom;
        if (sibling(p, dir)) return edge;
        pastRow = true;
      }
      node = p;
    }
    return edge;
  }

  function run() {
    layers.forEach(function (l) { l.remove(); }); layers = [];
    var cols = COLS(), seen = new Set(), jobs = [];
    var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n, range = document.createRange();
    while ((n = tw.nextNode())) {
      if (!n.data.trim()) continue;
      var el = n.parentElement; if (!el || el.closest('script,style,.sr-only,.ink-layer')) continue;
      var cell = cellOf(el); if (seen.has(cell)) continue;
      var painter = linesPainter(el); if (!painter) continue;
      var pb = box(painter), xs = [];
      for (var k = 1; k < cols; k++) xs.push(pb.left + pb.width * k / cols);
      range.selectNodeContents(n);
      var rects = range.getClientRects(), hit = false;
      for (var i = 0; i < rects.length && !hit; i++) for (var j = 0; j < xs.length; j++)
        if (rects[i].width > 1 && xs[j] > rects[i].left + 1 && xs[j] < rects[i].right - 1) { hit = true; break; }
      if (hit) { seen.add(cell); jobs.push([cell, painter]); }
    }
    // a button counts as text across its whole box (a ghost button is see-through): if the box reaches a
    // line, its cell is covered; buttons in a group (.btns) cover the group as one cell
    // a text field or a checkbox row counts the same way: its box is a place to type or tap, so no line runs through it
    [].forEach.call(document.querySelectorAll('main .btn, .opt, .field input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]), .field textarea, .field select'), function (bt) {
      var r = box(bt); if (r.width < 2) return;
      var cell = cellOf(bt.closest('.btns') || bt); if (seen.has(cell)) return;
      var painter = linesPainter(bt); if (!painter) return;
      var pb = box(painter);
      for (var k = 1; k < cols; k++) {
        var x = pb.left + pb.width * k / cols;
        if (x > r.left + 1 && x < r.right - 1) { seen.add(cell); jobs.push([cell, painter]); break; }
      }
    });
    // any cell holding a picture is covered the same way, whether or not the picture reaches a line,
    // so no line shows in the space around it
    [].forEach.call(document.querySelectorAll('main img, main video, main .map, .site-footer img'), function (m) {
      var r = box(m); if (r.width < 2 || r.height < 2) return;
      var cell = cellOf(m); if (seen.has(cell)) return;
      var painter = linesPainter(cell.parentElement); if (!painter) return;
      seen.add(cell); jobs.push([cell, painter]);
    });
    var covers = [];
    function cover(painter, left, top, right, bottom) {
      var body = painter === document.body, pr = box(painter);
      var ox = body ? -window.scrollX : pr.left - painter.scrollLeft, oy = body ? -window.scrollY : pr.top - painter.scrollTop;
      var d = document.createElement('div');
      d.className = 'ink-layer'; d.setAttribute('aria-hidden', 'true');
      d.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;left:' + (left - ox) + 'px;top:' + (top - oy) +
        'px;width:' + Math.max(0, right - left) + 'px;height:' + Math.max(0, bottom - top) + 'px;background:' + getComputedStyle(painter).backgroundColor;
      painter.appendChild(d); layers.push(d); covers.push({ l: left, t: top, r: right, b: bottom });
    }
    jobs.forEach(function (job) {
      var cell = job[0], painter = job[1], cs = getComputedStyle(cell), b = box(cell);
      cover(painter, b.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), reach(cell, painter, -1),
        b.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth), reach(cell, painter, 1));
    });
    // a line left floating in an empty stretch of a row (nothing on either side of it in that row, and
    // already stopped just above and just below the row) is dropped for that row too
    function covered(x, y) { return covers.some(function (c) { return x > c.l && x < c.r && y > c.t && y < c.b; }); }
    [].forEach.call(document.querySelectorAll('.g'), function (row) {
      var rr = box(row); if (!rr.height) return;
      var painter = linesPainter(row); if (!painter) return;
      var pb = box(painter), cw = pb.width / cols;
      var kids = [].filter.call(row.children, function (c) {
        return box(c).height && (c.textContent.trim() || c.querySelector('img,video,canvas'));
      }).map(function (c) { return box(c); });
      for (var k = 1; k < cols; k++) {
        var x = pb.left + cw * k;
        if (x < rr.left || x > rr.right) continue;
        var busy = kids.some(function (c) { return c.left < x + cw - 1 && c.right > x - cw + 1; });
        if (!busy && covered(x, rr.top - 2) && covered(x, rr.bottom + 2)) cover(painter, x - 3, rr.top, x + 4, rr.bottom);
      }
    });
  }

  var queued = false;
  function soon() { if (queued) return; queued = true; setTimeout(function () { queued = false; run(); }, 30); }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(soon);
  window.addEventListener('load', soon);
  window.addEventListener('resize', soon);
  document.addEventListener('toggle', soon, true);           // FAQ answers opening
  document.addEventListener('click', function (e) { if (e.target.closest('.burger')) setTimeout(soon, 50); });
  if ('ResizeObserver' in window) new ResizeObserver(soon).observe(document.body);
})();
