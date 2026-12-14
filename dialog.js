/* Apply dialog (careers detail) — replaces ModalCareer → CareerProgress → CareerSuccess.
   Native <dialog> opened with showModal(): the page behind becomes inert and Esc closes it.
   Tab and Shift+Tab also wrap inside the dialog, so focus never reaches the browser bar mid-form,
   and closing hands focus back to the button that opened it.
   Demo only: "submit" shows the sending step, then the thank-you step. Nothing is sent. */
(function () {
  var d = document.getElementById('apply');
  if (!d || typeof d.showModal !== 'function') return;
  var opener = document.querySelector('[data-open="apply"]');
  var form = d.querySelector('form');
  var steps = d.querySelectorAll('[data-step]');
  var fileIn = d.querySelector('.file-in'), fileName = d.querySelector('.file-name');
  var timer;

  function relines() { window.dispatchEvent(new Event('resize')); }   // lines.js re-measures the cells
  function show(name) {
    [].forEach.call(steps, function (s) { s.hidden = s.getAttribute('data-step') !== name; });
    d.setAttribute('aria-busy', name === 'busy' ? 'true' : 'false');
    relines();
  }
  function focusables() {
    return [].filter.call(d.querySelectorAll('button, a[href], input:not([type=hidden]), textarea, select, [tabindex]:not([tabindex="-1"])'),
      function (el) { return !el.disabled && el.getClientRects().length; });
  }

  opener.addEventListener('click', function () {
    clearTimeout(timer); form.reset(); fileName.textContent = ''; show('form');
    d.showModal();
    var first = d.querySelector('#fullName'); if (first) first.focus();
  });
  d.addEventListener('close', function () { clearTimeout(timer); opener.focus(); });
  [].forEach.call(d.querySelectorAll('[data-close]'), function (b) { b.addEventListener('click', function () { d.close(); }); });

  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var f = focusables(); if (!f.length) { e.preventDefault(); return; }
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !d.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  fileIn.addEventListener('change', function () { fileName.textContent = fileIn.files[0] ? fileIn.files[0].name : ''; });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    show('busy'); d.querySelector('.dlg-x').focus();
    timer = setTimeout(function () { show('done'); d.querySelector('[data-step="done"]').focus(); }, 1200);
  });
})();
