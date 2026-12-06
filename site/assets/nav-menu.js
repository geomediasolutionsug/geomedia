/* Nav behaviour shared by every page: the mobile menu, and the nav colour over light or dark sections.
   A section that is dark carries data-tone="dark"; everything else counts as light. */
(function () {
  var D = document, B = D.body, R = D.documentElement;
  var btn = D.querySelector('.mbtn'), panel = D.getElementById('mpanel');

  if (btn && panel) {
    var set = function (open) {
      panel.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
    };
    btn.addEventListener('click', function () { set(!panel.classList.contains('open')); });
    panel.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
    D.addEventListener('click', function (e) { if (!e.target.closest('.nav') && !e.target.closest('#mpanel')) set(false); });
    addEventListener('resize', function () { if (innerWidth > 820) set(false); });
  }

  /* true when the nav is sitting over a dark section */
  window.gmToneDark = function () {
    var nav = D.querySelector('.nav'); if (!nav) return false;
    var r = nav.getBoundingClientRect(), els = D.elementsFromPoint(innerWidth / 2, r.top + r.height / 2);
    for (var i = 0; i < els.length; i++) {
      if (els[i].closest('.nav') || els[i].closest('#mpanel')) continue;
      var t = els[i].closest('[data-tone]');
      return !!t && t.getAttribute('data-tone') === 'dark';
    }
    return false;
  };

  var apply = function (dark) {
    if (dark === B.classList.contains('dark-nav')) return;
    B.classList.toggle('dark-nav', dark);
    R.style.setProperty('--glass-tint', dark ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.3)');
    R.style.setProperty('--glass-edge', dark ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.6)');
  };

  // the home page runs its own loop for this; the other pages use scroll
  if (!window.gmOwnNav) {
    var queued = false, tick = function () { queued = false; apply(window.gmToneDark()); };
    var ask = function () { if (!queued) { queued = true; requestAnimationFrame(tick); } };
    addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); addEventListener('load', ask); ask();
  }
})();
