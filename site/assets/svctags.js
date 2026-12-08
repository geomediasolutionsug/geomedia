/* Services tags: scroll progress drives the slide-out words (--p), and scroll
   speed pushes each tag so it swings on its string and settles. */
(function () {
  var secs = [].slice.call(document.querySelectorAll('.tg'));
  if (!secs.length) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var tags = secs.map(function (s) { return { s: s, h: s.querySelector('.tg-hang'), a: 0, v: 0, seen: false }; });
  var lastY = scrollY, raf = 0, moving = false;

  function progress() {
    var vh = innerHeight;
    tags.forEach(function (t) {
      var r = t.s.getBoundingClientRect();
      var p = Math.min(1, Math.max(0, (vh * .92 - r.top) / (vh * .55)));
      t.s.style.setProperty('--p', p.toFixed(3));
      if (!t.seen && p > 0) { t.seen = true; t.v += t.s.classList.contains('tg-l') ? 90 : -90; moving = true; }
    });
  }

  function step() {
    raf = 0;
    var dy = scrollY - lastY; lastY = scrollY;
    progress();
    if (reduce) return;
    var still = true;
    tags.forEach(function (t) {
      var r = t.s.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) { t.a = 0; t.v = 0; t.h.style.setProperty('--a', '0deg'); return; }
      t.v += -Math.max(-60, Math.min(60, dy)) * .9;        // scrolling down nudges the tag back, like a sudden stop
      t.v += (-60 * t.a - 4.2 * t.v) / 60;                   // spring back to hanging straight
      t.a += t.v / 60;
      t.a = Math.max(-14, Math.min(14, t.a));
      t.h.style.setProperty('--a', t.a.toFixed(2) + 'deg');
      if (Math.abs(t.a) > .02 || Math.abs(t.v) > .05) still = false;
    });
    if (!still || dy !== 0) raf = requestAnimationFrame(step);
  }

  function kick() { if (!raf) raf = requestAnimationFrame(step); }
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', kick);
  progress(); kick();
})();
