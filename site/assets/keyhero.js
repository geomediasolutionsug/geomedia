/* Geo Media keychain hero.
   Five charms hang on their own chains from a steel keyring: a camera, a bead strand in brand green,
   a lens, the 3D Geo mark and a clapperboard. Real rigid-body physics (Rapier); still at rest,
   pushed away by the mouse. Loader, entrance and drop-in as in the brief. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import RAPIER from 'rapier';

const D = document, hero = D.getElementById('kh'), canvas = D.getElementById('khCanvas');
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const loader = D.getElementById('khLoader');
const T_LOAD = performance.now();

/* ---------- easing ---------- */
const expoOut = t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
const expoIn = t => t <= 0 ? 0 : Math.pow(2, 10 * (t - 1));
const expoInOut = t => t <= 0 ? 0 : t >= 1 ? 1 : t < .5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
const elasticOut = t => t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t - .25) * 2 * Math.PI) + 1;
const css = (fn, n = 24) => 'linear(' + Array.from({ length: n + 1 }, (_, i) => fn(i / n).toFixed(4)).join(',') + ')';

/* ---------- loader and entrance ---------- */
let ready3D = false, exited = false, onEntrance = null;
function loaderIn() {
  if (!loader) return;
  if (RM) { loader.remove(); return; }
  loader.querySelector('span').animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], { duration: 700, delay: 150, easing: css(expoOut), fill: 'forwards' });
}
function maybeExit() {
  if (exited || !loader || !loader.isConnected) { if (!exited) { exited = true; entrance(); } return; }
  if (!ready3D || performance.now() - T_LOAD < 1400) return;
  exited = true;
  const line = loader.querySelector('span');
  line.animate([{ transform: 'none' }, { transform: 'translateY(-110%)' }], { duration: 550, easing: css(expoIn), fill: 'forwards' });
  setTimeout(() => {
    entrance();
    const w = loader.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 800, easing: css(expoInOut), fill: 'forwards' });
    w.onfinish = () => loader.remove();
  }, 400);
}
function entrance() {
  if (RM) return;
  const ease = css(expoOut);
  hero.querySelectorAll('.kh-h .m>span').forEach((el, i) => el.animate([{ transform: 'translateY(105%)' }, { transform: 'none' }], { duration: 1200, delay: 350 + i * 60, easing: ease, fill: 'backwards' }));
  [hero.querySelector('.kh-sub'), hero.querySelector('.kh-btn')].forEach((el, i) => el.animate([{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 1000, delay: 550 + i * 100, easing: ease, fill: 'backwards' }));
  const nav = D.querySelector('.nav');
  if (nav) nav.animate([{ transform: 'translate(-50%,-20px)', opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1 }], { duration: 900, delay: 400, easing: ease, fill: 'backwards' });
  if (onEntrance) onEntrance();
}
loaderIn();
const tick = setInterval(() => { maybeExit(); if (exited) clearInterval(tick); }, 50);
setTimeout(() => { ready3D = true; maybeExit(); }, 6000);   // failsafe

/* ---------- 3D ---------- */
function fail() { hero.classList.add('nogl'); ready3D = true; maybeExit(); }

async function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch (e) { fail(); return; }
  await RAPIER.init();

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xe6ece8, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = 1.05;
  const rim = new THREE.DirectionalLight(0xffffff, 1.6); rim.position.set(-29, -14.8, -35); rim.target.position.set(0, 2.2, 0); scene.add(rim, rim.target);
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(6, 10, 12); scene.add(key);

  const camera = new THREE.PerspectiveCamera(35, 1, .1, 500);
  const rig = new THREE.Group(); rig.position.set(0, RM ? 0 : -4, 10); rig.add(camera); scene.add(rig);

  function resize() {
    const w = hero.clientWidth, h = hero.clientHeight, a = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = a;
    if (a >= .9) camera.position.set(0, 1.25, -5.0);   // desktop: 5 units from the charms (brief: 5.6), so they read a little larger else camera.position.set(0, .45, -.2);   // phones: closer than the brief's (0,-.9,2.2) so the charms read larger
    camera.updateProjectionMatrix();
    dirty = true;
  }

  /* ---------- materials ---------- */
  const steel = new THREE.MeshStandardMaterial({ color: 0xa9afba, metalness: 1, roughness: .2 });
  const loopSteel = new THREE.MeshStandardMaterial({ color: 0xcfd3da, metalness: 1, roughness: .18 });
  const green = new THREE.MeshPhysicalMaterial({ color: 0x16362c, roughness: .22, clearcoat: 1, clearcoatRoughness: .06 });
  const orange = new THREE.MeshPhysicalMaterial({ color: 0xeb9922, roughness: .22, clearcoat: 1, clearcoatRoughness: .06 });
  const charcoal = new THREE.MeshPhysicalMaterial({ color: 0x232323, roughness: .42, clearcoat: .5, clearcoatRoughness: .2 });
  const blackMetal = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: .6, roughness: .35 });
  const lensGlass = new THREE.MeshPhysicalMaterial({ color: 0x0f1d1a, metalness: .1, roughness: .04, clearcoat: 1, clearcoatRoughness: .02, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [250, 900] });

  /* ---------- physics ---------- */
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const G = { none: 1 << 0, tags: 1 << 1, chain: 1 << 2 };
  const grp = (member, filter) => (member << 16) | filter;
  const DAMP_L = 2.3, DAMP_A = 2.9;
  const bodies = [];   // every dynamic body (for gravity scale)
  function dyn(x, y, z) {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(DAMP_L).setAngularDamping(DAMP_A).setCanSleep(true));
    bodies.push(b); return b;
  }
  const V = (x, y, z) => ({ x, y, z });

  const RING_Y = 3.2, RING_R = .5;
  const keyring = new THREE.Mesh(new THREE.TorusGeometry(RING_R, .04, 20, 96), steel);
  keyring.position.set(0, RING_Y, 0); scene.add(keyring);
  const ringPoint = th => { const a = (th - 90) * Math.PI / 180; return V(RING_R * Math.cos(a), RING_Y + RING_R * Math.sin(a), 0); };

  const synced = [];   // [body, object3D]
  const chains = [];
  const limits = [];   // [body, maxYawDeg, isCharm]
  const charms = [];

  const startRingGeo = new THREE.TorusGeometry(.12, .0144, 12, 40), endRingGeo = new THREE.TorusGeometry(.08, .0144, 12, 32);
  const linkGeo = new THREE.TorusGeometry(.062, .02, 10, 24); linkGeo.scale(1, 1.5, 1);
  const beadGeo = new THREE.SphereGeometry(.068, 24, 16);

  function loopMesh(y, r = .075) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, r * .3, 12, 32), loopSteel);
    m.rotation.y = Math.PI / 2; m.position.y = y; return m;
  }

  function hang(spec) {
    const base = ringPoint(spec.theta);
    const anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(base.x, base.y, base.z));
    const ringCol = r => RAPIER.ColliderDesc.cuboid(r * .12, r, r).setDensity(5).setCollisionGroups(grp(G.chain, G.tags | G.chain));

    const start = dyn(base.x, base.y, base.z); world.createCollider(ringCol(.12), start);
    world.createImpulseJoint(RAPIER.JointData.spherical(V(0, 0, 0), V(0, 0, 0)), anchor, start, true);
    const sm = new THREE.Mesh(startRingGeo, steel); sm.rotation.y = Math.PI / 2;
    const sg = new THREE.Group(); sg.add(sm); scene.add(sg); synced.push([start, sg]); limits.push([start, 15, false]);

    const links = [];
    for (let i = 0; i < spec.n; i++) {
      const b = dyn(base.x + .5, base.y, base.z);
      world.createCollider(RAPIER.ColliderDesc.ball(.1).setDensity(1).setCollisionGroups(grp(G.chain, G.none)), b);
      if (i === 0) world.createImpulseJoint(RAPIER.JointData.spherical(V(0, -.12, 0), V(0, 0, 0)), start, b, true);
      else world.createImpulseJoint(RAPIER.JointData.rope(spec.L, V(0, 0, 0), V(0, 0, 0)), links[i - 1], b, true);
      links.push(b);
    }
    const end = dyn(base.x, base.y, base.z); world.createCollider(ringCol(.08), end);
    world.createImpulseJoint(RAPIER.JointData.spherical(V(0, -.08, 0), V(0, 0, 0)), links[links.length - 1], end, true);
    const em = new THREE.Mesh(endRingGeo, steel); em.rotation.y = Math.PI / 2;
    const eg = new THREE.Group(); eg.add(em); scene.add(eg); synced.push([end, eg]); limits.push([end, 12, false]);

    const charm = dyn(base.x, base.y, spec.z);
    world.createCollider(spec.collider().setDensity(spec.density).setCollisionGroups(grp(G.tags, G.tags)), charm);
    world.createImpulseJoint(RAPIER.JointData.fixed(V(0, 0, 0), { x: 0, y: 0, z: 0, w: 1 }, V(0, spec.offset, 0), { x: 0, y: 0, z: 0, w: 1 }), end, charm, true);
    const a = (spec.phi - 90) * Math.PI / 180;
    charm.addForce(V(.7 * Math.cos(a), .7 * Math.sin(a), spec.z), true);
    scene.add(spec.model); synced.push([charm, spec.model]); limits.push([charm, 12, true]); charms.push(charm);

    // links: one instanced mesh per chain
    const im = new THREE.InstancedMesh(spec.bead ? beadGeo : linkGeo, spec.bead ? spec.beadMat : steel, spec.n);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im);
    chains.push({ links, im, bead: !!spec.bead, dirs: links.map(() => new THREE.Vector3(0, -1, 0)) });
  }

  /* ---------- festive season: a few decorations, Dec 1 to Jan 6 only ---------- */
  const red = new THREE.MeshPhysicalMaterial({ color: 0xb3121f, roughness: .25, clearcoat: 1, clearcoatRoughness: .08 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0a83a, metalness: 1, roughness: .18 });
  const holly = new THREE.MeshPhysicalMaterial({ color: 0x1f6b3a, roughness: .35, clearcoat: .8 });
  function santaHat(x, y, tilt) {
    const h = new THREE.Group(); h.position.set(x, y, 0); h.rotation.z = tilt;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(.12, .26, 32), red); cone.position.y = .15; h.add(cone);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(.115, .035, 12, 32), snow); trim.rotation.x = Math.PI / 2; trim.position.y = .03; h.add(trim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(.045, 16, 12), snow); pom.position.y = .29; h.add(pom);
    return h;
  }
  function hollySprig() {
    const h = new THREE.Group(), leaf = new THREE.SphereGeometry(1, 20, 12);
    for (const [a, x] of [[.5, -.11], [-.5, .11]]) { const l = new THREE.Mesh(leaf, holly); l.scale.set(.13, .05, .02); l.position.set(x, .02, 0); l.rotation.z = a; h.add(l); }
    for (const [x, y] of [[-.035, 0], [.035, 0], [0, .045]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(.035, 16, 12), red); b.position.set(x, y, .03); h.add(b); }
    return h;
  }
  function bauble(mat) {
    const b = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.075, 32, 20), mat); ball.position.y = -.11; b.add(ball);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .03, 16), gold); cap.position.y = -.035; b.add(cap);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(.016, .005, 8, 16), gold); hook.position.y = -.012; b.add(hook);
    return b;
  }
  const decos = [];    // [chainIndex, linkIndex, object, twinkle?]
  const now0 = new Date(), mo = now0.getMonth(), day = now0.getDate();
  const FESTIVE = mo === 11 || (mo === 0 && day <= 6);

  /* ---------- charm models ---------- */
  function cameraModel() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new RoundedBoxGeometry(.9, .58, .3, 5, .07), charcoal); body.position.y = -.07; g.add(body);
    const grip = new THREE.Mesh(new RoundedBoxGeometry(.2, .52, .36, 4, .06), charcoal); grip.position.set(-.33, -.09, .02); g.add(grip);
    const hump = new THREE.Mesh(new RoundedBoxGeometry(.34, .16, .24, 4, .04), charcoal); hump.position.y = .29; g.add(hump);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.21, .23, .24, 48), blackMetal); barrel.rotation.x = Math.PI / 2; barrel.position.set(.04, -.07, .26); g.add(barrel);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.2, .022, 12, 48), orange); ring.position.set(.04, -.07, .38); g.add(ring);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(.17, 48), lensGlass); glass.position.set(.04, -.07, .381); g.add(glass);
    const shutter = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .06, 24), orange); shutter.position.set(.3, .25, 0); g.add(shutter);
    const flash = new THREE.Mesh(new RoundedBoxGeometry(.12, .07, .02, 2, .015), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: .3 })); flash.position.set(.3, .1, .155); g.add(flash);
    g.add(loopMesh(.44));
    if (FESTIVE) g.add(santaHat(-.25, .22, .4));
    return g;
  }
  function lensModel() {
    const g = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .42, 64), blackMetal); barrel.rotation.x = Math.PI / 2; g.add(barrel);
    for (const z of [-.12, -.06, 0]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.345, .018, 10, 64), charcoal); r.position.z = z; g.add(r); }
    const band = new THREE.Mesh(new THREE.TorusGeometry(.345, .03, 12, 64), orange); band.position.z = .13; g.add(band);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.29, .035, 12, 64), blackMetal); rim.position.z = .21; g.add(rim);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(.42, 48, 24, 0, Math.PI * 2, 0, .72), lensGlass); glass.rotation.x = Math.PI / 2; glass.position.z = -.12; g.add(glass);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(.17, .012, 8, 48), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: .8, roughness: .3 })); inner.position.z = .19; g.add(inner);
    g.add(loopMesh(.43));
    return g;
  }
  function stripeTex() {
    const c = D.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d');
    x.fillStyle = '#232323'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#F4F4F4';
    for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 32, 32); x.lineTo(i * 32 + 16, 32); x.lineTo(i * 32 + 32, 0); x.lineTo(i * 32 + 16, 0); x.closePath(); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function slateTex() {
    const c = D.createElement('canvas'); c.width = 512; c.height = 360; const x = c.getContext('2d');
    x.fillStyle = '#232323'; x.fillRect(0, 0, 512, 360);
    x.strokeStyle = 'rgba(244,244,244,.55)'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(24, 150); x.lineTo(488, 150); x.moveTo(24, 250); x.lineTo(488, 250); x.moveTo(256, 150); x.lineTo(256, 340); x.stroke();
    x.fillStyle = '#EB9922'; x.font = '700 62px "Readex Pro", system-ui, sans-serif'; x.fillText('GEO MEDIA', 30, 110);
    x.fillStyle = '#F4F4F4'; x.font = '400 26px "Questrial", system-ui, sans-serif';
    x.fillText('SCENE', 36, 190); x.fillText('TAKE', 272, 190); x.fillText('KAMPALA', 36, 290); x.fillText('ROLL', 272, 290);
    x.font = '700 44px "Readex Pro", system-ui, sans-serif'; x.fillText('01', 36, 236); x.fillText('1', 272, 236); x.fillText('A', 272, 334);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function slateModel() {
    const g = new THREE.Group(), st = stripeTex();
    const board = new THREE.Mesh(new RoundedBoxGeometry(.8, .6, .06, 3, .025), charcoal); board.position.y = -.1; g.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.76, .54), new THREE.MeshStandardMaterial({ map: slateTex(), roughness: .5 })); face.position.set(0, -.1, .031); g.add(face);
    const barMat = [charcoal, charcoal, charcoal, charcoal, new THREE.MeshStandardMaterial({ map: st, roughness: .4 }), charcoal];
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.8, .11, .06), barMat); bar.position.y = .25; g.add(bar);
    const stick = new THREE.Mesh(new THREE.BoxGeometry(.82, .11, .06), barMat);
    stick.geometry.translate(.41, 0, 0); stick.position.set(-.4, .33, .005); stick.rotation.z = .16; g.add(stick);
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .08, 16), loopSteel); hinge.rotation.x = Math.PI / 2; hinge.position.set(-.4, .31, 0); g.add(hinge);
    g.add(loopMesh(.47));
    if (FESTIVE) { const sp = hollySprig(); sp.position.set(.27, -.33, .06); sp.scale.setScalar(1.15); g.add(sp); }
    return g;
  }
  async function geoModel() {
    const g = new THREE.Group(), inner = new THREE.Group();
    const txt = await fetch('assets/brand/logo-mark-green.svg').then(r => r.text());
    const data = new SVGLoader().parse(txt);
    data.paths.forEach(p => {
      const fill = (p.userData && p.userData.style && p.userData.style.fill || '').toUpperCase();
      const mat = fill === '#EB9922' ? orange : green;
      SVGLoader.createShapes(p).forEach(s => {
        const geo = new THREE.ExtrudeGeometry(s, { depth: mat === orange ? 12 : 9, bevelEnabled: true, bevelThickness: 4, bevelSize: 1.6, bevelSegments: 6, curveSegments: 28 });
        inner.add(new THREE.Mesh(geo, mat));
      });
    });
    const sc = 1.02 / 86;
    inner.scale.set(sc, -sc, sc);
    const box = new THREE.Box3().setFromObject(inner), c = box.getCenter(new THREE.Vector3());
    inner.position.sub(c);
    g.add(inner);
    g.add(loopMesh(.55));
    return g;
  }

  let geo;
  try { geo = await geoModel(); } catch (e) { geo = new THREE.Group(); }

  /* ---------- the five charms, left to right ---------- */
  const C = RAPIER.ColliderDesc;
  const beadMat = new THREE.MeshPhysicalMaterial({ color: 0x16362c, roughness: .12, clearcoat: 1, clearcoatRoughness: .04 });
  const endBead = new THREE.Mesh(new THREE.SphereGeometry(.085, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0xeb9922, roughness: .12, clearcoat: 1, clearcoatRoughness: .04 }));
  const endBeadG = new THREE.Group(); endBeadG.add(endBead);
  hang({ theta: -50, phi: -64, z: -.2, collider: () => C.cuboid(.45, .37, .17), density: 1.4, offset: .49, n: 8, L: .06, model: cameraModel() });
  hang({ theta: -18, phi: -16, z: .4, collider: () => C.ball(.12), density: 30, offset: .22, n: 9, L: .135, bead: true, beadMat, model: endBeadG });
  hang({ theta: 14, phi: 10, z: .8, collider: () => C.cuboid(.38, .38, .21), density: 1.4, offset: .5, n: 9, L: .06, model: lensModel() });
  hang({ theta: 40, phi: 46, z: .15, collider: () => C.cuboid(.5, .48, .12), density: 1.4, offset: .6, n: 10, L: .06, model: geo });
  hang({ theta: 84, phi: 88, z: -.25, collider: () => C.cuboid(.42, .42, .06), density: 2, offset: .54, n: 9, L: .06, model: slateModel() });

  if (FESTIVE) {
    decos.push([1, 5, bauble(red)], [3, 6, bauble(gold)], [4, 4, bauble(red)]);
    const bulbCols = [0xff3b30, 0xffc24a, 0x5ee08a, 0xff3b30, 0xffc24a];
    let k = 0;
    for (const c of [0, 2, 3, 4]) for (const i of [4, 7]) {
      const col = bulbCols[k % bulbCols.length];
      const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2, roughness: .3 });
      const bulb = new THREE.Group(), g = new THREE.Mesh(new THREE.SphereGeometry(.045, 16, 12), m); g.position.z = .09; bulb.add(g);
      decos.push([c, i, bulb, { m, ph: k * 1.7, sp: 1.6 + (k % 3) * .5 }]); k++;
    }
    for (const d of decos) scene.add(d[2]);
  }

  /* ---------- per-frame helpers ---------- */
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
  const ident = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0), tw = new THREE.Quaternion(), sc1 = new THREE.Vector3(1, 1, 1);
  function keepUpright() {
    for (const [b, lim, isCharm] of limits) {
      if (b.isSleeping()) continue;
      const r = b.rotation(); q.set(r.x, r.y, r.z, r.w);
      v.set(0, 0, 1).applyQuaternion(q);
      const yaw = Math.atan2(v.x, v.z) * 180 / Math.PI;
      if (Math.abs(yaw) > lim) {
        q2.setFromAxisAngle(yAxis, (Math.sign(yaw) * lim - yaw) * Math.PI / 180); q.premultiply(q2);
        b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, false);
        const av = b.angvel(); b.setAngvel({ x: av.x, y: 0, z: av.z }, false);
      }
      if (isCharm) { q.slerp(ident, .001); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, false); }
    }
  }
  function sync(dt) {
    for (const [b, o] of synced) { const t = b.translation(), r = b.rotation(); o.position.set(t.x, t.y, t.z); o.quaternion.set(r.x, r.y, r.z, r.w); }
    const k = Math.min(1, 10 * dt);
    for (const ch of chains) {
      const L = ch.links;
      for (let i = 0; i < L.length; i++) {
        const p = L[i].translation(), nb = L[i + 1] || null, pb = L[i - 1] || null;
        if (nb) { const n = nb.translation(); v.set(n.x - p.x, n.y - p.y, n.z - p.z); }
        else if (pb) { const n = pb.translation(); v.set(p.x - n.x, p.y - n.y, p.z - n.z); }
        if (v.lengthSq() > 1e-8) { v.normalize(); ch.dirs[i].lerp(v, k).normalize(); }
        q.setFromUnitVectors(up, ch.dirs[i]);
        if (!ch.bead) { tw.setFromAxisAngle(up, (i * 16 + (i % 2 ? 90 : 0)) * Math.PI / 180); q.multiply(tw); }
        m4.compose(v.set(p.x, p.y, p.z), q, sc1); ch.im.setMatrixAt(i, m4);
      }
      ch.im.instanceMatrix.needsUpdate = true;
    }
    const t = performance.now() / 1000;
    for (const [c, i, o, tw] of decos) {
      const p = chains[c].links[i].translation(); o.position.set(p.x, p.y, p.z);
      if (tw) tw.m.emissiveIntensity = RM ? 1 : .45 + .9 * (.5 + .5 * Math.sin(t * tw.sp + tw.ph));
    }
  }

  /* ---------- mouse push ---------- */
  const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), P = new THREE.Vector3();
  let inside = false;
  addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    inside = e.clientY >= r.top && e.clientY <= r.bottom;
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }, { passive: true });
  function push(dt) {
    if (!inside || RM || dt > .1) return;
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, P)) return;
    for (const b of charms) {
      const t = b.translation(), dx = t.x - P.x, dy = t.y - P.y, dz = t.z - P.z, d = Math.hypot(dx, dy, dz);
      if (d <= 0 || d >= 2) continue;
      const s = 4.4 * Math.pow(1 - d / 2, 2) * dt / d;
      b.applyImpulse({ x: dx * s, y: dy * s, z: dz * s }, true);
    }
  }

  /* ---------- entrance: camera rises, charms float, then drop ---------- */
  const setGravity = s => bodies.forEach(b => b.setGravityScale(s, true));
  let ent = null;
  onEntrance = () => { ent = { t0: performance.now() + 500, dur: 1500 }; setGravity(-.25); };
  if (exited) onEntrance();   // the loader left before the 3D finished loading: still rise and drop
  if (RM) { setGravity(1); for (let i = 0; i < 240; i++) world.step(); }
  else setGravity(-.25);

  /* ---------- loop ---------- */
  let visible = true, dirty = true, acc = 0, last = performance.now();
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) last = performance.now(); }).observe(hero);
  addEventListener('resize', resize); resize();

  world.timestep = 1 / 60;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) return;
    let dt = Math.min((now - last) / 1000, .1); last = now;
    if (ent) {
      const p = (now - ent.t0) / ent.dur;
      if (p >= 0) {
        const e = elasticOut(Math.min(1, p));
        rig.position.y = -4 + 4 * e;
        if (p >= 1) { setGravity(1); ent = null; }
      }
    }
    if (!RM) {
      acc += dt;
      while (acc >= 1 / 60) { push(1 / 60); world.step(); keepUpright(); acc -= 1 / 60; }
    }
    sync(dt);
    renderer.render(scene, camera);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); ready3D = true; maybeExit(); });
}

start().catch(err => { console.warn('keychain hero:', err); fail(); });
