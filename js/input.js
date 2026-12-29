'use strict';
// Keyboard, mouse, touch and gamepad all end up as one steering vector and a few buttons.
const Input = {
  keys: new Set(), once: new Set(), mx: 0, my: 0, gun: false, src: 'keys', touch: false, stick: null, tb: {}, sx: 0, sy: 0, padPrev: [],
  init(stage) {
    const game = () => document.body.dataset.screen === 'play';
    addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (game() && /^(Space|Arrow|Tab|Key|Shift|Enter)/.test(e.code) && !/^(INPUT|SELECT)$/.test(e.target.tagName)) e.preventDefault(); if (!e.repeat) this.once.add(e.code); this.keys.add(e.code); if (/^(Arrow|KeyW|KeyA|KeyS|KeyD)/.test(e.code)) this.src = 'keys'; });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.gun = false; this.tb = {}; });
    stage.addEventListener('contextmenu', e => e.preventDefault());
    stage.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const r = stage.getBoundingClientRect(), k = Math.min(r.width, r.height) * .44; this.mx = clamp((e.clientX - r.left - r.width / 2) / k, -1, 1); this.my = clamp((e.clientY - r.top - r.height / 2) / k, -1, 1); if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) this.src = 'mouse'; });
    stage.addEventListener('pointerleave', () => { this.mx = this.my = 0; });
    stage.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || !game()) return; if (e.button === 0) this.gun = true; if (e.button === 2) this.once.add('fire2'); });
    addEventListener('pointerup', e => { if (e.pointerType !== 'touch' && e.button === 0) this.gun = false; });
    const zone = document.getElementById('stick'), knob = document.getElementById('knob');
    zone.addEventListener('pointerdown', e => { e.preventDefault(); const r = zone.getBoundingClientRect(); this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.src = 'touch'; knob.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;opacity:1`; try { zone.setPointerCapture(e.pointerId); } catch (_) {} });
    zone.addEventListener('pointermove', e => { const s = this.stick; if (!s || s.id !== e.pointerId) return; s.dx = clamp((e.clientX - s.x) / 58, -1, 1); s.dy = clamp((e.clientY - s.y) / 58, -1, 1); knob.firstElementChild.style.transform = `translate(${s.dx * 34}px,${s.dy * 34}px)`; });
    const end = e => { if (this.stick && this.stick.id === e.pointerId) { this.stick = null; knob.style.opacity = 0; knob.firstElementChild.style.transform = ''; } }; zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    document.querySelectorAll('[data-tb]').forEach(b => { const k = b.dataset.tb, off = () => { this.tb[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { e.preventDefault(); this.tb[k] = true; this.once.add('t-' + k); b.classList.add('on'); }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off); });
    const mark = () => { this.touch = true; document.body.classList.add('touch'); }; if (matchMedia('(pointer:coarse)').matches) mark(); addEventListener('touchstart', mark, { once: true, passive: true });
  },
  hit(...c) { return c.some(k => this.once.has(k)); }, held(...c) { return c.some(k => this.keys.has(k)); },
  read(opt) {
    let x = 0, y = 0, pad = null; const curve = v => { const a = Math.max(0, Math.abs(v) - .07) / .93; return Math.sign(v) * a * (.45 + .55 * a); };
    try { pad = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(p => p && p.connected && p.buttons.length > 7); } catch (_) {}
    const pb = i => pad && pad.buttons[i] && pad.buttons[i].pressed, pn = i => { const now = !!pb(i), was = this.padPrev[i]; this.padPrev[i] = now; return now && !was; };
    if (pad && Math.hypot(pad.axes[0], pad.axes[1]) > .15) this.src = 'pad';
    const kx = (this.held('ArrowRight', 'KeyD') ? 1 : 0) - (this.held('ArrowLeft', 'KeyA') ? 1 : 0), ky = (this.held('ArrowUp', 'KeyW') ? 1 : 0) - (this.held('ArrowDown', 'KeyS') ? 1 : 0);
    if (kx || ky || this.src === 'keys') { x = kx; y = ky; } else if (this.src === 'mouse') { x = curve(this.mx); y = -curve(this.my); } else if (this.src === 'touch') { x = curve(this.stick?.dx || 0); y = -curve(this.stick?.dy || 0); } else if (pad) { x = curve(pad.axes[0]); y = -curve(pad.axes[1]); }
    if (opt.invert) y = -y;
    const o = { x, y, gun: this.gun || this.held('Space') || this.tb.gun || pb(7), boost: this.held('ShiftLeft', 'ShiftRight') || this.tb.boost || pb(5), brake: this.held('KeyQ') || pb(4),
      missile: this.hit('KeyE', 'Enter', 'fire2', 't-missile') | pn(0), flare: this.hit('KeyF', 't-flare') | pn(1), next: this.hit('KeyR', 'Tab', 't-next') | pn(3), view: this.hit('KeyV') | pn(2), pause: this.hit('KeyP', 'Escape') | pn(9) };
    this.once.clear(); return o;
  }
};
