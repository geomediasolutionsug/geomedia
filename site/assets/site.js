/* Inner pages: scroll reveal and the enquiry form. */
(function () {
  var D = document, R = D.documentElement;
  R.classList.add('js');

  /* reveal on scroll */
  var items = [].slice.call(D.querySelectorAll('.rv'));
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    items.forEach(function (e) { e.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
    items.forEach(function (e) { io.observe(e); });
  }

  /* enquiry form */
  var form = D.getElementById('enquiry');
  if (!form) return;
  var status = form.querySelector('[data-status]');
  var qs = new URLSearchParams(location.search), pre = qs.get('service');
  // links written before the services were renamed still pick the right one
  var renamed = { 'filmmaking': 'Film & video production', 'livestreaming': 'Film & video production', 'content creation': 'Digital marketing', 'web & graphic design': 'Digital experiences' };
  if (pre) pre = renamed[pre.toLowerCase()] || pre;
  if (pre) { var sel = form.elements.service; if (sel) [].slice.call(sel.options).some(function (o) { if (o.value.toLowerCase() === pre.toLowerCase()) { sel.value = o.value; return true; } }); }

  var rules = {
    name: function (v) { return v.trim().length > 1; },
    email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()); },
    service: function (v) { return v !== ''; },
    brief: function (v) { return v.trim().length > 9; },
    consent: function (_, el) { return el.checked; }
  };
  function check(el) {
    var r = rules[el.name]; if (!r) return true;
    var ok = r(el.value, el), err = D.getElementById(el.id + '-err');
    el.setAttribute('aria-invalid', ok ? 'false' : 'true');
    if (err) err.hidden = ok;
    return ok;
  }
  form.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid') === 'true') check(e.target); });
  form.addEventListener('focusout', function (e) { if (e.target.name && rules[e.target.name] && e.target.value !== '') check(e.target); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (form.elements.company && form.elements.company.value) return;          // honeypot: bots fill it, people never see it
    var bad = null;
    [].slice.call(form.elements).forEach(function (el) { if (el.name && !check(el) && !bad) bad = el; });
    if (bad) { bad.focus(); status.textContent = 'Please fix the highlighted fields.'; status.className = 'fstatus bad'; return; }

    var data = {}, f = form.elements;
    ['name', 'email', 'whatsapp', 'service', 'date', 'brief'].forEach(function (k) { if (f[k]) data[k] = f[k].value.trim(); });
    var endpoint = form.getAttribute('data-endpoint'), btn = form.querySelector('button[type=submit]');

    if (endpoint) {
      btn.disabled = true; status.className = 'fstatus'; status.textContent = 'Sending…';
      fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) { if (!r.ok) throw 0; form.reset(); status.className = 'fstatus ok'; status.textContent = form.getAttribute('data-sent'); })
        .catch(function () { status.className = 'fstatus bad'; status.textContent = 'That did not send. Please email us directly at ' + form.getAttribute('data-mail') + '.'; })
        .then(function () { btn.disabled = false; });
    } else {
      // no form service is connected yet: open the visitor's email app with the brief filled in
      var body = 'Name: ' + data.name + '\nEmail: ' + data.email + '\nWhatsApp: ' + (data.whatsapp || '-') + '\nService: ' + data.service + '\nDate needed: ' + (data.date || '-') + '\n\n' + data.brief;
      location.href = 'mailto:' + form.getAttribute('data-mail') + '?subject=' + encodeURIComponent('Project enquiry: ' + data.service) + '&body=' + encodeURIComponent(body);
      status.className = 'fstatus ok'; status.textContent = 'Your email app should open with the message ready. Press send there to finish.';
    }
  });
})();

/* background videos stay still for visitors who ask for reduced motion */
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  [].slice.call(document.querySelectorAll('video[data-bg]')).forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); });
}
