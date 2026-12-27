/* Geo's Depot: the projects hero. Containers in a pile, a gantry crane, a giant PROJECTS. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const stage = document.getElementById('depot');
const cv = document.getElementById('gl');
const wordEl = document.getElementById('word');
const card = document.getElementById('dcard');
const pill = document.getElementById('dpill');
const eyebrow = document.getElementById('deye');
const root = document.documentElement;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V3 = THREE.Vector3;

/* ---------- palette (brand) ---------- */
const COL = { inside: '#0C1A15', steel: '#E4E1DC', bolts: '#9b968f', rods: '#d8d3cb' };
const SIZES = { std: [252, 104, 104], hero: [430, 158, 140], cube: [142, 96, 112] };
const T = 4, F = 7;

const DEFS = [
  { id: 'photo', label: 'PHOTO', color: '#F4F4F4', ink: '#16362C', size: 'std', pos: [352, 575, 34], rot: [.22, -.52, .27],
    eb: '01 / PHOTOGRAPHY', title: 'Pictures that *last.*', text: 'Events, portraits and field stories. Selects within 48 hours, edited to one look.', chips: ['Events', 'Portraits', 'Field stories'], go: ['See photography', 'services.html#photography'] },
  { id: 'work', label: 'THE / WORK', color: '#232323', ink: '#FFFFFF', size: 'hero', pos: [676, 620, 0], rot: [.14, .06, 0],
    eb: '02 / THE WORK', title: 'Selected *work.*', chips: ['Cultural day', 'Lake Victoria', 'Livestream', 'Campaign print'], go: ['Scroll to the projects', '#projects'] },
  { id: 'about', label: 'ABOUT / US', color: '#EB9922', ink: '#232323', size: 'cube', pos: [560, 500, -6], rot: [.16, .20, 0],
    eb: '03 / ABOUT US', title: 'One crew. *Every frame.*', text: 'We plan, shoot, stream and design under one roof, so every piece looks like one idea.', go: ['About the studio', 'about.html'] },
  { id: 'live', label: 'LIVE', color: '#9DB8AB', ink: '#16362C', size: 'cube', pos: [556, 410, -14], rot: [.18, .14, 0],
    eb: '04 / LIVESTREAMING', title: 'Streams that *hold.*', text: 'Multi-camera streams with a backup for the backup, and a recording afterwards.', go: ['See livestreaming', 'services.html#livestreaming'] },
  { id: 'hello', label: 'SAY / HELLO', color: '#9DB8AB', ink: '#16362C', size: 'std', pos: [792, 474, -40], rot: [.24, -.20, -.40],
    eb: '07 / SAY HELLO', title: 'Got a *story?*', text: 'Send us a brief, a half-formed idea, or just say hi. We reply within one working day.', go: ['Start a project', 'contact.html'] },
  { id: 'make', label: 'WHAT / WE DO', color: '#121212', ink: '#FFFFFF', size: 'std', pos: [1000, 592, 28], rot: [.22, -.40, -.40],
    eb: '05 / WHAT WE DO', title: 'What we *make.*', chips: ['Photography', 'Film', 'Content', 'Livestreaming', 'Design'], go: ['All services', 'services.html'] },
  { id: 'film', label: 'FILM', color: '#EB9922', ink: '#232323', size: 'std', pos: [1196, 616, 120], rot: [.20, -.28, -.32],
    eb: '06 / FILMMAKING', title: 'Films people *forward.*', text: 'Story-led films for campaigns and programmes, cut with two review rounds.', go: ['See filmmaking', 'services.html#filmmaking'] }
];
/* when a container is hoisted, the ones resting on it settle */
const DROPS = {
  about: [['live', { dy: 90 }]],
  work: [['about', { dy: 194 }], ['live', { dy: 194 }], ['hello', { dy: 126, rz: .30, rx: -.05 }]]
};

/* ---------- helpers ---------- */
let dirty = true;
const ez = {
  outQuad: t => 1 - (1 - t) * (1 - t), inQuad: t => t * t, inOutQuad: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  outCubic: t => 1 - Math.pow(1 - t, 3), inOutCubic: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
};
function tween(d, fn, e = ez.outQuad) {
  if (RM || d <= 0) { fn(1); dirty = true; return Promise.resolve(); }
  return new Promise(res => {
    const t0 = performance.now();
    (function step(now) {
      const u = Math.min(1, (now - t0) / (d * 1000));
      fn(e(u)); dirty = true;
      if (u < 1) requestAnimationFrame(step); else res();
    })(t0);
  });
}
const wait = s => (RM || s <= 0) ? Promise.resolve() : new Promise(r => setTimeout(r, s * 1000));
const lerp = (a, b, t) => a + (b - a) * t;

async function boot() {
  try { await Promise.all([document.fonts.load('700 40px "Readex Pro"'), document.fonts.load('400 16px "Questrial"')]); } catch (e) { /* fall back to whatever loaded */ }

  /* ---------- renderer, scene, camera ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(20, 1, 1, 10000);

  scene.add(new THREE.AmbientLight(0xffffff, 2.2));
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2a5446, .22));
  const key = new THREE.DirectionalLight(0xfffaf4, .78);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -.0006; key.shadow.normalBias = .6;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xffe6d8, .35);
  scene.add(fill, fill.target);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), new THREE.ShadowMaterial({ opacity: .22 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -742, 0); floor.receiveShadow = true;
  scene.add(floor);

  /* ---------- materials ---------- */
  const nmCache = new Map(), matCache = new Map();
  function normalMap(rep, rot) {
    const key = rep + '|' + rot;
    if (nmCache.has(key)) return nmCache.get(key);
    const c = document.createElement('canvas'); c.width = 64; c.height = 4;
    const g = c.getContext('2d');
    for (let x = 0; x < 64; x++) {
      const nx = Math.cos(2 * Math.PI * x / 64) * .62, nz = Math.sqrt(1 - nx * nx);
      g.fillStyle = 'rgb(' + ((nx * .5 + .5) * 255 | 0) + ',128,' + ((nz * .5 + .5) * 255 | 0) + ')';
      g.fillRect(x, 0, 1, 4);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, rep), 1); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
    if (rot) { t.center.set(.5, .5); t.rotation = Math.PI / 2; }
    nmCache.set(key, t); return t;
  }
  function corr(color, len, rot) {
    const key = color + '|' + Math.round(len / 10) + '|' + !!rot;
    if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: .6, metalness: 0, normalMap: normalMap(Math.round(len / 10), rot), normalScale: new THREE.Vector2(.55, .55) }));
    return matCache.get(key);
  }
  function flat(color, rough = .7) {
    const key = 'f' + color + rough;
    if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 }));
    return matCache.get(key);
  }
  const shade = (hex, f) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();

  function labelTexture(text, ink, w, h) {
    const W = 1024, H = Math.round(W * h / w);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const lines = text.split(' / ');
    let fs = H * (lines.length === 2 ? .27 : .30);
    const setFont = s => { g.font = '700 ' + s + 'px "Readex Pro", system-ui, sans-serif'; };
    setFont(fs);
    const widest = Math.max.apply(null, lines.map(l => g.measureText(l).width));
    if (widest > W * .82) { fs *= W * .82 / widest; setFont(fs); }
    g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'left';
    const lh = fs * .9, y0 = H / 2 - (lines.length - 1) * lh / 2;
    lines.forEach((l, i) => g.fillText(l, W * .075, y0 + i * lh));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  /* ---------- a container ---------- */
  const box = (w, h, d, mats, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
  function buildContainer(def) {
    const [L, H, D] = SIZES[def.size];
    const g = new THREE.Group();
    const col = def.color, ins = flat(COL.inside, .85), fl = flat(col), bar = flat(shade(col, .9), .45);
    // [+x, -x, +y, -y, +z, -z]
    g.add(box(L, H, T, [fl, fl, fl, fl, ins, corr(col, L)], 0, 0, -D / 2 + T / 2));                         // back wall
    g.add(box(L, T, D, [fl, fl, corr(col, L, true), ins, fl, fl], 0, H / 2 - T / 2, 0));                    // roof
    g.add(box(L, T, D, [fl, fl, ins, corr(col, L, true), fl, fl], 0, -H / 2 + T / 2, 0));                   // floor
    g.add(box(T, H, D, [ins, corr(col, D), fl, fl, fl, fl], -L / 2 + T / 2, 0, 0));                          // left end
    g.add(box(T, H, D, [corr(col, D), ins, fl, fl, fl, fl], L / 2 - T / 2, 0, 0));                          // right end
    // frame
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
      g.add(box(F, H + 1, F, bar, a * (L / 2 - F / 2), 0, b * (D / 2 - F / 2)));
    });
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
      g.add(box(L + 1, F, F, bar, 0, a * (H / 2 - F / 2), b * (D / 2 - F / 2)));
      g.add(box(F, F, D + 1, bar, a * (L / 2 - F / 2), b * (H / 2 - F / 2), 0));
    });
    // doors
    const dW = L / 2 - F, dH = H - 2 * F, doors = [];
    [-1, 1].forEach(s => {
      const pv = new THREE.Group(); pv.position.set(s * (L / 2 - F), 0, D / 2 - F / 2);
      const door = box(dW, dH, T, [fl, fl, fl, fl, corr(col, dW), ins], -s * dW / 2, 0, 0);
      pv.add(door);
      [.32, .72].forEach(f => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, dH * .92, 8), flat(COL.rods, .4));
        rod.position.set(-s * dW * f, 0, T / 2 + 1.2); rod.castShadow = true; pv.add(rod);
      });
      g.add(pv); doors.push(pv);
    });
    // label
    const lw = L - 2 * F, lh = H - 2 * F;
    const lm = new THREE.MeshStandardMaterial({ map: labelTexture(def.label, def.ink, lw, lh), transparent: true, roughness: .6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), lm);
    label.position.set(0, 0, D / 2 - F / 2 + T / 2 + 2.2); g.add(label);

    g.userData = { id: def.id };
    g.position.set(def.pos[0], -def.pos[1], def.pos[2]);
    g.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
    scene.add(g);
    return { def, group: g, dim: [L, H, D], doors, label, home: { pos: g.position.clone(), quat: g.quaternion.clone(), rot: g.rotation.clone() }, cur: null };
  }
  const items = {}; DEFS.forEach(d => { items[d.id] = buildContainer(d); });

  /* ---------- the crane ---------- */
  const steel = new THREE.MeshStandardMaterial({ color: COL.steel, roughness: .38, metalness: .1 });
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 9000, 20), steel); rail.rotation.z = Math.PI / 2; rail.castShadow = false; scene.add(rail);
  const bolts = new THREE.InstancedMesh(new THREE.SphereGeometry(2.2, 8, 6), new THREE.MeshStandardMaterial({ color: COL.bolts, roughness: .5 }), 140); scene.add(bolts);
  const trolley = new THREE.Group();
  const tb = new THREE.Mesh(new RoundedBoxGeometry(62, 30, 30, 4, 7), steel); tb.castShadow = true; trolley.add(tb);
  [-17, 17].forEach(x => { const w = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 8, 16), steel); w.rotation.x = Math.PI / 2; w.position.set(x, 8, -10); trolley.add(w); });
  const hub = new THREE.Mesh(new RoundedBoxGeometry(22, 16, 20, 3, 4), steel); hub.position.y = -22; hub.castShadow = true; trolley.add(hub);
  scene.add(trolley);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 1, 10), new THREE.MeshStandardMaterial({ color: '#d9d6d0', roughness: .5 })); cable.castShadow = true; scene.add(cable);
  const spreader = new THREE.Group();
  const sp1 = new THREE.Mesh(new RoundedBoxGeometry(58, 22, 30, 3, 5), steel); sp1.position.y = -12; sp1.castShadow = true;
  const sp2 = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 6, 14), steel); sp2.position.y = 2;
  const sp3 = new THREE.Mesh(new THREE.BoxGeometry(90, 6, 10), steel); sp3.position.y = -21; sp3.castShadow = true;
  spreader.add(sp1, sp2, sp3); scene.add(spreader);

  /* ---------- frame: design px to screen ---------- */
  let vw = 0, vh = 0, k = 1, tx = 0, ty = 0, n = 1, portrait = false, railY = 0, cx0 = 0;
  const probe = document.createElement('canvas').getContext('2d');
  const toWorld = (sx, sy) => ({ x: (sx - tx) / k, y: -(sy - ty) / k });
  let trolleyX = 720, sBottom = 0;

  function fitWord() {
    const word = wordEl.textContent;
    probe.font = '700 100px "Readex Pro", system-ui, sans-serif';
    const w100 = probe.measureText(word).width + word.length * (-3.5);
    const fs = 100 * (vw * 1.005) / w100;
    probe.font = '700 ' + fs + 'px "Readex Pro", system-ui, sans-serif';
    const m = probe.measureText(word);
    const fA = m.fontBoundingBoxAscent || fs * .95, fD = m.fontBoundingBoxDescent || fs * .25, cap = m.actualBoundingBoxAscent || fs * .72;
    const baseGap = portrait ? 34 * n : 35 * k;
    const bottom = baseGap - ((fs - (fA + fD)) / 2 + fD);
    wordEl.style.fontSize = fs + 'px'; wordEl.style.left = (-vw * .004) + 'px'; wordEl.style.bottom = bottom + 'px';
    return vh - baseGap - cap;                                           // screen y of the top of the capitals
  }

  function layout() {
    vw = stage.clientWidth; vh = stage.clientHeight;
    if (!vw || !vh) return;
    portrait = vw / vh < 1.05;
    if (!portrait) { k = Math.min(vw / 1440, vh / 900); tx = (vw - 1440 * k) / 2; ty = vh - 900 * k; n = Math.max(.62, k); }
    else { n = Math.min(1, Math.max(.62, vw / 560)); k = vw / 1130; tx = vw / 2 - 768 * k; }
    root.style.setProperty('--n', n);
    const wordTop = fitWord();
    if (portrait) ty = wordTop - 716 * k;

    renderer.setSize(vw, vh, false);
    cam.aspect = vw / vh;
    const c = toWorld(vw / 2, vh / 2); cx0 = c.x;
    const Dd = (vh / k / 2) / Math.tan(10 * Math.PI / 180), pitch = 8 * Math.PI / 180;
    cam.position.set(c.x, c.y + Math.sin(pitch) * Dd, Math.cos(pitch) * Dd);
    cam.near = .3 * Dd; cam.far = 3 * Dd; cam.lookAt(c.x, c.y, 0); cam.updateProjectionMatrix();
    key.position.set(c.x - 500, c.y + 1500, 1100); key.target.position.set(c.x, c.y, 0); key.target.updateMatrixWorld();
    const ext = Math.max(vw, vh) / k * .75; const sc = key.shadow.camera;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 10; sc.far = 4000; sc.updateProjectionMatrix();
    fill.position.set(c.x + 900, c.y + 200, 900); fill.target.position.set(c.x, c.y, 0);

    const navEl = document.querySelector('header.nav');
    const railScreen = Math.max(73 * k, 73 * n, (navEl ? navEl.offsetHeight : 0) + 8);   // the rail hangs just below the top bar
    railY = toWorld(0, railScreen).y;
    rail.position.set(c.x, railY, -10);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 140; i++) { m4.makeTranslation(c.x + (i - 70) * 72, railY, -3.5); bolts.setMatrixAt(i, m4); }
    bolts.instanceMatrix.needsUpdate = true;
    if (!open) { trolleyX = Math.min(Math.max(trolleyX, c.x - 4000), c.x + 4000); sBottom = railY - 31 - 118 - 24; }

    pill.style.right = (34 * n) + 'px'; pill.style.top = (railScreen + 26 * n) + 'px';
    if (open) { const t = hangTarget(open); open.group.position.copy(t.pos); open.group.scale.setScalar(t.s); follow(open); placeCard(open); }
    craneUpdate(); dirty = true;
  }

  function craneUpdate() {
    trolley.position.set(trolleyX, railY - 6, 6);
    const top = railY - 31, bottom = sBottom;
    spreader.position.set(trolleyX, bottom + 24, 6);
    const len = Math.max(1, top - (bottom + 24));
    cable.scale.y = len; cable.position.set(trolleyX, (top + bottom + 24) / 2, 6);
  }
  const attachOf = it => it.group.localToWorld(new V3(0, it.dim[1] / 2, 0));
  function follow(it) { it.group.updateMatrixWorld(true); const a = attachOf(it); trolleyX = a.x; sBottom = a.y; craneUpdate(); }

  /* ---------- hanging pose and the card ---------- */
  function hangTarget(it) {
    const [L, H] = it.dim; const c = toWorld(vw / 2, vh / 2);
    let x = c.x, y, s;
    if (!portrait) {
      const bodyH = Math.max(218 * k, Math.min(170, vh * .42)) / k;
      y = railY - 48 * Math.min(1, bodyH / 218) - bodyH / 2;
      s = Math.min(2.5 * bodyH / L, bodyH / H);
    } else {
      let pileTop = -1e9; DEFS.forEach(d => { pileTop = Math.max(pileTop, -d.pos[1] + SIZES[d.size][1] * .7); });
      const yTop = railY - 40, yBot = pileTop + 40, gap = Math.max(100, yTop - yBot);
      y = (yTop + yBot) / 2;
      const fitW = vw * (vw < 360 ? .93 : .86) / k, fitH = Math.min(.62 * fitW, gap * .8);
      s = Math.min(fitW / L, fitH / H);
    }
    return { pos: new V3(x, y, 70), s };
  }
  function placeCard(it) {
    it.group.updateMatrixWorld(true); cam.updateMatrixWorld();
    const [L, H, D] = it.dim; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
      const v = new V3(a * (L / 2 - F), b * (H / 2 - F), -D / 2 + T); it.group.localToWorld(v); v.project(cam);
      const sx = (v.x + 1) / 2 * vw, sy = (1 - v.y) / 2 * vh;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    });
    const w = x1 - x0, h = y1 - y0;
    card.style.left = x0 + 'px'; card.style.top = y0 + 'px'; card.style.width = w + 'px'; card.style.height = h + 'px';
    card.style.setProperty('--c', Math.min(h / 200, w / 480));
    card.classList.toggle('tight', h < 112);
    // keep the pill clear of an open container on short landscape screens
    const pr = pill.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    const hit = !(pr.left - sr.left > x1 + 8 || pr.right - sr.left < x0 - 8 || pr.top - sr.top > y1 + 8 || pr.bottom - sr.top < y0 - 8);
    pill.style.opacity = hit ? 0 : 1;
  }
  const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function fillCard(def) {
    const title = esc(def.title).replace(/\*(.+?)\*/g, '<em>$1</em>');
    card.innerHTML = '<div class="eb">' + esc(def.eb) + '</div><h2>' + title + '</h2>' +
      (def.text ? '<p>' + esc(def.text) + '</p>' : '') +
      (def.chips ? '<div class="chips">' + def.chips.map(c => '<span>' + esc(c) + '</span>').join('') + '</div>' : '') +
      (def.go ? '<a class="go" href="' + def.go[1] + '">' + esc(def.go[0]) + '</a>' : '');
  }

  /* ---------- doors ---------- */
  const theta = () => (portrait ? 98 : 122) * Math.PI / 180;
  function setDoors(it, a) {
    it.doors[0].rotation.y = -theta() * a; it.doors[1].rotation.y = theta() * a;      // outward, like a gatefold
    const o = Math.max(0, 1 - 8 * a); it.label.material.opacity = o; it.label.visible = o > .001;
  }

  /* ---------- picking and closing ---------- */
  let open = null, busy = false, pending = null;
  const idMat = new THREE.Matrix4();

  function settle(id, back) {
    const out = [];
    (DROPS[id] || []).forEach(([tid, d]) => {
      const t = items[tid], h = t.home;
      const dropped = { y: h.pos.y - d.dy, rx: h.rot.x + (d.rx || 0), rz: h.rot.z + (d.rz || 0) };
      const from = { y: t.group.position.y, rx: t.group.rotation.x, rz: t.group.rotation.z };
      const to = back ? { y: h.pos.y, rx: h.rot.x, rz: h.rot.z } : dropped;
      out.push(tween(back ? .3 : .38, u => {
        t.group.position.y = lerp(from.y, to.y, u); t.group.rotation.x = lerp(from.rx, to.rx, u); t.group.rotation.z = lerp(from.rz, to.rz, u);
      }, back ? ez.outQuad : ez.inQuad).then(() => back ? null : tween(.18, u => { t.group.position.y = to.y + Math.sin(Math.PI * u) * (1 - u) * 4; }, x => x)));
    });
    return Promise.all(out);
  }
  function shadows(it, on) { it.group.traverse(o => { if (o.isMesh) o.castShadow = on; }); }

  async function pickUp(id) {
    const it = items[id], h = it.home, tgt = hangTarget(it);
    it.group.rotation.copy(h.rot); it.group.position.copy(h.pos); it.group.scale.setScalar(1); it.group.updateMatrixWorld(true);
    const att = attachOf(it);
    // 1. travel along the rail
    const x0 = trolleyX, dist = Math.abs(att.x - x0);
    await tween(.22 + dist / 2600, u => { trolleyX = lerp(x0, att.x, u); craneUpdate(); }, ez.inOutCubic);
    // 2. lower the cable, 3. grab
    const b0 = sBottom;
    await tween(.36, u => { sBottom = lerp(b0, att.y, u); craneUpdate(); }, ez.outQuad);
    await wait(.08);
    // 4. hoist (the supported ones settle 0.12 s in)
    shadows(it, false);
    wait(.12).then(() => settle(id, false));
    const q0 = h.quat.clone(), qI = new THREE.Quaternion();
    await tween(.55, u => {
      it.group.position.lerpVectors(h.pos, tgt.pos, u);
      it.group.quaternion.slerpQuaternions(q0, qI, u);
      it.group.scale.setScalar(lerp(1, tgt.s, u));
      follow(it);
    }, ez.outQuad);
    // 5. a small settling swing
    await tween(.7, u => {
      it.group.quaternion.setFromEuler(new THREE.Euler(0, 0, .03 * Math.sin(3 * Math.PI * u) * (1 - u)));
      follow(it);
    }, x => x);
    it.group.quaternion.identity(); it.group.updateMatrixWorld(true); follow(it);
    open = it;
    await wait(.05);
    fillCard(it.def); placeCard(it);
    wait(.15).then(() => card.classList.add('on'));
    // 6. doors
    await tween(.42, u => setDoors(it, u), ez.outCubic);
  }

  async function putBack() {
    const it = open; if (!it) return;
    card.classList.remove('on'); pill.style.opacity = 1;
    await tween(.17, u => setDoors(it, 1 - u), ez.inQuad);
    await wait(.06);
    const h = it.home, p0 = it.group.position.clone(), s0 = it.group.scale.x, q0 = it.group.quaternion.clone();
    open = null;
    wait(.24).then(() => settle(it.def.id, true));
    await tween(.42, u => {
      it.group.position.lerpVectors(p0, h.pos, u);
      it.group.quaternion.slerpQuaternions(q0, h.quat, u);
      it.group.scale.setScalar(lerp(s0, 1, u));
      follow(it);
    }, ez.inOutQuad);
    it.group.position.copy(h.pos); it.group.quaternion.copy(h.quat); it.group.scale.setScalar(1);
    await tween(.2, u => { it.group.position.y = h.pos.y + Math.sin(Math.PI * u) * (1 - u) * 5; }, x => x);
    it.group.position.copy(h.pos); shadows(it, true);
    const b0 = sBottom, b1 = railY - 31 - 118 - 24;
    await tween(.3, u => { sBottom = lerp(b0, b1, u); craneUpdate(); }, ez.outQuad);
  }

  async function choose(id) {
    if (busy) { pending = id; return; }
    busy = true;
    try {
      do {
        const want = pending || id; pending = null; id = null;
        if (open && open.def.id === want) { await putBack(); }
        else { if (open) await putBack(); await pickUp(want); }
      } while (pending);
    } finally { busy = false; }
  }

  /* ---------- pointer and keyboard ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const groups = Object.values(items).map(i => i.group);
  function hitId(e) {
    const r = cv.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const h = ray.intersectObjects(groups, true)[0];
    if (!h) return null;
    let o = h.object; while (o && !(o.userData && o.userData.id)) o = o.parent;
    return o ? o.userData.id : null;
  }
  cv.addEventListener('click', e => { const id = hitId(e); if (id) choose(id); });
  cv.addEventListener('pointermove', e => { cv.style.cursor = hitId(e) ? 'pointer' : ''; });
  addEventListener('keydown', e => { if (e.key === 'Escape' && open) choose(open.def.id); });
  const menu = document.getElementById('dmenu');
  DEFS.forEach(d => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Open ' + d.label.replace(' / ', ' ').toLowerCase();
    b.addEventListener('click', () => choose(d.id)); menu.appendChild(b);
  });

  /* ---------- go ---------- */
  new ResizeObserver(layout).observe(stage);
  layout();
  (function loop() { if (dirty) { renderer.render(scene, cam); dirty = false; } requestAnimationFrame(loop); })();

  // entrance
  if (!RM) {
    [wordEl.parentElement, pill, eyebrow].forEach((el, i) => {
      el.animate(i === 0 ? [{ opacity: 0, transform: 'translateY(18%)' }, { opacity: 1, transform: 'none' }] : [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
        { duration: i === 0 ? 1100 : 850, delay: 120 + i * 70, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
    });
  }
  stage.classList.add('ready');
}

boot().catch(err => { console.error(err); stage.classList.add('nogl'); });
