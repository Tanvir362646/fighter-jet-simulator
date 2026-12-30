'use strict';
// Sky (atmospheric scattering), eroded islands, Gerstner sea and the lighting for each time of day.

// ---------------------------------------------------------------- times of day
// el/az: sun height and bearing in degrees. E: sun strength. mie: haze particles. cov: lower means more cloud.
const LIGHT = {
  dawn:  { el: 7,  az: -28, E: 22, mie: 1.1, haze: 1.0, cov: .47, cb: 900,  ct: 1800, key: .17, stars: 0,
           grade: { lift: [.000, .006, .016], gain: [1.05, 1.0, .94], sat: 1.10, con: 1.08 } },
  noon:  { el: 48, az: 35,  E: 20, mie: .7,  haze: .75, cov: .45, cb: 950,  ct: 2000, key: .19, stars: 0,
           grade: { lift: [.000, .004, .010], gain: [1.0, 1.0, 1.0], sat: 1.12, con: 1.06 } },
  late:  { el: 17, az: -42, E: 22, mie: 1.5, haze: 1.2, cov: .43, cb: 1000, ct: 2100, key: .18, stars: 0,
           grade: { lift: [.004, .006, .010], gain: [1.05, 1.0, .92], sat: 1.10, con: 1.08 } },
  storm: { el: 30, az: 20,  E: 11, mie: 5.0, haze: 1.9, cov: .30, cb: 620,  ct: 1900, key: .13, stars: 0,
           grade: { lift: [.000, .010, .014], gain: [.96, 1.0, 1.0], sat: .84, con: 1.10 } },
  dusk:  { el: 1.6, az: -20, E: 26, mie: 1.3, haze: 1.0, cov: .45, cb: 950, ct: 1900, key: .115, stars: 1,
           grade: { lift: [.006, .002, .020], gain: [1.06, .97, 1.0], sat: 1.16, con: 1.10 } },
  night: { el: 36, az: -24, E: 1.1, mie: 1.0, haze: .8, cov: .49, cb: 950, ct: 1800, key: .094, stars: 1, moon: 1,      // the "sun" is the moon here
           grade: { lift: [.004, .010, .026], gain: [.86, .98, 1.14], sat: .82, con: 1.08 } }
};

// ---------------------------------------------------------------- atmosphere
// Single scattering through a real-sized atmosphere (Rayleigh, Mie and ozone), plus a small term that
// stands in for light bouncing more than once. Solved once per sortie into a lookup table that the sky,
// the haze, the sea reflections and the cloud lighting all read.
const Atmo = {
  N: 128, M: 64, Rg: 6360e3, Ra: 6440e3, bR: [5.8e-6, 13.5e-6, 33.1e-6], bO: [.65e-6, 1.88e-6, .085e-6], bM: 4e-6,
  exit(x, y, z, dx, dy, dz, R) {        // distance to a sphere of radius R along a ray, or -1
    const b = x * dx + y * dy + z * dz, c = x * x + y * y + z * z - R * R, q = b * b - c;
    return q < 0 ? -1 : [-b - Math.sqrt(q), -b + Math.sqrt(q)];
  },
  sunDepth(x, y, z, s, mie) {           // light left after crossing the air from a point towards the sun
    const g = this.exit(x, y, z, s.x, s.y, s.z, this.Rg);
    const soft = g === -1 || g[1] < 0 ? 1 : 0; if (!soft) return null;
    const L = this.exit(x, y, z, s.x, s.y, s.z, this.Ra)[1], n = 8, ds = L / n; let r = 0, m = 0, o = 0;
    for (let i = 0; i < n; i++) {
      const t = (i + .5) * ds, h = Math.sqrt((x + s.x * t) ** 2 + (y + s.y * t) ** 2 + (z + s.z * t) ** 2) - this.Rg;
      r += Math.exp(-h / 8000) * ds; m += Math.exp(-h / 1200) * ds; o += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds;
    }
    return [0, 1, 2].map(i => this.bR[i] * r + this.bM * mie * 1.1 * m + this.bO[i] * o);
  },
  sunColor(s, mie, alt = 500) {
    const d = this.sunDepth(0, this.Rg + alt, 0, s, mie); return d ? d.map(v => Math.exp(-v)) : [0, 0, 0];
  },
  solve(s, E, mie) {
    const { N, M, bR, bM, bO } = this, out = new Float32Array(N * M * 3), y0 = this.Rg + 300, g = .78;
    const sl = Math.hypot(s.x, s.z) || 1, hx = s.x / sl, hz = s.z / sl;
    for (let j = 0; j < M; j++) {
      const e = (j / (M - 1)) ** 2 * Math.PI / 2 + .0015, dy = Math.sin(e), ce = Math.cos(e);
      for (let i = 0; i < N; i++) {
        const a = (i / (N - 1)) ** 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
        const dx = ce * (hx * ca - hz * sa), dz = ce * (hz * ca + hx * sa);
        const mu = dx * s.x + dy * s.y + dz * s.z;
        const pR = 3 / (16 * Math.PI) * (1 + mu * mu);
        const pM = 3 / (8 * Math.PI) * (1 - g * g) * (1 + mu * mu) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
        const L = this.exit(0, y0, 0, dx, dy, dz, this.Ra)[1], n = 22; let r = 0, m = 0, o = 0, t0 = 0; const c = [0, 0, 0];
        for (let k = 0; k < n; k++) {
          const t1 = L * ((k + 1) / n) ** 1.8, ds = t1 - t0, t = t0 + ds / 2; t0 = t1;
          const px = dx * t, py = y0 + dy * t, pz = dz * t, h = Math.sqrt(px * px + py * py + pz * pz) - this.Rg;
          const rr = Math.exp(-h / 8000) * ds, mm = Math.exp(-h / 1200) * ds;
          r += rr; m += mm; o += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds;
          const sd = this.sunDepth(px, py, pz, s, mie); if (!sd) continue;
          for (let q = 0; q < 3; q++) {
            const view = Math.exp(-(bR[q] * r + bM * mie * 1.1 * m + bO[q] * o));
            const T = Math.exp(-sd[q]), Tm = Math.exp(-sd[q] * .45);
            c[q] += view * (bR[q] * rr * (pR * T + .035 * Tm) + bM * mie * mm * (pM * T + .03 * Tm));
          }
        }
        for (let q = 0; q < 3; q++) out[(j * N + i) * 3 + q] = c[q] * E;
      }
    }
    return out;
  }
};

const raw = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const AIR = {                            // uniforms shared by every material that sits in the air
  uSky: { value: null }, uSunDir: { value: new V3(0, 1, 0) }, uSunL: { value: raw(1, 1, 1) }, uAmb: { value: raw(1, 1, 1) },
  uBeta: { value: new V3() }, uWeather: { value: null }, uCloud: { value: new THREE.Vector4(900, 1800, .45, 1) }, uT: { value: 0 },
  uBurst: { value: new THREE.Vector4(0, -1e4, 0, 1) }, uBurstL: { value: new V3() }      // the newest blast: its place, 1 / reach squared, and its colour (set in FX.update)
};
const GLSL_AIR = `
uniform sampler2D uSky,uWeather;uniform vec3 uSunDir,uSunL,uAmb,uBeta,uBurstL;uniform vec4 uCloud,uBurst;uniform float uT;
vec3 burstAt(vec3 p){vec3 q=p-uBurst.xyz;return uBurstL/(1.+dot(q,q)*uBurst.w);}
vec3 skyCol(vec3 d){
  float v=sqrt(asin(clamp(d.y,0.,1.))/1.5707963);
  float c=dot(normalize(d.xz+vec2(1e-5)),normalize(uSunDir.xz+vec2(1e-5)));
  float u=sqrt(acos(clamp(c,-1.,1.))/3.14159265);
  return texture2D(uSky,vec2(u,v)*vec2(127./128.,63./64.)+vec2(.5/128.,.5/64.)).rgb;}
vec3 airT(float l){return exp(-uBeta*l)*(1.-smoothstep(5600.,7800.,l));}
vec3 aerial(vec3 c,vec3 v){float l=length(v);vec3 T=airT(l);return c*T+skyCol(v/l)*(1.-T);}
float cloudShade(vec3 p){                 // soft shadow that the cloud layer throws on what is below it
  vec2 q=p.xz+uSunDir.xz/max(uSunDir.y,.18)*(uCloud.x+200.-p.y);
  float w=texture2D(uWeather,q/16000.).r;
  return p.y>uCloud.x?1.:1.-.72*uCloud.w*smoothstep(uCloud.z+.03,uCloud.z+.22,w);}
`;
// Replace three's fog with the scattering haze, so jets, ships and smoke all fade into the same sky.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vAir;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vAir=mvPosition.xyz*mat3(viewMatrix);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vAir;\n' + GLSL_AIR + '#endif';
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb=aerial(gl_FragColor.rgb,vAir);\n#endif';
function aired(mat) { mat.onBeforeCompile = s => { Object.assign(s.uniforms, AIR); }; return mat; }

// ---------------------------------------------------------------- terrain baking
// Base shape first, then the erosion filter: each octave lays down stripes that run downhill, following the
// slope left by the octave before it, so gullies branch the way water would cut them.
const GLSL_TERRAIN = GLSL_NOISE + `
uniform float uSize,uBase,uSeed;uniform int uNT;uniform vec4 uTw[10];
float shape(vec2 p){
  float r=length(p)/(uSize*.5),n=fbm(p*.0024+uSeed),c=1.-r*1.5+(n-.5)*.95;
  float h=uBase<1.?-14.-r*60.:(c>0.?uBase*pow(c,.8)*(.55+.9*fbm(p*.0045+uSeed*1.7)):c*120.);
  float e=fbm(p*.0085+uSeed*2.3);
  for(int i=0;i<10;i++){if(i>=uNT)break;vec4 t=uTw[i];
    float d=length(p-t.xy)/t.z+(e-.5)*.62;
    float s=1.-smoothstep(.42,1.,d);
    h=mix(h,max(h,t.w*(1.-.26*d*d)*(.8+.4*n)),s);}
  return h;}
vec3 gully(vec2 p,vec2 dir){
  vec2 ip=floor(p),fp=fract(p);vec3 va=vec3(0.);float wt=0.;
  for(int i=-2;i<=1;i++)for(int j=-2;j<=1;j++){
    vec2 o=vec2(float(i),float(j)),pp=fp+o-hash22(ip-o)*.5;
    float w=exp(-dot(pp,pp)*2.),m=dot(pp,dir)*6.2831853;
    va+=vec3(cos(m),-sin(m)*dir)*w;wt+=w;}
  return va/wt;}
void main(){
  vec2 p=(vUv-.5)*uSize;float e=uSize/512.;
  float h=shape(p);
  vec2 g=vec2(shape(p+vec2(e,0.))-shape(p-vec2(e,0.)),shape(p+vec2(0.,e))-shape(p-vec2(0.,e)))/(2.*e);
  float s=length(g);g*=min(s,1.9)/max(s,1e-4);
  vec2 dir=vec2(g.y,-g.x);
  float a=1.,f=1./135.;vec3 er=vec3(0.);
  for(int i=0;i<5;i++){er+=gully(p*f+uSeed,dir+vec2(er.z,-er.y)*.55)*a*vec3(1.,1.,1.);a*=.52;f*=2.;}
  float k=smoothstep(.04,.75,s)*smoothstep(-2.,26.,h);
  h+=er.x*17.*k;
  h+=(fbm(p*.035)-.5)*7.*smoothstep(2.,20.,h);
  gl_FragColor=vec4(h,er.x*k,s,1.);}`;

const World = {
  types: [], islands: [], cast: [], land: 'green', fineU: { value: 1 }, landU: { value: new THREE.Vector2(0, 0) },      // x: snow, y: ash and lava
  setLand(name) { this.land = name; this.landU.value.set(name === 'snow' ? 1 : 0, name === 'ash' ? 1 : 0); },
  async build(renderer, scene, progress) {
    this.r = renderer; this.scene = scene;
    this.makeTextures(); progress(.08); await tickle();
    // Eight large islands and six kinds of sea stack; the stacks are reused around the map.
    const R = rng(20261), big = 8, small = 6;
    for (let i = 0; i < big + small; i++) {
      const large = i < big, size = large ? 1750 + R() * 850 : 460 + R() * 380, nt = large ? 5 + Math.floor(R() * 5) : 1 + Math.floor(R() * 3), tw = [];
      for (let k = 0; k < nt; k++) {
        const a = R() * TAU, d = Math.sqrt(R()) * size * (large ? .29 : .17), r = large ? 120 + R() * 170 : 60 + R() * 55;
        tw.push(new THREE.Vector4(Math.cos(a) * d, Math.sin(a) * d, r, large ? 190 + R() * 430 : 130 + R() * 270));
      }
      this.types.push(this.bakeType(size, large ? 62 + R() * 40 : 0, tw, 3 + i * 7.31, large ? 176 : 72, large));
      progress(.08 + .6 * (i + 1) / (big + small)); await tickle();
    }
    const spots = [], place = (t, gap, clear) => {
      for (let n = 0; n < 400; n++) {
        const x = (R() - .5) * W, z = (R() - .5) * W;
        if (Math.hypot(x, z) < clear + t.size * .5) continue;
        if (spots.every(s => Math.hypot(wrapd(s.x - x), wrapd(s.z - z)) > (s.size + t.size) * gap)) { spots.push({ x, z, size: t.size, t }); return; }
      }
    };
    for (let i = 0; i < big; i++) place(this.types[i], .62, 500);
    for (let i = 0; i < 26; i++) place(this.types[big + i % small], .5, 420);
    for (const s of spots) {
      const g = new THREE.Group(); g.add(new THREE.Mesh(s.t.geo, s.t.mat));
      const m = new THREE.InstancedMesh(TREE.geo, s.t.leaf || (s.t.leaf = this.treeMat(s.t)), s.t.trees.length); s.t.trees.forEach((t, i) => { m.setMatrixAt(i, t.m); m.setColorAt(i, t.c); }); m.computeBoundingSphere(); g.add(m);
      scene.add(g); this.islands.push({ x: s.x, z: s.z, t: s.t, g, m });
    }
    this.bakeShore(); progress(.74); await tickle();
    this.makeSea(); this.makeSky();
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -.0012; this.sun.shadow.normalBias = .06;
    Object.assign(this.sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 120 });
    scene.add(this.sun, this.sun.target);
    this.pmrem = new THREE.PMREMGenerator(renderer);
  },

  makeTextures() {
    const n = 256, d = new Uint8Array(n * n * 4), h = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = fbm2(x / n * 8, y / n * 8, 11, 5, 8);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, gx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], gy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
      d[i * 4] = clamp(128 + gx * 900, 0, 255); d[i * 4 + 1] = clamp(128 + gy * 900, 0, 255); d[i * 4 + 2] = h[i] * 255; d[i * 4 + 3] = 255;
    }
    this.noise = new THREE.DataTexture(d, n, n); Object.assign(this.noise, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    // Weather map: where clouds stand (r) and how tall they grow (g). Tiles once over the whole world.
    const w = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, a = fbm2(x / n * 7, y / n * 7, 31, 4, 7), b = fbm2(x / n * 16, y / n * 16, 47, 3, 16);
      w[i] = clamp((a * .72 + b * .28 - .5) * 1.7 + .5, 0, 1) * 255; w[i + 1] = clamp((fbm2(x / n * 5, y / n * 5, 77, 3, 5) - .5) * 2 + .5, 0, 1) * 255; w[i + 3] = 255;
    }
    const wt = new THREE.DataTexture(w, n, n); Object.assign(wt, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
    AIR.uWeather.value = wt;
  },

  bakeType(size, base, towers, seed, n, large) {
    const S = 512, r = this.r;
    if (!this.bakeH) {
      this.bakeRT = new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
      this.bakeH = FS.mat(GLSL_TERRAIN, { uSize: { value: 0 }, uBase: { value: 0 }, uSeed: { value: 0 }, uNT: { value: 0 }, uTw: { value: [] } });
      this.bakeN = FS.mat(`uniform sampler2D tH;uniform float uSize;void main(){float e=1./512.,s=uSize*e*2.;vec4 c=texture2D(tH,vUv);
        float x=texture2D(tH,vUv+vec2(e,0.)).r-texture2D(tH,vUv-vec2(e,0.)).r,y=texture2D(tH,vUv+vec2(0.,e)).r-texture2D(tH,vUv-vec2(0.,e)).r;
        vec3 N=normalize(vec3(-x/s,1.,-y/s));gl_FragColor=vec4(N.x,N.z,c.g,c.r);}`, { tH: { value: this.bakeRT.texture }, uSize: { value: 0 } });
      // Sun shadow and ambient occlusion marched across the height map; redone when the sun moves.
      this.bakeS = FS.mat(`uniform sampler2D tN,tW;uniform float uSize;uniform vec3 uSunDir;void main(){
        float h0=texture2D(tN,vUv).a+2.,lit=1.;vec3 d=uSunDir/max(length(uSunDir.xz),.05);
        for(int i=1;i<48;i++){float t=float(i)*float(i)*.62+float(i)*3.;vec2 q=vUv+d.xz*t/uSize;
          if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)break;
          lit=min(lit,.5+(h0+d.y*t-texture2D(tN,q).a)*9./(t+6.));}
        float tr=0.,wd=0.;for(int i=0;i<6;i++)tr=max(tr,texture2D(tW,vUv+d.xz*float(i)*2.2/max(d.y,.12)/uSize).r*(1.-float(i)*.10));
        float ao=0.;for(int k=0;k<10;k++){float a=float(k)*.62832;vec2 v=vec2(cos(a),sin(a));float m=0.;wd+=texture2D(tW,vUv+v*15./uSize).r;
          for(int j=1;j<5;j++){float t=float(j*j)*7.;m=max(m,(texture2D(tN,vUv+v*t/uSize).a-h0)/t);}ao+=1./sqrt(1.+m*m);}
        gl_FragColor=vec4(clamp(lit,0.,1.),ao*.1,min(wd*.22,1.),1.-tr*.86);}`, { tN: { value: null }, tW: { value: null }, uSize: { value: 0 }, uSunDir: AIR.uSunDir });
    }
    const u = this.bakeH.uniforms; u.uSize.value = size; u.uBase.value = base; u.uSeed.value = seed; u.uNT.value = towers.length;
    u.uTw.value = Array.from({ length: 10 }, (_, i) => towers[i] || new THREE.Vector4());
    FS.run(r, this.bakeH, this.bakeRT);
    const px = new Float32Array(S * S * 4); r.readRenderTargetPixels(this.bakeRT, 0, 0, S, S, px);
    const H = new Float32Array(S * S); for (let i = 0; i < S * S; i++) H[i] = px[i * 4];
    const nrm = hdrTarget(S, S, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    this.bakeN.uniforms.uSize.value = size; FS.run(r, this.bakeN, nrm);
    const sw = large ? 512 : 256, shade = new THREE.WebGLRenderTarget(sw, sw, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    const t = { size, H, S, nrm: nrm.texture, shade, large, max: H.reduce((a, b) => Math.max(a, b), 0) };
    t.at = (x, z) => {                    // height in island space, bilinear
      const fx = (x / size + .5) * S - .5, fy = (z / size + .5) * S - .5; if (fx < 0 || fy < 0 || fx >= S - 1 || fy >= S - 1) return -60;
      const i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, k = j * S + i;
      return lerp(lerp(H[k], H[k + 1], a), lerp(H[k + S], H[k + S + 1], a), b);
    };
    const pos = new Float32Array((n + 1) ** 2 * 3), nor = new Float32Array(pos.length), uv = new Float32Array((n + 1) ** 2 * 2), idx = [];
    for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) {
      const x = (i / n - .5) * size, z = (j / n - .5) * size;
      pos[k * 3] = x; pos[k * 3 + 1] = Math.max(t.at(x, z), -40); pos[k * 3 + 2] = z; nor[k * 3 + 1] = 1; uv[k * 2] = i / n; uv[k * 2 + 1] = j / n;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1, y = k => pos[k * 3 + 1];
      if (Math.max(y(a), y(b), y(c), y(d)) < -8) continue;
      if (Math.abs(y(a) - y(d)) < Math.abs(y(b) - y(c))) idx.push(a, c, d, a, d, b); else idx.push(a, c, b, b, c, d);
    }
    t.geo = new THREE.BufferGeometry(); t.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); t.geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); t.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); t.geo.setIndex(idx);
    t.mat = this.terrainMat(t); t.trees = this.plant(t, seed);
    return t;
  },

  // PBR ground: rock, grass and sand picked by slope, height and where the erosion ran.
  terrainMat(t) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), U = { tNrm: { value: t.nrm }, tShade: { value: t.shade.texture }, tNoise: { value: this.noise } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, AIR, U, { uLand: World.landU, uFine: World.fineU });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vI;varying vec3 vL,vWp;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvI=uv;vL=position;vWp=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vI;varying vec3 vL,vWp;uniform sampler2D tNrm,tShade,tNoise;uniform vec2 uLand;uniform float uFine;vec3 gN,gLava;float gRough,gRock;
        vec3 tri(vec3 p,vec3 w){return texture2D(tNoise,p.zy).rgb*w.x+texture2D(tNoise,p.xz).rgb*w.y+texture2D(tNoise,p.xy).rgb*w.z;}`)
      .replace('#include <map_fragment>', `
        vec4 nt=texture2D(tNrm,vI);gN=normalize(vec3(nt.x,sqrt(max(1.-dot(nt.xy,nt.xy),.004)),nt.y));
        vec3 bw=pow(abs(gN),vec3(4.));bw/=bw.x+bw.y+bw.z;
        vec3 n1=tri(vL/260.,bw),n2=tri(vL/62.,bw),n3=tri(vL/17.,bw),n4=uFine>.5?tri(vL/4.7,bw):n3;
        float far=length(vAir),close=exp(-far/420.)*(.4+.6*uFine),grain=n1.b*.4+n2.b*.35+n3.b*.25,er=nt.z,y=vL.y;
        gRock=1.-smoothstep(.60,.80,gN.y+(n2.b-.5)*.30);
        float strata=texture2D(tNoise,vec2(.13,y/210.+n1.b*.16)).b;
        vec3 rock=mix(vec3(.150,.128,.105),vec3(.52,.475,.40),smoothstep(.30,.72,strata*.6+grain*.55+er*.10));
        // ledges: thin beds of harder and softer stone, then cracks and grit that only show up close
        float bed=y/46.+n1.b*.42+n2.b*.12,b0=texture2D(tNoise,vec2(.37,bed)).b,b1=texture2D(tNoise,vec2(.37,bed+.02)).b,crack=smoothstep(.075,.0,abs(n2.r-.5))*smoothstep(.45,.6,n1.b)+smoothstep(.06,.0,abs(n3.g-.5))*.6*exp(-far/900.);
        rock*=(.66+.68*b0)*(1.-.45*clamp(crack,0.,1.))*(1.+(n4.b-.5)*.9*close);
        rock=mix(rock,vec3(.085,.095,.045),smoothstep(.50,.70,n2.b)*smoothstep(.15,.6,gN.y)*.75);
        vec3 grass=mix(vec3(.036,.074,.018),vec3(.135,.165,.046),smoothstep(.28,.74,grain-er*.10));grass=mix(grass,vec3(.20,.165,.075),smoothstep(.56,.72,n1.g*.5+n2.b*.5)*.55);grass=mix(grass,vec3(.115,.092,.052)*(.6+.8*n3.b),(1.-smoothstep(.80,.93,gN.y+(n2.b-.5)*.22))*.8);grass*=(.72+.56*n3.b)*(1.+(n4.b-.5)*1.1*close);
        vec3 sand=mix(vec3(.42,.34,.22),vec3(.60,.51,.36),n2.b);
        vec4 sh=texture2D(tShade,vI);grass=mix(grass,mix(vec3(.022,.046,.014),vec3(.075,.090,.030),n3.b),sh.b*.80);
        vec3 al=mix(grass,rock,gRock);
        float beach=(1.-smoothstep(3.,11.,y+(n2.b-.5)*9.))*(1.-gRock*.8);al=mix(al,sand,beach);
        float wet=1.-smoothstep(.5,7.,y+(n3.b-.5)*4.);al*=1.-.55*wet;
        al*=.80+.40*smoothstep(-.8,.7,er);
        gRough=mix(mix(.92,.78,gRock),.28,wet);gLava=vec3(0.);float soft=1.;
        if(uLand.x>.5){                         // snow lies on everything flat enough to hold it; the cliffs stay dark and cold
          float sn=smoothstep(.40,.62,gN.y+(n2.b-.5)*.34+(n3.b-.5)*.22+(b0-.5)*.25)*smoothstep(1.5,8.,y+(n2.b-.5)*6.);
          al=mix(mix(al,rock,.8)*vec3(.62,.70,.82),vec3(.74,.80,.88)*(.88+.24*n3.b),sn);gRough=mix(gRough,.5,sn);soft=1.-.65*sn;}
        if(uLand.y>.5){                         // black ash and basalt, with lava showing through low, flat ground
          al=mix(vec3(.030,.027,.027)*(.6+1.1*grain),rock*vec3(.30,.255,.24),gRock);al*=1.-.4*wet;
          float wd=.007+far*.0000045,lv=clamp(smoothstep(wd,wd*.25,abs(n1.b-.50+(n3.b-.5)*.035))+smoothstep(wd,wd*.3,abs(n1.b-.40+(n3.b-.5)*.03))*.7+smoothstep(.655,.69,n1.b+(n3.b-.5)*.05),0.,1.)*(1.-gRock)*smoothstep(4.,9.,y)*smoothstep(150.,50.,y);
          gLava=vec3(7.,1.25,.12)*lv*(.45+.75*n4.b)*(.8+.2*sin(uT*1.3+n1.b*20.));al*=1.-.6*clamp(lv,0.,1.);}
        vec3 dn=((n2-.5)*.75+(n3-.5)*.9+(n4-.5)*1.1*close)*mix(.45,1.25,gRock)*(1.-.6*beach)*exp(-far/2600.)*soft;gN.y+=(b0-b1)*5.*gRock*exp(-far/3600.);
        gN=normalize(gN+vec3(dn.r,0.,dn.g)*bw.y+vec3(0.,dn.g,dn.r)*bw.x+vec3(dn.r,dn.g,0.)*bw.z);
        diffuseColor.rgb=al;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gLava;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      .replace('#include <aomap_fragment>', `float lit=sh.r*sh.a*cloudShade(vWp),ao=sh.g*(.62+.38*smoothstep(-.7,.3,nt.z))*(1.-.30*sh.b);
        reflectedLight.directDiffuse*=lit;reflectedLight.directSpecular*=lit;reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao*.7;`);
      // vAir and the haze functions are declared by the fog chunk, which three includes before main()
    };
    return m;
  },

  // Leaves: noise frays the outline and breaks up the light, and the island's own light bake shades each tree.
  treeMat(t) {
    const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0 }), U = { tShade: { value: t.shade.texture }, tNoise: { value: this.noise }, uSize: { value: t.size } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, AIR, U, { uLand: World.landU });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tShade;uniform float uSize;varying vec4 vT;varying vec3 vO,vWp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ip=instanceMatrix[3].xyz;float kd=fract(sin(dot(ip.xz,vec2(12.99,78.23)))*437.5);
        if(kd>.52){transformed.xz*=mix(1.05,.10,clamp((position.y+.15)/1.05,0.,1.));transformed.y*=1.5;}        // half of them are pointed
        vO=position+kd*7.;vT=vec4(texture2D(tShade,ip.xz/uSize+.5).rg,uv);vWp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tNoise;uniform vec2 uLand;varying vec4 vT;varying vec3 vO,vWp;')
      .replace('#include <map_fragment>', `vec3 lf=mix(texture2D(tNoise,vO.xy*1.4).rgb,texture2D(tNoise,vO.zy*1.4).rgb,smoothstep(.3,.7,abs(vNormal.x)));float lc=smoothstep(.36,.64,lf.b);
        if(vT.z<.5&&abs(dot(normalize(vNormal),normalize(vViewPosition)))<(1.-lc)*.62)discard;`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb=mix(vColor*(.45+.95*lc)*mix(.40,1.10,vT.w),vec3(.085,.062,.045),step(.5,vT.z));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.80,.88),uLand.x*step(vT.z,.5)*smoothstep(.40,.75,vT.w*.75+lc*.45));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.020,.017,.016)*(.5+lc),uLand.y);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+vec3(.5-lf.rg,0.)*1.1);')
      .replace('#include <aomap_fragment>', `float lit=vT.x*cloudShade(vWp);reflectedLight.directDiffuse+=uSunL*diffuseColor.rgb*.22*pow(max(dot(normalize(vAir),uSunDir),0.),3.);
        reflectedLight.directDiffuse*=lit;reflectedLight.directSpecular*=lit*.4;reflectedLight.indirectDiffuse*=vT.y*mix(.45,1.,vT.w);reflectedLight.indirectSpecular*=.22*vT.y;`);
    };
    return m;
  },

  plant(t, seed) {
    const R = rng(seed * 977 | 0), out = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), want = t.large ? 760 : 60;
    for (let n = 0; n < want * 14 && out.length < want; n++) {
      const x = (R() - .5) * t.size * .86, z = (R() - .5) * t.size * .86, h = t.at(x, z); if (h < 9) continue;
      const sl = Math.hypot(t.at(x + 8, z) - h, t.at(x, z + 8) - h) / 8; if (sl > .95) continue;
      if (noise2(x * .012 + 50, z * .012 + 50, 5, 4096) < .42) continue;     // clumps, not an even scatter
      const s = 6 + R() * R() * 13; q.setFromAxisAngle(up, R() * TAU);
      out.push({ m: M.clone().compose(new V3(x, h + s * .32, z), q, new V3(s, s * (.8 + R() * .5), s)), c: raw(.040 + R() * .050, .078 + R() * .052, .018 + R() * .014) });
    }
    // Where the trees stand, so the light bake can put shade under and behind them.
    const S = 512, k = S / t.size, d = new Uint8Array(S * S);
    for (const o of out) { const e = o.m.elements, cx = e[12] * k + S / 2 - .5, cy = e[14] * k + S / 2 - .5, r = e[5] * .5 * k; for (let j = Math.floor(cy - r - 1); j <= cy + r + 1; j++) for (let i = Math.floor(cx - r - 1); i <= cx + r + 1; i++) if (i >= 0 && j >= 0 && i < S && j < S) d[j * S + i] = Math.max(d[j * S + i], clamp(r + 1 - Math.hypot(i - cx, j - cy), 0, 1) * 255); }
    t.wood = new THREE.DataTexture(d, S, S, THREE.RedFormat); t.wood.minFilter = t.wood.magFilter = THREE.LinearFilter; t.wood.needsUpdate = true;
    return out;
  },

  // Sea-bed height for the whole map, so the water knows where to turn turquoise and break into foam.
  bakeShore() {
    const rt = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    const cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, -1, 1), sc = new THREE.Scene(), geo = new THREE.PlaneGeometry(1, 1);
    for (const i of this.islands) for (let ox = -1; ox < 2; ox++) for (let oz = -1; oz < 2; oz++) {
      const x = i.x + ox * W, z = i.z + oz * W, r = i.t.size / 2; if (Math.abs(x) > HALF + r || Math.abs(z) > HALF + r) continue;
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { t: { value: i.t.nrm } }, depthTest: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying vec2 v;uniform sampler2D t;void main(){float e=length(v-.5)*2.;gl_FragColor=vec4(vec3(clamp((texture2D(t,v).a+60.)/70.,0.,1.)*(1.-smoothstep(.82,1.,e))),1.);}' }));
      m.scale.set(i.t.size, i.t.size, 1); m.position.set(x, z, 0); sc.add(m);
    }
    const r = this.r, c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha();
    r.setRenderTarget(rt); r.setClearColor(0, 1); r.clear(); r.render(sc, cam); r.setClearColor(c, a); r.setRenderTarget(null);
    this.shore = rt.texture;
  },

  makeSea() {
    // Gerstner waves. Every wave fits a whole number of times into W, so the sea has no seam.
    const waves = [[58, 40, 1.5], [-31, 77, 1.15], [104, -52, .85], [70, 128, .62], [-168, 96, .42], [215, 150, .30], [-120, -290, .20], [390, 80, .14]];
    const arr = waves.map(([x, z, a]) => new V3(x * TAU / W, z * TAU / W, a));
    const G = `uniform vec3 uWv[8];uniform sampler2D uShore;uniform float uT2;
      float bed(vec2 p){return texture2D(uShore,p/16000.+.5).r*70.-60.;}`;
    const rings = 150, seg = 168, pos = [], idx = [];
    for (let i = 0; i <= rings; i++) { const r = 6 + 9200 * Math.pow(i / rings, 2.6); for (let j = 0; j < seg; j++) pos.push(Math.cos(j / seg * TAU) * r, 0, Math.sin(j / seg * TAU) * r); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
    const cn = pos.length / 3; pos.push(0, 0, 0); for (let j = 0; j < seg; j++) idx.push(cn, (j + 1) % seg, j);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    this.sea = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...AIR, uWv: { value: arr }, uShore: { value: this.shore }, tNoise: { value: this.noise }, uLand: this.landU },
      vertexShader: G + `uniform float uT;varying vec3 vP,vW;void main(){
        vec3 w=(modelMatrix*vec4(position,1.)).xyz;vP=w;float l=length(position.xz);
        float calm=smoothstep(-2.,-26.,bed(w.xz));
        for(int i=0;i<8;i++){vec3 k=uWv[i];float kl=length(k.xy),fade=calm*(1.-smoothstep(.25,.9,l*kl*.016));
          float f=dot(k.xy,vP.xz)-sqrt(kl*42.)*uT;w.xz-=k.xy/kl*k.z*.85*sin(f)*fade;w.y+=k.z*cos(f)*fade;}
        vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: G + GLSL_AIR + `uniform sampler2D tNoise;uniform vec2 uLand;varying vec3 vP,vW;void main(){
        vec3 v=vW-cameraPosition;float l=length(v);vec3 d=v/l;vec2 p=vP.xz;
        float b=bed(p),deep=max(-b,0.),calm=smoothstep(1.,24.,deep);
        vec2 s=vec2(0.);float crest=0.;
        for(int i=0;i<8;i++){vec3 k=uWv[i];float kl=length(k.xy),f=dot(k.xy,p)-sqrt(kl*42.)*uT,at=calm/(1.+l*kl*.055);
          s-=k.xy*k.z*sin(f)*at*1.5;crest+=k.z*kl*cos(f)*at;}
        vec3 t1=texture2D(tNoise,p/1000.+uT*vec2(.0035,.002)).rgb,t2=texture2D(tNoise,p/250.-uT*vec2(.009,-.012)).rgb,t3=texture2D(tNoise,p/62.5+uT*vec2(.028,.019)).rgb;
        float a1=1./(1.+l/5200.),a2=1./(1.+l/1500.),a3=1./(1.+l/420.);
        float gust=smoothstep(.36,.62,t1.b);s+=((t1.rg-.5)*.34*a1+(t2.rg-.5)*.40*a2+(t3.rg-.5)*.46*a3)*mix(.50,1.30,gust);   // wind patches: glassy lanes between ruffled water
        vec3 N=normalize(vec3(-s.x,1.,-s.y));
        float shade=cloudShade(vW),nv=max(dot(N,-d),.02);
        float F=.02+.98*pow(1.-nv,5.);F*=mix(1.,.62,1.-a2);
        vec3 R=reflect(d,N);R.y=abs(R.y);
        // light coming back up out of the water: deep blue-green offshore, turquoise over sand
        vec3 down=uSunL*max(uSunDir.y,0.)*shade+uAmb;
        vec3 body=mix(vec3(.0025,.021,.029),mix(vec3(.045,.30,.27),vec3(.018,.095,.100),min(uLand.x+uLand.y,1.)),exp(-deep*.085)*step(b,30.));
        body+=vec3(.004,.035,.030)*max(crest,0.)*7.;
        vec3 c=body*down*.3183*(1.-F)+skyCol(R)*F;
        vec3 H=normalize(uSunDir-d);float nh=max(dot(N,H),0.),ro=mix(.030,.010,a2),q=nh*nh*(ro-1.)+1.;
        c+=uSunL*shade*min(ro/(3.1416*q*q),42.)*(.02+.98*pow(1.-max(dot(H,-d),0.),5.))*.32*smoothstep(-.02,.05,uSunDir.y);
        float lace=mix(.42,1.-smoothstep(.015,.115,abs(t3.b-.5+(t2.b-.5)*.25)),a3);                  // a web of foam instead of a smear
        float cr=crest*mix(.80,1.20,gust)+(t3.b-.5)*.10+(t2.b-.5)*.12,fo=smoothstep(.095,.19,cr)*(.25+.75*lace)*a2;
        float br=fract(deep*.085+uT*.085+t1.b*1.5+t2.b*.5);                                         // breakers roll in: sharp front, lacy tail
        fo+=(exp(-br*13.)*smoothstep(.36,.60,t2.b*.6+t3.b*.4)*1.1+exp(-br*3.2)*lace*.75)*exp(-deep*.19)*smoothstep(.0,.8,deep)+exp(-deep*.60)*(.35+.65*lace);
        c=mix(c,vec3(.72)*down*.3183,clamp(fo,0.,.92));
        if(uBurstL.r>.001){vec3 q=normalize(uBurst.xyz-vW);c+=burstAt(vW)*(body*.3183*max(dot(N,q),0.)+.22*pow(max(dot(N,normalize(q-d)),0.),16.));}
        gl_FragColor=vec4(aerial(c,v),1.);}` }));
    this.sea.frustumCulled = false; this.scene.add(this.sea);
  },

  makeSky() {
    const frag = low => GLSL_NOISE + GLSL_AIR + `uniform sampler2D tNoise;uniform float uStars,uCirrus,uMoon;varying vec3 vD;void main(){
      vec3 d=normalize(vD);vec3 c=skyCol(d);
      ${low ? `if(d.y<0.)c=mix(c*.55+vec3(.0025,.02,.028)*(uSunL*max(uSunDir.y,0.)+uAmb)*.3183,c,exp(d.y*9.));` : `
      float mu=dot(d,uSunDir);
      if(uMoon>.5){vec3 mx=normalize(cross(vec3(0.,1.,0.),uSunDir)),my=cross(uSunDir,mx);vec2 mq=vec2(dot(d,mx),dot(d,my))*28.;float face=texture2D(tNoise,mq*.16+.3).b*.6+texture2D(tNoise,mq*.5).b*.4;
        c+=vec3(1.,.97,.90)*(smoothstep(.99935,.99945,mu)*(.9+2.6*smoothstep(.30,.66,face))+exp((mu-1.)*900.)*.35+exp((mu-1.)*60.)*.05);}
      else c+=uSunL*(smoothstep(.99985,.99993,mu)*70.+exp((mu-1.)*1800.)*2.2)*smoothstep(-.012,.01,d.y);
      if(d.y>.0){
        vec2 q=d.xz/(d.y+.16);float w=texture2D(tNoise,q*.045+uT*.0002).b*.55+texture2D(tNoise,q*vec2(.10,.26)).b*.30+texture2D(tNoise,q*vec2(.31,.62)).b*.15;
        float a=smoothstep(.50,.74,w)*smoothstep(.02,.24,d.y)*uCirrus;
        c=mix(c,(uSunL*(.10+.30*pow(max(mu,0.),6.))+uAmb*.30),a*.55);
        vec2 g=vec2(atan(d.z,d.x)*95.,asin(d.y)*95.),id=floor(g);float s=hash12(id);
        vec2 o=fract(g)-.2-.6*hash22(id);c+=uStars*step(.955,s)*smoothstep(.13,.0,length(o))*(s-.95)*7.*smoothstep(.12,.5,d.y)*(1.-a);}`}
      gl_FragColor=vec4(c,1.);}`;
    const U = { ...AIR, tNoise: { value: this.noise }, uStars: { value: 0 }, uCirrus: { value: 1 }, uMoon: { value: 0 } };
    const mk = low => new THREE.Mesh(new THREE.SphereGeometry(low ? 40 : 8600, 48, 32), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: frag(low) }));
    this.dome = mk(false); this.dome.frustumCulled = false; this.dome.renderOrder = 5; this.scene.add(this.dome);
    this.envScene = new THREE.Scene(); this.envScene.add(mk(true)); this.skyU = U;
  },

  setLight(name) {
    if (this.now === name) return; this.now = name;
    const p = this.pal = LIGHT[name], el = p.el * Math.PI / 180, az = p.az * Math.PI / 180, s = AIR.uSunDir.value;
    s.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const sky = Atmo.solve(s, p.E, p.mie), { N, M } = Atmo, half = new Uint16Array(N * M * 4), amb = [0, 0, 0]; let wt = 0;
    for (let j = 0; j < M; j++) { const e = (j / (M - 1)) ** 2 * Math.PI / 2, w = Math.sin(e) * Math.cos(e) * (j + .5); for (let i = 0; i < N; i++) { const k = j * N + i, wi = w * (i + .5); wt += wi;
      for (let q = 0; q < 3; q++) { const v = sky[k * 3 + q]; half[k * 4 + q] = THREE.DataUtils.toHalfFloat(Math.min(v, 6e4)); amb[q] += v * wi; } half[k * 4 + 3] = 15360; } }
    if (AIR.uSky.value) AIR.uSky.value.dispose();
    const t = new THREE.DataTexture(half, N, M, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; AIR.uSky.value = t;
    AIR.uAmb.value.setRGB(...amb.map(v => v / wt * Math.PI), THREE.LinearSRGBColorSpace); this.amb0 = AIR.uAmb.value.clone();
    const T = Atmo.sunColor(s, p.mie).map(v => v * p.E); AIR.uSunL.value.setRGB(...T, THREE.LinearSRGBColorSpace);
    AIR.uBeta.value.set(6.0e-5, 8.6e-5, 1.35e-4).multiplyScalar(p.haze).addScalar(1.4e-5 * p.mie);
    AIR.uCloud.value.set(p.cb, p.ct, p.cov, 1);
    this.skyU.uStars.value = p.stars; this.skyU.uMoon.value = p.moon || 0; this.skyU.uCirrus.value = name === 'storm' ? .2 : 1;
    this.sun.color.setRGB(...T, THREE.LinearSRGBColorSpace); this.sun.intensity = 1;
    for (const ty of this.types) { this.bakeS.uniforms.tN.value = ty.nrm; this.bakeS.uniforms.tW.value = ty.wood; this.bakeS.uniforms.uSize.value = ty.size; FS.run(this.r, this.bakeS, ty.shade); }
    this.r.setRenderTarget(null);
    const env = this.pmrem.fromScene(this.envScene, .01, .1, 100); if (this.env) this.env.dispose(); this.env = env; this.scene.environment = env.texture;
    return p;
  },

  // Height of the ground (or the sea, 0) under a point.
  ground(x, z) {
    let h = 0;
    for (const i of this.islands) { const dx = wrapd(x - i.x), dz = wrapd(z - i.z), r = i.t.size / 2; if (dx > -r && dx < r && dz > -r && dz < r) h = Math.max(h, i.t.at(dx, dz)); }
    return h;
  },

  update(t, cam, c, focus) {
    AIR.uT.value = t % 3600; if (this.amb0) AIR.uAmb.value.copy(this.amb0).multiplyScalar(1 + (this.flash || 0) * 5);
    for (const i of this.islands) { const x = wrapd(i.x - c.x), z = wrapd(i.z - c.z); i.g.position.set(c.x + x, 0, c.z + z); i.m.count = Math.ceil(i.t.trees.length * (this.land === 'ash' ? .3 : 1) * clamp(1.5 - Math.hypot(x, z) / 3600, .3, 1)); }   // far woods need fewer trees
    this.sea.position.set(cam.position.x, 0, cam.position.z); this.dome.position.copy(cam.position);
    this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(AIR.uSunDir.value, 60);
  }
};
const tickle = () => new Promise(r => setTimeout(r, 0));

const TREE = (() => {
  // A trunk and four leafy lobes, 88 triangles. Normals point out of the crown, so it is lit as one round mass.
  const lobe = (x, y, z, r) => new THREE.IcosahedronGeometry(r, 0).rotateY(x * 9).translate(x, y, z), n = 240, d = new V3();
  const g = merge([lobe(0, .48, 0, .44), lobe(.27, .20, .10, .36), lobe(-.22, .24, .20, .34), lobe(-.04, .16, -.28, .35), new THREE.CylinderGeometry(.035, .07, .8, 4, 1, true).translate(0, -.2, 0)]), p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); u.setXY(i, i < n ? 0 : 1, smooth(-.2, .75, y)); if (i < n) { d.set(p.getX(i), (y - .22) * .9, p.getZ(i)).normalize(); q.setXYZ(i, d.x, d.y, d.z); } }
  return { geo: g };
})();
