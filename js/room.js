'use strict';
// One online battle: who is in it, the clock, the score, and passing messages between the pilots.
// This file runs in two places: on the game server, and in a pilot's browser when a battle has no server.
// Nothing a pilot sends is trusted. A message that is malformed, too fast, or impossible is dropped.
const RULES = {
  v: 1, seats: 6, round: 300, rest: 15, away: 12, world: 16000,
  letters: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', lights: ['dawn', 'noon', 'late', 'storm', 'dusk'],
  jets: ['kestrel', 'lynx', 'swift', 'talon', 'manta', 'marlin', 'titan', 'wraith', 'zero', 'tempest', 'aurora'], paints: ['kestrel', 'desert', 'ocean', 'night', 'gold']
};
// Letters of every script with their marks (Bengali vowel signs, for one), but nothing invisible and no towers of accents.
const cleanName = s => Array.from((typeof s === 'string' ? s : '').slice(0, 60).normalize('NFC').replace(/\p{DI}|[^\p{L}\p{M}\p{N} _-]/gu, '').replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/\s+/g, ' ').replace(/^[\p{M} ]+/u, '')).slice(0, 14).join('').trim();
const cleanCode = s => (typeof s === 'string' ? s : '').slice(0, 20).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const fine = (v, a, b) => typeof v === 'number' && v >= a && v <= b;          // also refuses NaN
const newCode = () => Array.from({ length: 5 }, () => RULES.letters[Math.floor(Math.random() * RULES.letters.length)]).join('');
const goodState = m => m.length === 14 && m.slice(2).every(Number.isFinite) && fine(m[3], -1e5, 1e5) && fine(m[4], 0, 6000) && fine(m[5], -1e5, 1e5) && fine(Math.hypot(m[6], m[7], m[8], m[9]), .9, 1.1) && fine(m[10], 0, 700);

class Room {
  // A link is anything with send(message) and close(): a web socket, a direct connection, or the host's own game.
  constructor(code, o = {}) { Object.assign(this, { code, pub: false, light: 'late', left: RULES.round, over: false, next: 0, told: 0, clock: null, pilots: new Map() }, o); }
  get size() { return this.pilots.size; }
  get full() { return this.pilots.size >= RULES.seats; }
  tell(m, not) { for (const p of this.pilots.values()) if (p.link && p.uid !== not) p.link.send(m); }
  roster() { return ['p', [...this.pilots.values()].map(p => [p.uid, p.name, p.jet, p.paint, p.k, p.d])]; }
  greet(link) { link.send(['hi', this.size, RULES.seats, RULES.v, this.code]); }

  hear(link, m, now) {
    if (!Array.isArray(m) || typeof m[0] !== 'string' || typeof m[1] !== 'string' || m.length > 16) return;
    link.fuel = Math.min(300, (link.fuel ?? 300) + (now - (link.last ?? now)) * 40); link.last = now; if ((link.fuel -= 1) < 0) { if (link.fuel < -200) link.close(); return; }      // 40 a second is plenty; the reserve lets a phone catch up after a stall
    if (m[0] === 'join') return this.join(link, m, now);
    const p = link.pilot; if (!p || p.link !== link || m[1] !== p.uid) return; p.seen = now;                       // nobody speaks for anyone else
    switch (m[0]) {
      case 's': if (goodState(m)) { p.at = [m[3], m[5]]; p.up = !!(m[13] & 1); this.tell(m, p.uid); } return;
      case 'h': {
        const to = this.pilots.get(m[2]); if (!to || to === p || !fine(m[3], 0, 60) || this.over || !this.near(p, to, 2700)) return;
        p.harm = Math.min(170, (p.harm ?? 170) + (now - (p.harmAt ?? now)) * 130); p.harmAt = now; if (p.harm < m[3]) return; p.harm -= m[3];      // no faster than a gun can fire
        to.by[p.uid] = now; if (to.link) to.link.send(['h', p.uid, to.uid, m[3]]); return;
      }
      case 'm': { const to = this.pilots.get(m[2]); if (!to || to === p || this.over || !this.near(p, to, 4200)) return; p.shots = (p.shots || []).filter(t => now - t < 10); if (p.shots.length >= 14) return; p.shots.push(now); to.by[p.uid] = now; this.tell(['m', p.uid, to.uid], p.uid); return; }
      case 'l': { const to = this.pilots.get(m[2]); if (to && to !== p && to.link && [0, 1, 2].includes(m[3]) && (!m[3] || this.near(p, to, 4200))) to.link.send(['l', p.uid, to.uid, m[3]]); return; }      // locking on: only the pilot in the sight is told
      case 'f': if (now - (p.flare ?? -9) > .5) { p.flare = now; this.tell(['f', p.uid], p.uid); } return;
      case 'd': {
        if (now - (p.down ?? -9) < 2) return; p.down = now; p.up = false; const by = this.pilots.get(m[2]), k = by && by !== p && now - (p.by[by.uid] ?? -99) < 12 ? by : null;      // credit only for someone who really hit
        p.by = {}; if (!this.over) { p.d++; if (k) k.k++; } this.tell(['d', p.uid, k ? k.uid : '', fine(m[3], 0, 1e9) ? m[3] : 0]); this.tell(this.roster()); return;
      }
      case 'bye': this.remove(p); return;
    }
  }
  near(a, b, far) { if (!a.at || !b.at) return false; const w = RULES.world, d = (x, y) => { const v = x - y; return v - w * Math.round(v / w); }; return Math.hypot(d(a.at[0], b.at[0]), d(a.at[1], b.at[1])) < far; }
  join(link, [, uid, key, name, jet, paint], now) {
    if (link.pilot || !/^[A-Z0-9]{8}$/.test(uid) || typeof key !== 'string' || key.length < 12 || key.length > 40) return link.close();
    let p = this.pilots.get(uid); if (p && p.key && p.key !== key) return link.close();                              // a name tag in use can only be reclaimed by its owner
    if (!p && this.full) { link.send(['full']); return; }
    const back = !!p; if (!p) this.pilots.set(uid, p = { uid, k: 0, d: 0 }); if (p.link && p.link !== link) { const old = p.link; p.link = null; old.pilot = null; old.close(); }
    Object.assign(p, { key, name: cleanName(name) || 'Pilot', jet: RULES.jets.includes(jet) ? jet : 'kestrel', paint: RULES.paints.includes(paint) ? paint : 'kestrel', link, seen: now, by: p.by || {} }); link.pilot = p;
    link.send(['in', this.code, this.left, this.light, this.over ? 1 : 0, Math.max(0, this.next - now)]); this.tell(this.roster()); return back;
  }
  drop(link, now) { const p = link.pilot; if (p && p.link === link) { p.link = null; p.seen = now; p.up = false; } }      // keep the seat for a moment, in case the connection comes back
  remove(p) { this.pilots.delete(p.uid); const l = p.link; p.link = null; if (l) { l.pilot = null; l.close(); } this.tell(this.roster()); }
  shut() { this.tell(['bye', '']); }

  pulse(now) {                                  // call this about twice a second
    const dt = Math.min(now - (this.clock ?? now), 5); this.clock = now;
    for (const p of [...this.pilots.values()]) if (now - p.seen > RULES.away) this.remove(p);
    if (this.over) { if (now >= this.next) this.fresh(); }
    else if (this.size > 1) { this.left -= dt; if (this.left <= 0) { this.left = 0; this.over = true; this.next = now + RULES.rest; this.tell(this.roster()); this.tell(['end', '', RULES.rest]); } }
    else this.left = RULES.round;                // the clock waits for company
    if (now - this.told > 2) { this.told = now; this.tell(['t', '', this.left]); }
  }
  fresh() { const l = RULES.lights.filter(l => l !== this.light); this.light = l[Math.floor(Math.random() * l.length)]; this.over = false; this.left = RULES.round; for (const p of this.pilots.values()) { p.k = p.d = 0; p.by = {}; } this.tell(['go', '', this.light]); this.tell(this.roster()); }
}
if (typeof module !== 'undefined') module.exports = { Room, RULES, cleanName, cleanCode, newCode, fine };
