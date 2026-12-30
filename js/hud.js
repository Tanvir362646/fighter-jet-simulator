'use strict';
// Symbols painted over the world (sight, target boxes, warnings), the radar, and the instrument panels.
const $ = id => document.getElementById(id);
const HUD = {
  hits: 0, toastT: 0, radioT: 0, last: {},
  init() { this.c = $('sym'); this.g = this.c.getContext('2d'); this.rc = $('radar'); this.rg = this.rc.getContext('2d'); this.v = new V3(); this.v4 = new THREE.Vector4(); },
  resize(w, h) { const d = Math.min(devicePixelRatio || 1, 2); this.w = w; this.h = h; this.d = d; this.c.width = w * d; this.c.height = h * d; const r = this.rc.clientWidth || 172; this.rs = r; this.rc.width = this.rc.height = r * d; },
  text(id, t) { if (this.last[id] !== t) { this.last[id] = t; $(id).textContent = t; } },
  scale(id, v) { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (this.last[id] !== v) { this.last[id] = v; $(id).style.transform = `scaleX(${v})`; } },
  radio(who, line, t = 4.5) { const r = $('radio'); r.textContent = ''; const b = document.createElement('b'); b.textContent = who + ': '; r.append(b, line); r.classList.add('on'); this.radioT = t; Snd.radio(); },
  toast(t, s = 1.6) { $('toast').textContent = t; $('toast').classList.add('on'); this.toastT = s; },
  project(p, cam) { const v = this.v4.set(p.x, p.y, p.z, 1).applyMatrix4(cam.matrixWorldInverse); const behind = v.z > -1; v.applyMatrix4(cam.projectionMatrix); const w = Math.abs(v.w) || 1; return { x: (v.x / w * .5 + .5) * this.w, y: (-v.y / w * .5 + .5) * this.h, behind }; },

  draw(dt, G, P, cam) {
    const g = this.g, { w, h, d } = this; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    this.toastT -= dt; if (this.toastT <= 0) $('toast').classList.remove('on'); this.radioT -= dt; if (this.radioT <= 0) $('radio').classList.remove('on');
    if (G.screen !== 'play' || !P.alive) return;
    const cream = '#fff8ea', red = '#ff5a3c', sand = '#ffd694', cx = w / 2, cy = h / 2;
    g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = 'rgba(4,22,28,.85)'; g.shadowBlur = 3 * d; g.font = '600 14px "Saira Semi Condensed",Arial'; g.textBaseline = 'middle';
    const line = (c, lw, f) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); f(); g.stroke(); };
    // gun sight and readings beside it
    const s = this.project(this.v.copy(P.pos).addScaledVector(P.fwd, 900), cam), k = Math.min(w, h) < 560 ? .72 : 1;
    line(cream, 2, () => { g.arc(s.x, s.y, 19 * k, 0, TAU); for (const [a, b] of [[-1, 0], [1, 0], [0, 1]]) { g.moveTo(s.x + a * 19 * k, s.y + b * 19 * k); g.lineTo(s.x + a * 30 * k, s.y + b * 30 * k); } }); g.fillStyle = cream; g.beginPath(); g.arc(s.x, s.y, 2, 0, TAU); g.fill();
    if (this.hits > 0) { this.hits -= dt; line(red, 2.5, () => { for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.moveTo(s.x + a * 8, s.y + b * 8); g.lineTo(s.x + a * 15, s.y + b * 15); } }); }
    const ty = w < 620 && !(Input.touch && h <= 560) ? 104 : 32; g.fillStyle = cream; g.font = '700 24px "Saira Semi Condensed",Arial'; g.textAlign = 'right'; g.fillText(Math.round(P.speed * 1.944), cx - 22, ty); g.textAlign = 'left'; g.fillText((Math.round(P.pos.y * 3.28 / 10) * 10).toLocaleString(), cx + 22, ty); g.font = '600 14px "Saira Semi Condensed",Arial'; g.textAlign = 'right'; g.fillText('knots', cx - 22, ty + 21); g.textAlign = 'left'; g.fillText('feet', cx + 22, ty + 21);
    if (Input.src === 'mouse') { const m = Math.min(w, h) * .44; line('rgba(255,248,234,.8)', 1.6, () => { const x = cx + Input.mx * m, y = cy + Input.my * m; g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.moveTo(x, y - 7); g.lineTo(x, y + 7); }); }
    const arrow = (p, col, z, label) => {              // at the edge, for anything out of view
      let ax = p.x - cx, ay = p.y - cy; if (p.behind) { ax = -ax; ay = Math.abs(ay) + h * .3; } const l = Math.hypot(ax, ay) || 1, R = Math.min(w, h) * .36; ax /= l; ay /= l; const x = cx + ax * R * 1.12, y = cy + ay * R;
      g.fillStyle = col; g.globalAlpha = label ? 1 : .6; g.beginPath(); g.moveTo(x + ax * z, y + ay * z); g.lineTo(x - ax * z * .6 - ay * z * .7, y - ay * z * .6 + ax * z * .7); g.lineTo(x - ax * z * .6 + ay * z * .7, y - ay * z * .6 - ax * z * .7); g.fill(); g.globalAlpha = 1;
      if (label) { g.fillStyle = cream; g.textAlign = 'center'; g.font = '600 13px "Saira Semi Condensed",Arial'; g.fillText(label, x - ax * 27, y - ay * 23); }
    };
    // targets
    for (const e of G.enemies) {
      if (e.dead) continue; const p = this.project(e.pos, cam), dist = e.pos.distanceTo(P.pos), sel = e === P.target, on = !p.behind && p.x > 8 && p.x < w - 8 && p.y > 8 && p.y < h - 8, col = e.goal ? red : cream;
      if (on) {
        if (e.net && !sel) { g.fillStyle = cream; g.textAlign = 'center'; g.font = '600 13px "Saira Semi Condensed",Arial'; g.fillText(e.T.name, p.x, p.y + clamp(e.T.len * h / dist * .85, 13, 90) + 13); }
        const r = clamp(e.T.len * h / dist * .85, 13, 90), q = r * .4;
        g.globalAlpha = sel ? 1 : .75; line(col, sel ? 2.4 : 1.6, () => { for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.moveTo(p.x + a * r, p.y + b * (r - q)); g.lineTo(p.x + a * r, p.y + b * r); g.lineTo(p.x + a * (r - q), p.y + b * r); } }); g.globalAlpha = 1;
        if (sel) {
          g.fillStyle = cream; g.textAlign = 'center'; g.font = '600 14px "Saira Semi Condensed",Arial'; g.fillText(`${e.T.name}  ${(dist / 1000).toFixed(1)} km`, p.x, p.y + r + (P.lock >= 1 ? 32 : 14));
          { g.fillStyle = 'rgba(4,22,28,.6)'; g.fillRect(p.x - 30, p.y - r - 12, 60, 5); g.fillStyle = red; g.fillRect(p.x - 30, p.y - r - 12, 60 * clamp(e.hp / e.T.hp, 0, 1), 5); }
          if (P.lock > 0) line(P.lock >= 1 ? red : sand, 3, () => g.arc(p.x, p.y, r + 8 + (1 - P.lock) * 26, -Math.PI / 2, -Math.PI / 2 + TAU * P.lock));
          if (P.lock >= 1) { const z = r + 15 + Math.sin(G.t * 9) * 2; line(red, 2.4, () => { g.moveTo(p.x, p.y - z); g.lineTo(p.x + z, p.y); g.lineTo(p.x, p.y + z); g.lineTo(p.x - z, p.y); g.closePath(); }); g.fillStyle = red; g.font = '700 17px "Saira Semi Condensed",Arial'; g.fillText(P.rack.some(v => v <= 0) ? 'Locked, fire!' : 'Locked, reloading', p.x, p.y - r - 32); }
          if (dist < 1700) { const t = dist / 1500, l = this.project(this.v.copy(e.pos).addScaledVector(e.vel, t).addScaledVector(P.vel, -t), cam); if (!l.behind) { line(sand, 2, () => { g.arc(l.x, l.y, 8, 0, TAU); }); g.globalAlpha = .5; line(sand, 1, () => { g.moveTo(p.x, p.y); g.lineTo(l.x, l.y); }); g.globalAlpha = 1; } }
        }
      } else if (sel || e.goal) arrow(p, col, sel ? 13 : 8, sel && (dist / 1000).toFixed(1) + ' km');
    }
    for (const l of G.loot) { const p = this.project(l.pos, cam); if (p.behind || l.pos.distanceTo(P.pos) < 260) continue; const item = !isMoney(l); g.fillStyle = TINT[l.kind]; g.beginPath(); g.arc(p.x, p.y, item ? 6 : l.kind === 'gem' ? 4.5 : 3, 0, TAU); g.fill(); if (item) { g.textAlign = 'center'; g.font = '600 13px "Saira Semi Condensed",Arial'; g.fillText(l.kind === 'repair' ? 'Repair' : 'Shield', p.x, p.y - 15); } }
    if (G.gates[0]) { const q = G.gates[0], p = this.project(q.pos, cam), far = (q.pos.distanceTo(P.pos) / 1000).toFixed(1) + ' km'; if (!p.behind && p.x > 8 && p.x < w - 8 && p.y > 8 && p.y < h - 8) { g.fillStyle = sand; g.textAlign = 'center'; g.font = '700 15px "Saira Semi Condensed",Arial'; g.fillText(far, p.x, p.y - clamp(GATE * h / q.pos.distanceTo(P.pos), 12, 200) - 14); } else arrow(p, sand, 15, far); }
    // who is locking on, and incoming missiles: an arc on the side they are
    const side = (at, c, lw, half) => { const p = this.project(at, cam); let ax = p.x - cx, ay = p.y - cy; if (p.behind) { ax = -ax; ay = Math.abs(ay) + 40; } const a = Math.atan2(ay, ax), R = Math.min(w, h) * .23; line(c, lw, () => g.arc(cx, cy, R, a - half, a + half)); };
    for (const e of G.mark.by) { const held = lockOf(e) > 1; side(e.pos, held ? red : sand, held ? 4 : 2.5, held ? .13 : .22); }
    let close = 1e9; for (const m of G.missiles) if (!m.mine && m.target === P) { close = Math.min(close, m.p.distanceTo(P.pos)); side(m.p, red, 6, .16); }
    const warn = P.pull > 1 ? (P.rock ? 'Mountain! Pull up' : 'Pull up') : close < 1e8 ? (P.flares < 1 ? 'Missile! Turn hard' : w < 760 || Input.touch ? 'Missile! Flares' : 'Missile! Drop flares or turn hard') : P.pull ? 'Pull up' : G.mark.n > 1 ? (w < 760 || Input.touch ? 'Missile lock!' : 'Missile lock! Turn away') : G.mark.n ? 'Enemy locking on' : P.hp < 25 ? 'Armour critical' : ''; if (warn) {                                     // a caution light: solid red plate, blinking
      const thumbs = Input.touch && h <= 560, y = h <= 560 && (thumbs || w >= 620) ? cy + h * .27 : w < 620 ? cy + Math.min(w, h) * .34 : ty + 56; g.textAlign = 'center'; g.font = '700 19px "Saira Semi Condensed",Arial'; const tw = g.measureText(warn).width + 30; let x = cx; if (thumbs) { const b = boxOf($('t-brake')); x = OPT.swap ? Math.max(cx, b.right + 8 + tw / 2) : Math.min(cx, b.left - 8 - tw / 2); }      // on phones, never under the buttons
      const early = warn === 'Enemy locking on'; g.shadowBlur = 0; g.globalAlpha = early || (G.t * 4 | 0) % 3 ? 1 : .45; g.fillStyle = early ? sand : '#bf2d16'; g.fillRect(x - tw / 2, y - 16, tw, 32); g.fillStyle = early ? '#0b2e38' : cream; g.fillText(warn, x, y + 1); g.globalAlpha = 1; }
    P.threat = close; this.radar(G, P);
  },

  radar(G, P) {
    const g = this.rg, r = this.rs / 2, d = this.d, R = 4200, a = Math.atan2(P.fwd.x, -P.fwd.z), ca = Math.cos(-a), sa = Math.sin(-a); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, r * 2, r * 2);
    g.save(); g.beginPath(); g.arc(r, r, r - 1, 0, TAU); g.fillStyle = 'rgba(9,40,49,.80)'; g.fill(); g.clip();
    const at = p => { const x = wrapd(p.x - P.pos.x) / R * r, z = wrapd(p.z - P.pos.z) / R * r; return [r + x * ca - z * sa, r + x * sa + z * ca, Math.hypot(x, z)]; };
    for (const i of World.islands) { const [x, y, l] = at(i); const s = i.t.size / R * r; if (l > r + s) continue; g.save(); g.translate(x, y); g.rotate(-a); g.drawImage(this.chart(i.t), -s / 2, -s / 2, s, s); g.restore(); }
    g.strokeStyle = 'rgba(248,241,226,.22)'; g.lineWidth = 1; for (const k of [.36, .72]) { g.beginPath(); g.arc(r, r, r * k, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(r, r); g.lineTo(r - r * .7, 0); g.moveTo(r, r); g.lineTo(r + r * .7, 0); g.stroke();
    const dot = (p, c, z, sq) => { let [x, y, l] = at(p); if (l > r - 6) { const k = (r - 6) / l; x = r + (x - r) * k; y = r + (y - r) * k; } g.fillStyle = c; g.beginPath(); if (sq) g.rect(x - z, y - z, z * 2, z * 2); else g.arc(x, y, z, 0, TAU); g.fill(); };
    for (const l of G.loot) dot(l.pos, TINT[l.kind], isMoney(l) ? l.kind === 'gem' ? 3 : 1.8 : 3.6); G.gates.forEach((q, i) => dot(q.pos, i ? '#5fb6cc' : '#ffd694', i ? 2.2 : 4.5));
    if (G.carrier) dot(G.carrier.pos, '#a8dfe6', 4, true);
    for (const e of G.enemies) if (!e.dead && !(e.T.dim && e.pos.distanceTo(P.pos) > 1300)) { if (e === P.target) dot(e.pos, '#f8f1e2', 6, e.T.big); dot(e.pos, e.goal ? '#ff5a3c' : '#f1c98a', 3.8, e.T.big); }
    for (const e of G.mark.by) { const [x, y, l] = at(e.pos), k = Math.min(1, (r - 6) / (l || 1)); g.strokeStyle = lockOf(e) > 1 ? '#ff5a3c' : '#ffd694'; g.lineWidth = 2; g.beginPath(); g.moveTo(r, r); g.lineTo(r + (x - r) * k, r + (y - r) * k); g.stroke(); }
    for (const m of G.missiles) if (!m.mine && (G.t * 8 | 0) % 2) dot(m.p, '#fff', 2.4);
    g.fillStyle = '#f8f1e2'; g.beginPath(); g.moveTo(r, r - 7); g.lineTo(r + 5, r + 6); g.lineTo(r, r + 3); g.lineTo(r - 5, r + 6); g.fill(); g.restore();
  },
  chart(t) { if (!t.chart) { const n = 48, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = t.at((i / n - .5) * t.size, (j / n - .5) * t.size), k = (j * n + i) * 4; im.data[k] = 150; im.data[k + 1] = 178; im.data[k + 2] = 150; im.data[k + 3] = h > 0 ? 90 + clamp(h / 400, 0, 1) * 130 : 0; } g.putImageData(im, 0, 0); t.chart = c; } return t.chart; },

  // On phones the buttons carry their own gauges, so the thumb covers nothing that matters.
  ring(id, v, n) { v = Math.round(clamp(v, 0, 1) * 40) / 40; const k = id + v + '|' + n; if (this.last['r' + id] === k) return; this.last['r' + id] = k; const b = $(id); b.style.setProperty('--v', v); if (n !== undefined) b.lastElementChild.textContent = n; },
  thumb(P) {
    const ready = P.rack.filter(v => v <= 0).length; this.ring('t-gun', P.heat); $('t-gun').classList.toggle('hot', !!P.jam);
    this.ring('t-msl', ready ? P.lock : 1 - Math.min(...P.rack) / reloadTime(), ready); $('t-msl').classList.toggle('ready', ready > 0 && P.lock >= 1);
    this.ring('t-boost', P.ab); $('t-boost').classList.toggle('hot', !!P.dry); this.ring('t-flare', P.flares >= 3 ? 1 : P.flares % 1, Math.floor(P.flares)); $('t-flare').classList.toggle('urge', P.flares >= 1 && (P.threat < 1e8 || G.mark.n > 1));
    for (const k of KITS) this.ring('t-' + k.id, k.id === 'shield' ? P.shield / 100 : P.hp / 100, P.kits[k.id]);
    const t = Math.round(Input.thr * 100); if (this.last.lever !== t) { this.last.lever = t; $('lever').style.setProperty('--t', t / 100); $('lever').setAttribute('aria-valuenow', t); }
  },
  panels(G, P) {
    this.text('score', G.score.toLocaleString()); this.text('chain', G.chain > 1 ? `×${G.mult().toFixed(2).replace(/0$/, '')}` : ''); this.text('objN', G.objective()); this.text('gotC', G.gotCoins); this.text('gotG', G.gotGems);
    this.scale('hp', P.hp / 100); $('hp').classList.toggle('low', P.hp < 35); $('shB').hidden = $('shT').hidden = P.shield <= 0; this.scale('sh', P.shield / 100); for (const k of KITS) { this.text('kn-' + k.id, '×' + P.kits[k.id]); $('ki-' + k.id).classList.toggle('none', !P.kits[k.id]); } this.scale('heat', P.heat); $('heat').classList.toggle('hot', P.jam); this.scale('ab', P.ab);
    [...$('msl').children].forEach((e, i) => { const f = Math.round(clamp(1 - P.rack[i] / reloadTime(), 0, 1) * 20) * 5 + '%'; if (e.f !== f) { e.f = f; e.style.setProperty('--f', f); e.style.opacity = f === '100%' ? 1 : .6; } }); [...$('flr').children].forEach((e, i) => e.classList.toggle('on', i < Math.floor(P.flares)));
    this.scale('thr', Input.thr); if (Input.touch) this.thumb(P);
    const b = $('goalBar'), boss = G.enemies.find(e => e.T.boss && !e.dead); b.hidden = !G.carrier && !boss; if (!b.hidden) b.firstElementChild.style.transform = `scaleX(${clamp(boss ? boss.hp / boss.T.hp : G.closest, 0, 1).toFixed(3)})`;
  }
};
