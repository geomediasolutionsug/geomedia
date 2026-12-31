/* Edit timeline: playhead, clips, and the flight of the clips into the sentence and back. */
(function () {
  var D = document, root = D.getElementById('tl'); if (!root) return;
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var box = root.querySelector('.tl-box'), slots = [].slice.call(root.querySelectorAll('.tl-slot'));
  var clips = slots.map(function (s) { return s.querySelector('.tl-clip'); });
  var say = root.querySelector('.tl-h');
  var videos = [].slice.call(root.querySelectorAll('video'));
  var head = root.querySelector('.tl-head'), tc = root.querySelector('.tl-tc'), pauseBtn = root.querySelector('.tl-pause');

  /* squircle clip path (superellipse, exponent 4.2, 160 points, object bounding box) */
  (function () {
    var n = 4.2, pts = [];
    for (var i = 0; i < 160; i++) {
      var a = i / 160 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      var x = .5 + .5 * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), y = .5 + .5 * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
      pts.push(x.toFixed(4) + ' ' + y.toFixed(4));
    }
    D.getElementById('tlSquirclePath').setAttribute('d', 'M' + pts.join('L') + 'Z');
  })();

  /* ruler: 0s to 6s with two minor ticks between neighbours */
  var ruler = root.querySelector('.tl-ruler'), html = '';
  for (var s = 0; s <= 6; s++) { html += '<b>' + s + 's</b>'; if (s < 6) html += '<i></i><i class="odd"></i>'; }
  ruler.innerHTML = html;

  /* ---------- playhead ---------- */
  var playing = !RM, t = 2.4, last = 0, visible = false;
  function placeHead() {
    head.style.left = (8 + 89.6 * t / 6) + '%';
    var sec = Math.floor(t), cs = Math.floor((t - sec) * 100);
    tc.textContent = '00:' + String(sec).padStart(2, '0') + '.' + String(cs).padStart(2, '0');
  }
  placeHead();
  pauseBtn.addEventListener('click', function () {
    playing = !playing;
    pauseBtn.setAttribute('aria-pressed', playing ? 'false' : 'true');
    pauseBtn.setAttribute('aria-label', playing ? 'Pause the timeline' : 'Play the timeline');
    videos.forEach(function (v) { if (playing && visible) v.play().catch(function () {}); else v.pause(); });
  });

  /* ---------- videos: load once near, play only while on screen ---------- */
  var loaded = false;
  function loadVideos() {
    if (loaded || RM) return; loaded = true;
    videos.forEach(function (v) { if (v.getAttribute('data-gm-src')) return; v.src = v.getAttribute('data-src'); v.load(); });   // a clip chosen in the website editor is already in place
  }
  new IntersectionObserver(function (es) {
    visible = es[0].isIntersecting;
    if (visible) { loadVideos(); if (playing) videos.forEach(function (v) { v.play().catch(function () {}); }); }
    else videos.forEach(function (v) { v.pause(); });
  }, { rootMargin: '200px 0px' }).observe(root);

  /* ---------- the flight (FLIP) ---------- */
  var state = clips.map(function () { return { x: 0, y: 0, s: 1, r: 0 }; });
  var where = 'track', anim = null;
  function targets() {
    var gaps = say.querySelectorAll('.tl-gap');   // read each time: the website editor may have rewritten the sentence
    return slots.map(function (sl, i) {
      if (!gaps[i]) return { x: 0, y: 0, s: 1 };
      var a = sl.getBoundingClientRect(), b = gaps[i].getBoundingClientRect();
      return { x: b.left - a.left + (b.width - a.width) / 2, y: b.top - a.top + (b.height - a.height) / 2, s: b.width / a.width };
    });
  }
  function apply(i) {
    var st = state[i];
    clips[i].style.transform = 'translate3d(' + st.x.toFixed(2) + 'px,' + st.y.toFixed(2) + 'px,0) rotate(' + st.r.toFixed(2) + 'deg) scale(' + st.s.toFixed(4) + ')';
  }
  function setNow() {
    var tg = where === 'say' ? targets() : null;
    state.forEach(function (st, i) { if (tg) { st.x = tg[i].x; st.y = tg[i].y; st.s = tg[i].s; } else { st.x = 0; st.y = 0; st.s = 1; } st.r = 0; apply(i); });
  }
  var p2io = function (k) { return k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
  var p2in = function (k) { return k * k; }, p2out = function (k) { return 1 - (1 - k) * (1 - k); };
  function fly(to) {
    if (where === to) return;
    where = to;
    if (RM) { setNow(); return; }
    var tg = to === 'say' ? targets() : null, t0 = performance.now(), step = to === 'say' ? 100 : 50;
    anim = state.map(function (st, i) {
      return { from: { x: st.x, y: st.y, s: st.s, r: st.r }, to: tg ? tg[i] : { x: 0, y: 0, s: 1 }, start: t0 + i * step, peak: (Math.random() * 30 - 15) };
    });
  }
  function stepFlight(now) {
    if (!anim) return;
    var done = true;
    anim.forEach(function (a, i) {
      var k = (now - a.start) / 1500; if (k < 1) done = false; if (k <= 0) return; k = Math.min(1, k);
      var e = p2io(k), st = state[i];
      st.x = a.from.x + (a.to.x - a.from.x) * e; st.y = a.from.y + (a.to.y - a.from.y) * e; st.s = a.from.s + (a.to.s - a.from.s) * e;
      st.r = k < .5 ? a.from.r + (a.peak - a.from.r) * p2in(k / .5) : a.peak * (1 - p2out((k - .5) / .5));
      apply(i);
    });
    if (done) anim = null;
  }

  /* scroll: with the sentence on screen, down sends the clips in, up sends them home */
  var lastY = scrollY, revealed = false;
  addEventListener('scroll', function () {
    var y = scrollY, dir = y > lastY ? 1 : y < lastY ? -1 : 0; lastY = y;
    var vh = innerHeight, r = say.getBoundingClientRect();
    // down: once the sentence is well into view (top above 75% of the screen); up: once it starts to leave (top below 50%)
    if (dir > 0 && r.top < vh * .75 && r.bottom > 0) fly('say');
    else if (dir < 0 && r.top > vh * .5) fly('track');
    if (!revealed && where === 'track' && !RM && box.getBoundingClientRect().top < vh + 300 && box.getBoundingClientRect().bottom > 0) {
      revealed = true;
      var tile = clips[0].querySelector('.tl-tile');
      tile.animate([{ transform: 'translateY(-300px) rotate(15deg)' }, { transform: 'none' }], { duration: 2000, easing: 'cubic-bezier(.25,.46,.45,.94)' });
    }
  }, { passive: true });

  function sizeTiles() { var w = slots[0].getBoundingClientRect().width; root.style.setProperty('--tw', w + 'px'); }
  var lastW = innerWidth;
  addEventListener('resize', function () { if (innerWidth !== lastW) { lastW = innerWidth; anim = null; sizeTiles(); setNow(); } });
  sizeTiles(); setNow();
  D.addEventListener('gm:applied', function () { anim = null; setNow(); });
  if (D.fonts && D.fonts.ready) D.fonts.ready.then(function () { if (!anim) setNow(); });

  /* ---------- loop ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min((now - last) / 1000, .1) : 0; last = now;
    if (visible && playing) { t += dt; if (t >= 6) t -= 6; placeHead(); }
    stepFlight(now);
  }
  requestAnimationFrame(frame);
})();
