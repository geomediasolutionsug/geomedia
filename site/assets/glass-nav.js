/* Liquid-glass nav: injects the refraction filter once and lets the light follow the pointer. */
(function () {
  var nav = document.querySelector('.nav');
  if (!nav) return;

  if (!document.getElementById('gm-liquid')) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;pointer-events:none';
    svg.innerHTML =
      '<filter id="gm-liquid" x="-5%" y="-30%" width="110%" height="160%" color-interpolation-filters="sRGB">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.011 0.03" numOctaves="2" seed="7" result="n">' +
      '<animate attributeName="baseFrequency" dur="14s" values="0.011 0.03;0.016 0.024;0.011 0.03" repeatCount="indefinite"/></feTurbulence>' +
      '<feGaussianBlur in="n" stdDeviation="1.2" result="nb"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="nb" scale="16" xChannelSelector="R" yChannelSelector="G"/>' +
      '</filter>';
    document.body.appendChild(svg);
  }
  // Chromium only: Safari and Firefox keep the plain blur from the stylesheet
  if (/Chrome\//.test(navigator.userAgent)) nav.classList.add('gm-liquid');

  nav.addEventListener('pointermove', function (e) {
    var r = nav.getBoundingClientRect();
    nav.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    nav.style.setProperty('--my', (e.clientY - r.top) + 'px');
  });
  nav.addEventListener('pointerleave', function () {
    nav.style.removeProperty('--mx'); nav.style.removeProperty('--my');
  });
})();
