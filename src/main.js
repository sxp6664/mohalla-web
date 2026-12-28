// Mohalla: Saat Thikri in the browser. Rendering, camera, input, HUD and game feel around game.js.
import * as THREE from 'three';
import { Sky } from '../vendor/addons/Sky.js';
import { buildWorld } from './world.js';
import { makePerson } from './people.js';
import { SaatThikri } from './game.js';
import * as T from './textures.js';
import { initAudio, sfx, toggleMute } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(pointer: coarse)').matches || params.has('touch');
if (isTouch) document.body.classList.add('touch');

// ---------------------------------------------------------------- quality
const QUALITY = ['low', 'medium', 'high'];
let quality = params.get('q') || (isTouch ? 'medium' : 'high');
function pixelRatio() { return Math.min(devicePixelRatio, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1); }

// ---------------------------------------------------------------- renderer and scene
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: params.has('test') });
renderer.setPixelRatio(pixelRatio());
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
camera.position.set(0, 6, 14);

const sky = new Sky(); sky.scale.setScalar(450); scene.add(sky);
const sun = new THREE.DirectionalLight('#ffd9a8', 3.0);
sun.castShadow = true;
sun.shadow.camera.left = -16; sun.shadow.camera.right = 16; sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 90; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);
const hemi = new THREE.HemisphereLight('#bcd4ff', '#8a6a48', 0.8); scene.add(hemi);
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;

const { updatables, lamps } = buildWorld(scene, quality);
const lampLights = [];
for (const l of lamps) if (l.pos) { const pl = new THREE.PointLight(l.kind === 'stall' ? '#ffc070' : '#ffd29a', 0, l.kind === 'stall' ? 7 : 14, 1.6); pl.position.copy(l.pos); scene.add(pl); lampLights.push(pl); }

// stars for night
const stars = (() => {
  const n = 600, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const th = Math.random() * Math.PI * 2, ph = Math.random() * 0.45 * Math.PI; arr.set([Math.cos(th) * Math.sin(ph) * 300, Math.cos(ph) * 300, Math.sin(th) * Math.sin(ph) * 300], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0 }));
  scene.add(p); return p;
})();

// ---------------------------------------------------------------- time of day
const TIMES = {
  golden: { name: 'Golden hour', elev: 9, azim: -58, turbidity: 10, rayleigh: 3.2, mie: 0.009, sun: '#ffae5c', sunI: 6.0, hemiSky: '#ffcfa0', hemiGround: '#5a3c26', hemiI: 0.38, fog: '#e6a46a', exposure: 0.86, lamps: 0.25, stars: 0 },
  noon: { name: 'Afternoon', elev: 52, azim: -70, turbidity: 6, rayleigh: 1.2, mie: 0.004, sun: '#fff3e0', sunI: 3.4, hemiSky: '#cfe2ff', hemiGround: '#9a7a58', hemiI: 0.9, fog: '#cdd8e0', exposure: 0.62, lamps: 0, stars: 0 },
  night: { name: 'Night', elev: -6, azim: -58, turbidity: 2, rayleigh: 0.4, mie: 0.002, sun: '#9fb4ff', sunI: 0.45, hemiSky: '#38466e', hemiGround: '#1d1814', hemiI: 0.35, fog: '#141a2a', exposure: 1.05, lamps: 1, stars: 0.9 },
};
let timeKey = params.get('time') || 'golden';
function applyTime(key) {
  timeKey = key; const P = TIMES[key];
  const u = sky.material.uniforms;
  u.turbidity.value = P.turbidity; u.rayleigh.value = P.rayleigh; u.mieCoefficient.value = P.mie; u.mieDirectionalG.value = 0.85;
  const phi = THREE.MathUtils.degToRad(90 - Math.max(P.elev, -2)), theta = THREE.MathUtils.degToRad(P.azim);
  const dir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
  u.sunPosition.value.copy(dir);
  // the shadow-casting light: real sun, or a moon from the same side at night
  const ld = key === 'night' ? new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(50), theta) : dir.clone();
  if (key === 'golden') { ld.y = Math.max(ld.y, 0.2); }
  sun.position.copy(ld.normalize().multiplyScalar(40)); sun.target.position.set(0, 0, 0);
  sun.color.set(P.sun); sun.intensity = P.sunI;
  hemi.color.set(P.hemiSky); hemi.groundColor.set(P.hemiGround); hemi.intensity = P.hemiI;
  scene.fog = new THREE.Fog(P.fog, 22, key === 'night' ? 60 : 110);
  renderer.toneMappingExposure = P.exposure;
  for (const l of lamps) if (l.mat) l.mat.emissiveIntensity = l.kind === 'bulb' ? 0.3 + P.lamps * 2.5 : P.lamps * 3.0;
  for (const pl of lampLights) pl.intensity = P.lamps * 7;
  stars.material.opacity = P.stars;
  sky.visible = key !== 'night';
  scene.background = key === 'night' ? new THREE.Color('#0b1020') : null;
  // image-based lighting from the sky
  const envScene = new THREE.Scene();
  if (key !== 'night') { const s2 = new Sky(); s2.scale.setScalar(100); Object.assign(s2.material.uniforms, {}); for (const k in u) if (s2.material.uniforms[k]) s2.material.uniforms[k].value = u[k].value; envScene.add(s2); }
  else envScene.background = new THREE.Color('#1a2340');
  if (envRT) envRT.dispose();
  envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = key === 'night' ? 0.25 : key === 'golden' ? 0.3 : 0.45;
}
applyTime(timeKey);

function applyQuality() {
  renderer.setPixelRatio(pixelRatio());
  const size = quality === 'high' ? 4096 : quality === 'medium' ? 2048 : 1024;
  sun.shadow.mapSize.set(size, size);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  renderer.shadowMap.type = quality === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.needsUpdate = true;
}
applyQuality();

// ---------------------------------------------------------------- players, stones, ball
const game = new SaatThikri();
const UNIFORM_YOU = { shirt: '#f4f1ea', shorts: '#23305a', ring: '#ffd34a' };
const UNIFORM_TEAM = { shirt: '#f4f1ea', shorts: '#23305a', ring: '#ffffff' };
const UNIFORM_CPU = { shirt: '#c8382a', shorts: '#2c2420', stripe: '#9b2a1f', ring: '#c8382a' };
const teamA = [], teamB = [];   // teamA = your team (white), teamB = CPU (red)
for (let i = 0; i < 5; i++) {
  const you = makePerson({ ...(i === 0 ? UNIFORM_YOU : UNIFORM_TEAM), long: i === 2 || i === 4, scale: 0.98 + (i % 3) * 0.02 });
  const cpu = makePerson({ ...UNIFORM_CPU, long: i === 1 || i === 3, scale: 0.97 + (i % 2) * 0.04 });
  scene.add(you.root); scene.add(cpu.root);
  teamA.push(you); teamB.push(cpu);
}
// a floating marker over your own head
const marker = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 4), new THREE.MeshBasicMaterial({ color: '#ffd34a' }));
marker.rotation.x = Math.PI; scene.add(marker);

const stoneMeshes = game.stones.map((s, i) => {
  const geo = new THREE.BoxGeometry(1, 1, 1, 4, 1, 4);
  const p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) {   // chip the corners so they look like broken tiles, not boxes
    const x = p.getX(k), z = p.getZ(k);
    const edge = Math.max(Math.abs(x), Math.abs(z));
    p.setX(k, x * (1 - 0.08 * Math.random() * edge)); p.setZ(k, z * (1 - 0.08 * Math.random() * edge));
    if (p.getY(k) > 0) p.setY(k, p.getY(k) - Math.random() * 0.12);
  }
  geo.computeVertexNormals();
  const col = new THREE.Color().setRGB(...game.stones[i].color, THREE.SRGBColorSpace);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: T.clayTexture('#' + col.getHexString()), roughness: 0.85 }));
  m.castShadow = true; m.receiveShadow = true; scene.add(m);
  return m;
});
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 16), new THREE.MeshStandardMaterial({ map: T.tennisBallTexture(), roughness: 0.95 }));
ballMesh.castShadow = true; scene.add(ballMesh);
const ballTrail = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: '#f6ffb0', transparent: true, opacity: 0.0, depthWrite: false }));
scene.add(ballTrail);

// throw warning: a red ring under you and a red "!" over the defender who is about to throw at you
const warnRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.6, 32), new THREE.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: 0, depthWrite: false }));
warnRing.rotation.x = -Math.PI / 2; scene.add(warnRing);
const bang = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#ff3b2f'; g.font = 'bold 110px sans-serif'; g.textAlign = 'center'; g.fillText('!', 32, 104); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); sp.scale.set(0.35, 0.7, 1); sp.visible = false; scene.add(sp); return sp; })();

// aim guide: dotted arc in front of the thrower
const guideDots = [];
const dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false });
for (let i = 0; i < 16; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), dotMat.clone()); scene.add(d); guideDots.push(d); }

// dust particles
const dustTex = T.softDot();
const dust = [];
function spawnDust(at, count, speed, color, size = 0.25) {
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color, transparent: true, opacity: 0.7, depthWrite: false }));
    const a = Math.random() * Math.PI * 2, sp = speed * (0.4 + 0.6 * Math.random());
    s.position.set(at.x, at.y + 0.1, at.z);
    const life = 0.6 + Math.random() * 0.7;
    dust.push({ s, v: new THREE.Vector3(Math.cos(a) * sp, 0.6 + Math.random() * 1.8, Math.sin(a) * sp), life, max: life, size: size * (0.6 + Math.random() * 0.8) });
    scene.add(s);
  }
}

// ---------------------------------------------------------------- input
const keys = new Set();
let spaceWas = false, eWas = false, aimDx = 0, aimDy = 0, needRelease = false, ctrlYaw = null;
const stick = { x: 0, z: 0, active: false };
let touchA = false, touchB = false;
addEventListener('keydown', (e) => {
  if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
  keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
  if (!started) return;
  if (e.code === 'KeyT') { const ks = Object.keys(TIMES); applyTime(ks[(ks.indexOf(timeKey) + 1) % ks.length]); toast('Time: ' + TIMES[timeKey].name); }
  if (e.code === 'KeyG') { quality = QUALITY[(QUALITY.indexOf(quality) + 1) % 3]; applyQuality(); toast('Quality: ' + quality); }
  if (e.code === 'KeyM') { toast(toggleMute() ? 'Sound off' : 'Sound on'); }
  if (e.code === 'KeyF') { const f = $('fps'); f.style.display = f.style.display === 'block' ? 'none' : 'block'; }
  if (e.code === 'KeyR') { game.reset(); toast('New match'); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
let dragging = null;
canvas.addEventListener('pointerdown', (e) => { dragging = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (dragging && dragging.id === e.pointerId) { aimDx += e.clientX - dragging.x; aimDy += e.clientY - dragging.y; dragging.x = e.clientX; dragging.y = e.clientY; } });
canvas.addEventListener('pointerup', () => { dragging = null; });
// touch joystick and buttons
{
  const st = $('stick'), knob = $('knob');
  let sid = null, cx = 0, cy = 0;
  st.addEventListener('pointerdown', (e) => { sid = e.pointerId; const r = st.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; st.setPointerCapture(sid); move(e); });
  const move = (e) => { if (e.pointerId !== sid) return; let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy), mx = 50; if (l > mx) { dx *= mx / l; dy *= mx / l; } knob.style.transform = `translate(${dx}px, ${dy}px)`; stick.x = dx / mx; stick.z = dy / mx; stick.active = true; };
  st.addEventListener('pointermove', move);
  const end = (e) => { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ''; stick.x = stick.z = 0; stick.active = false; };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  for (const [id, set] of [['btnA', (v) => (touchA = v)], ['btnB', (v) => (touchB = v)]]) {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { set(true); b.classList.add('down'); b.setPointerCapture(e.pointerId); e.preventDefault(); });
    const up = () => { set(false); b.classList.remove('down'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }
}
// scripted input for automated tests: ?test and window.__input
window.__input = null;

function readInput() {
  const k = (c) => keys.has(c);
  const s = window.__input || {};
  let space = k('Space') || touchA || !!s.space;
  if (needRelease) { if (space) space = false; else needRelease = false; }
  const e = k('KeyE') || touchB || !!s.e;
  const inp = {
    space, spaceJust: space && !spaceWas, e, eJust: e && !eWas, q: k('KeyQ'),
    aimDx, aimDy, aimKeys: { x: 0, y: 0 }, move: { x: 0, z: 0 }, turn: 0,
  };
  spaceWas = space; eWas = e; aimDx = 0; aimDy = 0;
  let mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  let mz = (k('KeyS') || k('ArrowDown') ? 1 : 0) - (k('KeyW') || k('ArrowUp') ? 1 : 0);
  if (s.move) { mx += s.move.x; mz += s.move.z; }
  if (stick.active) { mx += stick.x; mz += stick.z; }
  // movement is relative to the camera, so "up" on the stick always runs away from the camera
  // While a direction is held, keep the mapping it started with, even if the camera turns meanwhile
  // (e.g. when the throws end and the scramble camera takes over). It updates when you let go.
  const held = Math.abs(mx) + Math.abs(mz) > 0.05;
  if (!held || ctrlYaw === null) ctrlYaw = Math.atan2(camera.position.x - camLook.x, camera.position.z - camLook.z);
  const c = Math.cos(ctrlYaw), sn = Math.sin(ctrlYaw);
  inp.move.x = mx * c + mz * sn; inp.move.z = -mx * sn + mz * c;
  inp.aimKeys.x = mx; inp.aimKeys.y = -mz;
  inp.turn = mx;
  if (s.aimDx) inp.aimDx += s.aimDx;
  return inp;
}

// ---------------------------------------------------------------- HUD
const big = $('big'), sub = $('sub');
function bigText(text, color) { big.textContent = text; big.style.color = color; big.classList.remove('show'); void big.offsetWidth; big.classList.add('show'); }
let subTimer = 0;
function subText(text, secs = 2.5) { sub.textContent = text; sub.classList.add('show'); subTimer = secs; }
let toastTimer = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); toastTimer = 1.6; }
function flash(a = 0.5) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = a; requestAnimationFrame(() => { f.style.transition = 'opacity .5s'; f.style.opacity = 0; }); }
const hintEl = $('hint'), roleEl = $('role'), powerEl = $('power'), powerFill = powerEl.querySelector('.fill');
const kb = (k) => `<kbd>${k}</kbd>`;
function updateHud() {
  $('sYou').textContent = game.playerScore; $('sCpu').textContent = game.cpuScore;
  const dots = $('throws').querySelectorAll('i');
  dots.forEach((d, i) => d.classList.toggle('used', game.phase === 'throw' ? i < game.thrower : true));
  $('throws').style.visibility = game.phase === 'throw' ? 'visible' : 'hidden';
  const bars = $('stack').querySelectorAll('b'); const n = game.stacked();
  bars.forEach((b, i) => { b.classList.toggle('on', i < n); b.style.height = 6 + (6 - i) * 2 + 'px'; });
  const me = game.playerAttacking ? game.attackers[0] : game.defenders[0];
  let role = game.playerAttacking ? 'Your team: attacking' : 'Your team: defending';
  let hint = '';
  if (game.phase === 'throw') {
    if (game.playerAttacking && !game.ball.thrown) {
      hint = isTouch ? 'Drag to aim · hold THROW to charge, release to throw' : `Aim ${kb('A')}${kb('D')} ${kb('W')}${kb('S')} or drag · hold ${kb('Space')} to charge, release to throw`;
      role = `Throw ${game.thrower + 1} of 3`;
    } else if (!game.playerAttacking) { hint = 'The other team is throwing. Get ready to chase the ball.'; role = 'Defending · their throw ' + (game.thrower + 1) + ' of 3'; }
  } else if (game.phase === 'scramble') {
    if (game.playerAttacking) {
      if (me.eliminated) { hint = 'You are out. Your teammates are still rebuilding.'; }
      else if (me.carriedStone !== -1) hint = Math.hypot(me.pos.x, me.pos.z) < 1.45 ? (isTouch ? 'Tap STACK!' : `Press ${kb('E')} to stack!`) : 'Bring the stone to the ring';
      else hint = isTouch ? 'Run to a stone · PICK · DODGE when you see the red ring' : `Run ${kb('WASD')} to a stone · ${kb('E')} pick up · ${kb('Space')} dodge when the red ring flashes`;
      role = 'Rebuild the pile · ' + game.active() + ' of 5 still in';
    } else {
      if (game.ball.heldBy === 0) hint = isTouch ? 'Turn with the stick · tap THROW at a runner' : `Turn ${kb('A')}${kb('D')} · ${kb('Space')} to throw at a runner`;
      else hint = isTouch ? 'Run to the ball to catch it' : `Run ${kb('WASD')} to the ball to catch it`;
      role = 'Tag them out · ' + game.active() + ' runners left';
    }
  } else if (game.phase === 'over') {
    hint = game.roundOverTimer > 1 ? (isTouch ? 'Tap THROW to continue' : `Press ${kb('Space')} to continue`) : '';
    role = game.matchOver ? 'Match over' : 'Round over';
  }
  hintEl.innerHTML = hint; hintEl.style.visibility = hint ? 'visible' : 'hidden';
  roleEl.textContent = role;
  const aiming = game.phase === 'throw' && game.playerAttacking && !game.ball.thrown;
  powerEl.style.display = aiming ? 'block' : 'none';
  powerFill.style.height = Math.round(((game.power - 0.3) / 0.7) * 100) + '%';
  $('btnA').textContent = game.phase === 'scramble' && game.playerAttacking ? 'DODGE' : 'THROW';
  $('btnB').textContent = game.playerAttacking && me.carriedStone !== -1 ? 'STACK' : 'PICK';
}

// ---------------------------------------------------------------- game events -> feel
let timeScale = 1, slowmo = 0, shake = 0, crowdCheer = 0;
function handleEvents() {
  for (const ev of game.events) {
    switch (ev.type) {
      case 'throw': sfx.whoosh(0.9, 1); break;
      case 'defThrow': sfx.whoosh(0.7, 1.25, pan(game.ball.pos)); break;
      case 'pass': sfx.whoosh(0.35, 1.45, pan(game.ball.pos)); break;
      case 'catch': sfx.catch_(ev.human ? 1 : 0.6, pan(game.ball.pos)); break;
      case 'bounce': sfx.bounce(ev.v); break;
      case 'dodge': sfx.whoosh(0.4, 1.7); spawnDust(game.attackers[0].pos, 6, 1.2, '#d8b98c', 0.22); break;
      case 'pickup': sfx.pickup(); break;
      case 'stack': sfx.stack(ev.n); if (ev.n >= 5) subText(ev.n === 6 ? 'One more stone!' : `${ev.n} of 7 stacked`, 1.4); break;
      case 'nothingNear': toast('No stone close enough'); break;
      case 'tooFar': toast('Get inside the chalk ring to stack'); break;
      case 'smash':
        timeScale = 0.25; slowmo = 0.5; shake = 0.35; crowdCheer = 2.5; flash(0.35);
        spawnDust(new THREE.Vector3(0, 0, 0), 34, 3.2, '#d8b98c', 0.4);
        bigText('SMASH!', '#ff9a1a'); sfx.crash(); sfx.cheer(0.4);
        break;
      case 'scramble': subText(game.playerAttacking ? 'Rebuild the pile! Dodge the ball!' : 'Catch the ball and tag them out!', 2.2); break;
      case 'tag': {
        shake = Math.max(shake, 0.14);
        spawnDust(ev.at, 12, 1.8, '#ffe08a', 0.3);
        sfx.thud(1, pan(ev.at));
        if (game.playerAttacking && ev.a === 0) bigText('YOU ARE OUT!', '#f0463a');
        else if (game.playerAttacking) bigText('TEAMMATE OUT!', '#f07a3a');
        else { bigText('OUT!', '#5df07a'); crowdCheer = 1.5; }
        break;
      }
      case 'roundOver': {
        const txt = /PITTHU/.test(ev.banner) ? 'PITTHU!' : /TAGGED/.test(ev.banner) ? 'ALL OUT!' : /MISSED/.test(ev.banner) ? '3 MISSES!' : /CAUGHT/.test(ev.banner) ? 'CAUGHT!' : 'ROUND OVER';
        shake = Math.max(shake, 0.15);
        sfx.whistle(0.5);
        if (game.matchOver) {
          const won = game.playerScore > game.cpuScore;
          setTimeout(() => { bigText(won ? 'YOU WIN!' : 'YOU LOSE!', won ? '#ffd34a' : '#f0463a'); won ? sfx.fanfare() : sfx.sad(); subText(`Final score ${game.playerScore}–${game.cpuScore} · press Space for a rematch`, 6); }, 900);
          if (won) { crowdCheer = 4; spawnDust(new THREE.Vector3(0, 0, 0), 40, 3.5, '#ffd34a', 0.35); }
        } else {
          subText(describe(ev.banner, ev.playerScored), 3.5);
        }
        bigText(txt, ev.playerScored ? '#5df07a' : '#f0463a');
        ev.playerScored ? (sfx.cheer(0.8), (crowdCheer = 3)) : sfx.groan(0.8);
        if (txt === 'PITTHU!') spawnDust(new THREE.Vector3(0, 0, 0), 20, 2, '#ffd34a', 0.3);
        break;
      }
      case 'newRound': needRelease = true; if (started) { sfx.whistle(0.6); subText(game.playerAttacking ? 'Your team attacks: 3 throws to smash the pile' : 'Your team defends: stop them rebuilding', 2.5); } break;
      case 'rematch': needRelease = true; break;
      case 'nextThrower': needRelease = true; subText(`Missed! Throw ${game.thrower + 1} of 3`, 1.8); break;
    }
  }
  game.events.length = 0;
}
function describe(banner, scored) {
  if (/PITTHU/.test(banner)) return scored ? 'Your team rebuilt all 7 stones' : 'They rebuilt the pile before you tagged them';
  if (/TAGGED/.test(banner)) return scored ? 'You tagged every runner out' : 'Your whole team got tagged';
  if (/MISSED/.test(banner)) return scored ? 'They missed all 3 throws. Teams swap.' : 'All 3 throws missed. Teams swap.';
  if (/CAUGHT/.test(banner)) return scored ? 'Caught on the full! Teams swap.' : 'A defender caught it on the full. Teams swap.';
  return '';
}
const pan = (p) => Math.max(-0.8, Math.min(0.8, p.x / 7));

// ---------------------------------------------------------------- camera
const camLook = new THREE.Vector3(0, 0.5, 0);
const camPos = new THREE.Vector3(0, 6, 14);
const camBack = new THREE.Vector3(0, 0, 1);
let titleAngle = 0, snapCam = false, camSide = 1, outTime = 0;
// Trees the camera must stay clear of (centre and foliage radius), and the lane's open space.
const CAM_AVOID = [[-6.95, -6.4, 3.0], [6.4, 13.5, 2.7]];
function keepCameraInLane(p) {
  p.x = Math.max(-5.3, Math.min(5.3, p.x));
  p.z = Math.max(-17, Math.min(18.5, p.z));
  for (const [tx, tz, r] of CAM_AVOID) {
    const dx = p.x - tx, dz = p.z - tz, d = Math.hypot(dx, dz);
    if (d < r && p.y < 7) { const k = (r - d) / Math.max(d, 0.01); p.x += dx * k; p.z += dz * k; p.x = Math.max(-5.3, Math.min(5.3, p.x)); }
  }
  return p;
}
function updateCamera(dt, rt) {
  outTime = game.playerAttacking && game.attackers[0].eliminated && game.phase === 'scramble' ? outTime + dt : 0;
  const want = new THREE.Vector3(), look = new THREE.Vector3();
  let lerp = 4;
  if (!started) {
    titleAngle += dt * 0.08;
    want.set(Math.sin(titleAngle) * 4.8, 3.6 + Math.sin(titleAngle * 0.7) * 0.6, Math.cos(titleAngle) * 10.5);
    look.set(0, 1.2, 0); lerp = 2;
  } else if (game.phase === 'throw' && game.playerAttacking) {
    const th = game.attackers[game.thrower];
    const d = new THREE.Vector3(Math.sin(game.aimYaw), 0, -1).normalize();
    const right = new THREE.Vector3(-d.z, 0, d.x);
    want.copy(th.pos).addScaledVector(d, -2.6).addScaledVector(right, 0.6); want.y = 1.95;
    look.copy(th.pos).addScaledVector(d, 7.5); look.y = 0.35 + game.aimPitch * 4;
    if (game.ball.thrown) { look.lerp(game.ball.pos, 0.35); lerp = 3; } else lerp = 8;
  } else if (game.phase === 'throw') {
    const me = game.defenders[0];
    want.set(me.pos.x * 0.6, 5.5, me.pos.z - 7.5); look.set(me.pos.x * 0.3, 0.6, 2.5);
  } else {
    const me = game.playerAttacking ? game.attackers[0] : game.defenders[0];
    if (game.playerAttacking && me.eliminated) {
      // you're out: hold on the spot for a moment, then rise slowly from the same side (the view never turns)
      if (outTime < 1.0) { want.copy(camPos); look.copy(camLook); }
      else { want.set(0, 10, 12.5); look.set(0, 0, -1.5); lerp = 1.2; }
    }
    else {
      // Always from the throwing-line end of the lane: the camera never swaps ends, so the controls
      // never flip under you.
      want.set(me.pos.x * 0.45, 6.2, me.pos.z + 6.8);
      look.set(me.pos.x * 0.85, 0.6, me.pos.z - 1.4);
      lerp = 5;
    }
  }
  if (started) keepCameraInLane(want);
  const k = snapCam ? 1 : 1 - Math.exp(-lerp * dt);
  snapCam = false;
  camPos.lerp(want, k); camLook.lerp(look, k);
  camera.position.copy(camPos);
  if (shake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
  camera.lookAt(camLook);
}

// ---------------------------------------------------------------- sync visuals to game state
const tmp = new THREE.Vector3();
function syncVisuals(t) {
  const pa = game.playerAttacking;
  const attackersVis = pa ? teamA : teamB, defendersVis = pa ? teamB : teamA;
  for (let i = 0; i < 5; i++) {
    const a = game.attackers[i], va = attackersVis[i];
    va.root.position.set(a.pos.x, 0, a.pos.z); va.root.rotation.y = a.yaw;
    const isThrower = game.phase === 'throw' && i === game.thrower;
    va.pose({ time: t, clap: game.phase === 'throw' && !isThrower && !a.eliminated, phase: a.animPhase, blend: a.moveBlend, throwAnim: isThrower ? a.throwAnim : 0, holdBall: isThrower && !game.ball.thrown, charge: game.charging ? (game.power - 0.3) / 0.7 : 0, carry: a.carriedStone !== -1, crouch: a.actionTimer > 0 && game.phase === 'scramble' ? 0.8 : 0, sit: a.eliminated });
    if (a.eliminated) va.root.position.set(-7.45, 0.3, a.pos.z), va.root.rotation.y = Math.PI / 2;
    const d = game.defenders[i], vd = defendersVis[i];
    vd.root.position.set(d.pos.x, 0, d.pos.z); vd.root.rotation.y = d.yaw;
    vd.pose({ time: t, ready: game.ball.heldBy !== i && d.throwAnim <= 0, phase: d.animPhase, blend: d.moveBlend, throwAnim: d.throwAnim, holdBall: game.ball.heldBy === i });
    if (va.ring) va.ring.visible = !a.eliminated;
  }
  const me = pa ? teamA[0] : teamA[0];
  const mePos = pa ? game.attackers[0] : game.defenders[0];
  marker.position.set(me.root.position.x, 1.95 + Math.sin(t * 4) * 0.05, me.root.position.z);
  marker.visible = started && !(pa && mePos.eliminated) && !(game.phase === 'throw' && pa);
  marker.rotation.y = t * 2;

  game.stones.forEach((s, i) => {
    const m = stoneMeshes[i];
    m.scale.set(s.half.x * 2, s.half.y * 2, s.half.z * 2);
    m.rotation.set(s.rot.x, s.rot.y, s.rot.z);
    // a carried stone is drawn in the carrier's hands, at chest height
    const carrier = game.attackers.findIndex(a => !a.eliminated && a.carriedStone === i);
    if (carrier >= 0) { const a = game.attackers[carrier]; m.position.set(a.pos.x + Math.sin(a.yaw) * 0.32, 1.02, a.pos.z + Math.cos(a.yaw) * 0.32); }
    else m.position.copy(s.pos);
  });
  // ball: in the hand while aiming, otherwise where the physics says
  const b = game.ball;
  ballMesh.position.copy(b.pos);
  ballMesh.rotation.x += b.vel.z * 0.05; ballMesh.rotation.z -= b.vel.x * 0.05;
  const speed = b.vel.length();
  ballTrail.position.copy(b.pos).addScaledVector(b.vel, -0.03);
  ballTrail.material.opacity = b.thrown && speed > 6 ? 0.25 : 0;
  ballTrail.scale.setScalar(1 + speed * 0.04);

  // throw warning
  const meA = game.attackers[0];
  const holder = b.heldBy >= 0 ? game.defenders[b.heldBy] : null;
  const threatened = started && pa && game.phase === 'scramble' && !meA.eliminated && holder && holder.aimTarget === 0;
  const urgency = threatened ? Math.min(1, Math.max(0.25, 1 - holder.holdTimer / 1.2)) : 0;
  warnRing.material.opacity = threatened ? (0.35 + 0.5 * Math.abs(Math.sin(t * (6 + 10 * urgency)))) * (0.5 + urgency * 0.5) : 0;
  warnRing.position.set(meA.pos.x, 0.03, meA.pos.z);
  bang.visible = !!threatened;
  if (threatened) { bang.position.set(holder.pos.x, 2.35 + Math.sin(t * 8) * 0.06, holder.pos.z); }

  // aim guide
  const aiming = started && game.phase === 'throw' && pa && !b.thrown;
  const sway = Math.sin(game.time * 2.2) * 0.004;
  const v = new THREE.Vector3(Math.sin(game.aimYaw + sway), game.aimPitch, -1).normalize().multiplyScalar(THREE.MathUtils.lerp(12.5, 21.5, game.power));
  const p = b.pos.clone();
  for (let i = 0; i < guideDots.length; i++) {
    const dot = guideDots[i];
    dot.visible = aiming;
    if (!aiming) continue;
    const tt = 0.022 * (i + 1);
    dot.position.set(p.x + v.x * tt, p.y + v.y * tt - 4.9 * tt * tt, p.z + v.z * tt);
    dot.material.opacity = 0.75 * (1 - i / guideDots.length);
    dot.visible = dot.position.y > 0;
  }
}

// ---------------------------------------------------------------- loop
let started = false, last = performance.now(), acc = 0, fpsAcc = 0, fpsN = 0;
const STEP = 1 / 120;   // the game runs on a fixed step: the lesson from the C++ engine's frame-rate bug
function frame(now) {
  requestAnimationFrame(frame);
  let rt = Math.min(0.1, (now - last) / 1000); last = now;
  if (window.__fixedDt) rt = window.__fixedDt;
  const t = now / 1000;
  if (started) {
    const inp = readInput();
    acc += rt * timeScale;
    let first = true;
    while (acc >= STEP) {
      game.update(first ? inp : { ...inp, spaceJust: false, eJust: false, aimDx: 0, aimDy: 0 }, STEP);
      first = false; acc -= STEP;
      handleEvents();
    }
    if (first) {   // no step ran this frame: keep one-shot presses for the next one
      if (inp.spaceJust) spaceWas = false;
      if (inp.eJust) eWas = false;
    }
    if (slowmo > 0) slowmo -= rt; else timeScale = Math.min(1, timeScale + rt * 2.5);
    updateHud();
  }
  shake *= Math.exp(-rt * 5); if (shake < 0.002) shake = 0;
  crowdCheer = Math.max(0, crowdCheer - rt);
  subTimer -= rt; if (subTimer <= 0) sub.classList.remove('show');
  toastTimer -= rt; if (toastTimer <= 0) $('toast').classList.remove('show');
  for (let i = dust.length - 1; i >= 0; i--) {
    const d = dust[i]; d.life -= rt;
    d.s.position.addScaledVector(d.v, rt); d.v.multiplyScalar(Math.pow(0.08, rt)); d.v.y -= 1.2 * rt;
    const k = d.life / d.max; d.s.material.opacity = 0.7 * k; d.s.scale.setScalar(d.size * (1.6 - k));
    if (d.life <= 0) { scene.remove(d.s); d.s.material.dispose(); dust.splice(i, 1); }
  }
  syncVisuals(t);
  for (const u of updatables) u(t, crowdCheer > 0);
  updateCamera(rt, t);
  renderer.render(scene, camera);
  fpsAcc += rt; fpsN++;
  if (fpsAcc > 0.5) { $('fps').textContent = Math.round(fpsN / fpsAcc) + ' fps · ' + quality; fpsAcc = 0; fpsN = 0; }
}
requestAnimationFrame(frame);

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(pixelRatio()); });

// ---------------------------------------------------------------- title
const play = $('play');
renderer.compile(scene, camera);
play.disabled = false; $('loading').textContent = isTouch ? 'best in landscape · sound on' : 'sound on · best with headphones';
function start() {
  if (started) return;
  initAudio();
  started = true;
  $('title').classList.add('hide'); $('credit').style.display = 'none'; $('hud').style.display = 'block';
  sfx.whistle(0.8);
  subText('Your team attacks first: 3 throws to smash the pile', 3);
  snapCam = true;
  document.body.classList.add('playing');
  needRelease = true;   // the key or tap that started the game must be released before it charges a throw
  game.events.length = 0;
}
play.addEventListener('click', start);
addEventListener('keydown', (e) => { if (!started && (e.code === 'Space' || e.code === 'Enter') && !play.disabled) { e.preventDefault(); start(); } });
window.__warnOp = () => warnRing.material.opacity; window.__game = game; window.__start = start; window.__applyTime = applyTime; window.__camera = camera;
