'use strict';
// Flight, fighting, sorties, camera and menus.

const TYPES = {
  shrike:   { name: 'Shrike', model: 'shrike', hp: 75, spd: 168, turn: .80, r: 11, len: 17, pts: 200, gun: 3, gap: [2.4, 4.2], range: 850 },
  vulture:  { name: 'Vulture', model: 'vulture', hp: 130, spd: 200, turn: .92, r: 12, len: 20, pts: 350, gun: 4, gap: [2.4, 4], range: 900, msl: [9, 15], dodge: .3 },
  nightjar: { name: 'Nightjar', model: 'nightjar', hp: 650, spd: 235, turn: 1.25, r: 11, len: 19, pts: 2500, gun: 5, gap: [1.5, 2.6], range: 950, msl: [6, 10], dodge: .65, boss: true },
  harrow:   { name: 'Harrow', model: 'harrow', hp: 240, spd: 176, turn: .68, r: 14, len: 24, pts: 500, gun: 5, gap: [2.2, 3.8], range: 950, msl: [12, 18], dodge: .3 },
  specter:  { name: 'Specter', model: 'specter', hp: 115, spd: 212, turn: 1.02, r: 13, len: 18, pts: 600, gun: 4, gap: [2.2, 3.6], range: 900, msl: [9, 14], dodge: .45, dim: true },
  rook:     { name: 'Rook', model: 'rook', hp: 420, spd: 200, turn: 1.08, r: 11, len: 18, pts: 1500, gun: 4, gap: [1.8, 3], range: 900, msl: [10, 15], dodge: .4, boss: true },
  iron:     { name: 'Old Iron', model: 'harrow', scale: 1.25, hp: 1050, spd: 188, turn: .74, r: 17, len: 30, pts: 3000, gun: 6, gap: [1.6, 2.8], range: 1000, msl: [8, 12], dodge: .35, boss: true },
  eclipse:  { name: 'Eclipse', model: 'eclipse', hp: 950, spd: 250, turn: 1.3, r: 12, len: 26, pts: 5000, gun: 6, gap: [1.4, 2.4], range: 1000, msl: [6, 9], dodge: .65, boss: true, pair: true },
  bomber:   { name: 'Bomber', model: 'bomber', hp: 290, spd: 54, turn: .1, r: 17, len: 56, pts: 600, gun: 1, gap: [2.2, 4.2], range: 760, big: true, heavy: true },
  goliath:  { name: 'Goliath', model: 'bomber', scale: 1.8, hp: 1700, spd: 58, turn: .12, r: 30, len: 102, pts: 4000, gun: 3, gap: [1, 1.9], range: 1200, msl: [10, 15], big: true, heavy: true, boss: true },
  corvette: { name: 'Corvette', ship: true, hp: 480, spd: 7, turn: 0, r: 24, len: 150, pts: 500, gun: 2, gap: [1.2, 2.4], range: 1300, msl: [24, 36], big: true }
};
const SORTIES = [
  { id: 'first-light', name: 'First light', sub: 'Dawn', light: 'dawn', par: 165, brief: 'Eight Shrikes are probing the strait at sunrise, a few at a time. Shoot them down before they report back.', goal: 'Shoot down the Shrikes',
    waves: [{ shrike: 2 }, { shrike: 3 }, { shrike: 3 }], say: ['Kestrel One, two Shrikes dead ahead. Good morning.', 'Three more coming in. Same treatment.', 'Last three. They look nervous.'] },
  { id: 'convoy', name: 'Noon convoy', sub: 'Clear midday', light: 'noon', par: 200, brief: 'Three armed corvettes are running supplies between the islands. Sink all three. Their guns are sharp below 1,300 metres, so use missiles first.', goal: 'Sink the corvettes', only: 'corvette',
    waves: [{ corvette: 3, shrike: 2 }], say: ['Three corvettes on the water, two Shrikes above. The ships are what matter.'] },
  { id: 'heavy-weather', name: 'Heavy weather', sub: 'Storm', light: 'storm', par: 255, brief: 'Vultures are using the storm as cover. They carry missiles: when the lock warning sounds, turn hard or drop flares.', goal: 'Shoot down the Vultures',
    waves: [{ vulture: 2 }, { vulture: 2, shrike: 2 }, { vulture: 3 }], say: ['Two Vultures in the murk. They will fire from long range.', 'More of them, coming through the cloud.', 'Last three. Finish it.'] },
  { id: 'bomber-stream', name: 'Bomber stream', sub: 'Late afternoon', light: 'late', par: 120, brief: 'Four bombers are heading for our carrier, Halcyon. Stop every one before it gets there. The bar shows how close the nearest one is.', goal: 'Stop the bombers', only: 'bomber', guard: true,
    waves: [{ bomber: 4, shrike: 3 }], say: ['Four bombers inbound for Halcyon. Nothing gets through.'] },
  { id: 'last-light', name: 'Last light', sub: 'Dusk', light: 'dusk', par: 300, brief: 'The raiders have sent their best pilot. Clear the escorts, then face the Nightjar. It dodges missiles, so keep your guns warm.', goal: 'Bring down the Nightjar',
    waves: [{ vulture: 2, shrike: 2 }, { nightjar: 1, vulture: 2 }], say: ['Four on the scope, and something faster behind them.', 'That black jet is the Nightjar. All yours, Kestrel One.'] },
  { id: 'open-patrol', name: 'Open patrol', sub: 'Endless', light: 'late', endless: true, brief: 'Wave after wave until you are shot down. You get repairs and a full rack between waves.', goal: 'Survive', waves: [], say: ['No plan today, just keep them off us.'] },
  { id: 'free-flight', name: 'Free flight', sub: 'No raiders', light: 'late', free: true, brief: 'The strait is yours. No raiders and no clock: explore, practise, and collect coins and diamonds for as long as you like.', goal: 'Free flight', waves: [], say: [''] },
  { id: 'online', name: 'Online battle', sub: 'Other pilots', light: 'late', net: true, brief: '', goal: 'Online battle', waves: [], say: [''] }
];
const FIRST = SORTIES.length;      // the first level of the first chapter
CHAPTERS.forEach((c, k) => { c.first = SORTIES.length; c.levels.forEach((l, n) => SORTIES.push({ id: `ch${k + 1}-${n + 1}`, chapter: k, n, sub: `Level ${n + 1}`, land: c.land, hp: c.hp, dmg: c.dmg, prize: c.prize, waves: [], ...l })); });
const FREE = 6, ONLINE = 7, SHOWN = [FREE, 0, 1, 2, 3, 4, 5];      // the order in the Free mode list

const G = { screen: 'load', t: 0, slow: 1, enemies: [], missiles: [], bullets: [], flares: [], salvos: [], mark: { n: 0, by: [] }, loot: [], gates: [], score: 0, chain: 0, chainT: 0, sortie: 0, carrier: null, closest: 0,
  mult() { return Math.min(2.5, 1 + Math.max(0, this.chain - 1) * .25); },
  objective() { const S = SORTIES[this.sortie]; if (S.net) return NET.status(); if (S.free) return 'Fly wherever you like'; if (S.gates) return `${this.gatesAll - this.gates.length} of ${this.gatesAll} rings, ${Math.max(0, Math.ceil(S.limit - this.t))} s left`; if (S.time) return `${Math.max(0, Math.ceil(S.time - this.t))} seconds to go`; const n = this.enemies.filter(e => !e.dead && e.goal).length; if (S.endless) return `Wave ${this.wave}, ${n} left`; const later = S.waves.slice(this.wave).reduce((s, w) => s + Object.entries(w).reduce((a, [k, v]) => a + (!S.only || S.only === k ? v : 0), 0), 0); return `${n + later} to go`; } };
const OPT = { flight: 'assist', quality: 'auto', invert: false, blur: true, sfx: true, music: true, swap: false, size: 'normal', auto: false, buzz: true }, BEST = {};
const store = { get(k) { try { return JSON.parse(localStorage.getItem('kestrel-' + k)); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem('kestrel-' + k, JSON.stringify(v)); } catch (_) {} } };
Object.assign(OPT, store.get('options')); Object.assign(BEST, store.get('best'));
const RELOAD = 10;          // seconds to replace a missile
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;

const P = { pos: new V3(0, 480, 0), vel: new V3(), fwd: new V3(0, 0, -1), up: new V3(0, 1, 0), q: new THREE.Quaternion(), yaw: 0, pitch: 0, bank: 0, sx: 0, sy: 0, speed: 190, hp: 100, alive: true, heat: 0, ab: 1, rack: Array(8).fill(0), flares: 3, lock: 0, target: null, gunT: 0, hurtT: 9, boost: 0, pull: 0, threat: 1e9, shield: 0, kits: { repair: 0, shield: 0 } };
const UP = new V3(0, 1, 0), qa = new THREE.Quaternion(), ea = new THREE.Euler(0, 0, 0, 'YXZ'), ma = new THREE.Matrix4();
const cam = { q: new THREE.Quaternion(), view: 0, fov: 62, t: 0 };
let renderer, scene, fxScene, camera, my;

// ---------------------------------------------------------------- building a sortie
function resetPlayer() {
  Object.assign(P, { yaw: 0, pitch: 0, bank: 0, sx: 0, sy: 0, speed: 190, hp: 100, alive: true, heat: 0, jam: false, ab: 1, rack: Array(craft().tubes).fill(0), flares: 3, lock: 0, target: null, gunT: 0, hurtT: 9, boost: 0, pull: 0, threat: 1e9, warned: 0, alarmT: 0, shots: 0, hits: 0, side: 1, shield: 0, glow: 0, mend: 0, kitT: 0, kits: G.net ? { repair: 1, shield: 1 } : PURSE.kits });
  P.pos.set(0, 520, 0); P.q.identity(); P.fwd.set(0, 0, -1); P.up.copy(UP); P.vel.set(0, 0, -190); cam.q.identity(); my.g.visible = true; my.vap.forEach(t => t.cut()); Post.hurt = Post.drain = 0;
}
function clearField() {
  for (const e of G.enemies) removeEnemy(e); G.enemies.length = 0; for (const m of G.missiles) endMissile(m); G.missiles.length = G.bullets.length = G.flares.length = G.salvos.length = 0; G.mark = { n: 0, by: [] };
  if (G.carrier) scene.remove(G.carrier.g); G.carrier = null; for (const q of G.gates) scene.remove(q.g); G.gates.length = 0; clearLoot(); FX.clear();
}
function removeEnemy(e) { if (e.net && e.net.e === e) e.net.e = null; scene.remove(e.g); if (e.j) fxScene.remove(e.j.flames); if (e.bub) fxScene.remove(e.bub); if (e.trail) e.trail.live = false; if (e.smoke) e.smoke.live = false; }
function spawn(kind, i, n) {
  const S = SORTIES[G.sortie], K = TYPES[kind], T = { ...K, hp: Math.round(K.hp * (K.boss ? 1 : S.hp || 1) * (S.endless ? 1 + G.wave * .05 : 1)), gun: K.gun * (S.dmg || 1) }, e = { T, kind, hp: T.hp, pos: new V3(), vel: new V3(), fwd: new V3(), up: new V3(0, 1, 0), st: 'engage', tm: rand(3, 6), gunT: rand(1.5, 3.5), misT: T.ship ? rand(14, 34) : rand(6, 11), nerve: rand(1, 3), burst: 0, dodge: rand(TAU), goal: !S.gates && (!S.only || S.only === kind), want: new V3() };
  if (T.ship) {                                       // look for open water ahead of the player
    let best = -1; for (let k = 0; k < 60; k++) { const a = -.5 + i * .5 + rand(-.35, .35), d = rand(3100, 4700), x = P.pos.x + Math.sin(a) * d, z = P.pos.z - Math.cos(a) * d; let clear = 1e9; for (const s of World.islands) clear = Math.min(clear, Math.hypot(wrapd(s.x - x), wrapd(s.z - z)) - s.t.size * .45); for (const o of G.enemies) if (o.T.ship) clear = Math.min(clear, o.pos.distanceTo(new V3(x, 0, z)) - 500); if (clear > best) { best = clear; e.pos.set(x, 0, z); } if (clear > 260) break; }
    e.yaw = rand(TAU); e.fwd.set(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)); e.g = Models.ship('corvette'); e.g.rotation.y = e.yaw; scene.add(e.g);
  } else {
    const spread = (i - (n - 1) / 2), a = P.yaw * -1;
    if (T.heavy) { e.pos.set(spread * 190, 900 + (i % 2) * 90, -6700 - Math.abs(spread) * 130); e.fwd.set(0, 0, 1); }
    else { const b = a + rand(-.5, .5) + spread * .16, d = rand(2900, 3600); e.pos.set(P.pos.x + Math.sin(b) * d, clamp(P.pos.y + rand(-150, 350), 320, 1400), P.pos.z - Math.cos(b) * d); if (S.guard) e.pos.set(spread * 420, 1050, -5200); e.pos.y = Math.max(e.pos.y, World.ground(e.pos.x, e.pos.z) + 170); e.fwd.subVectors(P.pos, e.pos).normalize(); }
    e.j = Models.jet(T.model, fxScene, false); e.g = e.j.g; if (T.scale) { e.g.scale.setScalar(T.scale); e.j.flames.scale.setScalar(T.scale); } scene.add(e.g); e.trail = FX.trail({ w0: 1.1, w1: 7, life: T.heavy ? 5 : 2.3, a: .42, step: T.heavy ? 9 : 13 });
  }
  e.vel.copy(e.fwd).multiplyScalar(T.spd); G.enemies.push(e); return e;
}
function nextWave() {
  const S = SORTIES[G.sortie]; let w = S.waves[S.time ? G.wave % S.waves.length : G.wave];
  if (S.endless) { const n = G.wave; w = n % 5 === 4 ? { nightjar: 1, shrike: Math.min(3, 1 + (n / 5 | 0)) } : n % 5 === 2 ? { vulture: 1 + Math.min(3, n / 3 | 0), bomber: 1 } : { shrike: 2 + Math.min(4, n / 2 | 0), vulture: Math.min(5, (n + 1) / 3 | 0) }; if (n) { P.hp = Math.min(100, P.hp + 40); P.rack.fill(0); P.flares = 3; HUD.toast(`Wave ${n + 1}`); const cycle = ['late', 'dusk', 'dawn', 'noon', 'storm']; if (n % 5 === 0) relight(cycle[(n / 5) % 5]); } }
  if (!w) return false; for (const [k, n] of Object.entries(w)) for (let i = 0; i < n; i++) spawn(k, i, n);
  const say = S.say[Math.min(G.wave, S.say.length - 1)]; const id = G.flight; if (!S.gates && (!S.endless && G.wave < S.say.length || !G.wave)) setTimeout(() => G.screen === 'play' && G.flight === id && HUD.radio('Magpie', say), G.wave ? 200 : 1300); G.wave++; if (S.endless) G.trailsLeft++; return true;
}
function relight(name) { const p = World.setLight(name); if (p) Post.setGrade(p); FX.weather(name, World.land); }      // rain and lightning belong to the light
function scenery(S) { World.setLand(S.land || 'green'); relight(S.light); }
const dressed = S => World.now === S.light && World.land === (S.land || 'green');
// Behind a menu page: fade to the light and the islands of the flight that is chosen there.
function preview(S, page) { if (dressed(S) || !World.now) return; Post.fadeOut(5); clearTimeout(G.lt); G.lt = setTimeout(() => { if (G.screen === page) scenery(SORTIES[G.sortie]); if (!G.busy) Post.fadeIn(1.8); }, 230); }
async function start(i) {
  if (G.busy) return; G.busy = true; dig(1);
  if (!document.hidden) { Snd.init(); Snd.click(); } Post.fadeOut(3); await wait(380); if (SORTIES[i].net && !NET.on) { G.busy = false; Post.fadeIn(1.4); return; }
  G.sortie = i; G.flight = (G.flight || 0) + 1; HUD.radioT = HUD.toastT = 0; const S = SORTIES[i]; clearField(); G.net = !!S.net; clearTimeout(G.lt); scenery(S); FX.lamp.visible = Post.level === 'high'; if (my.kind !== PURSE.jet) setJet(PURSE.jet); resetPlayer();
  Object.assign(G, { t: 0, slow: 1, score: 0, chain: 0, chainT: 0, wave: 0, down: 0, over: 0, won: false, taken: 0, closest: 0, gotCoins: 0, gotGems: 0, trailsLeft: 6, trailN: 0, lootT: 3 });
  if (S.guard) { const g = Models.ship('carrier'); G.carrier = { g, pos: new V3(120, 0, 700), T: { len: 300 } }; scene.add(g); }
  Input.thr = .5; if (S.gates) { makeGates(S.gates); const id = G.flight; setTimeout(() => G.screen === 'play' && G.flight === id && HUD.radio('Magpie', S.say[0]), 1300); } else nextWave(); if (S.net) NET.arrive(); HUD.text('objT', S.goal); show('play'); HUD.resize(HUD.w, HUD.h); Snd.level = 1; Post.fadeIn(.8); Post.fresh = 3; G.busy = false; if (document.hidden) pause();
}
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- the player's jet
function flyPlayer(dt, c) {
  const S = damp(7, dt); P.sx += (c.x - P.sx) * S; P.sy += (c.y - P.sy) * S;
  const jet = craft(), boosting = c.boost && P.ab > .02 && !P.dry; if (P.ab <= .02) P.dry = true; if (P.ab > .22) P.dry = false; P.ab = clamp(P.ab + (boosting ? -dt / (7 * (1 + .2 * level('burner'))) : dt / 9), 0, 1);
  const thr = c.thr ?? .5, want = boosting ? jet.boost : c.brake ? 108 : thr < .5 ? lerp(130, jet.cruise, thr * 2) : lerp(jet.cruise, jet.cruise * 1.28, thr * 2 - 1);      // the lever: slow, cruise in the middle, fast
  P.speed += (want - P.speed) * damp(boosting ? 1.5 : c.brake ? 1.7 : 1.0, dt); P.boost += ((boosting ? 1 : 0) - P.boost) * damp(4, dt);
  const rate = 1.06 * clamp(1.32 - P.speed / 700, .72, 1.18) * (c.brake ? 1.2 : 1) * jet.turn;
  const full = OPT.flight === 'full' && G.screen === 'play';      // behind the menus the jet always flies itself level
  if (full) {
    qa.setFromEuler(ea.set(P.sy * 1.35 * rate * dt, -P.sx * .22 * dt, -P.sx * 3.1 * dt, 'YXZ')); P.q.multiply(qa).normalize(); ea.setFromQuaternion(P.q, 'YXZ'); P.yaw = ea.y; P.pitch = ea.x; P.bank = ea.z;
  } else {
    P.yaw -= P.sx * rate * dt; P.pitch = clamp(P.pitch + P.sy * rate * .95 * dt, -1.22, 1.22); if (Math.abs(c.y) < .05) P.pitch *= Math.exp(-.35 * dt);
    if (P.pos.y < 46 && P.pitch < 0) P.pitch += (0 - P.pitch) * damp(clamp((46 - P.pos.y) / 5, 0, 9), dt);     // skim the waves rather than hit them
    if (P.pos.y > 3000 && P.pitch > 0) P.pitch *= Math.exp(-2 * dt);
    P.bank += (-P.sx * 1.22 - P.bank) * damp(5, dt); P.q.setFromEuler(ea.set(P.pitch, P.yaw, P.bank, 'YXZ'));
  }
  P.fwd.set(0, 0, -1).applyQuaternion(P.q); P.up.set(0, 1, 0).applyQuaternion(P.q); P.vel.copy(P.fwd).multiplyScalar(P.speed); P.pos.addScaledVector(P.vel, dt);
  P.hurtT += dt; if (P.hurtT > 5 && P.hp < 100) P.hp = Math.min(100, P.hp + 5 * dt); if (P.mend > 0) { const m = Math.min(P.mend, 45 * dt); P.mend -= m; P.hp = Math.min(100, P.hp + m); }
  // ground, sea and what is coming up
  const g = World.ground(P.pos.x, P.pos.z); let ahead = 0;
  for (let t = 2.6; t > .15; t -= .15) for (const curve of [0, 1]) {      // along the nose, and along the turn being flown; far to near, so the nearest danger wins
    const a = curve * (full ? P.sy * 1.35 : P.sx) * rate * t / 2, k = (a ? Math.sin(a) / a : 1) * t, c1 = Math.cos(a) * k, s1 = Math.sin(a) * k;
    if (full) T1.copy(P.vel).multiplyScalar(c1).addScaledVector(P.up, P.speed * s1); else T1.set(P.vel.x * c1 - P.vel.z * s1, P.vel.y * t, P.vel.z * c1 + P.vel.x * s1);
    const gr = World.ground(P.pos.x + T1.x, P.pos.z + T1.z); if ((gr > 2 || full) && gr + 16 > P.pos.y + T1.y) { ahead = t < 1.5 ? 2 : 1; P.rock = gr > 2; }
  }
  P.pull = ahead;
  if (touchesRock()) { if (G.screen === 'play' && !(G.over && G.won)) { crash(); return; } P.pitch = Math.max(P.pitch, .85); if (full) P.q.setFromEuler(ea.set(P.pitch, P.yaw, P.bank, 'YXZ')); P.pos.y = Math.max(P.pos.y, g + 6); }
  if (P.pos.y < 9) { if (full && P.vel.y < -14) hurtPlayer(999, 'You hit the sea.'); P.pos.y = 9; if (P.pitch < .02) P.pitch = .02; }
  if (P.pos.y < 34 && g < 2 && Math.random() < dt * 55) FX.puff(new V3(P.pos.x + rand(-5, 5), 2, P.pos.z).addScaledVector(P.fwd, -8), new V3(P.vel.x * .25 + rand(-12, 12), rand(12, 26), P.vel.z * .25 + rand(-12, 12)), { dark: 1.3, life: 1, s0: 4, s1: 17, a: .5, grav: 30 });
  warnSmoke(dt, Math.max(0, P.speed - want));
  my.g.position.copy(P.pos); my.g.quaternion.copy(P.q); P.glow = Math.max(0, P.glow - dt * 2.4); FX.bubble(my, my, P.shield / 100, P.glow); Models.flame(my, clamp((P.speed - 90) / 190, .1, .8) + P.boost * .9, G.t + performance.now() / 1000);
  const pull = clamp((Math.hypot(P.sx, P.sy) - .45) * 1.7 + P.boost * .15, 0, 1); my.vap.forEach((t, i) => t.add(my.tips[i].clone().applyQuaternion(P.q).add(P.pos), pull));
}
// Warning smoke. White when the jet is hurt, burnt orange when it is bad, black with flames when armour is critical.
const SMOKE = [null, { rate: 30, col: [1.25, 1.25, 1.25], a: .50, s1: 5 }, { rate: 48, col: [1.05, .40, .12], a: .62, s1: 6 }, { rate: 66, col: [.045, .04, .04], a: .85, s1: 6.8 }];
function warnSmoke(dt, slowing) {
  const level = P.hp < 25 ? 3 : P.hp < 45 ? 2 : P.hp < 70 ? 1 : 0, s = SMOKE[level]; if (P.hp >= 70) P.warned = 0;
  if (s && !cam.view) {
    const at = new V3(.85, 1.15, 5.2).applyQuaternion(P.q).add(P.pos).addScaledVector(P.vel, -.9 * dt), drift = P.fwd.clone().multiplyScalar(P.speed * .90 - slowing * .3).addScaledVector(P.up, -1.4);     // from the top of the right engine: slow enough to stay in view, low enough to clear the gun sight
    if (Math.random() < dt * s.rate) FX.puff(at, drift.add(new V3(rand(-2, 2), rand(-1.5, 1.5), rand(-2, 2))), { col: s.col, s0: 1.4, s1: s.s1, a: s.a, life: 1.25, drag: .12, grav: 0 });
    if (level === 3 && Math.random() < dt * 26) FX.fire(at, P.vel.clone().multiplyScalar(.95), .30, 2.8, 1.1, .8);
  }
  if (level <= P.warned || !P.alive) return; P.warned = level;                                    // say it once per stage, not on every hit
  if (level === 1) HUD.toast('Light smoke from the engine', 2.2); if (level === 2) Snd.alarm();                       // the second stage is told over the radio
  if (level === 2) HUD.radio('Magpie', 'You are trailing smoke, Kestrel One. Stay clear of their guns and your armour will recover.', 5);
}
// Body, nose, tail or either wingtip against the island height map.
const HULL = [[0, -1.2, 0], [0, 0, -9.4], [0, 0, 8], [6.4, 0, 3.8], [-6.4, 0, 3.8]].map(v => new V3(...v));
function touchesRock() { return HULL.some(h => { T1.copy(h).applyQuaternion(P.q).add(P.pos); const g = World.ground(T1.x, T1.z); return g > 1 && g > T1.y; }); }
function crash() {
  const at = P.pos.clone(), n = new V3(World.ground(at.x - 12, at.z) - World.ground(at.x + 12, at.z), 24, World.ground(at.x, at.z - 12) - World.ground(at.x, at.z + 12)).normalize();   // away from the rock face
  P.vel.multiplyScalar(.05); hurtPlayer(999, 'You crashed into a mountain.'); FX.explode(at.clone().addScaledVector(n, 9), .8, n.clone().multiplyScalar(26)); P.vel.copy(P.fwd).multiplyScalar(-330).addScaledVector(n, 120);   // the camera backs away to show it
  for (let i = 0; i < 22; i++) FX.puff(at.clone().add(new V3(rand(-10, 10), rand(-4, 10), rand(-10, 10))), n.clone().multiplyScalar(rand(14, 52)).add(new V3(rand(-24, 24), rand(-6, 30), rand(-24, 24))), { col: [.62, .54, .44], s0: 9, s1: rand(30, 52), a: .62, life: rand(1.8, 3.4), grav: 9 });
  if (cam.view) { camera.position.copy(at).addScaledVector(P.fwd, -24).addScaledVector(UP, 6); Post.prevCam.copy(camera.position); }
  if (!CALM) FX.shake = 1.5;
}
function hurtPlayer(d, why) {
  if (!P.alive || G.over && G.won || G.net && NET.safe > 0 && d < 900) return; if (d < 900) d *= (1 - .1 * level('armour')) * craft().hit; if (d < 900 && P.shield > 0) { const s = Math.min(P.shield, d); P.shield -= s; P.glow = 1; d -= s; if (P.shield <= 0) { P.shield = 0; HUD.toast('Shield down', 1.2); Snd.shieldDown(); } if (d <= .01) { Snd.shieldHit(); buzz(15); return; } } P.hp -= d; P.hurtT = 0; G.taken += Math.min(d, 100); Post.hurt = Math.min(1, Math.max(Post.hurt, .22) + d * .018); if (!CALM) FX.shake = Math.min(1.5, FX.shake + .2 + d * .025); Snd.hurt(); buzz(d > 12 ? 60 : 18);
  if (P.hp <= 0) { P.hp = 0; P.alive = false; P.shield = P.glow = 0; my.g.visible = my.flames.visible = false; my.vap.forEach(t => t.cut()); FX.explode(P.pos.clone(), 1.25, P.vel.clone().multiplyScalar(.4)); Snd.boom(0, 1.2); if (G.net) NET.fell(); else finish(false, why || 'You were shot down.'); }
}

// ---------------------------------------------------------------- weapons
// For automatic guns: is the nose on the point the rounds would need to reach, with no rock in between?
const onTarget = ({ e, d }) => d < 1100 && T3.copy(e.pos).addScaledVector(e.vel, d / 1500).addScaledVector(P.vel, -d / 1500).sub(P.pos).angleTo(P.fwd) < .07 + e.T.r / d
  && [.15, .3, .45, .6, .75, .9].every(k => World.ground(lerp(P.pos.x, e.pos.x, k), lerp(P.pos.z, e.pos.z, k)) <= lerp(P.pos.y, e.pos.y, k));
function weapons(dt, c) {
  P.heat = Math.max(0, P.heat - dt * (P.jam ? .42 : .30)); if (P.jam && P.heat < .25) P.jam = false; P.flares = Math.min(3, P.flares + dt / 13); P.rack = P.rack.map(v => Math.max(0, v - dt));
  // choose a target: nearest the nose, unless the pilot asked for the next one
  const list = G.enemies.filter(e => !e.dead).map(e => { const d = e.pos.distanceTo(P.pos); return { e, d, a: Math.acos(clamp(new V3().subVectors(e.pos, P.pos).divideScalar(d).dot(P.fwd), -1, 1)) }; });
  if (!P.target || P.target.dead) { P.target = null; P.lock = 0; P.held = 0; } P.held = Math.max(0, (P.held || 0) - dt);
  const rankOf = o => o.a + o.d / 9000 - (o.e.goal ? .1 : 0) - (o.e === P.target ? .22 : 0); list.sort((a, b) => rankOf(a) - rankOf(b));
  if (c.next && list.length) { const i = list.findIndex(o => o.e === P.target); P.target = list[(i + 1) % list.length].e; P.lock = 0; P.held = 6; Snd.click(); } else if (P.held <= 0 && list[0] && list[0].e !== P.target) { P.target = list[0].e; P.lock = 0; }
  const cur = list.find(o => o.e === P.target), was = P.lock;
  if (cur && cur.a < .33 && cur.d < 2500) P.lock = Math.min(1, P.lock + dt / (cur.e.T.dim ? 2.1 : 1.25)); else P.lock = Math.max(0, P.lock - dt * 2.2);
  if (P.lock >= 1 && was < 1) { Snd.locked(); buzz(25); } else if (P.lock > 0 && P.lock < 1 && P.lock > was) { P.beep = (P.beep || 0) - dt; if (P.beep <= 0) { P.beep = .16 - P.lock * .08; Snd.lockBeep(760 + P.lock * 420); } }
  // guns: rounds bend slightly towards the lead point when the nose is nearly on
  P.gunT -= dt; const fire = !P.jam && (c.gun || OPT.auto && Input.touch && P.heat < .8 && list.some(onTarget));
  P.firing = !!fire;
  if (fire) for (; P.gunT <= 0; P.gunT += .05) {
    const d = P.fwd.clone(); let best = .085; for (const o of list) if (o.d < 1700) { const t = o.d / 1500, l = o.e.pos.clone().addScaledVector(o.e.vel, t).addScaledVector(P.vel, -t).sub(P.pos).normalize(), a = Math.acos(clamp(l.dot(P.fwd), -1, 1)), lim = best + o.e.T.r / o.d; if (a < lim) { best = a; d.copy(P.fwd).lerp(l, .88).normalize(); } }
    d.x += rand(-.0035, .0035); d.y += rand(-.0035, .0035); d.z += rand(-.0035, .0035); P.side *= -1;
    const m = new V3(1.3 * P.side, .2, -6).applyQuaternion(P.q).add(P.pos); G.bullets.push({ p: m.addScaledVector(P.vel, rand(0, .012)), v: d.multiplyScalar(1500).add(P.vel), l: 1.25, mine: true, dmg: 5 * (1 + .1 * level('power')) }); FX.glow.add(m, P.vel, .05, 3.4, 5, [26, 14, 5], [10, 4, 1], 1, 0, 0, 1);
    P.shots++; P.heat += .019 * (1 - .12 * level('guns')); Snd.gun(); if (P.heat >= 1) { P.jam = true; P.gunT = 0; break; } }
  else P.gunT = Math.max(0, P.gunT);
  if (c.missile) { const i = P.rack.findIndex(v => v <= 0); if (P.lock >= 1 && i >= 0) { P.rack[i] = reloadTime(); const o = new V3(...(my.J.stores[i])).applyQuaternion(P.q).add(P.pos); launch(o, P.fwd.clone(), P.speed + 90, P.target, true); if (P.target.net) NET.fired(P.target); Snd.missile(); } else { Snd.deny(); HUD.toast(i < 0 ? 'Missiles reloading' : 'No lock yet', .8); } }
  my.stores.forEach((m, i) => { m.visible = P.rack[i] <= 1.6; });
  if (c.repair) useKit('repair'); if (c.shield) useKit('shield'); P.kitT = Math.max(0, P.kitT - dt);
  if (c.flare && !G.salvos.some(s => s.o === P)) {
    if (P.flares >= 1) { P.flares--; if (G.net) NET.send(['f', NET.uid]); if (G.mark.n) HUD.toast('Lock broken', 1.2); for (const e of G.enemies) { e.aim = 0; if (e.net) e.net.lock = 0; } popFlares(P, 6, .45); buzz(30); }
    else { Snd.deny(); HUD.toast('Flares reloading', .8); }
  }
}
// Flares leave in pairs, one to each side, and every pair is a new chance to draw a missile away.
function popFlares(o, pairs, lure) { const s = { o, n: pairs, t: 0, lure }; G.salvos.push(s); return flarePair(s); }
function flarePair(s) {
  const o = s.o, right = new V3().crossVectors(o.fwd, o.up).normalize(); let f; s.n--; s.t += .11; Snd.flare(o === P ? 0 : o.pos.distanceTo(P.pos));
  for (const k of [-1, 1]) { const p = o.pos.clone().addScaledVector(o.fwd, -7).addScaledVector(right, k * 1.6); f = { p, v: o.vel.clone().addScaledVector(right, k * rand(34, 52)).addScaledVector(o.up, rand(-26, -10)), l: rand(2.3, 3.2), trail: FX.trail({ w0: 1.3, w1: 8, life: 2.1, a: .8, step: 7, col: [1.1, 1.06, 1] }) }; G.flares.push(f); FX.glow.add(p, o.vel, .1, 4, 8, [12, 8, 4], [5, 2, .6], 1, 0, 0, 1); }
  for (const m of G.missiles) if (m.target === o && m.p.distanceTo(o.pos) < 1700 && Math.random() < s.lure) { m.target = f; if (o === P) HUD.toast('Flares fooled the missile', 1.6); }
  return f;
}
function flyFlares(dt) {
  for (const s of G.salvos) { s.t -= dt; while (s.n > 0 && s.t <= 0 && (s.o === P ? P.alive : !s.o.dead)) flarePair(s); if (s.t <= 0) s.n = 0; } G.salvos = G.salvos.filter(s => s.n > 0);
  for (const f of G.flares) {
    f.l -= dt; f.v.multiplyScalar(Math.exp(-.75 * dt)); f.v.y -= 30 * dt; f.p.addScaledVector(f.v, dt); f.trail.add(f.p, 1); const k = clamp(f.l / .7, .15, 1) * clamp((f.p.distanceTo(camera.position) - 14) / 110, .1, 1);      // dies down at the end, and never blinds the pilot when it passes the camera
    if (Math.random() < dt * 75) FX.glow.add(f.p, f.v, .13, 11 * k, 7 * k, [34 * k, 24 * k, 14 * k], [14 * k, 7 * k, 3 * k], 1, 0, 0, 1);
    if (Math.random() < dt * 22) FX.glow.add(f.p, f.v, .22, 30 * k, 24 * k, [3.4 * k, 1.7 * k, .7 * k], [1.2 * k, .5 * k, .2 * k], 1, 0, 0, 1);
    if (Math.random() < dt * 14 * k) FX.spark(f.p, T3.set(rand(-22, 22), rand(-22, 8), rand(-22, 22)).add(f.v), .5, 1.5, .8);
    if (f.p.y < 1.5) { f.l = 0; FX.puff(f.p, T3.set(0, 14, 0), { dark: 1.3, life: .9, s0: 3, s1: 13, a: .5 }); } else if (f.p.y < 700 && World.ground(f.p.x, f.p.z) > f.p.y) f.l = 0;
    if (f.l <= 0) f.trail.live = false;
  }
  G.flares = G.flares.filter(f => f.l > 0);
}
function launch(p, dir, speed, target, mine) { const g = new THREE.Mesh(Models.missileGeo, Models.missileMat); if (!mine) g.scale.setScalar(1.3); scene.add(g); G.missiles.push({ g, p, d: dir, s: speed, target, mine, l: mine ? 7 : 8, t: 0, trail: FX.trail({ w0: 1.7, w1: 14, life: 3, a: .85, step: 15, col: mine ? [1.05, 1.03, 1] : [1.5, .20, .09] }) });
  for (let i = 0; i < 6; i++) FX.puff(p, dir.clone().multiplyScalar(speed * rand(.35, .8)).add(new V3(rand(-9, 9), rand(-9, 5), rand(-9, 9))), { dark: 1, s0: 2.5, s1: 11, a: .5, life: rand(.7, 1.3) }); }   // raiders' missiles leave red smoke, so they can be seen coming
function endMissile(m) { scene.remove(m.g); m.trail.live = false; m.dead = true; }
function turnTo(f, want, max) { const a = Math.acos(clamp(f.dot(want), -1, 1)); if (a < 1e-4) return a; const k = Math.min(1, max / a), s = Math.sin(a); if (s < 1e-4) { f.x += .01; f.normalize(); return a; } const x = Math.sin((1 - k) * a) / s, y = Math.sin(k * a) / s; f.multiplyScalar(x).addScaledVector(want, y).normalize(); return a; }
const T1 = new V3(), T2 = new V3(), T3 = new V3();
function flyMissiles(dt) {
  for (const m of G.missiles) {
    m.t += dt; m.l -= dt; const top = m.pvp ? 590 : m.mine ? 690 : 455, tg = m.target; m.s += (top - m.s) * damp(2.4, dt); const tp = tg && (tg.pos || tg.p);
    if (tp && !tg.dead && m.t > .18) {
      const d = m.p.distanceTo(tp), v = tg.vel || tg.v; T1.copy(tp).addScaledVector(v, Math.min(d / m.s, 1.3)).sub(m.p).normalize(); const a = turnTo(m.d, T1, (m.pvp ? 1.3 : m.mine ? tg.st === 'break' ? 1.35 : 2.2 : 1.02) * dt);
      if (a > (m.mine && !m.pvp ? 1.7 : 1.35) && d < 650) m.target = null;                                   // overshot: the player out-turned it
      const r = tg === P ? 11 : tg.T ? Math.max(15, tg.T.r + 4) : 14;
      if (d < r + m.s * dt || tg.T && tg.T.big && nearAxis(tg, m.p) < tg.T.r + 8) { if (tg === P) { if (m.pvp) NET.struck(m.from); else hurtPlayer(27, 'A missile got you.'); } else if (tg.T) hurt(tg, 62 * (m.mine ? 1 + .1 * level('power') : 1), m.p, true); FX.explode(m.p.clone(), .55, T2.copy(v).multiplyScalar(.5)); Snd.boom(m.p.distanceTo(P.pos), .7); endMissile(m); continue; }
    }
    m.p.addScaledVector(m.d, m.s * dt); m.g.position.copy(m.p); m.g.quaternion.setFromUnitVectors(T3.set(0, 0, -1), m.d); T2.copy(m.p).addScaledVector(m.d, -2); m.trail.add(T2, 1); if (Math.random() < dt * 60) FX.fire(T2, T3.copy(m.d).multiplyScalar(m.s * .6), .1, 3.4, 1.6, .9);
    if (m.l <= 0 || m.p.y < 1 || World.ground(m.p.x, m.p.z) > m.p.y) { FX.explode(m.p.clone(), .32); Snd.boom(m.p.distanceTo(P.pos), .4); endMissile(m); }
  }
  G.missiles = G.missiles.filter(m => !m.dead);
  flyFlares(dt);
}
function nearAxis(e, p) { T1.subVectors(p, e.pos); const h = e.T.len / 2, t = clamp(T1.dot(e.fwd), -h, h); if (e.T.ship) T1.y -= 12; return T1.addScaledVector(e.fwd, -t).length(); }
function flyBullets(dt) {
  for (const b of G.bullets) {
    b.l -= dt; const n = 3; for (let i = 0; i < n && b.l > 0; i++) {
      b.p.addScaledVector(b.v, dt / n);
      if (b.mine) { for (const e of G.enemies) if (!e.dead && nearAxis(e, b.p) < e.T.r) { b.l = 0; P.hits++; HUD.hits = .14; Snd.tick2(); hurt(e, b.dmg, b.p); FX.hit(b.p, e.vel); break; } }
      else if (!b.show && P.alive && b.p.distanceToSquared(P.pos) < 72) { b.l = 0; FX.hit(b.p, P.vel); hurtPlayer(b.dmg); }
    }
    if (b.p.y < 1.5) { b.l = 0; if (Math.random() < .5) FX.puff(b.p, new V3(0, rand(18, 34), 0), { dark: 1.3, life: .7, s0: 3, s1: 11, grav: 40 }); } else if (b.p.y < 700 && World.ground(b.p.x, b.p.z) > b.p.y) { b.l = 0; FX.puff(b.p, new V3(rand(-8, 8), rand(6, 16), rand(-8, 8)), { dark: .5, life: .8, s0: 3, s1: 12 }); }
  }
  G.bullets = G.bullets.filter(b => b.l > 0);
}

// ---------------------------------------------------------------- raiders
// A real pilot (e.net) is only told about the hit; their own browser takes the damage.
function hurt(e, d, at, big) {
  if (e.dead) return; if (e.net) { if (!big) NET.hit(e, d); return; } e.hp -= d; if (e.hp < e.T.hp * .5 && !e.smoke && !e.T.ship) e.smoke = FX.trail({ w0: 2, w1: 10, life: 1.6, a: .6, step: 9, col: [.22, .2, .2] });
  if (e.st !== 'break' && !e.T.big && e.nerve < 1) { e.st = 'break'; e.tm = rand(1.4, 2.4); e.nerve = rand(3, 5); }
  if (e.hp <= 0) { e.dead = true; G.down++; G.chain = G.chainT > 0 ? G.chain + 1 : 1; G.chainT = 9; const pts = Math.round(e.T.pts * G.mult() / 10) * 10; G.score += pts; earn(Math.round(e.T.pts / 20), e.T.boss ? 2 : 0); dropItem(e); HUD.toast(`${e.T.name} ${e.T.ship ? 'sunk' : 'down'}  +${pts}`);
    const s = e.T.big ? 1.9 : 1; FX.explode(e.pos.clone().addScaledVector(UP, e.T.ship ? 14 : 0), s, e.vel); Snd.boom(e.pos.distanceTo(P.pos), e.T.big ? 1.3 : 1); if (!CALM) FX.shake = Math.min(1.4, FX.shake + clamp(1 - e.pos.distanceTo(P.pos) / 700, 0, 1)); e.fall = e.T.ship ? 9 : e.T.big ? 5 : Math.random() < .5 ? rand(1.3, 2.6) : 0; e.spin = rand(-4, 4); e.boomT = .3; }
}
function shoot(e, dt, muzzle) {                         // short bursts, aimed ahead of the player but not perfectly
  const d = e.pos.distanceTo(P.pos); e.gunT -= dt; if (e.burst > 0) { e.shotT -= dt; while (e.shotT <= 0 && e.burst > 0) { e.shotT += .075; e.burst--; const s = 1050, t = d / s, m = muzzle.clone(), v = P.pos.clone().addScaledVector(P.vel, t * .93).sub(m).normalize(), k = e.T.heavy ? .075 : e.T.big ? .036 : .019; v.x += rand(-k, k); v.y += rand(-k, k); v.z += rand(-k, k); G.bullets.push({ p: m, v: v.multiplyScalar(s), l: 1.5, dmg: e.T.gun }); FX.glow.add(m, e.vel, .06, 5, 7, [24, 7, 3], [9, 2, 1], 1, 0, 0, 1); Snd.gun(d + 500); } }
  else if (e.gunT <= 0 && d < e.T.range && P.alive) { e.burst = Math.floor(rand(6, 11)); e.shotT = 0; e.gunT = rand(...e.T.gap) * (1 + .5 * (craft().stealth || 0)); }
}
// A raider has to hold the player in view to lock on: 1 is locked, and the missile leaves shortly after. Turning away or flares undo it.
function tryMissile(e, dt, ok) {
  if (!e.T.msl) return; e.misT -= dt; const on = e.misT < 2 && ok && P.alive && !G.over && G.missiles.filter(m => !m.mine).length < 2; e.aim = clamp((e.aim || 0) + (on ? dt / 1.3 : -dt * .6), 0, 1.5); if (!on || e.misT > 0 || e.aim < 1.5) return;
  e.aim = 0; e.misT = rand(...e.T.msl) * (1 + .6 * (craft().stealth || 0)); const m = e.pos.clone().addScaledVector(e.fwd, 8); if (e.T.ship) m.y += 24; launch(m, e.T.ship ? new V3().subVectors(P.pos, m).normalize().addScaledVector(UP, .8).normalize() : e.fwd.clone(), e.T.ship ? 150 : e.T.spd, P, false); Snd.missile(e.pos.distanceTo(P.pos));
  if (e.T.pair) { e.second = !e.second; if (e.second) { e.aim = 1; e.misT = .7; } }                     // Eclipse fires twice from one lock
}
// Who is locking on to the player. 1: trying to, 2: locked.
function marked(dt) {
  const was = G.mark.n, by = P.alive && !G.over ? G.enemies.filter(e => !e.dead && lockOf(e)) : []; G.mark = { n: by.reduce((n, e) => Math.max(n, lockOf(e)), 0), by };
  if (G.mark.n === 2 && was < 2) buzz(60); G.markT = G.mark.n > was ? 0 : (G.markT || 0) - dt; if (G.mark.n && P.threat > 1e8 && P.pull < 2 && G.markT <= 0) { G.markT = G.mark.n > 1 ? .2 : .55; Snd.marked(G.mark.n > 1); }
}
const lockOf = e => e.net ? e.net.lock && secs() - e.net.lockAt < 2.5 ? e.net.lock : 0 : e.aim >= 1 ? 2 : e.aim > .2 ? 1 : 0;
function flyFighter(e, dt) {
  const to = T1.subVectors(P.pos, e.pos), d = to.length(); to.divideScalar(d || 1); const facing = e.fwd.dot(to), tailed = -P.fwd.dot(to) > .95 && d < 1000 && e.fwd.dot(P.fwd) > .1, threat = G.missiles.some(m => m.mine && m.target === e && m.p.distanceTo(e.pos) < 850);
  e.tm -= dt; e.nerve -= dt;
  if ((threat || tailed && e.nerve <= 0) && e.st !== 'break') { e.st = 'break'; e.tm = rand(1.5, 2.8); e.nerve = rand(2.5, 5); e.dodge = rand(TAU); if (e.T.dodge && threat) for (const m of G.missiles) if (m.mine && m.target === e && Math.random() < e.T.dodge) m.target = popFlares(e, 4, 0); }
  if (e.tm <= 0) { const busy = G.enemies.filter(o => o !== e && !o.dead && o.st === 'engage' && !o.T.big).length; e.st = busy < (SORTIES[G.sortie].endless ? 2 + (G.wave / 4 | 0) : G.sortie === 4 ? 3 : 2) ? 'engage' : 'orbit'; e.tm = rand(5, 10); }
  const w = e.want; let spd = e.T.spd;
  if (e.st === 'engage') { w.copy(to).multiplyScalar(d).addScaledVector(P.vel, Math.min(d / 1100, .75)).normalize(); if (d < 230) { e.st = 'extend'; e.tm = rand(2, 3.6); e.out = e.fwd.clone().add(new V3(rand(-.7, .7), rand(-.05, .4), rand(-.7, .7))).normalize(); } if (facing > .9 && d < 650) spd = clamp(P.speed * .96, 110, e.T.spd * 1.12); }
  else if (e.st === 'break') { w.crossVectors(to, UP).normalize().multiplyScalar(Math.cos(e.dodge) > 0 ? 1 : -1).addScaledVector(UP, Math.sin(e.dodge + G.t * 1.4) * .55).addScaledVector(e.fwd, .25).normalize(); spd *= 1.12; }
  else if (e.st === 'extend') { w.copy(e.out || e.fwd); spd *= 1.15; }
  else { const a = Math.atan2(-to.x, -to.z) + .7; w.set(P.pos.x + Math.sin(a) * 1500, P.pos.y + 180, P.pos.z + Math.cos(a) * 1500).sub(e.pos).normalize(); }
  // stay clear of rock, water, the ceiling and each other
  let floor = 0; for (const k of [120, 300, 520]) floor = Math.max(floor, World.ground(e.pos.x + e.fwd.x * k, e.pos.z + e.fwd.z * k) + 85 - (e.pos.y + e.fwd.y * k)); let turn = e.T.turn; if (floor > 0) { w.y = Math.max(w.y, 0) + clamp(floor / 90, .4, 2.2); w.normalize(); turn *= 1.9; } if (e.pos.y > 2300) { w.y = Math.min(w.y, -.2); w.normalize(); }
  for (const o of G.enemies) if (o !== e && !o.dead && o.pos.distanceToSquared(e.pos) < 4900) w.addScaledVector(T2.subVectors(e.pos, o.pos).normalize(), .7).normalize();
  T3.copy(e.fwd); turnTo(e.fwd, w, turn * dt); const pull = T2.subVectors(e.fwd, T3).multiplyScalar(1.7 / Math.max(dt, .001)); e.up.lerp(T3.copy(UP).multiplyScalar(.65).add(pull).normalize(), damp(4, dt)).normalize();
  e.v = (e.v || e.T.spd) + (spd - (e.v || e.T.spd)) * damp(1.2, dt); e.vel.copy(e.fwd).multiplyScalar(e.v); e.pos.addScaledVector(e.vel, dt);
  if (e.st === 'engage' && facing > .982 || e.burst > 0) shoot(e, dt, T2.copy(e.pos).addScaledVector(e.fwd, 10)); tryMissile(e, dt, facing > .8 && d > 500 && d < 3000);
  if (World.ground(e.pos.x, e.pos.z) > e.pos.y) hurt(e, 999, e.pos);
}
function flyEnemies(dt) {
  G.closest = 0;
  for (const e of G.enemies) {
    if (e.net) { NET.fly(e, dt); continue; }
    if (e.dead) {
      e.fall -= dt; e.boomT -= dt;
      if (e.T.ship) { e.sink = (e.sink || 0) + dt; e.g.position.set(e.pos.x, -e.sink * 3.2, e.pos.z); e.g.rotation.set(e.sink * .035, e.yaw, e.sink * .05); if (Math.random() < dt * 22) FX.puff(e.pos.clone().add(new V3(rand(-9, 9), 14, 0)).addScaledVector(e.fwd, rand(-50, 50)), new V3(rand(-4, 4), rand(16, 30), rand(-4, 4)), { dark: .13, life: 3.4, s0: 10, s1: 52, a: .75 }); if (Math.random() < dt * 9) FX.fire(e.pos.clone().add(new V3(rand(-7, 7), 16 - e.sink * 2.5, 0)).addScaledVector(e.fwd, rand(-40, 40)), new V3(0, 14, 0), .7, 9, 22); }
      else { e.vel.y -= 55 * dt; e.pos.addScaledVector(e.vel, dt); T1.copy(e.vel).normalize(); turnTo(e.fwd, T1, dt); e.up.applyAxisAngle(e.fwd, e.spin * dt * (e.T.big ? .12 : 1)); pose(e); if (Math.random() < dt * 60) { FX.fire(e.pos, e.vel.clone().multiplyScalar(.6), .4, 9, 3); FX.puff(e.pos, e.vel.clone().multiplyScalar(.4), { dark: .12, s0: 6, s1: 25, life: 2.2, a: .7 }); } if (e.T.big && e.boomT <= 0) { e.boomT = rand(.4, .8); FX.explode(e.pos.clone().addScaledVector(e.fwd, rand(-20, 20)), .8, e.vel); }
        if (e.fall <= 0 || e.pos.y < 3 || World.ground(e.pos.x, e.pos.z) > e.pos.y) { if (e.pos.y < 6) FX.splash(e.pos.clone().setY(2), 1.6); FX.explode(e.pos.clone(), e.T.big ? 1.8 : 1.05, e.vel.clone().multiplyScalar(.3)); Snd.boom(e.pos.distanceTo(P.pos)); e.gone = true; } }
      if (e.T.ship && e.fall <= 0) e.gone = true; if (e.gone) removeEnemy(e); continue;
    }
    if (e.T.ship) { e.pos.addScaledVector(e.vel, dt); e.g.position.set(e.pos.x, Math.sin(G.t * .8 + e.dodge) * .9, e.pos.z); e.g.rotation.set(Math.sin(G.t * .7 + e.dodge) * .012, e.yaw, Math.sin(G.t * .55) * .022); const d = e.pos.distanceTo(P.pos); shoot(e, dt, T2.copy(e.pos).addScaledVector(UP, 21).addScaledVector(e.fwd, e.burst % 2 ? 44 : -58)); tryMissile(e, dt, d < 3000 && d > 700 && P.pos.y > 60); if (Math.random() < dt * 5) FX.puff(e.pos.clone().addScaledVector(e.fwd, -78).setY(2), new V3(rand(-4, 4), 5, rand(-4, 4)), { dark: 1.2, life: 2.6, s0: 8, s1: 26, a: .4, grav: 4 }); }
    else if (e.T.heavy) {
      const goal = G.carrier ? G.carrier.pos : T3.copy(P.pos); T1.set(wrapd(goal.x - e.pos.x), 0, wrapd(goal.z - e.pos.z)); const d = T1.length(); T1.divideScalar(d || 1); if (G.carrier || d > 1500) turnTo(e.fwd, T1, e.T.turn * dt); e.fwd.y = 0; e.fwd.normalize(); e.vel.copy(e.fwd).multiplyScalar(e.T.spd); e.pos.addScaledVector(e.vel, dt); e.up.copy(UP); shoot(e, dt, T2.copy(e.pos).addScaledVector(UP, (e.burst % 2 ? 4 : -3) * (e.T.scale || 1)).addScaledVector(e.fwd, (e.burst % 2 ? 6 : -20) * (e.T.scale || 1))); if (e.T.msl) { const r = e.pos.distanceTo(P.pos); tryMissile(e, dt, r > 600 && r < 2800); }
      if (G.carrier) { G.closest = Math.max(G.closest, 1 - (d - 450) / 6900); if (d < 450 && !G.over) { FX.explode(G.carrier.pos.clone().setY(20), 2.6); Snd.boom(600, 1.4); finish(false, 'A bomber reached Halcyon.'); } }
    } else flyFighter(e, dt);
    // keep everyone on the near side of the wrapped world
    const x = P.pos.x + wrapd(e.pos.x - P.pos.x), z = P.pos.z + wrapd(e.pos.z - P.pos.z); if (Math.abs(x - e.pos.x) > 1 || Math.abs(z - e.pos.z) > 1) { e.pos.x = x; e.pos.z = z; e.trail && e.trail.cut(); }
    if (!e.T.ship) pose(e);
  }
  G.enemies = G.enemies.filter(e => !e.gone);
}
function pose(e) { ma.lookAt(T1.set(0, 0, 0), e.fwd, e.up); e.g.quaternion.setFromRotationMatrix(ma); e.g.position.copy(e.pos); T2.copy(e.pos).addScaledVector(e.fwd, -e.T.len * .5); if (!e.dead) e.trail.add(T2, .8); if (e.smoke) e.smoke.add(T2, 1); Models.flame(e.j, e.dead ? .05 : e.st === 'break' || e.st === 'extend' ? 1.3 : .6, G.t + e.dodge); }

// ---------------------------------------------------------------- how a sortie ends
function finish(win, why) { if (G.over) return; G.over = win ? 2.8 : 2.4; G.won = win; G.why = why; if (win && !CALM) G.slow = .32; Snd.level = 0; const id = G.flight; if (win) setTimeout(() => { if (G.screen === 'play' && G.flight === id) HUD.radio('Magpie', pick(SORTIES[G.sortie].gates ? ['Every ring. Lovely flying, Kestrel One.', 'That is the course done. Come home.'] : SORTIES[G.sortie].time ? ['Time is up, and you are still here. Come home, Kestrel One.', 'You held them. Drinks are on Halcyon.'] : G.enemies.some(e => !e.dead) ? ['That is the job done. Come home, Kestrel One.', 'That will do. Leave the rest and come home.'] : ['Clean sky. Come home, Kestrel One.', 'That is the last of them. Lovely flying.', 'Strait is clear. Drinks are on Halcyon.'])); }, 700); }
function debrief() {
  if (SORTIES[G.sortie].free) {
    $('resT').textContent = 'Flight over'; $('resP').textContent = G.why; $('wings').innerHTML = ''; $('stats').innerHTML = [['Time in the air', mmss(G.t)], ['Coins earned', G.gotCoins.toLocaleString()], ['Diamonds earned', G.gotGems]].map(([a, v]) => `<dt>${a}</dt><dd>${v}</dd>`).join('');
    $('resF').innerHTML = '<button class="go" id="r-again">Fly again</button><button class="ghost" id="r-menu">Free mode</button>'; $('r-again').onclick = () => start(FREE); $('r-menu').onclick = toMenu; show('result'); return;
  }
  const S = SORTIES[G.sortie], acc = P.shots ? P.hits / P.shots : 0, story = S.chapter !== undefined, first = story && G.won && !cleared(G.sortie), fast = S.time ? G.down >= S.downs : G.t < S.par, tough = G.taken <= 50; let wings = 0; if (S.endless) wings = G.wave > 9 ? 3 : G.wave > 6 ? 2 : G.wave > 3 ? 1 : 0; else if (G.won) wings = 1 + (fast ? 1 : 0) + (tough ? 1 : 0);
  if (G.won) G.score += (S.time ? 0 : Math.max(0, Math.round((S.par - G.t) * 5 / 10) * 10)) + Math.round(P.hp) * 5;
  const b = BEST[S.id] || { score: 0, wings: 0 }, fresh = G.score > b.score && (G.won || S.endless); if (G.won || S.endless) BEST[S.id] = { score: Math.max(b.score, G.score), wings: Math.max(b.wings, wings) }; store.set('best', BEST);
  if (G.won) earn(50 + 25 * wings, 0); if (first) earn(S.prize, S.boss ? 5 : 0); if (wings > b.wings) earn(0, wings - b.wings);      // a diamond for every new pair of wings
  $('resT').textContent = G.won ? (story ? S.boss ? `Chapter ${S.chapter + 1} complete` : 'Level complete' : 'Sortie complete') : S.endless ? `Wave ${G.wave} reached` : story ? 'Level failed' : 'Sortie failed'; $('resP').textContent = G.won ? first ? `${S.name} is done. ${S.boss && S.chapter === CHAPTERS.length - 1 ? 'The strait is yours.' : S.boss ? 'A new chapter is open.' : 'The next level is open.'}` : `${S.name} is done.` : G.why; $('wings').innerHTML = wingRow(wings);
  const t = `${Math.floor(G.t / 60)}:${String(Math.floor(G.t % 60)).padStart(2, '0')}`, par = mmss(S.par || 0), rows = [['Score', G.score.toLocaleString() + (fresh ? ' (best yet)' : ''), 1], ['Best', (BEST[S.id]?.score || 0).toLocaleString()], ['Raiders down', G.down], ['Gun accuracy', Math.round(acc * 100) + '%'], [S.endless || S.time ? 'Time' : `Time (second wings under ${par})`, t]]; if (S.time) rows.find(r => r[0] === 'Raiders down')[0] = `Raiders down (second wings at ${S.downs})`; if (!S.endless) rows.push(['Damage taken (third wings at 50 or less)', Math.round(G.taken)]); rows.splice(2, 0, ['Coins earned', G.gotCoins.toLocaleString()], ['Diamonds earned', G.gotGems]);
  $('stats').innerHTML = rows.map(([a, v, big]) => `<dt>${a}</dt><dd${big ? ' class="big"' : ''}>${v}</dd>`).join('');
  const more = G.won && (story ? G.sortie < SORTIES.length - 1 : G.sortie < 5); $('resF').innerHTML = `${more ? `<button class="go" id="r-next">${story ? S.boss ? 'Next chapter' : 'Next level' : 'Next sortie'}</button>` : ''}<button class="${more ? 'ghost' : 'go'}" id="r-again">Fly it again</button><button class="ghost" id="r-menu">${story ? 'Chapters' : 'Free mode'}</button>`;
  if (more) $('r-next').onclick = () => start(G.sortie + 1); $('r-again').onclick = () => start(G.sortie); $('r-menu').onclick = toMenu; show('result'); Snd.fanfare(G.won || wings > 0); (more ? $('r-next') : $('r-again')).focus({ preventScroll: true });
}

// ---------------------------------------------------------------- camera
const PAGES = ['menu', 'chapters', 'free', 'online', 'hangar', 'shop', 'account'];
function flyCamera(dt) {
  if (PAGES.includes(G.screen) || G.screen === 'result' && P.alive || G.screen === 'options' && !G.paused) {      // slow orbit for the menu, with the jet kept clear of the panel
    cam.t += dt * (CALM ? 0 : 1); const a = 2.45 + Math.sin(cam.t * .11) * .75, r = (23 + Math.sin(cam.t * .17) * 3) * clamp(my.J.L / 9.8, 1, 1.45); T1.set(Math.sin(a) * r, 2.6 + Math.sin(cam.t * .13) * 3.6, Math.cos(a) * r).applyAxisAngle(UP, P.yaw); camera.position.copy(P.pos).add(T1); camera.up.copy(UP); camera.lookAt(P.pos); camera.fov = 48; view(true);
  } else {
    view(false); const lead = damp(6.2, dt);
    if (OPT.flight === 'full') qa.copy(P.q); else qa.setFromEuler(ea.set(P.pitch, P.yaw, P.bank * .30, 'YXZ')); if (P.alive) cam.q.slerp(qa, lead);
    const wide = clamp(HUD.h / HUD.w, 1, 1.7), fov = (60 + (CALM ? 0 : P.boost * 13) + clamp((P.speed - 190) / 40, -3, 4)) * (.86 + .14 * wide); cam.fov += (fov - cam.fov) * damp(5, dt); camera.fov = cam.fov;
    if (P.alive) { if (cam.view) { camera.position.copy(P.pos).addScaledVector(P.fwd, 9); camera.quaternion.copy(P.q); } else { const back = 1 + (wide - 1) * .55; T1.set(0, 5.9 * back, 24.5 * back + P.boost * 3).applyQuaternion(cam.q); camera.position.copy(P.pos).add(T1); camera.quaternion.copy(cam.q); T2.set(-.035, 0, 0); qa.setFromEuler(ea.set(-.055, 0, 0)); camera.quaternion.multiply(qa); } }
    else { camera.position.addScaledVector(P.vel, dt * .12); camera.position.y += dt * 9; T1.copy(P.pos); ma.lookAt(camera.position, T1, UP); qa.setFromRotationMatrix(ma); camera.quaternion.slerp(qa, damp(3, dt)); }
    FX.shake = Math.max(0, FX.shake - dt * 2.1); const s = (CALM ? 0 : FX.shake * FX.shake * .9 + P.boost * .055) * (P.alive ? 1 : .4); camera.position.x += rand(-s, s); camera.position.y += rand(-s, s); camera.position.z += rand(-s, s); camera.position.y = Math.max(camera.position.y, 5, World.ground(camera.position.x, camera.position.z) + 4);
  }
  my.g.visible = P.alive && !(cam.view && G.screen === 'play'); my.flames.visible = my.g.visible; if (my.bub && !my.g.visible) my.bub.visible = false; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
function view(shifted) { const w = HUD.w, h = HUD.h, narrow = w <= 620; if (shifted) camera.setViewOffset(w, h, narrow ? 0 : Math.min(480, w * .55) * .5, narrow ? h * .34 : 0, w, h); else camera.clearViewOffset(); }

// ---------------------------------------------------------------- one step of the world
function step(dt, c) {
  if (G.screen === 'play') {
    const s = dt * G.slow; G.slow += (1 - G.slow) * damp(G.over && G.won ? .35 : 3, dt); if (!G.over) G.t += dt; G.chainT -= dt; if (G.chainT <= 0) G.chain = 0;
    if (P.alive) { flyPlayer(s, c); if (!G.over || G.won) weapons(s, c); } flyEnemies(s); marked(s); flyMissiles(s); flyBullets(s); flyLoot(s);
    if (G.net) NET.step(s); else if (SORTIES[G.sortie].free && !G.over) G.trailsLeft = Math.max(G.trailsLeft, 2);
    else if (!G.over) {
      const S = SORTIES[G.sortie], left = G.enemies.filter(e => !e.dead && e.goal).length; if (S.gates) { flyGates(); if (!G.gates.length) finish(true); else if (G.t > S.limit) finish(false, 'The clock ran out.'); } else if (S.time) { if (G.t >= S.time) finish(true); else if (left < 2 && G.enemies.length < 4) nextWave(); } else if (!left && !nextWave()) finish(true);
    } else { G.over -= dt; if (G.over < .55) Post.fadeOut(2.2); if (G.over <= 0) { debrief(); Post.fadeIn(1.2); clearField(); FX.shake = 0; if (!P.alive) { resetPlayer(); P.pos.y = 700; } } }
    if (P.threat < 1e8 && !G.shot) buzz([70, 50, 70]); G.shot = P.threat < 1e8;
    G.warnT = (G.warnT || 0) - dt; if (P.threat < 1e8 && P.alive && G.warnT <= 0) { G.warnT = clamp(P.threat / 3600, .11, .42); Snd.warn(G.flip = !G.flip); }
    P.pullT = (P.pullT || 0) - dt; if (P.pull && P.alive && !G.over && P.pullT <= 0) { P.pullT = P.pull > 1 ? .34 : .62; Snd.pull(P.pull > 1); }
    P.alarmT -= dt; if (P.hp < 25 && P.alive && !G.over && P.threat > 1e8 && !P.pull && P.alarmT <= 0) { P.alarmT = 1.5; Snd.alarm(); } Snd.level = G.over ? 0 : P.threat < 1e8 || G.enemies.some(e => !e.dead && e.pos.distanceTo(P.pos) < 1300) ? 2 : 1;
    Post.drain += ((P.hp < 35 && P.alive ? .6 : P.alive ? 0 : .85) - Post.drain) * damp(1.5, dt);
    if (Math.abs(P.pos.x) > HALF || Math.abs(P.pos.z) > HALF) shiftWorld(-W * Math.round(P.pos.x / W), -W * Math.round(P.pos.z / W)); return s;
  }
  // behind the menus the jet cruises on its own, weaving clear of the rock
  let ahead = 0; for (const k of [150, 420, 800, 1200]) ahead = Math.max(ahead, World.ground(P.pos.x + P.fwd.x * k, P.pos.z + P.fwd.z * k)); const t = performance.now() / 1000; P.shield = P.glow = P.mend = 0; flyPlayer(dt, { x: Math.sin(t * .19) * .30, y: clamp((Math.max(430, ahead + 130) - P.pos.y) / 260 - P.pitch * 1.6, -.5, .8), gun: false }); P.hp = 100; my.stores.forEach(m => { m.visible = true; }); Post.drain += (0 - Post.drain) * damp(2, dt); flyEnemies(dt); flyMissiles(dt); flyBullets(dt);
  if (Math.abs(P.pos.x) > HALF || Math.abs(P.pos.z) > HALF) shiftWorld(-W * Math.round(P.pos.x / W), -W * Math.round(P.pos.z / W)); return dt;
}
function shiftWorld(x, z) { const mv = v => { v.x += x; v.z += z; }; mv(P.pos); mv(my.g.position); mv(my.flames.position); if (my.bub) mv(my.bub.position); mv(camera.position); mv(Post.prevCam); for (const e of G.enemies) { mv(e.pos); mv(e.g.position); e.j && mv(e.j.flames.position); e.bub && mv(e.bub.position); } if (G.carrier) mv(G.carrier.pos); for (const m of G.missiles) { mv(m.p); mv(m.g.position); } for (const b of G.bullets) mv(b.p); for (const f of G.flares) mv(f.p); for (const l of G.loot) { mv(l.pos); mv(l.g.position); } for (const q of G.gates) { mv(q.pos); mv(q.g.position); } FX.shift(x, z); }

const BACK = { hangar: () => closeHangar(), shop: () => closeShop(), free: () => show('menu'), chapters: () => show('menu'), account: () => show('menu'), options: () => show('menu'), online: () => { if (!NET.on && !NET.busy) show('menu'); } };      // what Escape and the phone's Back do on a page
let last = 0, slowN = 0, beat = 1 / 60;
// The screen's own rhythm, measured with nothing to draw, so a 30 Hz display is not mistaken for a slow one.
async function measureBeat() { const v = []; let t = 0; await new Promise(done => { const f = n => { if (t) v.push(n - t); t = n; v.length < 14 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); setTimeout(done, 900); }); v.sort((a, b) => a - b); if (v.length) beat = clamp(v[v.length >> 2] / 1000, 1 / 144, .034); }
function frame(now) {
  requestAnimationFrame(frame); const real = (now - last) / 1000; last = now; if (real <= 0) return; run(Math.min(real, .05)); tune(real);
}
function run(dt) {
  const c = Input.read(OPT, dt); if (G.screen === 'play' && c.pause) { pause(); return; } if (G.screen === 'options' && c.pause && G.paused) { resume(); return; } if (c.pause && BACK[G.screen]) { BACK[G.screen](); return; } if (c.view && G.screen === 'play') cam.view ^= 1;
  const still = G.paused, s = still ? 0 : step(dt, c); if (!still) flyCamera(s || dt); Post.boost = still ? 0 : P.boost * (P.alive ? 1 : 0); Post.hurt = Math.max(0, Post.hurt - dt * 1.3);
  if (G.carrier) { G.carrier.g.position.set(P.pos.x + wrapd(G.carrier.pos.x - P.pos.x), Math.sin(G.t * .5) * .5, P.pos.z + wrapd(G.carrier.pos.z - P.pos.z)); }
  World.update(World.time = (World.time || 0) + s, camera, P.pos, P.pos); FX.update(s, camera, P.alive ? P.vel : T1.copy(P.vel).multiplyScalar(.12), G.bullets); Post.render(scene, fxScene, camera, still ? 0 : dt); Snd.engine(!still && P.alive && G.screen === 'play', clamp((P.speed - 100) / 230, 0, 1), P.boost);
  HUD.draw(dt, G, P, camera); if (G.screen === 'play') HUD.panels(G, P);
}
function tune(real) {                                   // drop a quality step when frames run long, only in automatic mode
  if (OPT.quality !== 'auto' || document.hidden || real > .4 || G.busy) return; slowN = real > Math.max(.0245, beat * 1.4) ? slowN + 1 : Math.max(0, slowN - 1.5); if (slowN < 50) return; slowN = 0;
  if (Post.level === 'high') Post.setQuality('medium'); else if (Post.level === 'medium') Post.setQuality('low'); else if (Post.scale > .6) { Post.scale = Math.max(.6, Post.scale - .15); Post.resize(Post.cw, Post.ch); }
}

// ---------------------------------------------------------------- menus
const WING = '<svg viewBox="0 0 74 40" aria-hidden="true"><path fill="currentColor" d="M37 14 30 6 0 0l8 9-3 1 9 7-2 2 11 5-1 3 10-1 5 12 5-12 10 1-1-3 11-5-2-2 9-7-3-1 8-9-30 6z"/></svg>';
const wingRow = n => `<span class="w" role="img" aria-label="${n} of 3 wings">${[0, 1, 2].map(i => i < n ? WING.replace('<svg', '<svg class="on"') : WING).join('')}</span>`;
// Every page below the menu is a step of history, taken with the tap that opens it, and Back goes up one page. A step added while
// Back itself is handled is no help: browsers skip steps that were made without a tap.
const DEEP = { chapters: 1, free: 1, online: 1, options: 1, hangar: 1, account: 1, shop: 2, play: 2, result: 1 }, steps = () => history.state && history.state.fly || 0; let deep = steps(), mark = location.hash;
function dig(n) { try { for (let k = steps(); k < n; k++) history.pushState({ fly: k + 1 }, ''); } catch (_) {} deep = steps(); mark = location.hash; }
function wentBack() {
  const up = steps() < deep && location.hash === mark; deep = steps(); mark = location.hash; if (!up) return;      // Forward, or a link to a room or a code
  if (G.screen === 'play') pause(); else if (G.screen === 'result') toMenu(); else if (G.screen === 'options' && G.paused) resume(); else if (BACK[G.screen]) BACK[G.screen](); dig(DEEP[G.screen] || 0);
}
const OPENER = { chapters: 'm-chapters', free: 'm-free', online: 'm-online', options: 'optB', hangar: 'purse', shop: 'purse', account: 'acct' };      // the menu button that leads to each page
function show(s) { const was = G.screen; G.screen = s; document.body.dataset.screen = s === 'options' && !G.paused ? 'options' : s; $('options').hidden = s !== 'options'; $('result').hidden = s !== 'result'; $('hangar').hidden = s !== 'hangar'; if (s === 'menu') drawModes(); if (s === 'free') drawMenu(); if (s === 'chapters') drawChapters(); if (s === 'online') NET.page(); Input.release(); dig(DEEP[s] || 0); if (s === 'menu' && OPENER[was]) $(OPENER[was]).focus({ preventScroll: true }); }
function drawModes() { $('purse').innerHTML = purseHTML() + '<em>Hangar</em>'; }
function drawMenu() {
  if (SORTIES[G.sortie].net || G.sortie >= FIRST) G.sortie = FREE;
  $('list').innerHTML = SHOWN.map(i => [SORTIES[i], i]).map(([s, i]) => `<button role="radio" aria-checked="${i === G.sortie}" data-i="${i}"><span>${s.name}<small>${s.sub}</small></span>${s.free ? '' : wingRow(BEST[s.id]?.wings || 0)}</button>`).join('');
  $('list').querySelectorAll('button').forEach(b => { b.onclick = () => { G.sortie = +b.dataset.i; Snd.init(); Snd.click(); drawMenu(); $('list').children[SHOWN.indexOf(G.sortie)].focus({ preventScroll: true }); }; b.ondblclick = () => start(G.sortie); });
  const S = SORTIES[G.sortie], b = BEST[S.id]; $('f-sky').hidden = !S.free; $('f-light').value = S.light; $('f-land').value = S.land || 'green'; $('brief').textContent = S.brief + (b ? ` Your best: ${b.score.toLocaleString()}.` : ''); preview(S, 'free');
}
function toMenu() { const page = G.net ? 'online' : SORTIES[G.sortie].chapter !== undefined ? 'chapters' : 'free'; if (G.net) NET.leave(); G.paused = false; clearField(); if (!P.alive) resetPlayer(); P.pos.y = Math.max(P.pos.y, 480); P.speed = 190; P.bank = 0; P.boost = 0; if (OPT.flight === 'full') { P.pitch = 0; P.q.setFromEuler(ea.set(0, P.yaw, 0)); } Post.fadeIn(1.4); show(page); if (page === 'online') NET.say(''); Snd.level = 0; $({ chapters: 'c-fly', free: 'fly', online: 'n-quick' }[page]).focus({ preventScroll: true }); }
function keysHelp() { const t = Input.touch, k = t ? [['Thumb area', 'Drag to steer'], ['Speed lever', 'Slide up for faster, down for slower. It stays put'], ['Fire', 'Hold for guns. The ring shows heat'], ['Missile', 'Tap once the ring is full'], ['Boost', 'Hold for the afterburner'], ['Brake', 'Hold to slow down and turn tighter'], ['Flares', 'Break a lock, or fool a missile. The button flashes when you need them'], ['Target', 'Next raider'], ['Cross and shield', 'Use a repair kit or a shield']] : [['Mouse, arrows or WASD', 'Steer'], ['Left click or Space', 'Guns'], ['Right click or E', 'Missile, once locked.'], ['Shift', 'Afterburner'], ['Mouse wheel, or Z and X', 'Speed: slower and faster'], ['Q or B', 'Brake, for tighter turns'], ['F', 'Flares: break a lock or fool a missile'], ['1 and 2', 'Repair kit, shield'], ['R', 'Next target'], ['V', 'Nose view'], ['P or Esc', 'Pause']]; $('keys').innerHTML = k.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); }
function options() { keysHelp(); $('optT').textContent = G.paused ? (G.net ? 'Out of the fight' : 'Paused') : 'Controls and options'; $('optN').hidden = !(G.paused && G.net); if (G.paused && G.net) $('optN').firstElementChild.textContent = NET.pub ? 'The battle goes on without you. You come back in a new spot.' : `Room ${NET.room}. The battle goes on without you. You come back in a new spot.`; $('n-share2').hidden = NET.pub;
  $('optF').innerHTML = G.paused && G.net ? '<button class="go" id="p-go">Carry on</button><button class="ghost" id="p-quit">Leave the battle</button>' : G.paused ? '<button class="go" id="p-go">Carry on</button><button class="ghost" id="p-again">Start again</button><button class="ghost" id="p-quit">' + (G.sortie >= FIRST ? 'Chapters' : 'Free mode') + '</button>' : '<button class="go" id="p-back">Done</button>'; if (G.paused) { $('p-go').onclick = resume; if ($('p-again')) $('p-again').onclick = () => { G.paused = false; start(G.sortie); }; $('p-quit').onclick = toMenu; } else $('p-back').onclick = () => show('menu'); show('options'); $('optF').firstElementChild.focus({ preventScroll: true }); }
function pause() { if (G.screen !== 'play' || G.over) return; G.paused = true; if (G.net) NET.state(false); Snd.click(); options(); }
function resume() { Snd.init(); G.paused = false; Snd.click(); show('play'); HUD.resize(HUD.w, HUD.h); last = performance.now(); if (G.net) NET.resumed(); }
function bindOptions() {
  for (const k in OPT) { const e = $('o-' + k); if (!e) continue; if (e.type === 'checkbox') e.checked = OPT[k]; else e.value = OPT[k]; e.onchange = () => { OPT[k] = e.type === 'checkbox' ? e.checked : e.value; store.set('options', OPT); apply(k); }; }
  // The phone draws a drop-down list its own way up, sideways to a turned game, so there a tap moves to the next choice instead.
  for (const s of document.querySelectorAll('.sheet label select')) s.parentNode.addEventListener('click', e => { if (!TURNED.matches) return; e.preventDefault(); s.selectedIndex = (s.selectedIndex + 1) % s.options.length; s.onchange(); Snd.click(); });
}
function layoutPad() { document.body.classList.toggle('swap', !!OPT.swap); $('fire').style.setProperty('--k', { small: .85, large: 1.18 }[OPT.size] || 1); }
async function fullScreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (Input.touch && screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape').catch(() => {}); } } catch (_) {} }
function apply(k) { if (k === 'swap' || k === 'size') layoutPad(); if (k === 'buzz') buzz(30); if (k === 'quality') Post.setQuality(OPT.quality === 'auto' ? (Input.touch ? 'medium' : 'high') : OPT.quality); if (k === 'blur') Post.blur = OPT.blur && !CALM; if (k === 'sfx' || k === 'music') { Snd.init(); Snd.set(OPT.sfx, OPT.music); } if (k === 'flight' && OPT.flight === 'assist') { ea.setFromQuaternion(P.q, 'YXZ'); P.yaw = ea.y; P.pitch = clamp(ea.x, -1.2, 1.2); P.bank = 0; } }

async function boot(saved) {
  const bar = v => { $('loadB').style.transform = `scaleX(${v})`; };
  try {
    if (!window.THREE) throw new Error('The 3D library did not load. Check the connection and reload.');
    renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    if (!renderer.capabilities.isWebGL2 || !renderer.extensions.has('EXT_color_buffer_float')) throw new Error('This game needs WebGL 2 with HDR render targets, which this browser or graphics card does not offer.');
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping;
    scene = new THREE.Scene(); fxScene = new THREE.Scene(); scene.fog = fxScene.fog = new THREE.Fog(0xffffff, 1, 9000); camera = new THREE.PerspectiveCamera(60, 1, 1.5, 9400); scene.add(camera);
    HUD.init(); Input.init($('stage')); await tickle(); await World.build(renderer, scene, bar); $('loadP').textContent = 'Building the clouds'; await tickle(); Post.init(renderer); Post.setQuality(OPT.quality === 'auto' ? (Input.touch ? 'medium' : 'high') : OPT.quality); Post.blur = OPT.blur && !CALM; bar(.88); await tickle();
    FX.init(fxScene); FX.lamp.visible = Post.level === 'high'; scene.add(FX.lamp); loadPurse(); my = Models.jet('kestrel', fxScene, true); my.kind = 'kestrel'; my.vap = my.tips.map(() => FX.trail({ w0: .22, w1: 1.7, life: .8, a: .42, step: 4, near: 4 })); my.vap.forEach(t => { t.keep = true; }); scene.add(my.g); setJet(PURSE.jet);
    const fit = () => { const w = $('stage').clientWidth || 1, h = $('stage').clientHeight || 1; HUD.resize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); Post.resize(w, h); }; fit(); new ResizeObserver(fit).observe($('stage'));
    if (!navigator.vibrate) $('o-buzz').parentNode.remove(); bindOptions(); layoutPad();
    $('o-full').hidden = !document.fullscreenEnabled || navigator.maxTouchPoints > 1 && /iPad|iPhone|Macintosh/.test(navigator.userAgent);      // there, steering down would leave full screen
    $('o-full').onclick = fullScreen; document.addEventListener('fullscreenchange', () => { $('o-full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; if (!document.fullscreenElement) pause(); }); Snd.sfx = OPT.sfx; Snd.music = OPT.music; $('fly').onclick = () => start(G.sortie); $('m-free').onclick = () => { Snd.init(); Snd.click(); show('free'); $('fly').focus({ preventScroll: true }); }; $('m-chapters').onclick = () => { Snd.init(); Snd.click(); G.sortie = upNext(); show('chapters'); $('c-fly').focus({ preventScroll: true }); }; $('c-fly').onclick = () => start(G.sortie); $('c-back').onclick = () => { Snd.click(); show('menu'); }; $('f-land').onchange = () => { SORTIES[FREE].land = $('f-land').value; drawMenu(); }; $('m-online').onclick = () => { Snd.init(); Snd.click(); show('online'); $('n-quick').focus({ preventScroll: true }); }; $('f-back').onclick = () => { Snd.click(); show('menu'); }; $('f-light').onchange = () => { SORTIES[FREE].light = $('f-light').value; drawMenu(); }; $('n-share2').onclick = e => NET.invite(e.currentTarget); NET.init(); SHOP.init(); ACC.init();
    $('optB').onclick = () => { Snd.init(); options(); }; $('pauseB').onclick = pause; $('pauseB').addEventListener('touchstart', e => { e.preventDefault(); pause(); }, { passive: false });      // a click never comes while another finger is down
    $('purse').onclick = openHangar; $('h-back').onclick = closeHangar; addEventListener('popstate', wentBack); document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (Snd.ctx) Snd.ctx.suspend().catch(() => {}); } else if (Snd.ctx) Snd.init(); });
    if (saved && saved.sortie >= 0 && saved.sortie <= FREE) G.sortie = saved.sortie; scenery(SORTIES[G.sortie]); resetPlayer(); bar(1); await measureBeat(); show(NET.fromLink() ? 'online' : SHOP.fromLink() ? 'shop' : 'menu'); if (G.screen === 'shop') SHOP.page(); Post.fadeIn(.8); last = performance.now(); requestAnimationFrame(frame);
  } catch (e) { console.error(e); $('loadP').textContent = e.message || 'The game could not start.'; }
}
{ const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ sortie: G.sortie })); if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data); }
