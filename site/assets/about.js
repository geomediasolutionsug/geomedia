/* About us: the opening photo widens with the scroll, and the promise being read picks the photo beside it. */
(function () {
  var D = document, shot = D.querySelector('.ab-shot'), items = [].slice.call(D.querySelectorAll('.ab-list article'));
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches, queued = false, now = -1;
  function tick() {
    queued = false;
    var h = innerHeight, r = shot.getBoundingClientRect();
    if (still) shot.style.setProperty('--o', 1);
    else if (r.bottom > 0) {
      var start = Math.min(h * .9, r.top + scrollY), k = Math.min(1, Math.max(0, (start - r.top) / (start - h * .08)));   // 0 where the page opens, 1 near the top of the screen
      shot.style.setProperty('--o', k.toFixed(4));
    }
    var best = 0, gap = Infinity;
    items.forEach(function (a, i) {
      var t = a.querySelector('.tx').getBoundingClientRect(), d = Math.abs((t.top + t.bottom) / 2 - h * .5);
      if (d < gap) { gap = d; best = i; }
    });
    if (best !== now) { now = best; items.forEach(function (a, i) { a.querySelector('figure').classList.toggle('on', i === now); }); }
  }
  function ask() { if (!queued) { queued = true; requestAnimationFrame(tick); } }
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); addEventListener('load', ask);
  tick();
})();
