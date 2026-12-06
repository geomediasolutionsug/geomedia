/* Services hero: the hairline-to-pill reveal, and the service slides inside the pill. */
(function () {
  var hero = document.getElementById('pillhero');
  if (!hero) return;
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var D = 2100, anims = [], phone = false, fs = 120, finalW = 380, finalH = 218;
  var row = hero.querySelector('.ph-row'), pill = hero.querySelector('.ph-pill'), hair = hero.querySelector('.ph-hair');
  var paper = hero.querySelector('.ph-paper'), foot = hero.querySelector('.ph-foot'), rule = hero.querySelector('.ph-rule');
  var fades = [].slice.call(hero.querySelectorAll('.ph-ic, .ph-cap'));
  var nav = document.querySelector('.nav');
  var px = function (v) { return v + 'px'; };

  /* the paper's flowing white lines: long S-curves sweeping up and to the right */
  (function lines() {
    var svg = paper.querySelector('svg'), s = 7, out = '';
    var rnd = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (var i = 0; i < 15; i++) {
      var y = 140 + i * 48 + rnd() * 40, w = (1.2 + rnd() * 2.7).toFixed(1), o = (.55 + rnd() * .3).toFixed(2);
      var a = 160 + rnd() * 220, b = 160 + rnd() * 240;
      out += '<path d="M -100 ' + (y + 220).toFixed(0) + ' C 360 ' + (y + 220 - a).toFixed(0) + ', 700 ' + (y + b).toFixed(0) + ', 1540 ' + (y - 330 - rnd() * 120).toFixed(0) + '" fill="none" stroke="#fff" stroke-width="' + w + '" stroke-opacity="' + o + '" stroke-linecap="round"/>';
    }
    svg.innerHTML = out;
  })();

  /* sizes: one type unit drives the whole hero */
  var ctx = document.createElement('canvas').getContext('2d');
  function em(txt) { ctx.font = '700 100px "Readex Pro", system-ui, sans-serif'; return (ctx.measureText(txt).width - txt.length * 4.5) / 100; }
  function measure() {
    var vw = hero.clientWidth, vh = hero.clientHeight;
    var a = em(row.querySelector('.ph-w.a').textContent), b = em(row.querySelector('.ph-w.b').textContent);
    phone = vw <= 720 && vh >= vw;
    hero.classList.toggle('phone', phone);
    if (!phone) {
      fs = Math.min(.196 * vh, (vw * .9) / (a + b + 3.2 + .17));
      finalW = 3.2 * fs; finalH = 1.81 * fs;
    } else {
      fs = Math.min(.165 * vh, (vw - 40) / Math.max(a, b));
      finalW = vw - 40; finalH = finalW / 1.85;
    }
    var st = hero.style;
    st.setProperty('--fs', fs + 'px'); st.setProperty('--pw', finalW + 'px'); st.setProperty('--ph', finalH + 'px');
  }

  /* the reveal: one 2.1 s timeline */
  function build() {
    anims.forEach(function (a) { a.cancel(); }); anims = [];
    var o = { duration: D, fill: 'both' };
    var A = function (el, kf) { if (!el) return; anims.push(el.animate(kf, o)); };
    var e1 = 'cubic-bezier(.5,0,.3,1)', e2 = 'cubic-bezier(.45,0,.3,1)', e3 = 'cubic-bezier(.4,0,.2,1)';
    if (!phone) {
      A(pill, [
        { width: px(.012 * fs), offset: 0, easing: e1 }, { width: px(.012 * fs), offset: .14, easing: e2 },
        { width: px(.16 * fs), offset: .30, easing: e3 }, { width: px(1.81 * fs), offset: .58, easing: e3 }, { width: px(finalW), offset: 1 }]);
      A(pill, [{ clipPath: 'inset(50% 0)', offset: 0 }, { clipPath: 'inset(0% 0)', offset: .14 }, { clipPath: 'inset(0% 0)', offset: 1 }]);
    } else {
      A(pill, [
        { height: '1.5px', offset: 0, easing: e1 }, { height: '1.5px', offset: .14, easing: e2 },
        { height: px(finalH * .10), offset: .30, easing: e3 }, { height: px(finalH * .55), offset: .58, easing: e3 }, { height: px(finalH), offset: 1 }]);
      A(pill, [{ clipPath: 'inset(0 50%)', offset: 0 }, { clipPath: 'inset(0 0%)', offset: .14 }, { clipPath: 'inset(0 0%)', offset: 1 }]);
    }
    A(hair, [{ opacity: 1, offset: 0 }, { opacity: 1, offset: .14 }, { opacity: 0, offset: .30 }, { opacity: 0, offset: 1 }]);
    A(row, [{ gap: '.026em', offset: 0 }, { gap: '.026em', offset: .14, easing: e3 }, { gap: '.05em', offset: .58, easing: e3 }, { gap: '.085em', offset: 1 }]);
    A(paper, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: .45 }, { opacity: 1, offset: .78 }, { opacity: 1, offset: 1 }]);
    if (nav) A(nav, [{ translate: '0 -160%', offset: 0 }, { translate: '0 -160%', offset: .5, easing: 'cubic-bezier(.2,.8,.2,1)' }, { translate: '0 0', offset: .86 }, { translate: '0 0', offset: 1 }]);
    A(foot, [{ transform: 'translateY(160%)', opacity: 0, offset: 0 }, { transform: 'translateY(160%)', opacity: 0, offset: .52, easing: 'cubic-bezier(.2,.8,.2,1)' }, { transform: 'none', opacity: 1, offset: .9 }, { transform: 'none', opacity: 1, offset: 1 }]);
    A(rule, [{ transform: 'scaleX(0)', offset: 0 }, { transform: 'scaleX(0)', offset: .40, easing: e3 }, { transform: 'scaleX(1)', offset: .95 }, { transform: 'scaleX(1)', offset: 1 }]);
    fades.forEach(function (el) { A(el, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: .8 }, { opacity: 1, offset: 1 }]); });
    if (RM) anims.forEach(function (a) { a.finish(); });
  }

  /* replay: collapse back to the hairline, then open again */
  var busy = false;
  function replay() {
    if (busy || RM) return; busy = true;
    anims.forEach(function (a) { a.pause(); a.currentTime = D; a.playbackRate = -1; a.play(); });
    Promise.all(anims.map(function (a) { return a.finished; })).then(function () {
      anims.forEach(function (a) { a.pause(); a.currentTime = 0; a.playbackRate = 1; a.play(); });
      return Promise.all(anims.map(function (a) { return a.finished; }));
    }).catch(function () {}).then(function () { busy = false; });
  }
  var rb = hero.querySelector('.ph-replay'); if (rb) rb.addEventListener('click', replay);

  /* the services inside the pill */
  var slides = [].slice.call(hero.querySelectorAll('.ph-slide')), dots = [].slice.call(hero.querySelectorAll('.ph-dots i'));
  var cap = hero.querySelector('.ph-cap a'), idx = 0, timer = null;
  function show(i) {
    idx = (i + slides.length) % slides.length;
    slides.forEach(function (s, j) { s.classList.toggle('on', j === idx); });
    dots.forEach(function (d, j) { d.classList.toggle('on', j === idx); });
    var s = slides[idx]; cap.firstChild.nodeValue = s.getAttribute('data-name') + ' '; cap.setAttribute('href', '#' + s.getAttribute('data-id'));
  }
  function play() { if (RM || timer) return; timer = setInterval(function () { show(idx + 1); }, 2800); }
  function stop() { clearInterval(timer); timer = null; }
  hero.querySelector('.ph-ic.l').addEventListener('click', function () { stop(); show(idx - 1); play(); });
  hero.querySelector('.ph-ic.r').addEventListener('click', function () { stop(); show(idx + 1); play(); });
  hero.addEventListener('mouseenter', stop); hero.addEventListener('mouseleave', play);
  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : play(); });
  show(0);

  /* go */
  function init() { measure(); build(); hero.classList.add("ready"); play(); }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(init);
  var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { measure(); build(); anims.forEach(function (a) { a.finish(); }); }, 120); });
})();
