'use strict';
// Online battles, seen from one pilot. The battle itself (js/room.js) runs on the game server when there is one.
// Without a server the pilots' browsers connect straight to each other: a free public broker (PeerJS) introduces them and
// one pilot's browser runs the battle for everyone. If that pilot leaves, another one takes it over.
// Every browser decides what happens to its own jet: a shooter reports hits, the pilot who was hit takes the damage.
const GAME_SERVER = '';                          // the address of server/server.js once it is hosted, for example 'wss://my-game.example.com'
const PEERJS = ['https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js', 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR'];
const DOORS = 4, HOME = 'https://tanvir362646.github.io/fighter-jet-simulator/';
const secs = () => performance.now() / 1000, mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const code8 = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => RULES.letters[b % RULES.letters.length]).join('');

const NET = {
  on: false, up: null, hall: null, peer: null, pilots: new Map(), room: '', pub: false, gen: 0, served: false, left: RULES.round, over: false, next: 0, light: 'late', seq: 0, safe: 0, back: 0, sentAt: 0, heard: 0, turn: 0, busy: false, moving: false, mine: false,
  uid: code8(8), key: code8(24), name: '',

  // ---------------------------------------------------------------- wires: one shape for every kind of connection
  sock(url, ms) {                               // to the game server
    return new Promise((ok, no) => {
      let s; try { s = new WebSocket(url); } catch (_) { return no(new Error('offline')); } const w = { send(m) { if (s.readyState === 1 && !(m[0] === 's' && s.bufferedAmount > 6e4)) s.send(JSON.stringify(m)); }, close() { s.close(); } }, late = setTimeout(() => { s.close(); no(new Error('offline')); }, ms);
      s.onopen = () => { clearTimeout(late); ok(w); }; s.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } if (w.hear) w.hear(m); }; s.onerror = s.onclose = () => { clearTimeout(late); no(new Error('offline')); if (w.closed) w.closed(); };
    });
  },
  line(c) {                                     // to another pilot's browser
    const w = { send(m) { try { if (c.open && !(m[0] === 's' && c.dataChannel && c.dataChannel.bufferedAmount > 6e4)) c.send(m); } catch (_) {} }, close() { try { c.close(); } catch (_) {} } };
    c.on('data', m => { if (w.hear) w.hear(m); }); const end = () => { if (w.closed) w.closed(); }; c.on('close', end); c.on('error', end); return w;
  },
  seat(w, hi) {                                 // sit down in the battle at the other end; false if it did not answer
    const turn = this.turn; let early = null;
    return new Promise((ok, no) => {
      const late = setTimeout(() => done(false), 7000), done = r => { clearTimeout(late); if (r === true) { w.hear = m => { if (this.up !== w) return; this.heard = secs(); this.take(m); }; w.closed = () => { if (this.up === w) this.lost(); }; } else { w.hear = w.closed = null; w.close(); } r instanceof Error ? no(r) : ok(r); };
      const join = () => w.send(['join', this.uid, this.key, this.name, PURSE.jet, PURSE.paint]); w.closed = () => done(false);
      w.hear = m => {
        if (turn !== this.turn) { const shut = w.close; w.send(['bye', this.uid]); w.close = () => setTimeout(shut, 250); return done(new Error('cancelled')); }
        if (!Array.isArray(m)) return; if (m[0] === 'p') { early = m; return; } if (m[0] === 'hi') return m[3] === RULES.v ? join() : done(new Error('old')); if (m[0] === 'full' || m[0] === 'none' || m[0] === 'old') return done(new Error(m[0])); if (m[0] !== 'in' || cleanCode(m[1]) !== m[1]) return;
        Object.assign(this, { up: w, room: m[1], left: fine(m[2], 0, RULES.round) ? m[2] : RULES.round, over: !!m[4], next: secs() + (fine(m[5], 0, 60) ? m[5] : RULES.rest), heard: secs() }); if (LIGHT[m[3]]) this.light = m[3]; done(true); if (early) this.take(early);
      };
      if (hi) join();
    });
  },

  // ---------------------------------------------------------------- with the game server
  async address() {                             // the server's address, or nothing. A page that came from the server uses that same server
    if (GAME_SERVER) return GAME_SERVER; if (/(^|\.)(github\.io|claude\.ai|claudeusercontent\.com)$/.test(location.hostname) || !/^http/.test(location.protocol)) return '';
    if (this.own === undefined) try { this.own = (await (await fetch('health', { cache: 'no-store' })).json()).game === 'fighter-jet-simulator'; } catch (_) { this.own = false; }
    return this.own ? location.origin.replace(/^http/, 'ws') : '';
  },
  async serve(url, how, code, ms = 9000) { const turn = this.turn, w = await this.sock(url, ms); if (turn !== this.turn) { w.close(); throw new Error('cancelled'); } w.send(['find', how, code || '', RULES.v, this.pub ? 1 : 0]); if (await this.seat(w)) { this.served = true; return true; } throw new Error('offline'); },

  // ---------------------------------------------------------------- without one
  load() { return window.Peer ? Promise.resolve() : this.lib || (this.lib = new Promise((ok, no) => { const s = document.createElement('script'); [s.src, s.integrity] = PEERJS; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => { this.lib = null; s.remove(); no(new Error('offline')); }; document.head.append(s); })); },
  door: (room, gen) => `fjsim${RULES.v}-${room}-${gen}`,
  open(id) {                                    // a line to the broker; with an id, this browser can be found under it
    return new Promise((ok, no) => {
      const p = id ? new Peer(id) : new Peer(); p.probes = new Map(); let up = false; const late = setTimeout(() => { p.destroy(); no(new Error('offline')); }, 9000);
      p.on('open', () => { up = true; clearTimeout(late); ok(p); }); p.on('disconnected', () => setTimeout(() => { if (!p.destroyed && p.disconnected) try { p.reconnect(); } catch (_) {} }, 2500));
      p.on('error', e => { const m = /peer (\S+)/.exec(e.message || ''); if (e.type === 'peer-unavailable' && m && p.probes.has(m[1])) p.probes.get(m[1])(null); if (!up) { clearTimeout(late); p.destroy(); no(new Error(e.type === 'unavailable-id' ? 'taken' : 'offline')); } });
    });
  },
  use(p) { if (this.peer && this.peer !== p) this.peer.destroy(); this.peer = p; },
  knock(peer, id, ms = 6500) {                  // is a battle going on behind this door?
    return new Promise(done => {
      const c = peer.connect(id, { serialization: 'json', reliable: false }); if (!c) return done(null); const w = this.line(c), end = r => { clearTimeout(t); peer.probes.delete(id); w.hear = w.closed = null; if (!r) w.close(); done(r); }, t = setTimeout(() => end(null), ms);
      peer.probes.set(id, end); w.closed = () => end(null); w.hear = m => { if (Array.isArray(m) && m[0] === 'hi') end(m[3] === RULES.v && fine(m[1], 0, 99) ? { w, id, n: m[1], full: m[1] >= RULES.seats } : null); };
    });
  },
  async join(doors, ms) {                       // knock on several doors at once and take the busiest battle with a free seat
    const turn = this.turn, gone = () => turn !== this.turn, stop = () => { throw new Error('cancelled'); };
    if (!this.peer || this.peer.destroyed || this.peer.disconnected || this.hall) { const p = await this.open(); if (gone()) { p.destroy(); stop(); } this.use(p); } this.hall = null;
    const found = (await Promise.all(doors.map(d => this.knock(this.peer, d, ms)))).filter(Boolean), best = gone() ? null : found.filter(f => !f.full).sort((a, b) => b.n - a.n)[0]; this.taken = new Set(found.map(f => f.id.slice(0, -2))); for (const f of found) if (f !== best) f.w.close(); if (gone()) stop();
    if (!best) { if (found.length) throw new Error('full'); return false; } const sat = await this.seat(best.w, true); if (gone()) stop(); if (!sat) return false; this.gen = +best.id.slice(-1); return true;
  },
  async host(room, gen, keep) {                 // run the battle in this browser
    const turn = this.turn, p = await this.open(this.door(room, gen)); if (turn !== this.turn) { p.destroy(); throw new Error('cancelled'); } this.use(p); this.gen = gen;
    const hall = this.hall = new Room(room, { pub: this.pub, light: this.light, ...(keep ? { left: this.left, over: this.over, next: this.next } : {}) }); if (keep) for (const q of this.pilots.values()) hall.pilots.set(q.uid, { uid: q.uid, name: q.name, jet: q.jet, paint: q.paint, k: q.k, d: q.d, seen: secs(), by: {} });
    p.on('connection', c => { const link = this.line(c); link.hear = m => hall.hear(link, m, secs()); link.closed = () => hall.drop(link, secs()); c.on('open', () => hall.greet(link)); });
    const me = { send: m => queueMicrotask(() => { if (w.hear) w.hear(m); }), close() {} }, w = { send: m => hall.hear(me, m, secs()), close() {} }; const sat = this.seat(w); hall.greet(me); this.alone = this.asked = secs(); return sat;
  },
  async quick(still) {
    const doors = Array.from({ length: DOORS }, (_, i) => [0, 1].map(g => this.door('Q' + (i + 1), g))).flat();
    for (let k = 0; k < 3 && still(); k++) {
      try { if (await this.join(doors)) return; } catch (e) { if (e.message !== 'full') throw e; } if (!still()) return;
      const free = Array.from({ length: DOORS }, (_, i) => 'Q' + (i + 1)).filter(r => !this.taken.has(this.door(r, 0).slice(0, -2)));
      for (const r of k === 2 ? free : free.slice(0, 1)) { if (!still()) return; try { await this.host(r, 0); return; } catch (e) { if (e.message !== 'taken') throw e; } }      // taken: someone opened it a moment ago, so knock again
    }
    throw new Error('full');
  },
  async mingle() {                              // running an empty battle: is there company behind another door?
    this.asked = secs(); const turn = this.turn, mine = this.door(this.room, this.gen), peer = this.peer, doors = (this.pub ? Array.from({ length: DOORS }, (_, i) => 'Q' + (i + 1)) : [this.room]).flatMap(r => [0, 1].map(g => this.door(r, g))).filter(d => d !== mine);
    const found = (await Promise.all(doors.map(d => this.knock(peer, d)))).filter(Boolean), best = found.filter(f => !f.full && (f.n > 1 || f.id < mine)).sort((a, b) => b.n - a.n)[0]; for (const f of found) f.w.close();
    if (!best || this.pilots.size > 1 || !this.on || this.peer !== peer || this.moving) return; this.moving = true; const room = this.room; try { this.up = null; if (!await this.join([best.id])) await this.host(room, this.gen); this.moving = false; this.catchUp(); } catch (_) { if (turn !== this.turn) return; this.moving = false; this.lost(); }
  },

  // ---------------------------------------------------------------- coming and going
  catchUp() { if (!this.over && (G.screen === 'result' || G.screen === 'online' && !this.mine)) this.begin(); },      // the new round began while we were away
  async go(how, code) {                         // the buttons on the online page
    if (this.busy) return; if (this.on) this.leave(); const turn = ++this.turn, still = () => turn === this.turn; this.busy = true; this.name = cleanName($('n-name').value) || this.name; $('n-name').value = this.name; store.set('pilot', this.name); Snd.init(); Snd.click(); this.page();
    try {
      this.say(how === 'code' ? `Looking for room ${code}…` : how === 'quick' ? 'Looking for a battle…' : 'Opening a room…'); this.reset(); this.pub = how === 'quick'; this.light = pick(RULES.lights); let url = await this.address(), ok = false;
      if (url) try { const ask = () => this.serve(url, how, code); ok = await ask().catch(e => { if (how === 'quick' && e.message === 'full' && still()) return ask(); throw e; }); } catch (e) { if (e.message !== 'offline' && !(e.message === 'none' && how === 'code')) throw e; url = e.message === 'none' ? url : ''; }      // no answer from the server: meet directly instead
      if (!ok && still()) { if (url && how !== 'code') throw new Error('offline'); await this.load(); if (!still()) return; if (how === 'room') await this.host(code8(5), 0); else if (how === 'quick') await this.quick(still); else if (!await this.join([0, 1].map(g => this.door(code, g)))) throw new Error('none'); }
      if (!still()) return; this.enlist(); this.busy = false; this.mine = how === 'room'; this.page(); if (!this.over && !this.mine) this.begin();
    } catch (e) {
      if (!still()) return; this.leave(); this.page(); const t = { full: how === 'code' ? `Room ${code} is full: six pilots are in it. Try again when someone leaves, or open another room.` : 'Every battle is full. Try again in a moment.', none: `There is no room ${code} right now. Check the code, and ask your friend to have the game open on their screen. Then press Join again.`, old: 'The game has been updated. Reload the page and try again.' }[e.message];
      this.say(t || 'Could not reach the online service. Check your connection and try again. Online battles do not work inside Claude; there, use ', !t);
    }
  },
  enlist() { this.on = true; clearInterval(this.beat); this.beat = setInterval(() => this.pulse(), 500); },
  reset() { this.pilots.clear(); Object.assign(this, { on: false, up: null, hall: null, served: false, left: RULES.round, over: false, by: null, moving: false, mine: false, room: '' }); },
  leave() {
    this.turn++; this.busy = false; clearInterval(this.beat); const up = this.up, p = this.peer; this.up = this.peer = null; if (up) up.send(['bye', this.uid]); if (this.hall) this.hall.shut(); setTimeout(() => { if (up) up.close(); if (p) p.destroy(); }, 250);      // time for the goodbye to go out
    for (const q of this.pilots.values()) this.drop(q); this.reset(); G.net = false;
  },
  async lost() {                                // the other end is gone: go back to the same room, or take it over
    if (!this.on || this.moving) return; this.moving = true; this.up = null; const turn = this.turn, still = () => this.on && turn === this.turn, room = this.room, t0 = secs(), other = 1 - this.gen, rank = Math.max(0, [...this.pilots.keys()].sort().indexOf(this.uid)), url = this.served && await this.address();
    this.news(this.served ? 'Connection lost. Reconnecting…' : 'The host left. Finding the others…');
    for (let k = 0; k < 9 && still(); k++) {
      await wait(k ? 900 : 300 + (this.served ? 0 : rank * 700)); if (!still()) return;
      try { if (this.served ? await this.serve(url, 'back', room, 5000) : await this.join([0, 1].map(g => this.door(room, g)), 3500)) { if (!still()) return; this.moving = false; this.news('Back in the battle'); this.catchUp(); return; } } catch (e) { if (this.served && (e.message === 'none' || e.message === 'full')) break; }
      if (!still()) return; if (!this.served && secs() - t0 > rank * 5) try { await this.host(room, other, true); this.moving = false; this.catchUp(); return; } catch (_) {}
    }
    if (!still()) return; const flying = G.net; this.leave(); if (flying) { G.paused = false; clearField(); if (!P.alive) resetPlayer(); Post.fadeIn(1.4); } show('online'); this.say('The connection was lost. Start again to find another battle.');
  },
  pulse() {                                     // twice a second, also while the page is in the background
    const now = secs(); if (!this.on) return; if (now - this.sentAt > 1.5) this.state(false);
    if (this.hall && !this.moving) { this.hall.pulse(now); if (this.pilots.size > 1) this.alone = now; else if (now - this.alone > 8 && now - this.asked > 12) this.mingle(); } else if (!this.moving && now - this.heard > 9) { const w = this.up; this.lost(); if (w) w.close(); }
    const rest = Math.max(0, Math.ceil(this.next - now)), off = !!(this.hall && this.peer && this.peer.disconnected);
    if (this.over && !this.mine && G.screen === 'online') this.say(`You are in ${this.pub ? 'a battle' : 'room ' + this.room}. The next round starts in ${rest} seconds.`);
    if (off !== !!this.off) { this.off = off; if (this.mine && G.screen === 'online') { this.page(); if (off) this.say('Not connected. Reconnecting…'); } }
    if (G.net && G.screen === 'result') $('resP').textContent = `${this.verdict()} The next battle starts in ${rest} seconds.`;
  },

  // ---------------------------------------------------------------- messages. The other end may be anyone, so everything is checked
  send(m) { if (this.up) this.up.send(m); },
  take(m) {
    if (!Array.isArray(m)) return; const p = this.pilots.get(m[1]), live = G.net && G.screen === 'play' && !G.busy;
    switch (m[0]) {
      case 's': { if (!p || p.uid === this.uid || m.length !== 14 || !m.slice(2).every(Number.isFinite) || !fine(m[3], -1e5, 1e5) || !fine(m[4], 0, 6000) || !fine(m[5], -1e5, 1e5) || p.s && m[2] <= p.s.n) return; const q = new THREE.Quaternion(m[6], m[7], m[8], m[9]); if (!(q.length() > .5)) return; p.s = { n: m[2], x: m[3], y: m[4], z: m[5], q: q.normalize(), v: clamp(m[10], 0, 700), boost: clamp(m[11], 0, 1), hp: clamp(m[12], 0, 100), on: !!(m[13] & 1), gun: !!(m[13] & 2), shield: !!(m[13] & 4), at: secs() }; return; }
      case 'h': if (live && p && m[2] === this.uid && fine(m[3], 0, 60)) { this.by = { uid: p.uid, at: secs() }; hurtPlayer(m[3]); } return;
      case 'm': { const e = p && p.e, q = this.pilots.get(m[2]), to = m[2] === this.uid ? P : q && q.e; if (!live || !e || !to || to === P && !P.alive) return; launch(e.pos.clone().addScaledVector(e.fwd, 9), e.fwd.clone(), Math.max(200, e.vel.length()) + 90, to, false); this.mark(p.uid); Snd.missile(e.pos.distanceTo(P.pos)); return; }
      case 'f': if (live && p && p.e) this.sparks(p.e); return;
      case 'l': if (p && m[2] === this.uid && [0, 1, 2].includes(m[3])) { p.lock = m[3]; p.lockAt = secs(); } return;
      case 'd': {
        if (!p) return; const k = this.pilots.get(m[2]), mine = p.uid === this.uid; if (!mine) { if (p.s) { p.s.on = false; if (Number.isFinite(m[3])) p.s.n = Math.max(p.s.n, m[3]); } if (p.e && live) { FX.explode(p.e.pos.clone(), 1.2, p.e.vel); Snd.boom(p.e.pos.distanceTo(P.pos)); } this.drop(p); }
        if (k && k.uid === this.uid) { if (!G.net) return; G.down++; G.score += 100; earn(25); if (live) HUD.toast(`You shot down ${p.name}  +100`, 2.2); } else this.news(k ? `${k.name} shot down ${mine ? 'you' : p.name}` : `${mine ? 'You' : p.name} went down`); return;
      }
      case 'p': {
        if (!Array.isArray(m[1])) return; const seen = new Set(), first = !this.pilots.size;
        for (const r of m[1].slice(0, 12)) { if (!Array.isArray(r) || !/^[A-Z0-9]{8}$/.test(r[0])) continue; seen.add(r[0]); const had = this.pilots.get(r[0]), q = had || { uid: r[0] }; Object.assign(q, { name: cleanName(r[1]) || 'Pilot', jet: RULES.jets.includes(r[2]) ? r[2] : 'kestrel', paint: RULES.paints.includes(r[3]) ? r[3] : 'kestrel', k: fine(r[4], 0, 9999) ? r[4] : 0, d: fine(r[5], 0, 9999) ? r[5] : 0 }); if (!had) { this.pilots.set(q.uid, q); if (!first) this.news(`${q.name} joined`); } }
        for (const [u, q] of [...this.pilots]) if (!seen.has(u)) { this.pilots.delete(u); this.drop(q); if (u !== this.uid) this.news(`${q.name} left`); } if (this.mine && G.screen === 'online') this.page(); return;
      }
      case 't': if (fine(m[2], 0, RULES.round)) this.left = m[2]; if (this.on && secs() - this.sentAt > 1.5) this.state(false); return;
      case 'end': if (this.over) return; this.over = true; this.next = secs() + (fine(m[2], 0, 60) ? m[2] : RULES.rest); if (G.net && !G.paused && G.screen === 'play') this.results(); return;
      case 'go': if (!LIGHT[m[2]]) return; this.over = false; this.left = RULES.round; this.light = m[2]; if (!G.paused && !(this.mine && G.screen === 'online')) this.begin(); return;
      case 'bye': { const w = this.up; this.lost(); if (w) w.close(); }
    }
  },

  // ---------------------------------------------------------------- the battle
  begin() { if (!this.on || this.over) return; if (G.busy) return void setTimeout(() => this.begin(), 200); this.mine = false; SORTIES[ONLINE].light = this.light; start(ONLINE); },
  arrive() {                                    // somewhere on a ring around the middle, facing in, with a moment of safety
    let x, z, y; for (let k = 0; k < 30; k++) { const a = rand(TAU), r = rand(900, 1700); x = Math.sin(a) * r; z = Math.cos(a) * r; y = rand(480, 850); let top = 0; for (let t = 0; t < 1; t += .1) top = Math.max(top, World.ground(x * (1 - t), z * (1 - t))); if (top < y - 90) break; }
    P.pos.set(x, y, z); P.yaw = Math.atan2(x, z); P.pitch = P.bank = 0; P.q.setFromEuler(ea.set(0, P.yaw, 0, 'YXZ')); cam.q.copy(P.q); P.fwd.set(0, 0, -1).applyQuaternion(P.q); P.vel.copy(P.fwd).multiplyScalar(P.speed); this.safe = 3; this.back = 0; this.by = null; P.firing = false; Post.fresh = 3;
  },
  again() { for (const m of G.missiles) if (m.target === P) m.target = null; const n = [P.shots, P.hits]; resetPlayer(); [P.shots, P.hits] = n; this.arrive(); },
  state(live = true) {
    this.sentAt = secs(); const up = live && P.alive && G.net && G.screen === 'play', r = (v, k = 100) => Math.round(v * k) / k, m = v => r(wrapd(v), 10);
    this.send(['s', this.uid, ++this.seq, m(P.pos.x), r(clamp(P.pos.y, 0, 6000), 10), m(P.pos.z), r(P.q.x, 1e4), r(P.q.y, 1e4), r(P.q.z, 1e4), r(P.q.w, 1e4), r(P.speed, 10), r(P.boost), Math.round(clamp(P.hp, 0, 100)), (up ? 1 : 0) | (up && P.firing ? 2 : 0) | (up && P.shield > 0 ? 4 : 0)]);
  },
  step(dt) {                                    // once a frame while flying
    const now = secs(); if (now - this.sentAt > .066) { this.state(); for (const p of this.pilots.values()) if (p.owe) { this.send(['h', this.uid, p.uid, Math.min(60, p.owe)]); p.owe = 0; } }
    this.aiming(now); this.safe = P.firing ? 0 : Math.max(0, this.safe - dt); G.trailsLeft = Math.max(G.trailsLeft, 2);
    if (!P.alive) { this.back -= dt; if (this.back > 0) HUD.toast(`Back in ${Math.ceil(this.back)}`, .3); else this.again(); }
    for (const p of this.pilots.values()) { if (p.uid === this.uid) continue; const here = p.s && p.s.on && now - p.s.at < 3; if (here && !p.e) this.enter(p); else if (!here && p.e) this.drop(p); }
    // nobody else yet: two Shrikes to practise on, gone as soon as a real pilot turns up
    const bots = G.enemies.filter(e => !e.net); if (this.pilots.size > 1) { if (bots.length) { bots.forEach(removeEnemy); G.enemies = G.enemies.filter(e => e.net); } } else if (!bots.length && G.t > 6 && P.alive) for (let i = 0; i < 2; i++) spawn('shrike', i, 2);
  },
  aiming(now) {                                 // tell a pilot that we are locking on to them, so their warning sounds
    const e = P.target, n = P.alive && e && e.net && P.rack.some(v => v <= 0) ? P.lock >= 1 ? 2 : P.lock > .3 ? 1 : 0 : 0, to = n ? e.net.uid : '', was = this.aim || { n: 0, to: '', at: 0 };
    if (n === was.n && to === was.to && (!n || now - was.at < 1)) return; if (was.n && was.to !== to) this.send(['l', this.uid, was.to, 0]); if (n) this.send(['l', this.uid, to, n]); this.aim = { n, to, at: now };
  },
  enter(p) {
    p.lock = 0;
    const j = Models.jet(p.jet, fxScene, false, this.coat(p.jet, p.paint)), e = p.e = { net: p, kind: 'pilot', T: { name: p.name, hp: 100, r: 10.5, len: JETS[p.jet].L * 1.9, pts: 0 }, hp: p.s.hp, pos: new V3(P.pos.x + wrapd(p.s.x - P.pos.x), p.s.y, P.pos.z + wrapd(p.s.z - P.pos.z)), vel: new V3(), fwd: new V3(0, 0, -1), up: new V3(0, 1, 0), goal: true, st: 'engage', nerve: 9, dodge: rand(TAU), gunT: 0, j, g: j.g };
    e.g.quaternion.copy(p.s.q); e.fwd.applyQuaternion(p.s.q); e.trail = FX.trail({ w0: 1.1, w1: 7, life: 2.3, a: .42, step: 13 }); scene.add(e.g); G.enemies.push(e);
  },
  drop(p) { const e = p.e; if (!e) return; p.e = null; e.dead = e.gone = true; removeEnemy(e); G.enemies = G.enemies.filter(q => q !== e); },
  fly(e, dt) {                                  // follow the last report, guessing ahead a little to hide the delay
    const s = e.net.s, q = e.g.quaternion, age = Math.min(secs() - s.at + .06, .45); q.slerp(s.q, damp(14, dt)); e.fwd.set(0, 0, -1).applyQuaternion(q); e.up.set(0, 1, 0).applyQuaternion(q); e.vel.copy(e.fwd).multiplyScalar(s.v); e.hp = s.hp;
    T1.set(0, 0, -s.v * age).applyQuaternion(s.q); T1.x += P.pos.x + wrapd(s.x - P.pos.x); T1.y += s.y; T1.z += P.pos.z + wrapd(s.z - P.pos.z); if (T1.distanceTo(e.pos) > 260) { e.pos.copy(T1); e.trail.cut(); } else e.pos.addScaledVector(e.vel, dt).lerp(T1, damp(7, dt));
    e.g.position.copy(e.pos); T2.copy(e.pos).addScaledVector(e.fwd, -e.T.len * .5); e.trail.add(T2, .8); if (s.hp < 45 && !e.smoke) e.smoke = FX.trail({ w0: 2, w1: 10, life: 1.6, a: .6, step: 9, col: [.22, .2, .2] }); else if (s.hp >= 70 && e.smoke) { e.smoke.live = false; e.smoke = null; } if (e.smoke) e.smoke.add(T2, 1); Models.flame(e.j, clamp((s.v - 90) / 190, .1, .8) + s.boost * .9, G.t + e.dodge); if (s.shield || e.bub) FX.bubble(e, e.j, s.shield ? .5 : 0, 0);
    if (s.gun && age < .4) for (e.gunT -= dt; e.gunT <= 0; e.gunT += .07) { G.bullets.push({ p: e.pos.clone().addScaledVector(e.fwd, 10), v: e.fwd.clone().addScaledVector(T3.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), .006).multiplyScalar(1500).add(e.vel), l: 1.2, dmg: 0, show: true }); Snd.gun(e.pos.distanceTo(P.pos)); } else e.gunT = 0;      // for show: real hits are reported by the shooter
  },
  coat(jet, id) { const k = jet + ' ' + id, c = this.coats || (this.coats = {}); if (!c[k]) { const J = JETS[jet], base = Models.kind(jet).mat, t = paint({ ...J, paint: { ...J.paint, ...PAINTS.find(p => p.id === id).paint } }), m = base.clone(); m.onBeforeCompile = base.onBeforeCompile; m.map = t.map; m.roughnessMap = m.metalnessMap = t.rm; m.bumpMap = t.bump; c[k] = m; } return c[k]; },
  hit(e, d) { e.net.owe = (e.net.owe || 0) + d * .6; },                          // gentler than on raiders, so a fight lasts
  mark(from) { const m = G.missiles[G.missiles.length - 1]; m.pvp = true; m.from = from; },
  fired(e) { this.mark(this.uid); this.send(['m', this.uid, e.net.uid]); },
  struck(from) { this.by = { uid: from, at: secs() }; hurtPlayer(42, 'A missile got you.'); },
  sparks(e) { popFlares(e, 6, .45); if (P.target === e && P.lock > 0) { if (P.lock >= 1) HUD.toast('Their flares broke your lock', 1.4); P.lock = 0; } },
  fell() { this.back = 3.4; P.firing = false; this.send(['d', this.uid, this.by && secs() - this.by.at < 8 ? this.by.uid : '', this.seq]); },
  resumed() {                                   // a new spot after a pause, but the same damage and the same empty racks
    if (this.over) return this.results(); if (World.now !== this.light) relight(this.light); G.bullets.length = 0; if (!P.alive) return;
    const { hp, rack, flares, ab, heat, jam, dry, shield, mend, kits } = P; this.again(); Object.assign(P, { hp, rack, flares, ab, heat, jam, dry, shield, mend, kits });
  },
  // Jets differ by half as much online and upgrades stay in the hangar, so a new pilot has a chance.
  fair(c) { const k = CRAFT[0], f = this.even || (this.even = {}); return f[c.id] || (f[c.id] = { ...c, cruise: (c.cruise + k.cruise) / 2, boost: (c.boost + k.boost) / 2, turn: (c.turn + 1) / 2, hit: (c.hit + 1) / 2, stealth: false }); },

  ranking() { return [...this.pilots.values()].sort((a, b) => b.k - a.k || a.d - b.d); },
  status() {
    if (this.moving) return 'Reconnecting…'; if (this.pilots.size < 2) return this.pub ? 'Waiting for pilots. Practise on the raiders' : `Room ${this.room}, waiting for pilots`;
    const me = this.pilots.get(this.uid), best = this.ranking()[0]; return `${mmss(Math.max(0, this.left))} left. You ${me ? me.k : 0}, ${best.uid === this.uid ? 'in the lead' : `${best.name} ${best.k}`}`;
  },
  news(t) { if (G.net && G.screen === 'play') HUD.radio('Battle', t, 3); },
  tie() { const [a, b] = this.ranking(); return !a || !a.k || b && b.k === a.k && b.d === a.d; },
  verdict() { const a = this.ranking()[0]; return !a || !a.k ? 'Nobody was shot down.' : this.tie() ? `A draw at ${a.k}.` : `${a.uid === this.uid ? 'You' : a.name} won with ${a.k}.`; },
  results() {
    const r = this.ranking(), won = r.length > 1 && r[0].uid === this.uid && !this.tie(); if (won) earn(100, r[0].k >= 3 ? 1 : 0);
    clearField(); if (!P.alive) resetPlayer(); P.pos.y = Math.max(P.pos.y, 700); $('resT').textContent = won ? 'You won the battle' : 'Battle over'; $('resP').textContent = this.verdict(); $('wings').innerHTML = ''; const s = $('stats'); s.textContent = '';
    const row = (a, b) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = a; dd.textContent = b; s.append(dt, dd); }; r.forEach((p, i) => row(`${i + 1}. ${p.name}${p.uid === this.uid ? ' (you)' : ''}`, `${p.k} shot down, ${p.d} lost`)); row('Coins earned', G.gotCoins); row('Diamonds earned', G.gotGems);
    $('resF').innerHTML = '<button class="go" id="r-menu">Leave the battle</button>'; $('r-menu').onclick = toMenu; G.paused = false; show('result'); Snd.level = 0; Snd.fanfare(won); Post.fadeIn(1.2);
  },

  // ---------------------------------------------------------------- the online page
  link() { return location.href.split(/[?#]/)[0] + '#room-' + this.room.toLowerCase(); },
  copy(t) { const a = document.createElement('textarea'); a.value = t; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;user-select:text;-webkit-user-select:text'; document.body.append(a); a.select(); a.setSelectionRange(0, t.length); let ok = false; try { ok = document.execCommand('copy'); } catch (_) {} a.remove(); return ok; },      // the old way, for pages without https
  async invite(b) {
    const url = this.link(); try { if (Input.touch && navigator.share) { await navigator.share({ title: 'Fighter jet simulator', text: `Fly against me in room ${this.room}`, url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } catch (_) { if (this.copy(url)) b.textContent = 'Link copied'; else if (b.id === 'n-share2') $('optN').firstElementChild.textContent = url; else this.say(url); } setTimeout(() => { b.textContent = 'Share invite'; }, 3500);
  },
  say(t, link) { const m = $('n-msg'); m.textContent = t; if (link) { const a = document.createElement('a'); a.href = HOME; a.textContent = HOME.slice(8, -1); m.append(a); } },
  page() {                                      // two faces: choose how to play, or an open room waiting for friends
    const open = this.on && this.mine, member = this.on && !this.mine; $('n-pick').hidden = open; $('n-room').hidden = !open; $('n-quick').hidden = open; $('n-enter').hidden = !open; $('n-back').textContent = open ? 'Close the room' : member ? 'Leave the room' : this.busy ? 'Cancel' : 'Back';
    if (open) { $('n-big').textContent = this.room; const n = [...this.pilots.values()].filter(p => p.uid !== this.uid).map(p => p.name); this.say(n.length ? `Here now: ${n.join(', ')}` : 'Nobody has joined yet. You can start flying and they will find you there.'); } for (const b of ['n-quick', 'n-make', 'n-join', 'n-name', 'n-code']) $(b).disabled = !!this.busy || member;
  },
  init() {
    this.name = cleanName(store.get('pilot')) || `${pick(['Falcon', 'Viper', 'Comet', 'Raven', 'Tiger', 'Storm', 'Hawk', 'Cobra'])} ${Math.floor(rand(10, 99))}`; $('n-name').value = this.name;
    $('n-quick').onclick = () => this.go('quick'); $('n-make').onclick = () => this.go('room'); const join = () => { const c = cleanCode($('n-code').value); $('n-code').value = c; if (c.length === 5) this.go('code', c); else this.say('A room code has five letters or numbers.'); }; $('n-join').onclick = join; $('n-code').onkeydown = e => { if (e.key === 'Enter') join(); };
    $('n-enter').onclick = () => { Snd.click(); this.mine = false; if (this.over) this.page(); this.begin(); }; $('n-share').onclick = e => this.invite(e.currentTarget); $('n-back').onclick = () => { const stay = this.on || this.busy; this.leave(); this.page(); this.say(''); if (!stay) show('menu'); };
    addEventListener('hashchange', () => { if (G.screen !== 'play' && !G.paused && !this.on && !this.busy && this.fromLink()) show('online'); });      // an invite opened while the game is already on screen
    addEventListener('pagehide', () => { if (this.on) this.leave(); });
  },
  fromLink() { const m = /^#room-([a-z0-9]{5})$/i.exec(location.hash); if (!m) return false; $('n-code').value = m[1].toUpperCase(); this.say(`You are invited to room ${m[1].toUpperCase()}. Press Join.`); return true; }
};
