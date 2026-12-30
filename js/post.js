'use strict';
// The HDR frame. Order: solid world -> volumetric clouds -> smoke and fire -> bloom -> eye adaptation
// -> motion blur with colour fringing -> tone mapping -> colour grade. All linear half-float until the last line.

const QUALITY = {
  low:    { ratio: .75, msaa: 0, cloud: 4,  steps: 20, light: 3, taps: 6,  fine: 0 },
  medium: { ratio: 1,   msaa: 4, cloud: 3,  steps: 32, light: 4, taps: 8,  fine: 0 },
  high:   { ratio: 1.5, msaa: 4, cloud: 2,  steps: 46, light: 5, taps: 12, fine: 1 }
};

const Post = {
  q: QUALITY.high, level: 'high', scale: 1, fade: 1, fadeTo: 0, fadeRate: 1.2, fadeColor: new V3(0, 0, 0), hurt: 0, drain: 0, boost: 0, exposure: 1,
  prevVP: new THREE.Matrix4(), prevCam: new V3(), frame: 0, w: 0, h: 0,

  init(renderer) {
    this.r = renderer; this.makeNoise();
    const S = f => ({ value: f }), T = () => ({ value: null });
    const RAY = `uniform mat4 uInv;uniform float uNear,uFar;
      vec3 ray(vec2 uv){vec4 p=uInv*vec4(uv*2.-1.,1.,1.);return p.xyz/p.w;}            // to the far plane, camera at origin
      float linZ(float d){return uNear*uFar/(uFar-d*(uFar-uNear));}`;
    this.M = {
      clouds: FS.mat(`precision highp sampler3D;` + GLSL_AIR + RAY + `
        uniform sampler2D tDepth,tHist;uniform sampler3D tVol,tFine;uniform vec3 uCam,uMove;uniform mat4 uPrev;uniform float uFrame,uKeep,uDens;
        float dens(vec3 p,bool fine){
          float h=(p.y-uCloud.x)/(uCloud.y-uCloud.x);if(h<0.||h>1.)return 0.;
          vec4 w=texture2D(uWeather,p.xz/16000.);
          float cov=smoothstep(uCloud.z,uCloud.z+.26,w.r);if(cov<.02)return 0.;
          float top=.30+.70*w.g*cov+.12*cov,pr=smoothstep(0.,.10,h)*(1.-smoothstep(top*.45,top,h));if(pr<.01)return 0.;
          vec3 q=p+vec3(uT*5.,0.,uT*3.);
          float b=texture(tVol,q/2000.).r;
          float d=clamp((b-(1.-cov*pr))/max(cov*pr,.05),0.,1.);
          if(d<=0.)return 0.;
          if(fine){float e=smoothstep(.20,.72,texture(tFine,q*.002125-vec3(0.,uT*.006,0.)).r*.68+texture(tFine,q*.006625).r*.32);
            e=mix(e,1.-e,smoothstep(.03,.20,h));d=clamp((d-e*.60*(1.-d*.55))/(1.-e*.45),0.,1.);}          // wisps under the base, cauliflower heads above it
          return d*(2.-d)*mix(.55,1.45,h);}
        float hg(float m,float g){float k=1.+g*g-2.*g*m;return .0795775*(1.-g*g)/(k*sqrt(k));}
        void main(){
          vec3 far=ray(vUv),d=normalize(far);float len=length(far);
          float z=texture2D(tDepth,vUv).r,dist=z>=1.?1e6:linZ(z)*len/uFar;
          if(dist<90.)dist=1e6;                       // the jet in front of the lens does not cut the cloud behind it
          float a=(uCloud.x-uCam.y)/d.y,b=(uCloud.y-uCam.y)/d.y,t0=max(min(a,b),0.),t1=max(a,b);
          if(abs(d.y)<1e-4){t0=0.;t1=uCam.y>uCloud.x&&uCam.y<uCloud.y?7800.:-1.;}
          t1=min(min(t1,dist),7800.);
          vec4 res=vec4(0.,0.,0.,1.);float mid=0.,wsum=0.;
          if(t1>t0+1.){
            float mu=dot(d,uSunDir),ph0=mix(hg(mu,.72),hg(mu,-.18),.45),ph1=mix(hg(mu,.36),hg(mu,-.1),.5),ph2=.0796;
            float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+mod(uFrame,64.)*.61803399);   // evenly spread, so neighbours cancel out
            float span=t1-t0;
            for(int i=0;i<STEPS;i++){
              float f0=(float(i)+ig)/float(STEPS),w0=pow(float(i)/float(STEPS),1.6),w1=pow(float(i+1)/float(STEPS),1.6);
              float t=t0+span*mix(w0,w1,ig),ds=span*(w1-w0);vec3 p=uCam+d*t;
              float n=dens(p,t<4200.);if(n<=.002)continue;
              float od=0.,sl=26.,sp=0.;for(int j=0;j<LIGHT;j++){sp+=sl;od+=dens(p+uSunDir*sp,j<2&&t<2200.)*sl;sl*=1.75;}
              float h=clamp((p.y-uCloud.x)/(uCloud.y-uCloud.x),0.,1.),sg=.030*uDens,tau=od*sg;
              // three passes of ever softer light stand in for the many bounces inside a cloud
              vec3 L=uSunL*(ph0*exp(-tau)+ph1*.60*exp(-tau*.38)+ph2*.50*exp(-tau*.13))*(1.-.45*exp(-n*9.))*2.1;
              L+=(uAmb*mix(.70,3.0,h)+burstAt(p))*.0796*(1.-.55*n);
              float st=exp(-n*sg*ds);vec3 seg=L*(1.-st);
              res.rgb+=res.a*seg;float ww=res.a*(1.-st);mid+=t*ww;wsum+=ww;res.a*=st;
              if(res.a<.012){res.a=0.;break;}}
          }
          float m=wsum>1e-4?mid/wsum:min(max(t0,1500.),6000.);
          vec3 T=airT(m);res.rgb=res.rgb*T+skyCol(d)*(1.-T)*(1.-res.a);
          // blend with last frame, looked up where this bit of cloud used to be on screen
          vec4 c=uPrev*vec4(d*m+uMove,1.);vec2 pu=c.xy/c.w*.5+.5;
          if(c.w>0.&&pu.x>0.&&pu.y>0.&&pu.x<1.&&pu.y<1.){vec4 o=texture2D(tHist,pu);float k=dist>2500.?9.:1.,g=(.22+.25*dot(res.rgb,vec3(.33)))*k;       // trust the last frame more in open air, less by rock
            o=clamp(o,res-vec4(vec3(g),.22*k),res+vec4(vec3(g),.22*k));res=mix(res,o,uKeep);}
          gl_FragColor=res;}`,
        { ...AIR, uInv: S(new THREE.Matrix4()), uPrev: S(new THREE.Matrix4()), uNear: S(1), uFar: S(1), tDepth: T(), tHist: T(), tVol: S(this.vol), tFine: S(this.fine), uCam: S(new V3()), uMove: S(new V3()), uFrame: S(0), uKeep: S(.86), uDens: S(1) },
        { defines: { STEPS: 46, LIGHT: 5 } }),
      // Lay the clouds over the solid world and carry its depth along, so smoke can still hide behind hills.
      mix: FS.mat(RAY + `uniform sampler2D tScene,tDepth,tCloud;uniform vec2 uCs;void main(){
          float z=texture2D(tDepth,vUv).r,l=linZ(z);vec2 p=vUv*uCs-.5,f=fract(p),b=(floor(p)+.5)/uCs;vec4 c=vec4(0.);float ws=0.;
          for(int i=0;i<4;i++){vec2 o=vec2(mod(float(i),2.),floor(float(i)*.5)),q=b+o/uCs;float k=(o.x>.5?f.x:1.-f.x)*(o.y>.5?f.y:1.-f.y);
            k*=1./(.02+abs(linZ(texture2D(tDepth,q).r)-l)/l)+1e-3;c+=texture2D(tCloud,q)*k;ws+=k;}
          c/=ws;if(l<90.)c=mix(vec4(0.,0.,0.,1.),c,.22);
          gl_FragColor=vec4(texture2D(tScene,vUv).rgb*c.a+c.rgb,1.);gl_FragDepth=z;}`,
        { tScene: T(), tDepth: T(), tCloud: T(), uCs: S(new THREE.Vector2()), uInv: S(new THREE.Matrix4()), uNear: S(1), uFar: S(1) },
        { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }),
      down: FS.mat(`uniform sampler2D t;uniform vec2 px;uniform float uFirst;vec3 g(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(90.));return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.12):c;}
        void main(){vec3 c=g(vec2(0.))*.25+(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.125+(g(vec2(-2.,0.))+g(vec2(2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.0625;gl_FragColor=vec4(max(c,vec3(0.)),1.);}`, { t: T(), px: S(new THREE.Vector2()), uFirst: S(0) }),
      up: FS.mat(`uniform sampler2D t,t2;uniform vec2 px;void main(){vec3 c=texture2D(t,vUv).rgb*.25;
        c+=(texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv-px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb+texture2D(t,vUv-px*vec2(0.,1.)).rgb)*.125;
        c+=(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb)*.0625;
        gl_FragColor=vec4(mix(texture2D(t2,vUv).rgb,c,.62),1.);}`, { t: T(), t2: T(), px: S(new THREE.Vector2()) }),
      // Eye adaptation: average log brightness, eased over time and kept in a single pixel.
      eye: FS.mat(`uniform sampler2D t,tOld;uniform float uRate;void main(){float s=0.;for(int i=0;i<6;i++)for(int j=0;j<6;j++){vec2 q=(vec2(float(i),float(j))+.5)/6.;
        s+=log(max(dot(texture2D(t,q).rgb,vec3(.2126,.7152,.0722)),1e-3));}s/=36.;float o=texture2D(tOld,vec2(.5)).r;gl_FragColor=vec4(uRate>=1.?s:mix(o,s,uRate),0.,0.,1.);}`, { t: T(), tOld: T(), uRate: S(1) }),
      final: FS.mat(RAY + `uniform sampler2D tHdr,tDepth,tBloom,tEye;uniform mat4 uPrev;uniform vec3 uMove,uLift,uGain,uFadeCol,uSunDir;
        uniform vec2 uRes,uSunUv;uniform float uKey,uSat,uCon,uFade,uHurt,uDrain,uShutter,uRadial,uFringe,uShaft,uSeed;
        vec3 aces(vec3 c){c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
          return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
        float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        void main(){
          float z=texture2D(tDepth,vUv).r,l=linZ(z),n=h1(gl_FragCoord.xy+uSeed);vec3 far=ray(vUv),hdr;
          bool near=l<70.;vec2 vel=vec2(0.);
          if(!near){vec3 p=far*(z>=1.?200.:l/uFar);vec4 c=uPrev*vec4(p+uMove,1.);if(c.w>0.)vel=(vUv-(c.xy/c.w*.5+.5))*uShutter;
            vel+=(vUv-.5)*uRadial*dot(vUv-.5,vUv-.5)*2.;float m=length(vel);vel*=min(m,.06)/max(m,1e-5);}
          if(length(vel*uRes)<.75)hdr=texture2D(tHdr,vUv).rgb;
          else{
            // Motion blur. Warm light leads each streak and cool light trails it, so colour fades along the smear.
            vec3 s=vec3(0.),ws=vec3(1e-4);
            for(int i=0;i<TAPS;i++){float t=(float(i)+n)/float(TAPS)-.5;vec2 q=clamp(vUv+vel*t,.001,.999);
              float k=linZ(texture2D(tDepth,q).r)<70.?0.:1.;vec3 w=vec3(1.+t*uFringe,1.,1.-t*uFringe)*k;
              s+=min(texture2D(tHdr,q).rgb,vec3(120.))*w;ws+=w;}
            hdr=ws.g<.5?texture2D(tHdr,vUv).rgb:s/ws;}
          // sharpen a little, never past what is already next to the pixel, so no edge gets a halo
          #if SHARP
          if(near||length(vel*uRes)<3.){vec2 q=1./uRes;vec3 a=texture2D(tHdr,vUv+vec2(q.x,0.)).rgb,b=texture2D(tHdr,vUv-vec2(q.x,0.)).rgb,c=texture2D(tHdr,vUv+vec2(0.,q.y)).rgb,d=texture2D(tHdr,vUv-vec2(0.,q.y)).rgb;
            hdr=clamp(hdr+(hdr-(a+b+c+d)*.25)*.65,min(hdr,min(min(a,b),min(c,d))),max(hdr,max(max(a,b),max(c,d))));}
          #endif
          vec3 bl=texture2D(tBloom,vUv).rgb;hdr=mix(hdr,bl,.075);
          if(uShaft>.001){vec3 g=vec3(0.);vec2 st=(uSunUv-vUv)/14.;for(int i=0;i<12;i++)g+=max(texture2D(tBloom,vUv+st*(float(i)+n)*.85).rgb-1.2,0.)*(1.-float(i)/12.);hdr+=g*.012*uShaft;
            #if FLARE
            // light bouncing between the lenses: a few soft discs on the far side of the picture
            vec3 sun=min(texture2D(tBloom,clamp(uSunUv,.01,.99)).rgb,vec3(40.));float sb=max(sun.r,max(sun.g,sun.b))-3.;
            if(sb>0.){vec2 ax=vec2(uRes.x/uRes.y,1.),c0=.5-uSunUv;vec3 f=vec3(0.);
              for(int i=0;i<5;i++){float k=float(i),r=.028+.03*mod(k*1.7,2.3),q=length((vUv-(uSunUv+c0*(.75+k*.42)))*ax);f+=smoothstep(r,r*.72,q)*(.35+.65*smoothstep(r*.3,r,q))*mix(vec3(1.,.55,.25),vec3(.25,.75,1.),fract(k*.37+.1));}
              hdr+=f*sb*.0045*uShaft;}
            #endif
          }
          float ex=uKey/pow(exp(texture2D(tEye,vec2(.5)).r)+.02,.86);
          vec3 c=aces(hdr*ex*1.75);
          float y=dot(c,vec3(.2126,.7152,.0722));
          c=mix(vec3(y),c,uSat*(1.-uDrain*.75));c=c*uGain+uLift*(1.-c)*(1.-c);
          c=mix(c,c*c*(3.-2.*c),(uCon-1.)*2.4);
          vec2 e=(vUv-.5)*vec2(min(uRes.x/uRes.y,1.4),1.);float vg=dot(e,e);c*=1.-vg*.42;
          c=mix(c,vec3(.62,.035,.012),clamp(uHurt*smoothstep(.10,.60,vg)*1.2,0.,.7));
          c=mix(c,uFadeCol,uFade);
          c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));
          gl_FragColor=vec4(c+(n-.5)/170.,1.);}`,
        { tHdr: T(), tDepth: T(), tBloom: T(), tEye: T(), uInv: S(new THREE.Matrix4()), uPrev: S(new THREE.Matrix4()), uMove: S(new V3()), uNear: S(1), uFar: S(1), uRes: S(new THREE.Vector2()), uSunDir: AIR.uSunDir, uSunUv: S(new THREE.Vector2()),
          uLift: S(new V3()), uGain: S(new V3(1, 1, 1)), uFadeCol: S(new V3()), uKey: S(.18), uSat: S(1), uCon: S(1), uFade: S(0), uHurt: S(0), uDrain: S(0), uShutter: S(.6), uRadial: S(0), uFringe: S(.8), uShaft: S(0), uSeed: S(0) },
        { defines: { TAPS: 12, FLARE: 1, SHARP: 1 } })
    };
    const one = () => hdrTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.eye = [one(), one()]; this.fresh = 3;
  },

  // Tiling 3D noise for the clouds: billowy cells mixed with softer noise, plus a finer set for the edges.
  makeNoise() {
    const bake = (n, base, seed, soft) => {
      const pts = {}, feat = per => pts[per] || (pts[per] = Array.from({ length: per ** 3 * 3 }, (_, i) => hashi(i, per, seed)));
      const worley = (x, y, z, per) => {
        const F = feat(per); x *= per; y *= per; z *= per; const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let m = 9;
        for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
          const a = (xi + i + per) % per, b = (yi + j + per) % per, c = (zi + k + per) % per, q = (c * per * per + b * per + a) * 3;
          const dx = xi + i + F[q] - x, dy = yi + j + F[q + 1] - y, dz = zi + k + F[q + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
        return 1 - Math.min(1, Math.sqrt(m));
      };
      const val = (x, y, z, per) => {
        x *= per; y *= per; z *= per; const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
        const h = (i, j, k) => hashi((xi + i) % per, (yi + j) % per, (zi + k) % per + seed * 31);
        return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
      };
      const f = new Float32Array(n ** 3); let lo = 9, hi = -9;
      for (let k = 0, q = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, q++) {
        const x = i / n, y = j / n, z = k / n;
        let v = worley(x, y, z, base) * .58 + worley(x, y, z, base * 2) * .28 + worley(x, y, z, base * 4) * .14;
        if (soft) v = v * .62 + (val(x, y, z, base) * .55 + val(x, y, z, base * 2) * .3 + val(x, y, z, base * 4) * .15) * .38;
        f[q] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      const d = new Uint8Array(n ** 3); for (let i = 0; i < d.length; i++) d[i] = clamp((f[i] - lo) / (hi - lo) * 1.06 - .02, 0, 1) * 255;
      const t = new THREE.Data3DTexture(d, n, n, n);
      Object.assign(t, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
      return t;
    };
    this.vol = bake(64, 4, 3, true); this.fine = bake(32, 4, 9, false);
  },

  setQuality(level) {
    this.level = level; this.q = QUALITY[level]; this.scale = 1;
    const c = this.M.clouds, f = this.M.final;
    c.defines.STEPS = this.q.steps; c.defines.LIGHT = this.q.light; c.needsUpdate = true; f.defines.TAPS = this.q.taps; f.defines.FLARE = this.q.fine; f.defines.SHARP = level === 'low' ? 0 : 1; World.fineU.value = this.q.fine; f.needsUpdate = true;
    if (this.cw) this.resize(this.cw, this.ch);
  },

  resize(cw, ch) {
    this.cw = cw; this.ch = ch;
    const pr = Math.min(window.devicePixelRatio || 1, this.q.ratio) * this.scale, w = Math.max(2, Math.round(cw * pr)), h = Math.max(2, Math.round(ch * pr));
    this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.w = w; this.h = h;
    for (const t of [this.rtScene, this.rtMain, ...(this.rtCloud || []), ...(this.mips || []), ...(this.ups || [])]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
    this.rtScene = hdrTarget(w, h, { depthBuffer: true, samples: this.q.msaa, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.rtScene.depthTexture.minFilter = this.rtScene.depthTexture.magFilter = THREE.NearestFilter;
    this.rtMain = hdrTarget(w, h, { depthBuffer: true });
    this.rtCloud = [0, 1].map(() => hdrTarget(w / this.q.cloud, h / this.q.cloud));
    this.mips = []; this.ups = []; let a = w, b = h;
    for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(hdrTarget(a, b)); if (i < 5) this.ups.push(hdrTarget(a, b)); }
    this.fresh = 3;
  },

  setGrade(p) {
    const u = this.M.final.uniforms, g = p.grade;
    u.uLift.value.set(...g.lift); u.uGain.value.set(...g.gain); u.uSat.value = g.sat; u.uCon.value = g.con; u.uKey.value = p.key; this.fresh = 3;
  },
  fadeOut(rate = 1.4, col = [0, 0, 0]) { this.fadeTo = 1; this.fadeRate = rate; this.fadeColor.set(...col); },
  fadeIn(rate = .9) { this.fadeTo = 0; this.fadeRate = rate; },

  render(scene, fx, cam, dt) {
    const r = this.r, M = this.M, q = this.q, i = this.frame++ & 1, near = cam.near, far = cam.far;
    this.fade = clamp(this.fade + Math.sign(this.fadeTo - this.fade) * dt * this.fadeRate, Math.min(this.fade, this.fadeTo), Math.max(this.fade, this.fadeTo));
    // Matrices with the camera at the origin keep full precision far from the map centre.
    const rot = new THREE.Matrix4().extractRotation(cam.matrixWorldInverse), vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, rot), inv = vp.clone().invert();
    const move = new V3().subVectors(cam.position, this.prevCam); if (move.length() > 400 || this.fresh > 1) { move.set(0, 0, 0); this.prevVP.copy(vp); }
    const set = (m, o) => { for (const k in o) { const u = m.uniforms[k]; if (u.value && u.value.copy && o[k].copy) u.value.copy(o[k]); else u.value = o[k]; } };
    const tex = (m, o) => { for (const k in o) m.uniforms[k].value = o[k]; };

    r.setRenderTarget(this.rtScene); r.clear(); r.render(scene, cam);
    tex(M.clouds, { tDepth: this.rtScene.depthTexture, tHist: this.rtCloud[1 - i].texture });
    set(M.clouds, { uInv: inv, uPrev: this.prevVP, uNear: near, uFar: far, uCam: cam.position, uMove: move, uFrame: this.frame, uKeep: this.fresh > 0 ? 0 : .86 });
    FS.run(r, M.clouds, this.rtCloud[i]);
    tex(M.mix, { tScene: this.rtScene.texture, tDepth: this.rtScene.depthTexture, tCloud: this.rtCloud[i].texture });
    set(M.mix, { uInv: inv, uNear: near, uFar: far }); M.mix.uniforms.uCs.value.set(this.rtCloud[i].width, this.rtCloud[i].height);
    FS.run(r, M.mix, this.rtMain);
    FXU.tDepth.value = this.rtScene.depthTexture; FXU.uRes.value.set(this.w, this.h); FXU.uNF.value.set(near, far);
    r.setRenderTarget(this.rtMain); r.autoClear = false; r.render(fx, cam); r.autoClear = true;

    let src = this.rtMain;
    for (let k = 0; k < 6; k++) { tex(M.down, { t: src.texture, uFirst: k ? 0 : 1 }); M.down.uniforms.px.value.set(1 / src.width, 1 / src.height); FS.run(r, M.down, this.mips[k]); src = this.mips[k]; }
    tex(M.eye, { t: this.mips[5].texture, tOld: this.eye[1 - i].texture, uRate: this.fresh > 0 ? 1 : damp(1.5, dt) }); FS.run(r, M.eye, this.eye[i]);
    for (let k = 4; k >= 0; k--) { tex(M.up, { t: src.texture, t2: this.mips[k].texture }); M.up.uniforms.px.value.set(1 / src.width, 1 / src.height); FS.run(r, M.up, this.ups[k]); src = this.ups[k]; }

    const s = AIR.uSunDir.value, sp = new THREE.Vector4(s.x, s.y, s.z, 0).applyMatrix4(vp), u = M.final.uniforms;
    u.uSunUv.value.set(sp.x / sp.w * .5 + .5, sp.y / sp.w * .5 + .5);
    u.uShaft.value = sp.w > 0 ? smooth(.1, .6, sp.w) * (1 - smooth(.6, 1.1, Math.hypot(u.uSunUv.value.x - .5, u.uSunUv.value.y - .5))) : 0;
    tex(M.final, { tHdr: this.rtMain.texture, tDepth: this.rtScene.depthTexture, tBloom: src.texture, tEye: this.eye[i].texture, uFade: this.fade, uHurt: this.hurt, uDrain: this.drain, uRadial: this.blur !== false ? this.boost * .13 : 0, uFringe: 1 + this.boost * .7, uSeed: this.frame % 97 * 3.7, uShutter: dt > 0 && this.blur !== false ? clamp(.62 / 60 / dt, 0, 1.2) : 0 });
    set(M.final, { uInv: inv, uPrev: this.prevVP, uMove: move, uNear: near, uFar: far, uFadeCol: this.fadeColor }); u.uRes.value.set(this.w, this.h);
    FS.run(r, M.final, null);
    this.prevVP.copy(vp); this.prevCam.copy(cam.position); if (this.fresh > 0) this.fresh--;
  }
};

// Uniforms that let smoke and fire fade softly where they meet solid things.
const FXU = { tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(2, 9000) } };
