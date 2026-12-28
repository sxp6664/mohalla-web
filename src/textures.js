// Procedural textures drawn on canvases at load time, so the game ships with no image files.
import * as THREE from 'three';

let seed = 1337;
export function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
export function rr(a, b) { return a + (b - a) * rnd(); }

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Speckle noise: many small soft dots, the cheap way to make a surface look like a material.
function speckle(g, w, h, n, rmin, rmax, colors, alpha) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * rr(0.4, 1);
    g.fillStyle = colors[(rnd() * colors.length) | 0];
    const r = rr(rmin, rmax);
    g.beginPath(); g.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}

function blotches(g, w, h, n, rmin, rmax, color, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = rr(rmin, rmax);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, color.replace('A', String(alpha * rr(0.5, 1))));
    grd.addColorStop(1, color.replace('A', '0'));
    g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

// Packed dusty earth of a lane: patches, pebbles, scuffs and tyre tracks.
export function groundTextures() {
  const S = 1024;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#b48d63'; g.fillRect(0, 0, S, S);
  blotches(g, S, S, 70, 60, 220, 'rgba(120,86,54,A)', 0.45);
  blotches(g, S, S, 60, 40, 180, 'rgba(196,160,116,A)', 0.35);
  speckle(g, S, S, 26000, 0.5, 1.6, ['#7d5d3e', '#c8a57c', '#94704c', '#6b4f35', '#d9bb93'], 0.55);
  speckle(g, S, S, 1400, 1.5, 4.2, ['#8e8378', '#a89a8a', '#6f655c', '#c7b8a5'], 0.85);   // pebbles
  // scuffs and footprints
  g.strokeStyle = 'rgba(90,64,40,0.18)'; g.lineCap = 'round';
  for (let i = 0; i < 160; i++) { g.lineWidth = rr(2, 7); g.beginPath(); const x = rnd() * S, y = rnd() * S; g.moveTo(x, y); g.lineTo(x + rr(-30, 30), y + rr(-30, 30)); g.stroke(); }
  const map = toTexture(c, 6);

  // roughness: mostly rough, slightly smoother where packed
  const [rc, rg] = canvas(256, 256);
  rg.fillStyle = '#e8e8e8'; rg.fillRect(0, 0, 256, 256);
  speckle(rg, 256, 256, 3000, 0.5, 2, ['#c8c8c8', '#ffffff', '#b0b0b0'], 0.6);
  const rough = toTexture(rc, 6, false);

  // bump: pebbles and grain
  const [bc, bg] = canvas(512, 512);
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, 512, 512);
  speckle(bg, 512, 512, 9000, 0.5, 1.4, ['#6a6a6a', '#9a9a9a', '#555', '#aaa'], 0.7);
  speckle(bg, 512, 512, 500, 1.5, 3.2, ['#c8c8c8', '#e0e0e0'], 0.9);
  const bump = toTexture(bc, 6, false);
  return { map, rough, bump };
}

// Lime-plastered wall in a given colour, weathered: damp at the base, streaks below the sunshades.
export function plasterTexture(base, opts = {}) {
  const W = 512, H = 512;
  const [c, g] = canvas(W, H);
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 40, 30, 120, 'rgba(255,255,255,A)', 0.10);
  blotches(g, W, H, 40, 30, 130, 'rgba(70,50,30,A)', 0.10);
  speckle(g, W, H, 9000, 0.4, 1.2, ['rgba(0,0,0,0.6)', 'rgba(255,255,255,0.7)'], 0.12);
  // rain streaks
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W, len = rr(60, 260), w = rr(4, 16);
    const grd = g.createLinearGradient(0, 0, 0, len);
    grd.addColorStop(0, 'rgba(60,45,30,0.22)'); grd.addColorStop(1, 'rgba(60,45,30,0)');
    g.fillStyle = grd; g.fillRect(x, rr(0, H * 0.4), w, len);
  }
  // damp, dirty band at the base (texture v=0 is the bottom when repeat is set right)
  const grd = g.createLinearGradient(0, H, 0, H * 0.7);
  grd.addColorStop(0, 'rgba(70,52,34,0.55)'); grd.addColorStop(1, 'rgba(70,52,34,0)');
  g.fillStyle = grd; g.fillRect(0, H * 0.7, W, H * 0.3);
  // peeling patches showing brick
  for (let i = 0; i < (opts.peel ?? 4); i++) {
    const x = rnd() * W, y = rr(H * 0.35, H * 0.9), w = rr(18, 50), h = rr(10, 30);
    g.fillStyle = 'rgba(150,72,46,0.85)'; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(95,40,25,0.6)'; g.lineWidth = 1;
    for (let yy = y + 6; yy < y + h; yy += 7) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke(); }
  }
  // a painted ad or a phone number now and then, as on real walls
  if (opts.sign) {
    g.save(); g.globalAlpha = 0.55; g.fillStyle = opts.sign.color; g.font = 'bold 34px sans-serif';
    g.fillText(opts.sign.text, rr(30, 120), rr(160, 300)); g.restore();
  }
  const t = toTexture(c, 1);
  return t;
}

export function clayTexture(base = '#b8562e') {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  blotches(g, 256, 256, 30, 10, 60, 'rgba(255,190,150,A)', 0.18);
  blotches(g, 256, 256, 30, 10, 60, 'rgba(60,20,10,A)', 0.22);
  speckle(g, 256, 256, 3000, 0.4, 1.4, ['#6b2a14', '#e3a07a', '#8f3e20', '#3d1a0c'], 0.5);
  return toTexture(c, 1);
}

export function roofTileTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#8e3d22'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = (y / 32) % 2 ? -16 : 0; x < 256; x += 32) {
      const grd = g.createLinearGradient(x, 0, x + 32, 0);
      const l = rr(0.85, 1.15);
      grd.addColorStop(0, `rgb(${120 * l},${48 * l},${26 * l})`);
      grd.addColorStop(0.5, `rgb(${178 * l},${78 * l},${44 * l})`);
      grd.addColorStop(1, `rgb(${110 * l},${44 * l},${24 * l})`);
      g.fillStyle = grd; g.beginPath(); g.ellipse(x + 16, y + 30, 16, 30, 0, Math.PI, 0); g.fill();
    }
  }
  speckle(g, 256, 256, 1600, 0.5, 1.5, ['#3d2015', '#d9b48f', '#5e6b3a'], 0.35);
  return toTexture(c, 1);
}

export function woodTexture(base = '#6b4326') {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(${rnd() < 0.5 ? '30,15,5' : '160,110,70'},${rr(0.08, 0.25)})`;
    g.lineWidth = rr(0.5, 2.5);
    g.beginPath(); const y = rnd() * 256; g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin(x * 0.03 + i) * rr(1, 4));
    g.stroke();
  }
  return toTexture(c, 1);
}

// Painted metal shutter (dukaan) with horizontal ribs and rust.
export function shutterTexture(base = '#3f6f8a') {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 10) {
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(0, y, 256, 3);
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, y + 7, 256, 3);
  }
  blotches(g, 256, 256, 14, 6, 26, 'rgba(140,70,30,A)', 0.55);
  speckle(g, 256, 256, 900, 0.4, 1.2, ['#7a3d1a', '#c58a55'], 0.5);
  return toTexture(c, 1);
}

// Chalk line drawn on dirt: soft, broken edges.
export function chalkTexture() {
  const [c, g] = canvas(512, 64);
  g.clearRect(0, 0, 512, 64);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(250,246,236,${rr(0.15, 0.7)})`;
    const x = rnd() * 512, y = 32 + (rnd() + rnd() + rnd() - 1.5) * 18;
    g.fillRect(x, y, rr(1, 3), rr(1, 3));
  }
  const t = toTexture(c, 1);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function tennisBallTexture() {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#cfe03c'; g.fillRect(0, 0, 256, 128);
  speckle(g, 256, 128, 4000, 0.4, 1.2, ['#e8f27a', '#a9bb26', '#f2f7a0'], 0.5);
  g.strokeStyle = '#f7f5ea'; g.lineWidth = 5;
  g.beginPath();
  for (let x = 0; x <= 256; x += 2) { const y = 64 + Math.sin((x / 256) * Math.PI * 4) * 34; x === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
  g.stroke();
  return toTexture(c, 1);
}

// Fabric with a faint weave, for shirts and the clothes on the line.
export function clothTexture(base, stripe) {
  const [c, g] = canvas(128, 128);
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  if (stripe) { g.fillStyle = stripe; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 5, 128); }
  g.globalAlpha = 0.08;
  for (let i = 0; i < 128; i += 2) { g.fillStyle = i % 4 ? '#000' : '#fff'; g.fillRect(0, i, 128, 1); g.fillRect(i, 0, 1, 128); }
  g.globalAlpha = 1;
  return toTexture(c, 1);
}

export function leafTexture() {
  const [c, g] = canvas(128, 128);
  g.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) {
    const x = rr(8, 120), y = rr(8, 120), a = rnd() * Math.PI;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `hsl(${rr(78, 110)}, ${rr(35, 60)}%, ${rr(18, 38)}%)`;
    g.beginPath(); g.ellipse(0, 0, rr(6, 11), rr(2, 4), 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  const t = toTexture(c, 1);
  return t;
}

export function signTexture(lines, bg, fg) {
  const [c, g] = canvas(512, 128);
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
  g.fillStyle = fg; g.textAlign = 'center';
  g.font = 'bold 54px "Trebuchet MS", sans-serif'; g.fillText(lines[0], 256, 70);
  if (lines[1]) { g.font = 'bold 24px "Trebuchet MS", sans-serif'; g.fillText(lines[1], 256, 106); }
  speckle(g, 512, 128, 1500, 0.4, 1.5, ['rgba(0,0,0,0.5)', 'rgba(255,255,255,0.5)'], 0.25);
  const t = toTexture(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Soft round sprite used for dust, glow and the sun's light shafts.
export function softDot() {
  const [c, g] = canvas(64, 64);
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.4, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function blobShadow() {
  const [c, g] = canvas(64, 64);
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
