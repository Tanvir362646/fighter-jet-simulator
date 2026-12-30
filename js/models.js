'use strict';
// Every aircraft and ship is built here from cross-sections and wing outlines. Forward is -Z.

// Skin a list of rounded cross-sections [z, x, y, halfWidth, halfHeight, squareness].
function loft(secs, m, uv) {
  const pos = [], uvs = [], idx = [];
  const ring = ([z, cx, cy, w, h, e = 2]) => { for (let i = 0; i <= m; i++) { const a = i / m * TAU, c = Math.cos(a), s = Math.sin(a), x = cx + w * Math.sign(c) * Math.abs(c) ** (2 / e), y = cy + h * Math.sign(s) * Math.abs(s) ** (2 / e); pos.push(x, y, z); uvs.push(...uv(x, y, z)); } };
  secs.forEach(ring);
  for (let k = 0; k < secs.length - 1; k++) for (let i = 0; i < m; i++) { const a = k * (m + 1) + i, b = a + 1, c = a + m + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  // weld the shading across the seam
  const n = g.attributes.normal; for (let k = 0; k < secs.length; k++) { const a = k * (m + 1), b = a + m, v = new V3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
function capAt([z, cx, cy, w, h, e = 2], m, dir, uv) {
  const p = [], u = []; const P = i => { const a = i / m * TAU, c = Math.cos(a), s = Math.sin(a); return [cx + w * Math.sign(c) * Math.abs(c) ** (2 / e), cy + h * Math.sign(s) * Math.abs(s) ** (2 / e), z]; };
  for (let i = 0; i < m; i++) { const a = P(i), b = P(i + 1), t = dir > 0 ? [[cx, cy, z], a, b] : [[cx, cy, z], b, a]; for (const q of t) { p.push(...q); u.push(...uv(...q)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); return g;
}
// A flying surface: leading and trailing edge at root and tip, with a thin aerofoil section between them.
function fin({ a, b, c, d, n, t = [.16, .05], uv }) {   // a root LE, b tip LE, c tip TE, d root TE
  const N = new V3(...n).normalize(), [A, B, C, D] = [a, b, c, d].map(v => new V3(...v)), prof = [[0, 0], [.08, .62], [.32, 1], [.65, .66], [1, 0]], tris = [];
  const row = (le, te, th, s) => prof.map(([k, y]) => le.clone().lerp(te, k).addScaledVector(N, y * th * s));
  const add = (p, q, r, dir) => { const nn = q.clone().sub(p).cross(r.clone().sub(p)); if (nn.dot(dir) < 0) tris.push(p, r, q); else tris.push(p, q, r); };
  for (const s of [1, -1]) {
    const r = row(A, D, t[0], s), e = row(B, C, t[1], s), out = N.clone().multiplyScalar(s);
    for (let i = 0; i < 4; i++) { add(r[i], e[i], e[i + 1], out); add(r[i], e[i + 1], r[i + 1], out); }
  }
  const tip = B.clone().sub(A).normalize(), e1 = row(B, C, t[1], 1), e2 = row(B, C, t[1], -1);
  for (let i = 0; i < 4; i++) { add(e1[i], e1[i + 1], e2[i + 1], tip); add(e1[i], e2[i + 1], e2[i], tip); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap(v => [v.x, v.y, v.z]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tris.flatMap(v => uv(v.x, v.y, v.z)), 2)); g.computeVertexNormals(); return g;
}
const flip = p => [-p[0], p[1], p[2]];

// Paint: a colour map plus a matching roughness/metal map and bump map, drawn as the jet seen from above.
// The lower strip of the sheet belongs to the tail fins.
function paint(spec) {
  const S = 1024, P = spec.paint, sx = S / (2 * spec.S), sz = 800 / (2 * spec.L), R = rng(spec.seed || 5);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; };
  const [c, g] = mk(), [c2, g2] = mk(), [c3, g3] = mk();
  const X = x => S / 2 + x * sx, Z = z => 400 + z * sz;
  g.fillStyle = P.base; g.fillRect(0, 0, S, S); g2.fillStyle = `rgb(0,${P.rough ?? 110},${P.metal ?? 70})`; g2.fillRect(0, 0, S, S); g3.fillStyle = '#808080'; g3.fillRect(0, 0, S, S);
  const blob = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); const n = 9, o = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, k = r * (.6 + R() * .65); return [x + Math.cos(a) * k * 1.25, y + Math.sin(a) * k]; }); o.forEach((p, i) => { const q = o[(i + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; i ? g.quadraticCurveTo(...p, ...m) : (g.moveTo((o[n - 1][0] + p[0]) / 2, (o[n - 1][1] + p[1]) / 2), g.quadraticCurveTo(...p, ...m)); }); g.fill(); };
  if (P.camo) for (let i = 0; i < 17; i++) blob(R() * S, R() * 800, 50 + R() * 85, P.camo[i % P.camo.length]);
  // White paint burns out in the sun, so the brighter the scheme, the more it is toned down. Then every panel gets a shade of its own.
  const lum = new THREE.Color(P.base), dim = Math.round(255 - 95 * (lum.r + lum.g + lum.b) / 3), tone = (y, h) => { g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${dim},${dim},${dim})`; g.fillRect(0, y, S, h); g.globalCompositeOperation = 'source-over'; }; tone(0, 812);
  for (let i = 0; i < 110; i++) { const k = R() * .9, z = R() * 780, w = .05 + R() * .11, h = 26 + R() * 74; g.fillStyle = `rgba(${R() < .5 ? '10,20,30' : '255,255,255'},${.02 + R() * .07})`; for (const m of [1, -1]) g.fillRect(Math.min(X(spec.S * k * m), X(spec.S * (k + w) * m)), z, spec.S * w * sx, h); }
  // weathering
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${R() < .5 ? '0,0,0' : '255,255,255'},${R() * .05})`; g.fillRect(R() * S, R() * 800, 2 + R() * 5, 8 + R() * 60); g2.fillStyle = `rgba(0,${90 + R() * 110 | 0},${40 + R() * 90 | 0},.22)`; g2.fillRect(R() * S, R() * 800, 4 + R() * 26, 6 + R() * 50); }
  // panel lines, mirrored left and right
  const line = (pts, w = 1.6) => { for (const m of [1, -1]) { g.strokeStyle = 'rgba(10,18,22,.42)'; g.lineWidth = w; g3.strokeStyle = '#2c2c2c'; g3.lineWidth = w + 1; for (const q of [g, g3]) { q.beginPath(); pts.forEach(([x, z], i) => q[i ? 'lineTo' : 'moveTo'](X(x * m), Z(z))); q.stroke(); } } };
  const L = spec.L, SP = spec.S;
  for (let z = -L * .82; z < L * .9; z += L * .13) line([[0, z], [SP * .2, z + L * .012]]);
  line([[SP * .085, -L * .9], [SP * .085, L * .9]]); line([[SP * .19, -L * .3], [SP * .19, L * .85]]);
  for (const k of [.36, .52, .70, .86]) line([[SP * k, -L], [SP * k, L]]);
  for (let i = 0; i < 6; i++) line([[SP * .22, L * (.02 + i * .1)], [SP, L * (.27 + i * .09)]], 1.2);
  g.fillStyle = 'rgba(12,20,24,.38)'; for (const m of [1, -1]) for (let z = -L; z < L; z += L * .017) for (const k of [.09, .195, .37, .53, .71]) g.fillRect(X(SP * k * m), Z(z), 1.6, 1.6);
  if (P.stripe) { g.fillStyle = P.stripe; for (const m of [1, -1]) { for (const [k, w] of P.bands || [[.80, .07], [.90, .03]]) g.fillRect(Math.min(X(SP * k * m), X(SP * (k + w) * m)), 0, SP * w * sx, 800); } g.beginPath(); g.moveTo(X(0), Z(-L)); g.lineTo(X(SP * .05), Z(-L * .66)); g.lineTo(X(-SP * .05), Z(-L * .66)); g.fill(); }
  if (P.round) for (const m of [1, -1]) { const x = X(SP * .60 * m), z = Z(L * (P.roundZ ?? .33)), r = SP * .088 * sx; const ring = (k, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, z, r * k, 0, TAU); g.fill(); }; ring(1, P.round[0]); ring(.74, P.round[1]); ring(.36, P.round[0]); }
  // soft dirt where air and heat leave it: along the spine, behind the wing roots and around the engines
  const soot = (x, y, w, h, a, rgb = '10,14,16') => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`); g.save(); g.translate(x, y); g.scale(w, h); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  for (const m of [1, -1]) { soot(X(SP * .20 * m), Z(L * .12), S * .045, 330, .30); soot(X(SP * .34 * m), Z(L * .55), S * .10, 120, .20); for (const [nx, , nz, r] of spec.nozzles) soot(X(nx * m), Z(nz - r * 1.6), r * sx * 1.7, r * sz * 4.2, .42, '34,24,18'); }
  // Contact shading: soft dark bands where the wings and intakes meet the body, flap hinges and worn leading edges.
  const flat = spec.fins.filter(f => !f.tail), wing0 = Math.min(...flat.map(f => f.a[2])) - spec.L * .04, at = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[2], b[2], k)]; g.lineJoin = g.lineCap = 'round';
  const rim = (secs, from, a) => { for (const m of [1, -1]) for (const e of [1, -1]) { const p = secs.filter(s => s[0] >= from).map(([z, x, , w]) => [X((x + w * e) * m), Z(z)]); for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(6,14,24,${a})`; g.lineWidth = 5 + i * 14; g.beginPath(); p.forEach((q, j) => g[j ? 'lineTo' : 'moveTo'](...q)); g.stroke(); } } };
  rim(spec.body, wing0, .024); for (const p of spec.pods || []) rim(p, -1e9, .034);
  for (const f of flat) { line([at(f.d, f.a, .2), at(f.c, f.b, .24)], 2.4); g.strokeStyle = 'rgba(235,240,244,.30)'; g.lineWidth = 4; for (const m of [1, -1]) { g.beginPath(); g.moveTo(X(f.a[0] * m), Z(f.a[2])); g.lineTo(X(f.b[0] * m), Z(f.b[2])); g.stroke(); } }
  // tail strip
  g.fillStyle = P.tail || P.base; g.fillRect(0, 812, S, 212); tone(812, 212); g.fillStyle = P.stripe || P.base; g.fillRect(0, 812, S, 58); g.fillRect(0, 882, S, 12);
  if (P.bird) for (let i = 0; i < 3; i++) { g.save(); g.translate(215 + i * 340, 942); g.fillStyle = P.stripe; g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(26, -16, 78, -34); g.quadraticCurveTo(38, 2, 14, 8); g.lineTo(22, 40); g.lineTo(0, 28); g.lineTo(-22, 40); g.lineTo(-14, 8); g.quadraticCurveTo(-38, 2, -78, -34); g.quadraticCurveTo(-26, -16, 0, -30); g.fill(); g.restore(); }
  const tex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: tex(c, true), rm: tex(c2), bump: tex(c3) };
}

const JETS = {
  kestrel: {                                   // the player: twin-engine, canted tails
    S: 6.6, L: 9.8, seed: 9, m: 28,
    paint: { base: '#97a4a7', camo: ['#6d8287', '#7f9296', '#8d9b9d'], stripe: '#e8452a', round: ['#0d4452', '#f3efe4'], tail: '#b4c0c0', bird: true, rough: 105, metal: 75 },
    body: [[-9.7, 0, -.05, .03, .03], [-9.1, 0, -.03, .2, .18], [-8.2, 0, .02, .43, .38], [-6.6, 0, .1, .74, .66, 2.2], [-4.6, 0, .16, .98, .84, 2.4], [-2.6, 0, .1, 1.35, .84, 2.9], [0, 0, .02, 1.9, .78, 3.2], [3, 0, 0, 1.98, .74, 3.4], [6, 0, 0, 1.8, .62, 3.4], [7.7, 0, 0, 1.52, .5, 3.2], [8.3, 0, 0, .9, .16, 2.4]],
    canopy: [[-6.9, 0, .62, .04, .03], [-6.3, 0, .68, .36, .28], [-5.2, 0, .82, .52, .5], [-4.0, 0, .86, .52, .52], [-2.8, 0, .80, .40, .36], [-1.7, 0, .74, .1, .08]],
    pods: [[[-3.5, 1.52, -.12, .5, .52, 4.5], [-1.5, 1.56, -.14, .56, .56, 4], [2, 1.42, -.12, .6, .5, 3.4], [6, 1.0, -.05, .55, .45, 3]]],
    fins: [
      { a: [.86, .16, -5.4], b: [2.2, .02, -1.2], c: [2.2, .02, .6], d: [.9, .1, .6], n: [0, 1, 0], t: [.12, .05] },
      { a: [1.6, .02, -1.7], b: [6.45, -.1, 3.3], c: [6.45, -.1, 4.55], d: [1.7, .02, 5.2], n: [0, 1, 0], t: [.2, .045] },
      { a: [1.45, 0, 5.5], b: [4.2, -.05, 7.9], c: [4.2, -.05, 9.0], d: [1.4, 0, 8.5], n: [0, 1, 0], t: [.12, .04] },
      { a: [1.3, .5, 3.7], b: [2.25, 3.05, 6.5], c: [2.3, 3.05, 7.7], d: [1.35, .42, 7.6], n: [1, -.36, 0], t: [.12, .04], tail: 1 }],
    nozzles: [[.76, 0, 8.0, .60], [-.76, 0, 8.0, .60]], stores: [[3.35, -.42, 2.0], [-3.35, -.42, 2.0], [4.4, -.44, 3.0], [-4.4, -.44, 3.0], [2.3, -.42, 1.0], [-2.3, -.42, 1.0], [5.45, -.46, 3.9], [-5.45, -.46, 3.9]], tips: [[6.45, -.1, 4.3], [-6.45, -.1, 4.3]]
  },
  shrike: {                                    // light raider: single engine, delta wing
    S: 5, L: 8.4, seed: 21, m: 22,
    paint: { base: '#7a4a3a', camo: ['#5d3a33', '#94644a', '#6b4740'], stripe: '#e9dcc0', bands: [[.88, .05]], round: ['#e9dcc0', '#7a1f1a'], roundZ: .42, tail: '#5d3a33', rough: 135, metal: 55 },
    body: [[-9.4, 0, 0, .03, .03], [-7.6, 0, 0, .12, .12], [-7.4, 0, 0, .58, .58], [-5, 0, .05, .78, .8], [-2, 0, .08, .88, .92], [2, 0, .02, .9, .86], [6, 0, 0, .82, .8], [7.6, 0, 0, .68, .68]],
    canopy: [[-5.6, 0, .62, .04, .04], [-4.9, 0, .78, .34, .3], [-4, 0, .88, .42, .42], [-2.8, 0, .86, .32, .34], [-1.4, 0, .84, .08, .08]],
    fins: [{ a: [.75, -.05, -2.4], b: [4.8, -.15, 4.2], c: [4.8, -.15, 5.0], d: [.8, -.05, 5.6], n: [0, 1, 0], t: [.17, .04] }, { a: [.6, .15, -4.2], b: [2.1, .25, -2.9], c: [2.1, .25, -2.2], d: [.7, .15, -2.6], n: [0, 1, 0], t: [.07, .03] }],
    mid: [{ a: [0, .7, 2.4], b: [0, 3.5, 6.2], c: [0, 3.5, 7.6], d: [0, .6, 7.0], n: [1, 0, 0], t: [.13, .04], tail: 1 }],
    nozzles: [[0, 0, 7.6, .64]], stores: [], tips: [[4.8, -.15, 4.8], [-4.8, -.15, 4.8]]
  },
  vulture: {                                   // interceptor: big, boxy, fast
    S: 6.4, L: 10.6, seed: 33, m: 22,
    paint: { base: '#4d5650', camo: ['#3b443f', '#626b5f'], stripe: '#c9b67a', bands: [[.9, .04]], round: ['#e9dcc0', '#7a1f1a'], tail: '#3b443f', rough: 130, metal: 70 },
    body: [[-10.8, 0, 0, .03, .03], [-9, 0, .02, .42, .4], [-7, 0, .1, .72, .72, 2.3], [-4.4, 0, .16, .92, .92, 2.6], [-2, 0, .1, 1.7, .9, 4], [3, 0, .05, 1.95, .86, 4.4], [7, 0, 0, 1.8, .74, 4], [8.8, 0, 0, 1.5, .62, 3.4]],
    canopy: [[-7.6, 0, .66, .04, .04], [-6.9, 0, .8, .38, .3], [-5.6, 0, .98, .46, .42], [-4, 0, 1.0, .4, .36], [-2.4, 0, .94, .1, .08]],
    pods: [[[-4.4, 1.5, .05, .5, .78, 6], [-2, 1.55, .02, .56, .82, 5], [2, 1.5, 0, .58, .74, 4]]],
    fins: [{ a: [1.8, .3, -.8], b: [6.2, .1, 4.0], c: [6.2, .1, 5.4], d: [1.9, .3, 5.6], n: [0, 1, 0], t: [.2, .05] }, { a: [1.6, 0, 6.4], b: [4.2, -.15, 8.8], c: [4.2, -.15, 9.9], d: [1.6, 0, 9.4], n: [0, 1, 0], t: [.12, .04] }, { a: [1.5, .7, 4.0], b: [1.95, 3.7, 7.4], c: [1.98, 3.7, 9.0], d: [1.55, .6, 8.9], n: [1, -.14, 0], t: [.14, .05], tail: 1 }],
    nozzles: [[.82, 0, 9.0, .72], [-.82, 0, 9.0, .72]], stores: [[3.4, -.2, 2.6], [-3.4, -.2, 2.6]], tips: [[6.2, .1, 5], [-6.2, .1, 5]]
  },
  nightjar: {                                  // the ace: forward-swept wings
    S: 6.8, L: 10, seed: 44, m: 28,
    paint: { base: '#26232b', camo: ['#1b1920', '#332e39'], stripe: '#d9b23c', bands: [[.86, .08]], round: ['#d9b23c', '#26232b'], roundZ: .16, tail: '#1b1920', bird: true, rough: 78, metal: 120 },
    body: [[-10, 0, -.1, .03, .03], [-8.6, 0, -.02, .4, .34], [-6.6, 0, .12, .76, .64], [-4.4, 0, .18, 1.0, .82, 2.3], [-2, 0, .1, 1.5, .8, 3], [2, 0, 0, 1.95, .72, 3.4], [6, 0, 0, 1.75, .6, 3.4], [8.2, 0, 0, 1.4, .46, 3]],
    canopy: [[-7.0, 0, .56, .04, .03], [-6.3, 0, .68, .36, .28], [-5.1, 0, .84, .5, .46], [-3.9, 0, .88, .48, .46], [-2.4, 0, .82, .1, .08]],
    pods: [[[-3.4, 1.5, -.12, .48, .5, 4], [0, 1.5, -.14, .56, .52, 3.6], [5, 1.05, -.05, .55, .45, 3]]],
    fins: [{ a: [1.7, .05, 1.0], b: [6.6, .05, -1.6], c: [6.6, .05, -.4], d: [1.7, .05, 5.4], n: [0, 1, 0], t: [.2, .045] }, { a: [.95, .22, -5.0], b: [3.2, .28, -3.2], c: [3.2, .28, -2.5], d: [1.2, .2, -2.4], n: [0, 1, 0], t: [.09, .03] }, { a: [1.5, 0, 6], b: [3.7, 0, 8.4], c: [3.7, 0, 9.2], d: [1.4, 0, 8.6], n: [0, 1, 0], t: [.1, .04] }, { a: [1.3, .5, 4.2], b: [2.5, 3.0, 7.0], c: [2.55, 3.0, 8.1], d: [1.35, .42, 8.0], n: [1, -.46, 0], t: [.12, .04], tail: 1 }],
    nozzles: [[.74, 0, 8.3, .6], [-.74, 0, 8.3, .6]], stores: [[3.2, -.32, 1.6], [-3.2, -.32, 1.6]], tips: [[6.6, .05, -.6], [-6.6, .05, -.6]]
  },
  bomber: {                                    // four engines, long swept wing
    S: 34, L: 29, seed: 55, m: 26,
    paint: { base: '#6a625c', camo: ['#554e4b', '#7d7369'], stripe: '#e9dcc0', bands: [[.93, .02]], round: ['#e9dcc0', '#7a1f1a'], roundZ: .3, tail: '#554e4b', rough: 140, metal: 45 },
    body: [[-28, 0, 0, .1, .1], [-27, 0, .1, 1.2, 1.1], [-24, 0, .3, 2.3, 2.3], [-18, 0, .4, 2.8, 2.9], [0, 0, .4, 2.9, 3.0], [12, 0, .5, 2.6, 2.7], [21, 0, 1.0, 1.6, 1.7], [28, 0, 1.6, .5, .5]],
    canopy: [[-26.6, 0, 1.0, .1, .1], [-25.4, 0, 1.7, 1.4, .7], [-23.6, 0, 2.2, 1.7, .9], [-21, 0, 2.7, 1.2, .5], [-19.4, 0, 2.9, .2, .1]],
    pods: [[[-7, 10.5, -2.0, 1.25, 1.25], [-4, 10.5, -2.0, 1.45, 1.45], [1, 10.5, -1.9, 1.1, 1.1]], [[-1, 20, -1.6, 1.15, 1.15], [2, 20, -1.6, 1.35, 1.35], [6.4, 20, -1.5, 1.0, 1.0]]],
    fins: [{ a: [2, .6, -9], b: [33, 2.2, 11], c: [33, 2.2, 14], d: [2, .6, 5], n: [0, 1, 0], t: [.75, .14] }, { a: [1, 1.6, 18], b: [11, 2.2, 25], c: [11, 2.2, 28], d: [.8, 1.6, 25], n: [0, 1, 0], t: [.3, .08] }],
    mid: [{ a: [0, 2.5, 14], b: [0, 12, 24], c: [0, 12, 28.4], d: [0, 2, 27], n: [1, 0, 0], t: [.4, .1], tail: 1 }],
    nozzles: [[10.5, -1.9, 1.2, 1.0], [-10.5, -1.9, 1.2, 1.0], [20, -1.5, 6.6, .92], [-20, -1.5, 6.6, .92]], stores: [], tips: [[33, 2.2, 13], [-33, 2.2, 13]]
  }
};

const Models = {
  cache: {},
  dark: aired(new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: .55, metalness: .7, side: THREE.DoubleSide })),
  glass: aired(new THREE.MeshPhysicalMaterial({ color: raw(.62, .60, .50), roughness: .14, metalness: 1, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: .03 })),      // tinted glass mirrors the sky instead of swallowing it
  hot: new THREE.MeshBasicMaterial({ fog: false, color: raw(9, 3.2, .9) }), lamp: new THREE.MeshBasicMaterial({ fog: false, vertexColors: true }),
  kind(name) {
    if (this.cache[name]) return this.cache[name];
    const J = JETS[name], { S, L } = J, zs = [...J.fins, ...(J.mid || [])].filter(f => f.tail).flatMap(f => [f.a[2], f.c[2]]), z0 = Math.min(...zs), z1 = Math.max(...zs), ht = Math.max(...[...J.fins, ...(J.mid || [])].filter(f => f.tail).map(f => f.b[1]));
    const top = (x, y, z) => [.5 + x / (2 * S), 1 - (400 + z * 800 / (2 * L)) / 1024], tail = (x, y, z) => [(z - z0) / (z1 - z0 + .01) * .42, 1 - (1020 - clamp(y / ht, 0, 1) * 204) / 1024];
    const body = [loft(J.body, J.m, top)], dark = [];
    for (const p of J.pods || []) for (const s of [p, p.map(q => [q[0], -q[1], ...q.slice(2)])]) { body.push(loft(s, 18, top)); const f = s[0]; dark.push(capAt([f[0] + .12, f[1], f[2], f[3] * .9, f[4] * .9, f[5]], 18, -1, () => [0, 0])); }
    for (const f of J.fins) { const uv = f.tail ? tail : top; body.push(fin({ ...f, uv })); body.push(fin({ ...f, a: flip(f.a), b: flip(f.b), c: flip(f.c), d: flip(f.d), n: flip(f.n), uv })); }
    for (const f of J.mid || []) body.push(fin({ ...f, uv: f.tail ? tail : top }));
    if (name === 'shrike') dark.push(capAt([-7.42, 0, 0, .54, .54], 18, -1, () => [0, 0]));
    for (const i of [1, 3]) { const [z, x, y, w, h, e] = J.canopy[i], d = L * .006, q = [x, y, w * 1.05, h * 1.05, e]; dark.push(loft([[z - d, ...q], [z + d, ...q]], 20, () => [0, 0])); }      // canopy bows
    const hot = [];
    for (const [x, y, z, r] of J.nozzles) {
      dark.push(loft([[z - r, x, y, r * 1.08, r * 1.08], [z + r * .3, x, y, r * 1.04, r * 1.04], [z + r * 1.5, x, y, r * .82, r * .82]], 18, () => [0, 0]), loft([[z + r * 1.5, x, y, r * .76, r * .76], [z - r * .3, x, y, r * .9, r * .9]], 18, () => [0, 0]));
      hot.push(capAt([z + r * .6, x, y, r * .82, r * .82], 16, 1, () => [0, 0]));      // behind the end of the body, which used to cut across it
    }
    const t = paint(J), mat = aired(new THREE.MeshPhysicalMaterial({ map: t.map, roughnessMap: t.rm, metalnessMap: t.rm, bumpMap: t.bump, bumpScale: .6, roughness: 1, metalness: 1, clearcoat: name === 'nightjar' ? .6 : .18, clearcoatRoughness: .4 }));
    // navigation lights: green on the right wing, red on the left, white on the tail
    const lampAt = (x, y, z, r, c) => { const q = new THREE.SphereGeometry(r, 8, 6).translate(x, y, z), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; }, lr = .05 + S * .012, [t0] = J.tips, nz = J.nozzles[0];
    const lamps = merge([lampAt(t0[0], t0[1] + .05, t0[2] - .3, lr, [.05, 4.6, 1.1]), lampAt(-t0[0], t0[1] + .05, t0[2] - .3, lr, [6.5, .10, .05]), lampAt(0, .3, nz[2] + .2, lr * .7, [4, 4, 4])]), strobe = merge([lampAt(t0[0], t0[1] + .06, t0[2] + .3, lr * 1.5, [60, 60, 66]), lampAt(-t0[0], t0[1] + .06, t0[2] + .3, lr * 1.5, [60, 60, 66])]);
    return this.cache[name] = { J, lamps, strobe, body: merge(body), dark: merge(dark), hot: merge(hot), canopy: loft(J.canopy, 20, () => [0, 0]), mat };
  },
  // Afterburner plume: nested cones that fade to nothing along their length.
  flameGeo: new THREE.CylinderGeometry(1, 1, 1, 18).rotateX(Math.PI / 2).translate(0, 0, .5),
  // The gas is added up along each line of sight inside that tube, so it has no hard edge from any side, and shock diamonds appear with the afterburner.
  flameMat: () => new THREE.ShaderMaterial({ uniforms: { uC: { value: raw(16, 6, 2.2) }, uP: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'varying vec3 vP,vO;varying float vS;void main(){vP=position;vO=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;vS=length(modelMatrix[2].xyz)/length(modelMatrix[0].xyz);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 uC;uniform float uP;varying vec3 vP,vO;varying float vS;void main(){
      vec3 d=vP-vO;float a=max(dot(d.xy,d.xy),1e-6),b=dot(vO.xy,d.xy),q=b*b-a*(dot(vO.xy,vO.xy)-1.),dz=abs(d.z)<1e-5?1e-5:d.z;
      float t0=clamp(max((-b-sqrt(max(q,0.)))/a,min(-vO.z/dz,(1.-vO.z)/dz)),0.,1.),st=(1.-t0)/12.,l=length(vec3(d.xy,d.z*vS))*st;vec3 s=vec3(0.);
      for(int i=0;i<12;i++){vec3 p=vO+d*(t0+st*(float(i)+.5));float z=clamp(p.z,0.,1.),e=length(p.xy),r=e/mix(.92,.40,sqrt(z)),x=z*vS,f=(1.-z)*(1.-z)*smoothstep(1.,.45,e);
        s+=(uC*exp(-r*r*3.)*f*.45+vec3(15.,12.,17.)*uP*exp(-r*r*6.)*pow(.5+.5*cos(x*2.1-.6),5.)*exp(-x*.10)*(1.-z))*l;}
      gl_FragColor=vec4(s/(1.+dot(s,vec3(.020))),1.);}` }),
  missileGeo: (() => { const z = () => [0, 0], b = [loft([[-1.7, 0, 0, .01, .01], [-1.35, 0, 0, .1, .1], [-1.0, 0, 0, .14, .14], [1.5, 0, 0, .14, .14], [1.6, 0, 0, .1, .1]], 10, z)]; for (const n of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (const [q, l, s] of [[1.0, .55, .42], [-.7, .35, .3]]) b.push(fin({ a: [n[0] * .1, n[1] * .1, q], b: [n[0] * s, n[1] * s, q + l * .6], c: [n[0] * s, n[1] * s, q + l], d: [n[0] * .1, n[1] * .1, q + l], n: [n[1], n[0], 0], t: [.02, .01], uv: z })); return merge(b); })(),
  missileMat: aired(new THREE.MeshStandardMaterial({ color: 0xdedbd2, roughness: .45, metalness: .2 })),

  jet(name, fx, shadows, coat) {
    const K = this.kind(name), g = new THREE.Group(), mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = !!shadows; g.add(m); return m; };
    mesh(K.body, coat || K.mat); mesh(K.dark, this.dark); mesh(K.canopy, this.glass); const hot = new THREE.Mesh(K.hot, this.hot.clone()), strobe = new THREE.Mesh(K.strobe, this.lamp); g.add(hot, new THREE.Mesh(K.lamps, this.lamp), strobe);
    const flames = new THREE.Group(); flames.matrixAutoUpdate = true;
    const fm = this.flameMat();
    for (const [x, y, z, r] of K.J.nozzles) { const f = new THREE.Mesh(this.flameGeo, fm); f.position.set(x, y, z + r * .9); f.userData.r = r * .74; flames.add(f); }
    fx.add(flames);
    const stores = K.J.stores.map(([x, y, z]) => { const m = mesh(this.missileGeo, this.missileMat); m.position.set(x, y, z); return m; });
    return { g, flames, fm, hot, strobe, stores, tips: K.J.tips.map(t => new V3(...t)), J: K.J };
  },
  flame(j, power, t) {                         // power 0..1 idle to full, up to 2 with afterburner
    if (j.strobe) j.strobe.visible = t * .9 % 1 < .07; j.flames.position.copy(j.g.position); j.flames.quaternion.copy(j.g.quaternion); j.flames.visible = j.g.visible; if (power > .06 && j.J !== JETS.specter) FX.lit.add(j);
    const len = (.8 + power * power * 2.6) * (1 + .12 * Math.sin(t * 71) + .08 * Math.sin(t * 113));
    for (const f of j.flames.children) f.scale.set(f.userData.r, f.userData.r, f.userData.r * len * 2.6);
    const k = .12 + power * .62; j.fm.uniforms.uC.value.setRGB(17 * k, 6.4 * k, (1.4 + power * 1.8) * k, THREE.LinearSRGBColorSpace); j.fm.uniforms.uP.value = smooth(.8, 1.5, power); j.hot.material.color.setRGB(2 + 3.6 * power, .46 + 1.25 * power, .07 + .4 * power, THREE.LinearSRGBColorSpace);
  },

  // Ships: vertex-coloured blocks on a lofted hull.
  shipMat: aired(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .25 })),
  ship(kind) {
    if (!this.cache[kind]) {
      const parts = [], tint = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); };
      const box = (w, h, d, x, y, z, c, ry = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), c), cyl = (r1, r2, h, x, y, z, c, rx = 0) => tint(new THREE.CylinderGeometry(r1, r2, h, 14).rotateX(rx).translate(x, y, z), c), uv = () => [0, 0];
      if (kind === 'corvette') {
        const H = '#59646a', D = '#3f484d', K = '#747f84';
        const hull = [[-84, 0, 7.5, .3, 4, 2], [-72, 0, 6, 4, 6.5, 3], [-46, 0, 4.4, 8.6, 8, 4], [-10, 0, 3.6, 10.6, 8.4, 5], [44, 0, 3.4, 10.4, 8.2, 5], [78, 0, 3.4, 8.6, 7.8, 5]];
        tint(loft(hull, 24, uv), H); tint(capAt(hull[5], 24, 1, uv), H); tint(loft(hull.map(s => [s[0], 0, -3.4, s[3] * .97 + .25, 1.7, 4]), 20, uv), '#6d241d');
        box(15, 8, 42, 0, 15, -4, K); box(12, 7, 20, 0, 22, -12, H); box(12.4, 1.5, 10, 0, 23.5, -17.4, '#14181a'); box(8, 5, 12, 0, 28, -10, K); box(16, 7, 26, 0, 14.5, 38, K);
        cyl(1, 1.5, 20, 0, 40, -7, D); box(11, .7, .7, 0, 44, -7, D); box(8, .7, .7, 0, 39, -7, D); box(7, 3, 1.2, 0, 47, -7, '#cfd4d2', .5);
        cyl(3.2, 4, 10, 0, 23, 13, D); cyl(3.3, 3.3, 1, 0, 28.3, 13, '#17191b');
        for (const z of [-46, 60]) { cyl(4, 4.6, 4, 0, 13.6, z, K); box(6, 4, 8, 0, 17, z, K); cyl(.55, .7, 15, 0, 18, z - 10, D, Math.PI / 2); }
        for (const x of [-7, 7]) for (const z of [2, 30]) box(3.4, 3.4, 9, x, 20.6, z, D);
        for (let i = -3; i < 4; i++) for (const x of [-10.2, 10.2]) box(.2, 1, 1, x, 9, i * 9, '#c8a766');
      } else {
        const H = '#7c888c', D = '#3c4347', Wt = '#e9e4d6';
        const hull = [[-168, 0, 9, .6, 6, 2], [-150, 0, 7, 8, 9, 3], [-110, 0, 5, 16, 11, 4], [-30, 0, 4, 20, 12, 5], [100, 0, 4, 20, 12, 5], [160, 0, 5, 17, 11, 5]];
        tint(loft(hull, 24, uv), H); tint(capAt(hull[5], 24, 1, uv), H); box(52, 3, 326, 0, 17.5, -4, D); box(30, 3, 150, -22, 17.45, 60, D, .06);
        box(.9, .2, 260, -4, 19.1, 10, Wt); for (let i = -7; i < 9; i++) box(.7, .2, 9, -16 - i * .9, 19.15, i * 17 + 30, '#e8b23c', .06); box(40, .2, .9, 0, 19.1, -150, Wt);
        box(11, 16, 38, 20, 27, 16, H); box(13, 7, 20, 20, 38, 10, '#93a0a3'); box(13.4, 1.8, 20.4, 20, 39, 10, '#11181b'); cyl(1, 1.6, 24, 20, 53, 14, D); box(12, .8, .8, 20, 58, 14, D); box(9, 4, 1, 20, 62, 14, Wt, .6);
        for (let i = 0; i < 6; i++) { box(3.2, 1.8, 11, 16 - (i % 2) * 7, 20, 60 + i * 15, '#c9cfcd', .5); box(12, .4, 5, 16 - (i % 2) * 7, 20.1, 62 + i * 15, '#aeb8b7', .5); }
      }
      this.cache[kind] = merge(parts);
    }
    return new THREE.Mesh(this.cache[kind], this.shipMat);
  }
};
