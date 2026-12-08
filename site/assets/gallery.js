/* Category gallery: open a photo full size, step through with arrows or swipe. */
(function () {
  var grid = document.querySelector('.jg');
  if (!grid || !window.HTMLDialogElement) return;
  var tiles = Array.prototype.slice.call(grid.querySelectorAll('a'));
  var arrow = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
  var lb = document.createElement('dialog');
  lb.className = 'lb';
  lb.setAttribute('aria-label', 'Photo viewer');
  lb.innerHTML =
    '<figure><img alt=""><figcaption></figcaption></figure>' +
    '<button class="x" type="button" aria-label="Close">' + arrow('M6 6l12 12M18 6L6 18') + '</button>' +
    '<button class="pv" type="button" aria-label="Previous photo">' + arrow('M15 5l-7 7 7 7') + '</button>' +
    '<button class="nx" type="button" aria-label="Next photo">' + arrow('M9 5l7 7-7 7') + '</button>';
  document.body.appendChild(lb);
  var img = lb.querySelector('img'), cap = lb.querySelector('figcaption'), at = 0;

  function show(i) {
    at = (i + tiles.length) % tiles.length;
    var t = tiles[at], alt = t.querySelector('img').alt;
    img.src = t.href; img.alt = alt; cap.textContent = alt;
  }
  tiles.forEach(function (t, i) {
    t.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); show(i); lb.showModal();
    });
  });
  lb.querySelector('.x').onclick = function () { lb.close(); };
  lb.querySelector('.pv').onclick = function () { show(at - 1); };
  lb.querySelector('.nx').onclick = function () { show(at + 1); };
  lb.addEventListener('click', function (e) { if (e.target === lb || e.target.tagName === 'FIGURE') lb.close(); });
  lb.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
  lb.addEventListener('close', function () { if (tiles[at]) tiles[at].focus({ preventScroll: true }); });
  var x0 = null;
  lb.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1));
  });
})();
