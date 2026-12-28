// The lane: houses, wires, a neem tree, an auto-rickshaw, a chai stall, bunting, spectators.
import * as THREE from 'three';
import * as T from './textures.js';
import { makePerson } from './people.js';

const { rr, rnd } = T;

function std(opts) { return new THREE.MeshStandardMaterial({ roughness: 0.9, ...opts }); }
function box(w, h, d, m, x, y, z, parent, cast = true, recv = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.castShadow = cast; mesh.receiveShadow = recv;
  parent.add(mesh); return mesh;
}
function cyl(rt, rb, h, m, x, y, z, parent, seg = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh); return mesh;
}

const WALL_COLORS = ['#e9d6b0', '#d9a86c', '#c9d8c4', '#e6c3b4', '#b9d0df', '#efe2c4', '#d8b98a', '#cfe0d2', '#f0cfa0', '#d6c1e0'];
const SIGNS = [
  { text: 'SHARMA TUITION', color: '#7a1f1f' }, { text: '98250 47XXX', color: '#203a6b' },
  { text: 'JAI SHREE KRISHNA', color: '#8a3a10' }, { text: 'STOP OPEN TOILET', color: '#1f5a2a' }, null, null, null,
];

export function buildWorld(scene, quality) {
  const updatables = [];
  const lamps = [];          // street lamps and string bulbs: turned on at night
  const world = new THREE.Group();
  scene.add(world);

  // ---------------- ground ----------------
  const gt = T.groundTextures();
  const groundMat = std({ map: gt.map, roughnessMap: gt.rough, bumpMap: gt.bump, bumpScale: 1.2, roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; world.add(ground);
  gt.map.repeat.set(14, 14); gt.rough.repeat.set(14, 14); gt.bump.repeat.set(14, 14);

  // cement drain channels along both sides, and a strip of paver blocks
  const cement = std({ color: '#9b958c', roughness: 0.95 });
  for (const s of [-1, 1]) {
    box(0.45, 0.06, 60, cement, s * 7.55, 0.03, 0, world, false);
    box(0.2, 0.14, 60, cement, s * 7.25, 0.07, 0, world);
  }

  // chalk: ring around the pile and the throwing line
  const chalk = T.chalkTexture();
  const chalkMat = new THREE.MeshBasicMaterial({ map: chalk, transparent: true, depthWrite: false, color: '#ffffff' });
  const ringGeo = new THREE.RingGeometry(0.7, 0.86, 64, 1);
  const uv = ringGeo.attributes.uv; const pos = ringGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) { const a = Math.atan2(pos.getY(i), pos.getX(i)); const r = Math.hypot(pos.getX(i), pos.getY(i)); uv.setXY(i, (a / Math.PI + 1) * 4, (r - 0.7) / 0.16); }
  const ring = new THREE.Mesh(ringGeo, chalkMat.clone()); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; world.add(ring);
  const lineMat = chalkMat.clone(); lineMat.map = chalk.clone(); lineMat.map.repeat.set(4, 1); lineMat.map.needsUpdate = true;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 0.14), lineMat); line.rotation.x = -Math.PI / 2; line.position.set(0, 0.012, 5.15); world.add(line);

  // ---------------- houses ----------------
  const tileTex = T.roofTileTexture();
  const woodMat = std({ map: T.woodTexture('#6b4326') });
  const darkWin = std({ color: '#1b1713', roughness: 0.6 });
  const grillMat = std({ color: '#2b2f33', roughness: 0.5, metalness: 0.6 });
  const tankMat = std({ color: '#151515', roughness: 0.55 });
  const parapetCap = std({ color: '#cfc6b6' });
  let ci = 0;

  function window_(g, x, y, z, w, h, shutterCol) {
    box(w, h, 0.06, darkWin, x, y, z + 0.01, g, false);
    const fr = std({ color: shutterCol ?? '#3d6b55', roughness: 0.7 });
    box(w + 0.12, 0.06, 0.1, fr, x, y + h / 2, z + 0.03, g); box(w + 0.12, 0.06, 0.1, fr, x, y - h / 2, z + 0.03, g);
    box(0.06, h, 0.1, fr, x - w / 2, y, z + 0.03, g); box(0.06, h, 0.1, fr, x + w / 2, y, z + 0.03, g);
    for (let i = 1; i < 6; i++) box(0.015, h, 0.015, grillMat, x - w / 2 + (w * i) / 6, y, z + 0.06, g, false);
    box(w, 0.015, 0.015, grillMat, x, y, z + 0.06, g, false);
    // half-open wooden shutter
    if (rnd() < 0.6) { const sh = box(w / 2, h, 0.04, fr, x - w * 0.75, y, z + 0.2, g); sh.rotation.y = 0.9; }
    // sunshade (chajja)
    box(w + 0.5, 0.06, 0.45, std({ color: '#bfb5a4' }), x, y + h / 2 + 0.16, z + 0.22, g);
  }

  function house(cx, cz, side, width, floors) {
    // side = +1: on the left of the lane (x < 0), faces +x. -1: on the right, faces -x.
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;    // local +z points at the lane
    world.add(g);
    const H = floors * 2.9 + 0.4, D = 5.5;
    const col = WALL_COLORS[ci++ % WALL_COLORS.length];
    const tex = T.plasterTexture(col, { sign: SIGNS[(ci * 3) % SIGNS.length], peel: (rnd() * 5) | 0 });
    tex.repeat.set(width / 4, H / 4);
    const wall = std({ map: tex });
    box(width, H, D, wall, 0, H / 2, -D / 2, g);
    box(width + 0.04, 0.45, 0.08, std({ color: '#8b7f70' }), 0, 0.22, 0.01, g);   // plinth
    // parapet
    box(width, 0.7, 0.14, wall, 0, H + 0.35, -0.07, g); box(width + 0.06, 0.06, 0.2, parapetCap, 0, H + 0.73, -0.07, g);
    // ground floor: door or shop shutter, and a window
    const shop = rnd() < 0.35;
    if (shop) {
      const shTex = T.shutterTexture(['#3f6f8a', '#7a3b2e', '#4d6b3a', '#8a7a3a'][(rnd() * 4) | 0]);
      box(2.4, 2.3, 0.08, std({ map: shTex, metalness: 0.4, roughness: 0.6 }), -width * 0.15, 1.15, 0.03, g);
      const sTex = T.signTexture([['KIRANA STORE', 'Daily needs'], ['MOBILE REPAIR', 'Recharge · Xerox'], ['PATEL GENERAL', 'Since 1987']][(rnd() * 3) | 0], '#f3d23a', '#9a1f12');
      box(2.6, 0.55, 0.06, std({ map: sTex, roughness: 0.7 }), -width * 0.15, 2.65, 0.06, g);
    } else {
      const door = box(1.0, 2.1, 0.08, woodMat, -width * 0.2, 1.05, 0.03, g);
      door.material = std({ map: T.woodTexture(['#5a3820', '#2f4f6b', '#6b2b22'][(rnd() * 3) | 0]) });
      box(1.25, 0.12, 0.12, std({ color: '#d9cfbd' }), -width * 0.2, 2.16, 0.06, g);
      // marigold toran over the door
      if (rnd() < 0.7) for (let i = 0; i < 9; i++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), std({ color: i % 2 ? '#ff9a1a' : '#ffcf2a', roughness: 0.8 }));
        f.position.set(-width * 0.2 - 0.5 + i * 0.125, 2.05 - Math.sin((i / 8) * Math.PI) * 0.12, 0.12); g.add(f);
      }
      // steps
      box(1.4, 0.16, 0.5, cement, -width * 0.2, 0.08, 0.25, g); box(1.4, 0.16, 0.3, cement, -width * 0.2, 0.24, 0.12, g);
      window_(g, width * 0.22, 1.5, 0.0, 1.1, 1.0);
    }
    // upper floors
    for (let f = 1; f < floors; f++) {
      const y = f * 2.9 + 1.4;
      window_(g, -width * 0.22, y, 0.0, 1.0, 1.05, ['#3d6b55', '#3a5a8a', '#8a4a2a', '#6a6a2a'][(rnd() * 4) | 0]);
      window_(g, width * 0.25, y, 0.0, 1.0, 1.05);
      if (rnd() < 0.6) {   // balcony with railing
        box(width * 0.55, 0.12, 0.9, std({ color: '#bdb3a2' }), 0, y - 0.95, 0.45, g);
        const rail = std({ color: '#2e3a3a', metalness: 0.5, roughness: 0.5 });
        box(width * 0.55, 0.05, 0.05, rail, 0, y - 0.05, 0.88, g, false);
        for (let i = 0; i <= 10; i++) box(0.025, 0.85, 0.025, rail, -width * 0.275 + (width * 0.55 * i) / 10, y - 0.48, 0.88, g, false);
        if (rnd() < 0.5) {   // potted tulsi
          cyl(0.13, 0.1, 0.22, T.clayTexture ? std({ map: T.clayTexture('#a8502c') }) : cement, width * 0.2, y - 0.78, 0.6, g, 10);
          const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), std({ color: '#3f6b2a' })); plant.position.set(width * 0.2, y - 0.5, 0.6); plant.castShadow = true; g.add(plant);
        }
      }
    }
    // roof: water tank, dish antenna, or a tiled shed
    if (rnd() < 0.75) { const tk = cyl(0.55, 0.6, 1.0, tankMat, rr(-1, 1), H + 0.5, -2.2, g, 18); tk.rotation.y = rnd(); cyl(0.2, 0.2, 0.12, tankMat, tk.position.x, H + 1.06, -2.2, g); }
    if (rnd() < 0.5) { const dish = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 8, 0, Math.PI * 2, 0, 0.9), std({ color: '#dcdcdc', side: THREE.DoubleSide, metalness: 0.3, roughness: 0.5 })); dish.position.set(width * 0.35, H + 0.9, -0.6); dish.rotation.x = -1.0; dish.castShadow = true; g.add(dish); }
    if (rnd() < 0.35) { const roof = box(width * 0.5, 0.08, 2.2, std({ map: tileTex }), -width * 0.18, H + 1.25, -2.8, g); roof.rotation.x = 0.35; }
    return g;
  }

  // two rows facing each other, plus a row closing the end of the lane
  const rowZ = [-15.5, -10.2, -5.0, 0.2, 5.6, 11.0, 16.4];
  for (const s of [1, -1]) {
    for (const z of rowZ) house(-s * 7.85 - s * 0.0, z, s, 5.2 + rr(-0.2, 0.2), 2 + (rnd() < 0.45 ? 1 : 0));
  }
  // houses at the far end (behind the pile) facing +z
  for (const x of [-5.4, 0, 5.4]) {
    const g = house(x, -20.5, 1, 5.3, 2 + (rnd() < 0.5 ? 1 : 0));
    g.rotation.y = 0; g.position.set(x, 0, -20.5);
  }
  // and behind the camera, facing -z
  for (const x of [-5.4, 0, 5.4]) {
    const g = house(x, 22, 1, 5.3, 2);
    g.rotation.y = Math.PI; g.position.set(x, 0, 22);
  }

  // ---------------- electric poles and sagging wires ----------------
  const poleMat = std({ color: '#8c877e', roughness: 0.9 });
  const wireMat = new THREE.MeshBasicMaterial({ color: '#141414' });
  const poles = [];
  for (const [x, z] of [[-6.9, -12], [6.9, -6], [-6.9, 2], [6.9, 9], [-6.9, 14]]) {
    const p = box(0.22, 8, 0.22, poleMat, x, 4, z, world);
    box(1.3, 0.1, 0.1, std({ color: '#4a4a4a', metalness: 0.5 }), x, 7.6, z, world);
    // street lamp arm
    const arm = box(1.1, 0.06, 0.06, std({ color: '#4a4a4a' }), x - Math.sign(x) * 0.55, 6.2, z, world);
    const headMat = new THREE.MeshStandardMaterial({ color: '#333', emissive: '#ffd9a0', emissiveIntensity: 0 });
    const head = box(0.45, 0.12, 0.22, headMat, x - Math.sign(x) * 1.05, 6.12, z, world);
    lamps.push({ mesh: head, mat: headMat, pos: new THREE.Vector3(x - Math.sign(x) * 1.05, 6.0, z), kind: 'street' });
    poles.push(new THREE.Vector3(x, 7.6, z));
  }
  function sag(a, b, droop, thick = 0.012) {
    const pts = []; const n = 24;
    for (let i = 0; i <= n; i++) { const t = i / n; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * droop; pts.push(p); }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, thick, 4, false), wireMat);
    world.add(tube);
  }
  for (let i = 0; i < poles.length - 1; i++) for (const off of [-0.5, 0, 0.5]) sag(poles[i].clone().add(new THREE.Vector3(off, 0, 0)), poles[i + 1].clone().add(new THREE.Vector3(off, 0, 0)), rr(0.5, 0.9));
  // the tangle: wires from poles to houses
  for (const p of poles) for (let k = 0; k < 4; k++) {
    const side = Math.sign(p.x);
    sag(p.clone().add(new THREE.Vector3(0, rr(-0.6, 0), 0)), new THREE.Vector3(side * 7.35, rr(3.2, 6.2), p.z + rr(-4, 4)), rr(0.2, 0.6), 0.008);
  }

  // ---------------- bunting across the lane ----------------
  const flagColors = ['#ff9933', '#ffffff', '#138808', '#e63946', '#ffd166', '#118ab2', '#ef476f'];
  const flags = [];
  for (const z of [-8.5, -2.5, 3.5]) {
    const a = new THREE.Vector3(-7.4, 5.2, z), b = new THREE.Vector3(7.4, 5.0, z + 0.6);
    sag(a, b, 0.7, 0.006);
    const n = 26;
    for (let i = 1; i < n; i++) {
      const t = i / n; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * 0.7;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, -0.3, 0], 3)); geo.computeVertexNormals();
      const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: flagColors[i % flagColors.length], side: THREE.DoubleSide, roughness: 0.8 }));
      f.position.copy(p); f.castShadow = true; world.add(f);
      flags.push({ m: f, o: rnd() * 6 });
    }
  }
  updatables.push((t) => { for (const f of flags) f.m.rotation.x = Math.sin(t * 2.3 + f.o) * 0.35; });

  // ---------------- neem tree ----------------
  function tree(x, z, s = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); world.add(g);
    const bark = std({ color: '#5a4636', roughness: 1 });
    const trunk = cyl(0.22, 0.32, 3.2, bark, 0, 1.6, 0, g, 10); trunk.rotation.z = 0.08;
    for (let i = 0; i < 4; i++) { const br = cyl(0.07, 0.13, 1.8, bark, 0, 3.1, 0, g, 8); br.rotation.set(rr(-0.9, 0.9), rnd() * 6, rr(0.5, 0.9)); br.position.y = 3.0; }
    // whitewashed base, and a red thread tied around it
    cyl(0.33, 0.34, 0.8, std({ color: '#efeae0' }), 0, 0.4, 0, g, 12);
    cyl(0.335, 0.335, 0.04, std({ color: '#c81e1e' }), 0, 1.0, 0, g, 12);
    const leafTex = T.leafTexture();
    const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 });
    const n = quality === 'low' ? 260 : 620;
    const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.9), leafMat, n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const centers = [[0, 4.4, 0], [1.1, 4.0, 0.4], [-1.0, 4.1, -0.3], [0.3, 4.9, -0.8], [-0.4, 4.6, 0.9], [0.9, 4.7, -0.6]];
    for (let i = 0; i < n; i++) {
      const c = centers[i % centers.length];
      const r = 1.15 * Math.cbrt(rnd());
      const th = rnd() * Math.PI * 2, ph = Math.acos(rr(-1, 1));
      e.set(rnd() * 6, rnd() * 6, rnd() * 6); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(c[0] + r * Math.sin(ph) * Math.cos(th), c[1] + r * Math.cos(ph) * 0.7, c[2] + r * Math.sin(ph) * Math.sin(th)), q, new THREE.Vector3(1, 1, 1).multiplyScalar(rr(0.7, 1.2)));
      inst.setMatrixAt(i, m4);
    }
    inst.castShadow = true; inst.receiveShadow = true; g.add(inst);
    updatables.push((t) => { g.rotation.z = Math.sin(t * 0.8 + x) * 0.012; });
  }
  tree(-6.95, -6.4, 1.05);
  tree(6.4, 13.5, 0.9);

  // ---------------- auto-rickshaw ----------------
  function auto(x, z, yaw) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; world.add(g);
    const green = std({ color: '#2f7d3a', roughness: 0.45, metalness: 0.2 });
    const yellow = std({ color: '#f2c21b', roughness: 0.45, metalness: 0.2 });
    const black = std({ color: '#151515', roughness: 0.6 });
    box(1.3, 0.55, 2.4, green, 0, 0.55, 0, g);
    box(1.32, 0.12, 2.42, yellow, 0, 0.84, 0, g);
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 2.0, 18, 1, false, -Math.PI / 2, Math.PI), black);
    canopy.rotation.x = Math.PI / 2; canopy.rotation.z = Math.PI / 2; canopy.scale.set(1, 1, 0.55); canopy.position.set(0, 1.45, -0.1); canopy.castShadow = true; g.add(canopy);
    box(1.2, 0.9, 0.06, std({ color: '#88b4c4', transparent: true, opacity: 0.45, roughness: 0.1 }), 0, 1.3, 0.95, g, false);
    box(0.06, 0.8, 0.06, black, 0.6, 1.25, 0.9, g); box(0.06, 0.8, 0.06, black, -0.6, 1.25, 0.9, g);
    box(1.1, 0.4, 0.6, std({ color: '#2a2a2a' }), 0, 0.95, -0.55, g);    // seat
    const wheel = (wx, wz) => { const w = cyl(0.26, 0.26, 0.14, black, wx, 0.26, wz, g, 18); w.rotation.z = Math.PI / 2; };
    wheel(0, 1.05); wheel(0.62, -0.75); wheel(-0.62, -0.75);
    box(0.12, 0.08, 0.04, std({ color: '#fff7d0', emissive: '#fff2b0', emissiveIntensity: 0.4 }), 0, 0.75, 1.21, g);
  }
  auto(-6.4, 9.2, 0.15);

  // ---------------- scooter ----------------
  function scooter(x, z, yaw) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; world.add(g);
    const body = std({ color: '#b3202a', roughness: 0.35, metalness: 0.3 });
    const black = std({ color: '#151515' });
    box(0.45, 0.35, 1.2, body, 0, 0.55, 0, g); box(0.38, 0.12, 0.6, black, 0, 0.8, -0.2, g);
    box(0.4, 0.7, 0.12, body, 0, 0.75, 0.55, g); cyl(0.02, 0.02, 0.6, black, 0, 1.15, 0.58, g).rotation.z = Math.PI / 2;
    for (const wz of [-0.5, 0.5]) { const w = cyl(0.2, 0.2, 0.1, black, 0, 0.2, wz, g, 14); w.rotation.z = Math.PI / 2; }
    g.rotation.z = 0.08;
  }
  scooter(6.95, 3.2, -0.15);

  // ---------------- chai stall ----------------
  {
    const g = new THREE.Group(); g.position.set(6.3, 0, -11.2); g.rotation.y = -Math.PI / 2; world.add(g);
    const wood = std({ map: T.woodTexture('#7a4a2a') });
    box(1.8, 0.9, 0.9, wood, 0, 0.45, 0, g);
    box(1.9, 0.06, 1.0, std({ color: '#5a3a20' }), 0, 0.93, 0, g);
    for (const x of [-0.85, 0.85]) box(0.06, 1.3, 0.06, wood, x, 1.6, 0.4, g);
    box(2.1, 0.06, 1.3, std({ color: '#2f6fae', roughness: 0.8 }), 0, 2.25, 0.3, g).rotation.x = -0.15;
    const kettle = cyl(0.12, 0.15, 0.25, std({ color: '#b8b8b8', metalness: 0.8, roughness: 0.35 }), -0.4, 1.08, 0, g); kettle.castShadow = true;
    for (let i = 0; i < 5; i++) cyl(0.03, 0.025, 0.08, std({ color: '#f2e6c8', transparent: true, opacity: 0.8, roughness: 0.2 }), 0.1 + i * 0.1, 1.0, 0.15, g, 8);
    const sTex = T.signTexture(['CHAI', '10/- cutting'], '#fff3d6', '#9a1f12');
    box(1.2, 0.35, 0.04, std({ map: sTex }), 0, 2.0, 0.66, g);
    // string bulbs under the awning
    for (let i = 0; i < 7; i++) {
      const bm = new THREE.MeshStandardMaterial({ color: '#fff4d8', emissive: '#ffcf7a', emissiveIntensity: 0.3 });
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), bm); b.position.set(-0.9 + i * 0.3, 2.12 - Math.sin(i / 6 * Math.PI) * 0.12, 0.85); g.add(b);
      lamps.push({ mesh: b, mat: bm, kind: 'bulb' });
    }
    const wp = new THREE.Vector3(); g.localToWorld(wp.set(0, 2.0, 0.9));
    lamps.push({ pos: wp.clone(), kind: 'stall' });
    const seller = makePerson({ shirt: '#e8e2d2', shorts: '#4a4a4a', trousers: true, scale: 1.12, kurta: true });
    seller.root.position.set(0, 0, -0.75); g.add(seller.root);
    updatables.push((t) => seller.pose({ time: t, blend: 0, wave: false }));
    // steam from the kettle
    const steamMat = new THREE.SpriteMaterial({ map: T.softDot(), color: '#ffffff', transparent: true, opacity: 0.18, depthWrite: false });
    const puffs = [];
    for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(steamMat.clone()); g.add(s); puffs.push({ s, o: i / 6 }); }
    updatables.push((t) => { for (const p of puffs) { const k = (t * 0.35 + p.o) % 1; p.s.position.set(-0.4 + Math.sin(k * 6 + p.o * 9) * 0.06, 1.25 + k * 0.9, 0); p.s.scale.setScalar(0.12 + k * 0.4); p.s.material.opacity = 0.22 * (1 - k); } });
  }

  // ---------------- charpai with an old man ----------------
  {
    const g = new THREE.Group(); g.position.set(-6.95, 0, 2.8); g.rotation.y = 0.05; world.add(g);
    const wood = std({ map: T.woodTexture('#7b5532') });
    const rope = std({ color: '#cdb58a', roughness: 1 });
    box(0.95, 0.06, 1.9, rope, 0, 0.45, 0, g);
    for (const x of [-0.48, 0.48]) box(0.06, 0.08, 1.95, wood, x, 0.46, 0, g);
    for (const x of [-0.45, 0.45]) for (const z of [-0.9, 0.9]) cyl(0.04, 0.05, 0.46, wood, x, 0.23, z, g, 8);
    const dada = makePerson({ shirt: '#f4f1e8', shorts: '#f4f1e8', trousers: true, kurta: true, scale: 1.15, cap: '#f4f1e8' });
    dada.root.position.set(0.0, 0.47, -0.2); dada.root.rotation.y = Math.PI / 2 + 0.3; g.add(dada.root);
    updatables.push((t, cheer) => dada.pose({ time: t, sit: true, cheer: cheer && Math.sin(t * 0.7) > 0.2 }));
  }

  // ---------------- clothesline ----------------
  {
    const a = new THREE.Vector3(7.35, 3.6, -14.2), b = new THREE.Vector3(7.35, 3.6, -9.0);
    sag(a, b, 0.35, 0.006);
    const cols = [['#d6336c'], ['#f2efe6', '#3b6fb6'], ['#2b9348'], ['#ffd166'], ['#5a189a'], ['#f8f9fa', '#e63946']];
    const cloth = [];
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.7) / 6.5; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * 0.35;
      const c = cols[i];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(i === 2 ? 1.2 : 0.55, i === 2 ? 0.9 : 0.6, 4, 4), new THREE.MeshStandardMaterial({ map: T.clothTexture(c[0], c[1]), side: THREE.DoubleSide, roughness: 0.9 }));
      m.geometry.translate(0, -(i === 2 ? 0.45 : 0.3), 0);
      m.position.copy(p); m.rotation.y = Math.PI / 2; m.castShadow = true; world.add(m);
      cloth.push({ m, o: rnd() * 5 });
    }
    updatables.push((t) => { for (const c of cloth) c.m.rotation.z = Math.sin(t * 1.6 + c.o) * 0.12; });
  }

  // a few bricks, a bucket and a cycle tyre: the clutter that makes a lane look lived in
  const brick = std({ map: T.clayTexture('#a8462a') });
  for (let i = 0; i < 9; i++) { const b = box(0.23, 0.08, 0.11, brick, -7.0 + (i % 3) * 0.24, 0.04 + Math.floor(i / 3) * 0.08, -1.4, world); b.rotation.y = (i % 2) * 0.1; }
  cyl(0.18, 0.14, 0.3, std({ color: '#2a7bd1', roughness: 0.5 }), 6.95, 0.15, -3.6, world, 14);
  { const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 24), std({ color: '#151515' })); tyre.position.set(-7.05, 0.32, -9.5); tyre.rotation.y = Math.PI / 2; tyre.rotation.x = 0.2; tyre.castShadow = true; world.add(tyre); }

  // ---------------- spectators on steps ----------------
  const crowd = [];
  const spots = [[-6.9, -3.3, 1.2], [-6.9, -2.6, 1.6], [6.9, 0.6, -1.4], [6.9, 6.9, -1.7], [-6.9, 6.2, 1.5], [6.9, -6.5, -1.3]];
  const shirtCols = ['#e76f51', '#2a9d8f', '#e9c46a', '#f4a261', '#8ecae6', '#ffb4a2'];
  for (let i = 0; i < spots.length; i++) {
    const [x, z, yaw] = spots[i];
    const p = makePerson({ shirt: shirtCols[i], shorts: '#3a3a3a', long: i % 3 === 0, scale: 0.92 });
    p.root.position.set(x, 0.32, z); p.root.rotation.y = yaw; world.add(p.root);
    box(0.7, 0.34, 0.6, cement, x - Math.sign(x) * 0.05, 0.17, z, world);
    crowd.push(p);
  }
  updatables.push((t, cheer) => { for (const p of crowd) p.pose({ time: t, sit: true, cheer }); });

  // ---------------- dust motes in the light ----------------
  {
    const n = quality === 'low' ? 120 : 300;
    const geo = new THREE.BufferGeometry(); const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = rr(-7, 7); arr[i * 3 + 1] = rr(0.3, 5); arr[i * 3 + 2] = rr(-12, 12); }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const motes = new THREE.Points(geo, new THREE.PointsMaterial({ map: T.softDot(), size: 0.06, transparent: true, opacity: 0.55, depthWrite: false, color: '#ffe2b0' }));
    world.add(motes);
    updatables.push((t) => { motes.rotation.y = Math.sin(t * 0.05) * 0.05; motes.position.y = Math.sin(t * 0.3) * 0.15; });
  }

  return { world, updatables, lamps, ground };
}
