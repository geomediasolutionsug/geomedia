/*
  Builds the Work category pages and the category cards on work.html.

    node tools/build-work.cjs

  To add photos: put them in site/assets/img/ (a -960 copy is used as the
  thumbnail when one exists) and list them under the category below.
  Width and height are read from the file, so portraits stay portrait and
  landscapes stay landscape in the grid. The first photo is the cover card.

  Safe to run again. Each page's robots tag and data-e ids (published edits in
  the website editor hang on those) are read from the current HTML and kept.
  An id follows its photo or category, not its position, so reordering is fine.
  New elements get a new number.
*/
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', 'site');
const IMG = path.join(SITE, 'assets', 'img');

const ALT = {
  'geo-bride': 'A bride in a vintage car',
  'geo-poster': 'An editorial portrait poster in warm brown',
  'photo-f63286416': 'A photographer shoots a line of women in matching dresses at an evening celebration',
  'photo-f182219186': 'Children in orange bark-cloth dresses perform on an outdoor stage',
  'photo-f147886481': 'A camera operator on a gimbal films a full conference hall from the aisle',
  'photo-f107307775': 'Fishing boats pulled up on a sandy shore of Lake Victoria under grey cloud',
  'photo-f24890804': 'A production team watches a wall of camera monitors in a control room',
  'photo-f38608680': 'Schoolchildren in orange uniforms look through new English textbooks',
  'photo-f115251071': 'A printer lifts a screen off a yellow T-shirt beside a heat press',
  'photo-f64430123': 'A film crew sets up a camera on location',
  'photo-f64505987': 'A graphic designer at work on a large screen',
  'photo-f147065229': 'A camera technician checks a rig before a shoot',
  'photo-v-photographer': 'A photographer in white gloves frames a shot',
  'photo-v-lens': 'A camera lens pointed straight at the viewer',
  'photo-v-filming': 'A presenter on the screen of a camera set up to record',
  'photo-v-studio': 'An audio mixer on a desk in a streaming studio',
};

const CATS = [
  { slug: 'weddings', name: 'Weddings',
    line: 'The vows, the dance floor and the quiet minutes in between, kept the way they felt.',
    photos: ['geo-bride', 'photo-f63286416', 'photo-v-photographer', 'photo-f182219186', 'photo-v-lens', 'photo-f147886481'] },
  { slug: 'photography', name: 'Photography',
    line: 'Events, portraits and places, shot to be printed, posted and looked at again.',
    photos: ['photo-v-photographer', 'photo-f63286416', 'photo-f107307775', 'geo-poster', 'photo-f182219186', 'photo-v-lens', 'photo-f147886481'] },
  { slug: 'brand', name: 'Brand',
    line: 'Identity, print and campaign pieces that make one company look like one idea.',
    photos: ['geo-poster', 'photo-f115251071', 'photo-f64505987', 'photo-v-studio', 'photo-f38608680'] },
  { slug: 'livestream', name: 'Livestream',
    line: 'Multi-camera streams for launches, services and conferences, with a backup for the backup.',
    photos: ['photo-f24890804', 'photo-v-studio', 'photo-f147065229', 'photo-v-filming', 'photo-f147886481'] },
  { slug: 'content', name: 'Content',
    line: 'Series planned a month ahead, so the posting never stops when the budget does.',
    photos: ['photo-v-filming', 'photo-f38608680', 'photo-f107307775', 'photo-v-studio', 'photo-f182219186'] },
  { slug: 'video', name: 'Video',
    line: 'Short films, documentaries and event recaps, from the first call to the final cut.',
    photos: ['photo-f64430123', 'photo-v-filming', 'photo-f147065229', 'photo-f24890804', 'photo-v-lens', 'photo-f147886481'] },
];

/* ---------- image helpers ---------- */
function dims(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) === 'RIFF') {
    const t = b.toString('ascii', 12, 16);
    if (t === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (t === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (t === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + len;
    }
  }
  if (b.toString('ascii', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  throw new Error('Cannot read size of ' + file);
}
const files = fs.readdirSync(IMG);
function pick(base, suffixes) {
  for (const s of suffixes) for (const ext of ['.webp', '.jpg', '.jpeg', '.png']) {
    if (files.includes(base + s + ext)) return base + s + ext;
  }
  return null;
}
function photo(base) {
  const full = pick(base, ['', '-1280', '-960']);
  const thumb = pick(base, ['-960', '-700', '-600', '-1280', '']);
  if (!full) throw new Error('Missing image: ' + base);
  const [w, h] = dims(path.join(IMG, full));
  return { full: 'assets/img/' + full, thumb: 'assets/img/' + thumb, w, h, r: +(w / h).toFixed(4), alt: ALT[base] || '' };
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/* ---------- ids and head tags already in the HTML ---------- */
const readPage = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
const toLF = (s) => s.replace(/\r\n/g, '\n');
// Every start tag, in order: { tag, a: { attribute: value } }
function startTags(html) {
  return [...html.matchAll(/<([a-z][a-z0-9]*)((?:\s+[^\s=>"]+(?:="[^"]*")?)*)\s*\/?>/gi)].map((m) => {
    const a = {};
    for (const x of m[2].matchAll(/([^\s=>"]+)(?:="([^"]*)")?/g)) a[x[1]] = x[2] || '';
    return { tag: m[1].toLowerCase(), a };
  });
}
// The photo a gallery link shows, whichever size it links to
const photoKey = (href) => path.posix.basename(href).replace(/\.[a-z]+$/i, '').replace(/-(1280|960)$/, '');
// Numbers repeats, so a photo listed twice keeps two separate ids
function counted() {
  const n = {};
  return (k) => k + '#' + (n[k] = (n[k] || 0) + 1);
}
// known: { key: id already in the page }. Returns (key, base) => ' data-e="…"'
function idKeeper(html, known) {
  const top = {};
  for (const t of startTags(html)) {
    const m = /^(.*\D)(\d+)$/.exec(t.a['data-e'] || '');
    if (m) top[m[1]] = Math.max(top[m[1]] || 0, +m[2]);
  }
  return (key, base) => ' data-e="' + (known[key] || base + (top[base] = (top[base] || 0) + 1)) + '"';
}
function categoryIds(html) {
  const known = {}, nth = counted();
  const from = html.indexOf('<section class="ghero">'), to = html.indexOf('<section class="cta">');
  const tags = from < 0 ? [] : startTags(html.slice(from, to < 0 ? undefined : to));
  tags.forEach((t, i) => {
    const { href = '', class: cls } = t.a, next = tags[i + 1] || { a: {} };
    const keep = (key, el) => { if (el.a['data-e']) known[key] = el.a['data-e']; };
    if (t.tag === 'h1') keep('h1', t);
    else if (t.tag === 'p' && !cls) keep('line', t);
    else if (t.tag === 'span' && t.a['data-e']) keep('count', t);
    else if (t.tag === 'a' && cls === 'back') keep('back', t);
    else if (t.tag === 'a' && cls === 'gnext') { keep('next', t); if (next.tag === 'div') keep('nextText', next); }
    else if (t.tag === 'a' && href === 'credits.html') keep('credits', t);
    else if (t.tag === 'a' && href.startsWith('assets/img/')) {
      const k = nth(photoKey(href));
      keep('a:' + k, t);
      if (next.tag === 'img') keep('img:' + k, next);
    } else if (t.tag === 'a' && href.startsWith('work-')) keep('tab:' + href, t);
  });
  return idKeeper(html, known);
}
function cardIds(html) {
  const known = {};
  let card = null;
  for (const t of startTags(html.slice(html.indexOf('<main id="main">'), html.indexOf('<section class="cta">')))) {
    if (t.tag === 'a') card = (t.a.class || '').split(' ')[0] === 'cat' ? t.a.href : null;
    if (card && t.a['data-e']) known[t.tag + ':' + card] = t.a['data-e'];
  }
  return idKeeper(html, known);
}
const robotsTag = (html) => (html.match(/<meta name="robots"[^>]*>/) || [''])[0];

/* ---------- shared page chrome, copied from work.html ---------- */
const workRaw = readPage(path.join(SITE, 'work.html'));
const EOL = workRaw.includes('\r\n') ? '\r\n' : '\n';
const work = toLF(workRaw);
const writePage = (name, html) => fs.writeFileSync(path.join(SITE, name), toLF(html).replace(/\n/g, EOL));
const headerAndMenu = work.slice(work.indexOf('<a class="skip"'), work.indexOf('<main id="main">'));
const ctaAndFooter = work.slice(work.indexOf('<section class="cta">'), work.indexOf('</body>'));
const arrowR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const arrowL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';

function page(cat, i) {
  const old = toLF(readPage(path.join(SITE, 'work-' + cat.slug + '.html')));
  const robots = robotsTag(old || work); // a new category starts out like work.html
  const id = categoryIds(old);
  const gal = cat.slug + '-photos';
  const nth = counted();
  const ps = cat.photos.map(photo);
  const next = CATS[(i + 1) % CATS.length];
  const title = cat.name + ' · Work · Geo Media Solutions';
  // New ids are numbered in the order these lines run, so keep them in page order.
  const e = { h1: id('h1', 'ghero.h'), line: id('line', 'ghero.p'), back: id('back', 'ghero.a'), count: id('count', 'ghero.t') };
  const tabs = CATS.map((c) => '<a href="work-' + c.slug + '.html"' + (c === cat ? ' aria-current="page"' : '') + id('tab:work-' + c.slug + '.html', 'ghero.a') + '>' + c.name + '</a>').join('');
  const tiles = ps.map((p, k) => {
    const key = nth(photoKey(p.full));
    return '<a href="' + p.full + '" style="--r:' + p.r + '"' + id('a:' + key, gal + '.a') + '><img src="' + p.thumb + '" width="' + p.w + '" height="' + p.h + '" alt="' + esc(p.alt) + '"' + (k > 3 ? ' loading="lazy"' : '') + ' decoding="async"' + id('img:' + key, gal + '.img') + '></a>';
  }).join('\n    ');
  Object.assign(e, { credits: id('credits', gal + '.a'), next: id('next', gal + '.a'), nextText: id('nextText', gal + '.t') });
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${robots ? robots + '\n' : ''}<meta name="viewport" content="width=device-width, initial-scale=1">
<script src="assets/live-edit.js"></script>
<title>${title}</title>
<meta name="description" content="${esc(cat.line)}">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#F4F4F4">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${esc(cat.line)}">
<meta property="og:image" content="${ps[0].full}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@160..700&family=Questrial&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/brand.css">
<link rel="stylesheet" href="assets/site.css">
<link rel="stylesheet" href="assets/glass-nav.css">
<link rel="stylesheet" href="assets/nav-menu.css">
<link rel="stylesheet" href="assets/gallery.css">
<script src="assets/glass-nav.js" defer></script>
<script src="assets/nav-menu.js" defer></script>
<script src="assets/site.js" defer></script>
<script src="assets/gallery.js" defer></script>
</head>
<body id="top">
${headerAndMenu}<main id="main">

<section class="ghero"><div class="wrap">
  <h1${e.h1}>${cat.name}</h1>
  <div class="gside">
    <p${e.line}>${esc(cat.line)}</p>
    <div class="gmeta"><a class="back" href="work.html"${e.back}>${arrowL}All work</a><span${e.count}>${ps.length} photos</span></div>
  </div>
</div><div class="wrap"><nav class="gtabs" aria-label="Work categories">${tabs}</nav></div></section>

<section class="gal" aria-label="${cat.name} photos">
  <div class="jg">
    ${tiles}
  </div>
  <p class="note">Sample imagery while the studio's own ${cat.name.toLowerCase()} work is being added. <a href="credits.html"${e.credits}>Photo credits</a>.</p>
  <a class="gnext" href="work-${next.slug}.html"${e.next}><div${e.nextText}><span>Next</span><b>${next.name}</b></div>${arrowR}</a>
</section>
${ctaAndFooter}</body>
</html>
`;
}

/* ---------- write the category pages ---------- */
CATS.forEach((c, i) => {
  writePage('work-' + c.slug + '.html', page(c, i));
  console.log('wrote work-' + c.slug + '.html');
});

/* ---------- category cards on work.html ---------- */
const cardId = cardIds(work);
const cards = CATS.map((c, i) => {
  const p = photo(c.photos[0]);
  const id = (tag, kind) => cardId(tag + ':work-' + c.slug + '.html', 'projects.' + kind);
  return '    <a class="cat rv" href="work-' + c.slug + '.html" style="--d:' + ((i % 2) * 0.08).toFixed(2) + 's"' + id('a', 'a') + '><div class="ci"><img src="' + p.thumb + '" width="' + p.w + '" height="' + p.h + '" alt="" loading="lazy" decoding="async"' + id('img', 'img') + '></div>' +
    '<div class="cx"><div><h3' + id('h3', 'h') + '>' + c.name + '</h3><p' + id('p', 'p') + '>' + esc(c.line) + '</p></div><span class="go" aria-hidden="true">' + arrowR + '</span></div></a>';
}).join('\n');
const START = '<!-- cats:start -->', END = '<!-- cats:end -->';
let out = work;
if (!out.includes(START)) {
  const a = out.indexOf('<div class="wgrid">');
  const b = out.indexOf('</div>\n  <p class="note">', a);
  if (a < 0 || b < 0) throw new Error('work.html: grid not found');
  out = out.slice(0, a) + START + '\n' + END + out.slice(b + 6);
}
out = out.replace(new RegExp(START + '[\\s\\S]*?' + END), () => START + '\n  <div class="cats">\n' + cards + '\n  </div>\n  ' + END);
if (!out.includes('assets/gallery.css')) out = out.replace('<link rel="stylesheet" href="assets/depot.css">', '<link rel="stylesheet" href="assets/depot.css">\n<link rel="stylesheet" href="assets/gallery.css">');
writePage('work.html', out);
console.log('updated work.html');
