'use strict';
// Shared maths, noise and full-screen pass helpers. Everything here is a plain global.

const W = 16000, HALF = W / 2;          // the world is a torus: it repeats every W units
const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const wrapd = d => d - W * Math.round(d / W);   // shortest signed distance on the torus
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

function rng(seed) {                    // small seeded generator, so the map is the same every time
  let s = seed >>> 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const hashi = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n;

// Periodic value noise and fbm, used for the tiling lookup textures.
function noise2(x, y, seed, per) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const h = (i, j) => hashi(mod(xi + i, per), mod(yi + j, per), seed);
  return lerp(lerp(h(0, 0), h(1, 0), su), lerp(h(0, 1), h(1, 1), su), sv);
}
function fbm2(x, y, seed, oct, per) {
  let s = 0, a = .5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x, y, seed + i, per); n += a; a *= .5; x *= 2; y *= 2; per *= 2; }
  return s / n;
}

const GLSL_NOISE = `
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vnoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s/.97;}
`;

// One full-screen draw. Used for baking textures and for every post-processing pass.
const FS = (() => {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); mesh.frustumCulled = false; scene.add(mesh);
  return {
    mat(frag, uniforms, opts = {}) {
      return new THREE.ShaderMaterial({
        uniforms, depthTest: false, depthWrite: false, toneMapped: false,
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: 'varying vec2 vUv;\n' + frag, ...opts });
    },
    run(renderer, mat, target) {
      mesh.material = mat;
      const auto = renderer.autoClear; renderer.autoClear = false;
      renderer.setRenderTarget(target); renderer.render(scene, cam);
      renderer.autoClear = auto;
    }
  };
})();
function hdrTarget(w, h, o = {}) {
  return new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, generateMipmaps: false, ...o });
}

// Join geometries that share the same attributes into one draw call.
function merge(list) {
  const geos = list.map(g => g.index ? g.toNonIndexed() : g), out = new THREE.BufferGeometry();
  const names = ['position', 'normal', 'uv', 'color'].filter(n => geos.every(g => g.attributes[n]));
  for (const n of names) {
    const size = geos[0].attributes[n].itemSize, total = geos.reduce((s, g) => s + g.attributes[n].count, 0);
    const a = new Float32Array(total * size); let o = 0;
    for (const g of geos) { a.set(g.attributes[n].array, o); o += g.attributes[n].count * size; }
    out.setAttribute(n, new THREE.BufferAttribute(a, size));
  }
  return out;
}
