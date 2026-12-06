/* About hero: the cursor wipe, in plain JS. Each frame the smoothed pointer stamps a circle sized by its speed;
   a blur and a hard alpha threshold turn the stamps into one melting blob that masks the statement layer. */
(function () {
  var root = document.getElementById('wipe');
  if (!root) return;
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (RM) { root.classList.add('static'); return; }

  var svg = root.querySelector('.wipe-svg'), ink = root.querySelector('.wipe-ink');
  var NS = 'http://www.w3.org/2000/svg';
  var E = { smoothing: .1, threshold: .01, speedSize: .2, growth: 2, life: 5, max: 260 };
  var target = { x: 0, y: 0 }, cur = { x: 0, y: 0 }, active = false, auto = true, stamps = [], t0 = performance.now();
  var inOut = function (t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };

  function resize() { svg.setAttribute('width', root.clientWidth); svg.setAttribute('height', root.clientHeight); }
  new ResizeObserver(resize).observe(root); resize();

  function point(e) {
    var b = root.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    if (auto) { auto = false; root.classList.add('moved'); active = false; }
    if (!active) { target.x = cur.x = x; target.y = cur.y = y; active = true; return; }
    target.x = x; target.y = y;
  }
  root.addEventListener('pointerdown', point);
  root.addEventListener('pointermove', point);

  function stamp(x, y, r, now) {
    var c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('fill', '#fff');
    ink.insertBefore(c, ink.firstChild);
    stamps.push({ el: c, r: r, born: now });
    if (stamps.length > E.max) { var o = stamps.shift(); o.el.remove(); }
  }

  function demoPoint(now) {                                   // a lazy figure of eight until a visitor moves
    var t = (now - t0 - 700) / 1000;
    if (t < 0) return false;
    var w = root.clientWidth, h = root.clientHeight;
    target.x = w * (.5 + .3 * Math.sin(t * .9)); target.y = h * (.62 + .16 * Math.sin(t * 1.8));
    if (!active) { cur.x = target.x; cur.y = target.y; active = true; }
    return true;
  }

  function frame(now) {
    if (auto) demoPoint(now);
    if (active) {
      cur.x += (target.x - cur.x) * E.smoothing; cur.y += (target.y - cur.y) * E.smoothing;
      var speed = Math.hypot(target.x - cur.x, target.y - cur.y);
      if (speed > E.threshold) stamp(cur.x, cur.y, speed * E.speedSize, now);
    }
    for (var i = stamps.length - 1; i >= 0; i--) {
      var s = stamps[i], t = (now - s.born) / 1000;
      if (t >= E.life) { s.el.remove(); stamps.splice(i, 1); continue; }
      var r = t < 2 ? s.r * (1 + (E.growth - 1) * inOut(t / 2)) : s.r * E.growth * (1 - Math.pow((t - 2) / 3, 3));
      s.el.setAttribute('r', Math.max(0, r).toFixed(2));
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { stamps.forEach(function (s) { s.el.remove(); }); stamps = []; } });
})();
