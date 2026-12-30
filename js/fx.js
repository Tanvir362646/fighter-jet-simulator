'use strict';
// Smoke, fire, sparks, vapour trails and tracers. Drawn after the clouds, in HDR, so fire feeds the bloom.

class Billboards {                       // one instanced draw for thousands of camera-facing puffs
  constructor(max, glow) {
    this.max = max; this.list = []; this.glow = glow;
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.p = A('iP', 4); this.s = A('iS', 2); this.c = A('iC', 4);
    const m = new THREE.ShaderMaterial({ uniforms: { ...AIR, ...FXU, tNoise: { value: null } }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 iP,iC;attribute vec2 iS;varying vec2 q,tq;varying vec4 vC;varying vec3 vR;varying float vZ,vK;
        void main(){vec4 m=viewMatrix*vec4(iP.xyz,1.);q=position.xy*2.;float s=sin(iS.y),c=cos(iS.y);tq=mat2(c,s,-s,c)*position.xy;m.xy+=position.xy*iS.x;vC=iC;vK=iP.w;vR=iP.xyz-cameraPosition;vZ=-m.z;gl_Position=projectionMatrix*m;}`,
      fragmentShader: GLSL_AIR + `uniform sampler2D tDepth,tNoise;uniform vec2 uRes,uNF;varying vec2 q,tq;varying vec4 vC;varying vec3 vR;varying float vZ,vK;
        void main(){float r=length(q);if(r>1.)discard;float z=texture2D(tDepth,gl_FragCoord.xy/uRes).r;z=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));
        float soft=clamp((z-vZ)/3.,0.,1.);` + (glow ? `
        vec3 g=vec3(vK>1.5?smoothstep(.16,.0,abs(r-.82))*.6:pow(1.-r,3.)*1.4);
        // fire: billows that burn away from the edges as the puff ages (the fraction of vK), white-hot where it is thick and dark red where it is thin
        if(vK<.5){float n=texture2D(tNoise,tq*.34+vC.a).b*.62+texture2D(tNoise,tq*.95+vC.a*3.).b*.38,h=clamp((1.-r)*1.7+(n-.5)*3.2-.12-vK*1.3,0.,1.3);g=h*h*mix(vec3(.75,.42,.25),vec3(1.05,1.25,1.7),min(h,1.));}
        gl_FragColor=vec4(vC.rgb*g*soft*airT(length(vR)),1.);}` : `
        float n=texture2D(tNoise,tq*.30+vK).b*.65+texture2D(tNoise,tq*.75+vK*2.).b*.35;float a=smoothstep(.0,.55,(1.-r)*1.25+(n-.5)*1.5-.22)*vC.a*soft*smoothstep(1.,9.,vZ);
        float up=dot(normalize(vec3(q,.8)),normalize((viewMatrix*vec4(uSunDir,0.)).xyz))*.5+.5;
        vec3 c=vC.rgb*(uSunL*(.05+.26*up*up)*(.7+.6*n)+uAmb*.26+burstAt(vR+cameraPosition)*.16*(.4+n));gl_FragColor=vec4(aerial(c,vR),a);}`) });
    if (glow) { m.blending = THREE.CustomBlending; m.blendSrc = m.blendDst = THREE.OneFactor; }
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = glow ? 3 : 2;
  }
  // p: position, v: velocity, l: life, s: [start,end] size, c0/c1: colours, a: opacity or glow kind
  add(p, v, l, s0, s1, c0, c1, a, drag = 1, grav = 0, kind = 0) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, l, t: 0, s0, s1, c0, c1, a, drag, grav, k: kind, r: Math.random() * TAU, w: rand(-.6, .6), n: Math.random() });
  }
  update(dt, cam) {
    const L = this.list; let n = 0;
    for (let i = 0; i < L.length; i++) { const o = L[i]; o.t += dt; if (o.t >= o.l) continue; const k = Math.exp(-o.drag * dt); o.vx *= k; o.vy = o.vy * k - o.grav * dt; o.vz *= k; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.r += o.w * dt; L[n++] = o; }
    L.length = n;
    if (!this.glow) { const c = cam.position; for (const o of L) o.d = (o.x - c.x) ** 2 + (o.y - c.y) ** 2 + (o.z - c.z) ** 2; L.sort((a, b) => b.d - a.d); }
    const P = this.p.array, S = this.s.array, C = this.c.array;
    for (let i = 0; i < n; i++) {
      const o = L[i], f = o.t / o.l, e = 1 - (1 - f) * (1 - f), a = this.glow ? 1 - f : Math.min(1, f * 9) * (1 - f) ** 1.3;
      P[i * 4] = o.x; P[i * 4 + 1] = o.y; P[i * 4 + 2] = o.z; P[i * 4 + 3] = this.glow ? o.k + f * .45 : o.n; S[i * 2] = lerp(o.s0, o.s1, e); S[i * 2 + 1] = o.r;
      const g = this.glow ? a * o.a : 1; C[i * 4] = lerp(o.c0[0], o.c1[0], f) * g; C[i * 4 + 1] = lerp(o.c0[1], o.c1[1], f) * g; C[i * 4 + 2] = lerp(o.c0[2], o.c1[2], f) * g; C[i * 4 + 3] = this.glow ? o.n : a * o.a;
    }
    this.p.needsUpdate = this.s.needsUpdate = this.c.needsUpdate = true; this.geo.instanceCount = n;
  }
}

const TRAIL_MAT = aired(new THREE.MeshBasicMaterial({ map: (() => { const n = 32, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const x = (i + .5) / n * 2 - 1; d.set([255, 255, 255, 255 * (1 - x * x) ** 1.5], i * 4); } const t = new THREE.DataTexture(d, n, 1); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
class Trail {                            // a ribbon that always faces the camera
  constructor(fx) {
    this.n = 72; const g = this.geo = new THREE.BufferGeometry(), idx = [];
    this.pa = new THREE.BufferAttribute(new Float32Array((this.n + 1) * 6), 3); this.ca = new THREE.BufferAttribute(new Float32Array((this.n + 1) * 8), 4);
    this.pa.setUsage(THREE.DynamicDrawUsage); this.ca.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pa); g.setAttribute('color', this.ca); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((this.n + 1) * 4).map((_, i) => i % 4 === 2 ? 1 : i % 2 ? .5 : 0), 2));
    for (let i = 0; i < this.n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, TRAIL_MAT); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; fx.add(this.mesh); this.pts = [];
  }
  set(o) { Object.assign(this, { w0: 1, w1: 4, life: 2, a: .6, step: 10, lit: 1, col: [1, 1, 1] }, o); this.pts.length = 0; this.head = null; this.live = true; this.done = false; this.mesh.visible = true; return this; }
  add(p, s = 1) { const l = this.pts[this.pts.length - 1]; this.head = { x: p.x, y: p.y, z: p.z, t: 0, s }; if (!l || (l.x - p.x) ** 2 + (l.y - p.y) ** 2 + (l.z - p.z) ** 2 > this.step ** 2) { this.pts.push({ ...this.head }); if (this.pts.length >= this.n) this.pts.shift(); } }
  cut() { this.pts.length = 0; this.head = null; }
  update(dt, cam, sun, amb) {
    for (const q of this.pts) q.t += dt; while (this.pts.length && this.pts[0].t > this.life) this.pts.shift();
    const L = this.head && this.live ? [...this.pts, this.head] : this.pts, m = Math.min(L.length, this.n); if (m < 2) { this.mesh.visible = false; if (!this.live) this.done = true; return; }
    this.mesh.visible = true; const P = this.pa.array, C = this.ca.array, c = cam.position, k = this.lit ? 1 : 0;
    const col = [0, 1, 2].map(i => this.col[i] * (k ? sun[i] * .17 + amb[i] * .28 : 1));
    for (let i = 0; i < m; i++) {
      const q = L[i], a = L[Math.max(0, i - 1)], b = L[Math.min(m - 1, i + 1)], tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z, vx = c.x - q.x, vy = c.y - q.y, vz = c.z - q.z;
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx; const l = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1, f = q.t / this.life, dist = Math.sqrt(vx * vx + vy * vy + vz * vz), w = Math.min(lerp(this.w0, this.w1, f) * 1.5, dist * .05) * .5 / l; sx *= w; sy *= w; sz *= w;
      P.set([q.x + sx, q.y + sy, q.z + sz, q.x - sx, q.y - sy, q.z - sz], i * 6); const al = this.a * q.s * (1 - f) * (1 - f) * Math.min(1, i / 3) * smooth(this.near ?? 14, (this.near ?? 14) * 5, dist) * 1.25; C.set([...col, al, ...col, al], i * 8);
    }
    this.pa.needsUpdate = this.ca.needsUpdate = true; this.geo.setDrawRange(0, (m - 1) * 6);
  }
}

const FX = {
  trails: [], free: [], streamers: [], shake: 0,
  init(scene) {
    this.scene = scene; this.lamp = new THREE.PointLight(0xffa25a, 0, 1500, 1.25); this.smoke = new Billboards(1500, false); this.glow = new Billboards(1100, true);
    this.halos = new Billboards(120, true); this.lit = new Set();
    for (const b of [this.smoke, this.glow, this.halos]) { b.mesh.material.uniforms.tNoise.value = World.noise; scene.add(b.mesh); }
    const N = 420; this.tracers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), N); this.tracers.frustumCulled = false; this.tracers.renderOrder = 4; this.tracers.setColorAt(0, raw(1, 1, 1)); scene.add(this.tracers);
    // streaks of air that show speed
    const S = this.nWind = 70; this.wind = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ fog: false, transparent: true, opacity: .2, depthWrite: false, color: 0xffffff })); this.wind.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S * 6), 3)); this.wind.frustumCulled = false; scene.add(this.wind);
    this.windP = Array.from({ length: S }, () => new V3(rand(-90, 90), rand(-60, 60), rand(-90, 90)));
  },
  trail(o) { const t = this.free.pop() || new Trail(this.scene); this.trails.push(t.set(o)); return t; },
  puff(p, v, o = {}) { const d = o.dark ?? .75, c = o.col || [d, d, d]; this.smoke.add(p, v, o.life ?? 1.6, o.s0 ?? 3, o.s1 ?? 14, c, c.map(q => q * .8), o.a ?? .5, o.drag ?? 1.4, o.grav ?? -2); },
  fire(p, v, life, s0, s1, k = 1) { this.glow.add(p, v, life, s0, s1, [15 * k, 7.5 * k, 2.4 * k], [5 * k, .8 * k, .08 * k], 1, 1.6, -4); },
  spark(p, v, life = .5, s = 1.4, k = 1) { this.glow.add(p, v, life, s, s * .3, [30 * k, 16 * k, 6 * k], [14 * k, 3 * k, .4 * k], 1, .9, 30, 1); },
  explode(p, size = 1, vel) {
    if (this.lamp) { this.lamp.position.copy(p); this.lampL = Math.min(1.4, Math.max(this.lampL || 0, .55 * size + .2)); }      // one light for the newest blast
    const v = vel || new V3(), r = n => new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(n), at = n => p.clone().add(r(rand(n)));
    this.glow.add(p, v, .16, 60 * size, 95 * size, [55, 38, 22], [30, 12, 4], 1, 1, 0, 1); this.glow.add(p, v, .55, 12 * size, 130 * size, [4, 3, 2.2], [.4, .2, .1], 1, 1, 0, 2);
    for (let i = 0; i < 13; i++) this.fire(at(5 * size), r(rand(16, 40) * size).addScaledVector(v, .5), rand(.4, .95), 13 * size, rand(30, 46) * size);
    for (let i = 0; i < 15; i++) this.smoke.add(at(8 * size), r(rand(10, 30) * size).addScaledVector(v, .35), rand(1.6, 3.4), 12 * size, rand(38, 62) * size, [.16, .14, .13], [.30, .29, .28], rand(.55, .85), 1.3, -5);
    for (let i = 0; i < 26; i++) this.spark(p, r(rand(70, 210) * Math.sqrt(size)).addScaledVector(v, .6), rand(.4, 1.1), rand(1.4, 3) * size);
    for (let i = 0; i < 4; i++) this.streamers.push({ p: p.clone(), v: r(rand(50, 110)).addScaledVector(v, .7), l: rand(1, 1.9), t: this.trail({ w0: 1.4 * size, w1: 8 * size, life: 1.3, a: .7, step: 5, col: [.28, .26, .25] }) });
  },
  // A soft glow around each navigation light. Far away it keeps a minimum size, so other jets can be found at dusk and at night.
  navGlow(dt, cam) {
    const H = this.halos, lv = clamp((AIR.uSunL.value.g * .1 + AIR.uAmb.value.g) * .4, .12, 1), v = new V3(); H.list.length = 0;
    for (const j of this.lit) {
      if (!j.g.visible) continue; const [r, l] = j.tips;
      const put = (t, c, s) => { const p = v.clone().copy(t).multiply(j.g.scale).applyQuaternion(j.g.quaternion).add(j.g.position), d = p.distanceTo(cam.position); p.lerp(cam.position, Math.min(.4, 1 / d)); s *= Math.max(1, d / 260); c = c.map(q => q * lv); H.add(p, v, 1, s, s, c, c, 1, 0, 0, 1); };
      put(r, [4, 40, 15], .7); put(l, [52, 7, 4], .7); if (j.strobe && j.strobe.visible) { put(r, [60, 60, 66], 1.3); put(l, [60, 60, 66], 1.3); }
    }
    if (dt > 0) this.lit.clear(); H.update(0, cam);
  },
  splash(p, size = 1) {
    for (let i = 0; i < 16; i++) this.smoke.add(p.clone().add(new V3(rand(-6, 6) * size, 0, rand(-6, 6) * size)), new V3(rand(-14, 14), rand(24, 62), rand(-14, 14)).multiplyScalar(Math.sqrt(size)), rand(.8, 1.7), 5 * size, 22 * size, [1.25, 1.3, 1.3], [1.2, 1.25, 1.25], .6, .7, 46);
  },
  hit(p, v) { for (let i = 0; i < 5; i++) this.spark(p, new V3(rand(-60, 60), rand(-60, 60), rand(-60, 60)).addScaledVector(v, .8), rand(.15, .4), 1.6); this.fire(p, v, .16, 5, 9, 1.2); },
  update(dt, cam, vel, bullets) {
    this.lampL = Math.max(0, (this.lampL || 0) - dt * 1.7); this.lamp.intensity = this.lampL * this.lampL * 5200;
    // the same blast for the sea, the smoke and the clouds, which no three.js light can reach; cheap enough for every quality level
    { const s = AIR.uSunL.value, a = AIR.uAmb.value, p = this.lamp.position, k = this.lampL * this.lampL * 230 * clamp((s.g * .1 + a.g) * .4, .2, 1), r = 26 + 20 * this.lampL; AIR.uBurst.value.set(p.x, p.y, p.z, 1 / (r * r)); AIR.uBurstL.value.set(k, k * .5, k * .2); }
    this.skyFall(dt, cam, vel);
    for (let i = this.streamers.length - 1; i >= 0; i--) { const s = this.streamers[i]; s.l -= dt; s.v.y -= 45 * dt; s.v.multiplyScalar(Math.exp(-.5 * dt)); s.p.addScaledVector(s.v, dt); s.t.add(s.p, 1); if (Math.random() < dt * 40) this.fire(s.p, s.v, .22, 3, 1.4, .7); if (s.l <= 0) { s.t.live = false; this.streamers.splice(i, 1); } }
    this.smoke.update(dt, cam); this.glow.update(dt, cam); this.navGlow(dt, cam);
    const s = AIR.uSunL.value, a = AIR.uAmb.value, sun = [s.r, s.g, s.b], amb = [a.r, a.g, a.b];
    for (let i = this.trails.length - 1; i >= 0; i--) { const t = this.trails[i]; t.update(dt, cam, sun, amb); if (t.done) { this.trails.splice(i, 1); this.free.push(t); } }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), f = new V3(0, 0, 1), d = new V3(), sc = new V3(), n = Math.min(bullets.length, 420), c1 = raw(26, 17, 7), c2 = raw(28, 5, 2.4);
    for (let i = 0; i < n; i++) { const b = bullets[i], far = clamp(b.p.distanceTo(cam.position) / 500, .35, 3.2); d.copy(b.v).normalize(); q.setFromUnitVectors(f, d); sc.set(.32 * far, .32 * far, b.mine ? 22 : 17); this.tracers.setMatrixAt(i, M.compose(b.p, q, sc)); this.tracers.setColorAt(i, b.mine ? c1 : c2); }
    this.tracers.count = n; this.tracers.instanceMatrix.needsUpdate = true; if (this.tracers.instanceColor) this.tracers.instanceColor.needsUpdate = true;
    const W3 = this.wind.geometry.attributes.position, sp = vel.length(), k = clamp((sp - 150) / 200, 0, 1), c = cam.position; this.wind.material.opacity = .05 + .22 * k; this.wind.material.color.setRGB(a.r * .5 + s.r * .1, a.g * .5 + s.g * .1, a.b * .5 + s.b * .1, THREE.LinearSRGBColorSpace);
    this.windP.forEach((p, i) => { p.addScaledVector(vel, -dt); for (const [ax, r] of [['x', 90], ['y', 60], ['z', 90]]) { if (p[ax] > r) p[ax] -= r * 2; else if (p[ax] < -r) p[ax] += r * 2; } W3.setXYZ(i * 2, c.x + p.x, c.y + p.y, c.z + p.z); W3.setXYZ(i * 2 + 1, c.x + p.x + vel.x * .022, c.y + p.y + vel.y * .022, c.z + p.z + vel.z * .022); }); W3.needsUpdate = true;
  },
  // Rain, snow or drifting ash: one draw of short lines in a box that travels with the camera, moved entirely on the graphics card.
  FALL: { rain: { v: [6, -62, 3], len: .020, col: [.75, .85, .95], a: .34, n: 1700 }, snow: { v: [5, -9, 3], len: .009, col: [1.5, 1.5, 1.55], a: .75, n: 1500 }, ash: { v: [3, -4, 2], len: .008, col: [.9, .42, .16], a: .55, n: 420 } },
  weather(light, land) {
    const kind = land === 'snow' ? 'snow' : land === 'ash' ? 'ash' : light === 'storm' ? 'rain' : ''; this.storm = light === 'storm'; this.boltT = rand(2, 6); World.flash = 0; if (this.bolt) this.bolt.visible = false;
    if (!this.fall) {
      const N = 1700, s = new Float32Array(N * 6), e = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const p = [Math.random(), Math.random(), Math.random()]; s.set(p, i * 6); s.set(p, i * 6 + 3); e[i * 2 + 1] = 1; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
      this.fall = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uAmb: AIR.uAmb, uSunL: AIR.uSunL, uOff: { value: new V3() }, uCam: { value: new V3() }, uLen: { value: new V3() }, uCol: { value: new THREE.Vector4() } },
        vertexShader: 'attribute float aEnd;uniform vec3 uOff,uCam,uLen;varying float vA;void main(){vec3 p=(fract(position+uOff)-.5)*130.;vA=(1.-aEnd*.8)*smoothstep(64.,34.,length(p))*smoothstep(3.,14.,length(p));gl_Position=projectionMatrix*viewMatrix*vec4(uCam+p-uLen*aEnd,1.);}',
        fragmentShader: 'uniform vec3 uAmb,uSunL;uniform vec4 uCol;varying float vA;void main(){gl_FragColor=vec4(uCol.rgb*(uAmb*.42+uSunL*.05),uCol.a*vA);}' })); this.fall.frustumCulled = false; this.fall.renderOrder = 5; this.scene.add(this.fall);
    }
    this.kind = kind; this.fall.visible = !!kind; if (!kind) return; const f = this.FALL[kind]; this.fall.geometry.setDrawRange(0, f.n * 2); this.fall.material.uniforms.uCol.value.set(...f.col, f.a);
  },
  // One lightning strike: a jagged ribbon from the cloud to the sea, light on everything for a moment, thunder a little later.
  strike(cam) {
    const a = Math.atan2(-cam.matrixWorld.elements[8], -cam.matrixWorld.elements[10]) + rand(-.7, .7), d = rand(1500, 3600), x = cam.position.x + Math.sin(a) * d, z = cam.position.z + Math.cos(a) * d, top = AIR.uCloud.value.x + 160, pts = []; let px = x + rand(-160, 160), pz = z + rand(-160, 160); const low = Math.max(0, World.ground(x, z));
    for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new V3(lerp(px, x, t) + rand(-1, 1) * 46 * Math.sin(t * Math.PI), lerp(top, low, t), lerp(pz, z, t) + rand(-1, 1) * 46 * Math.sin(t * Math.PI))); }
    if (!this.bolt) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 18), 3)); this.bolt = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ fog: false, color: raw(38, 44, 70), side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.bolt.frustumCulled = false; this.scene.add(this.bolt); }
    const v = this.bolt.geometry.attributes.position, sx = Math.cos(a), sz = -Math.sin(a); for (let i = 0; i < 16; i++) { const p = pts[i], q = pts[i + 1], w = d * .0016 * (1 - i / 26), u = d * .0016 * (1 - (i + 1) / 26); [[p, -w], [p, w], [q, u], [p, -w], [q, u], [q, -u]].forEach(([c, k], j) => v.setXYZ(i * 6 + j, c.x + sx * k, c.y, c.z + sz * k)); } v.needsUpdate = true;
    this.bolt.visible = cam.position.y < AIR.uCloud.value.x; this.boltL = .34;      // from inside or above the cloud only the flash and the thunder reach the pilot
    World.flash = CALM ? 0 : 1; Snd.thunder(d);
  },
  skyFall(dt, cam, vel) {
    if (this.fall && this.fall.visible) { const f = this.FALL[this.kind], u = this.fall.material.uniforms; u.uCam.value.copy(cam.position); u.uCol.value.w = f.a * (this.kind === 'ash' ? 1 : 1 - smooth(AIR.uCloud.value.y - 300, AIR.uCloud.value.y, cam.position.y)); u.uOff.value.x = (u.uOff.value.x + (f.v[0] - vel.x) * dt / 130) % 1; u.uOff.value.y = (u.uOff.value.y + (f.v[1] - vel.y) * dt / 130) % 1; u.uOff.value.z = (u.uOff.value.z + (f.v[2] - vel.z) * dt / 130) % 1; u.uLen.value.set(f.v[0] - vel.x, f.v[1] - vel.y, f.v[2] - vel.z).multiplyScalar(f.len); }
    World.flash = Math.max(0, (World.flash || 0) - dt * 3.2); if (this.bolt && this.bolt.visible) { this.boltL -= dt; this.bolt.material.opacity = clamp(this.boltL / .3, 0, 1) * (this.boltL > .2 && this.boltL < .26 ? .25 : 1); if (this.boltL <= 0) this.bolt.visible = false; }
    if (this.storm && (this.boltT -= dt) <= 0) { this.boltT = rand(5, 13); this.strike(cam); }
  },
  // A shield around a jet: a thin bubble that is brightest at its rim and lights up when it is hit.
  bubbleGeo: new THREE.SphereGeometry(1, 32, 20),
  bubble(owner, j, strength, flash) {
    if (!(strength > 0 || flash > 0)) { if (owner.bub) owner.bub.visible = false; return; }
    if (!owner.bub) { owner.bub = new THREE.Mesh(this.bubbleGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uS: { value: 0 }, uF: { value: 0 }, uLv: { value: 1 }, uT: AIR.uT },
      vertexShader: 'varying vec3 vN,vV,vP;void main(){vec4 m=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=-m.xyz;vP=position;gl_Position=projectionMatrix*m;}',
      fragmentShader: `uniform float uS,uF,uLv,uT;varying vec3 vN,vV,vP;void main(){float r=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.6);
        vec2 q=vec2(atan(vP.x,vP.z)*5.,vP.y*7.);q.x+=mod(floor(q.y),2.)*.5;vec2 f=abs(fract(q)-.5);float cell=smoothstep(.40,.5,max(f.x,f.y)),w=.75+.25*sin(vP.z*9.-uT*5.);
        gl_FragColor=vec4(vec3(.5,2.1,5.2)*uLv*(r*(.35+uS*.9)*w+cell*(r+.05)*(.18+uF*1.6)+uF*(.10+r*1.6)),1.);}` })); owner.bub.renderOrder = 6; this.scene.add(owner.bub); }
    const b = owner.bub, u = b.material.uniforms; b.visible = j.g.visible; b.position.copy(j.g.position); b.quaternion.copy(j.g.quaternion); b.scale.set(j.J.S * 1.12, j.J.S * .52, j.J.L * 1.16); u.uS.value = strength; u.uF.value = flash; u.uLv.value = clamp((AIR.uSunL.value.g * .1 + AIR.uAmb.value.g) * .4, .09, 1);      // dimmer in the dark, or it would hide the jet
  },
  shift(x, z) { this.lamp.position.x += x; this.lamp.position.z += z; for (const b of [this.smoke, this.glow]) for (const o of b.list) { o.x += x; o.z += z; } for (const t of this.trails) { for (const p of t.pts) { p.x += x; p.z += z; } if (t.head) { t.head.x += x; t.head.z += z; } } for (const s of this.streamers) { s.p.x += x; s.p.z += z; } if (this.bolt) this.bolt.visible = false; },
  clear() { this.smoke.list.length = this.glow.list.length = 0; for (const s of this.streamers) s.t.live = false; this.streamers.length = 0; for (const t of this.trails) { t.cut(); if (!t.keep) t.live = false; } }
};
