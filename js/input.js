'use strict';
// Keyboard, mouse, touch and gamepad all end up as one steering vector and a few buttons.

// A phone held upright shows the game turned a quarter clockwise (style.css does the turning), so it is always horizontal.
// Browsers still report fingers and boxes in upright coordinates; these two give them as the game sees them.
// In a split screen the window can be upright while the device is sideways; then there is nothing to turn.
const TURNED = { mq: matchMedia('(pointer:coarse) and (orientation:portrait)'), get matches() { return this.mq.matches && !document.documentElement.classList.contains('flat'); } };
function lieFlat() { const was = TURNED.matches; document.documentElement.classList.toggle('flat', /^landscape/.test(screen.orientation && screen.orientation.type || '')); if (was !== TURNED.matches) Input.release(); }
const spot = e => TURNED.matches ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
const boxOf = el => { const r = el.getBoundingClientRect(); return TURNED.matches ? { left: r.top, right: r.bottom, top: innerWidth - r.right, bottom: innerWidth - r.left, width: r.height, height: r.width } : r; };
const Input = {
  keys: new Set(), once: new Set(), mx: 0, my: 0, gun: false, src: 'keys', touch: false, stick: null, tb: {}, thr: .5, lever: null, sx: 0, sy: 0, padPrev: [],
  init(stage) {
    const game = () => document.body.dataset.screen === 'play', coarse = matchMedia('(pointer:coarse)').matches;
    // Phone layout follows the fingers: a touchscreen laptop goes back to its own layout when the mouse moves.
    const mark = on => { if (this.touch === on) return; this.touch = on; document.body.classList.toggle('touch', on); if (HUD.w) HUD.resize(HUD.w, HUD.h); };
    addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.target.type === 'text' && e.code !== 'Escape') return; if (game() && /^(Space|Arrow|Tab|Key|Shift|Enter)/.test(e.code) && !/^(INPUT|SELECT)$/.test(e.target.tagName)) e.preventDefault(); if (!e.repeat) this.once.add(e.code); this.keys.add(e.code); if (/^(Arrow|KeyW|KeyA|KeyS|KeyD)/.test(e.code)) this.src = 'keys'; });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.release());
    stage.addEventListener('contextmenu', e => { if (game()) e.preventDefault(); });      // right click is the missile only in flight; on the pages it is how people paste
    stage.addEventListener('wheel', e => { if (!game() || e.ctrlKey) return; e.preventDefault(); const m = e.deltaMode, px = e.deltaY * (m === 1 ? 33 : m === 2 ? 400 : 1); this.thr = clamp(this.thr - clamp(px, -100, 100) * .0008, 0, 1); }, { passive: false });
    stage.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const r = boxOf(stage), p = spot(e), k = Math.min(r.width, r.height) * .44; this.mx = clamp((p.x - r.left - r.width / 2) / k, -1, 1); this.my = clamp((p.y - r.top - r.height / 2) / k, -1, 1); if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) { this.src = 'mouse'; if (!coarse) mark(false); } });
    stage.addEventListener('pointerleave', () => { this.mx = this.my = 0; });
    stage.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || !game()) return; if (e.button === 0) this.gun = true; if (e.button === 2) this.once.add('fire2'); });
    addEventListener('pointerup', e => { if (e.pointerType !== 'touch' && e.button === 0) this.gun = false; });
    const zone = document.getElementById('stick'), knob = this.knob = document.getElementById('knob'), lever = document.getElementById('lever');
    zone.addEventListener('pointerdown', e => { e.preventDefault(); if (this.stick) return; const r = boxOf(zone), p = spot(e); this.stick = { id: e.pointerId, x: p.x, y: p.y }; this.src = 'touch'; knob.style.cssText = `left:${p.x - r.left}px;top:${p.y - r.top}px;opacity:1`; try { zone.setPointerCapture(e.pointerId); } catch (_) {} });
    zone.addEventListener('pointermove', e => { const s = this.stick; if (!s || s.id !== e.pointerId) return; const p = spot(e); s.dx = clamp((p.x - s.x) / 58, -1, 1); s.dy = clamp((p.y - s.y) / 58, -1, 1); knob.firstElementChild.style.transform = `translate(${s.dx * 34}px,${s.dy * 34}px)`; });
    const end = e => { if (this.stick && this.stick.id === e.pointerId) this.dropStick(); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
    // Speed lever: stays where it is left. The middle is normal cruising speed, with a small notch to find it again.
    const slide = e => { const r = boxOf(lever), v = clamp((r.bottom - 22 - spot(e).y) / (r.height - 44), 0, 1), was = this.thr; this.thr = Math.abs(v - .5) < .06 ? .5 : v; if (this.thr === .5 && was !== .5) buzz(8); };
    lever.addEventListener('pointerdown', e => { e.preventDefault(); if (this.lever !== null) return; this.lever = e.pointerId; lever.classList.add('on'); slide(e); try { lever.setPointerCapture(e.pointerId); } catch (_) {} });
    lever.addEventListener('pointermove', e => { if (this.lever === e.pointerId) slide(e); });
    const drop = e => { if (this.lever === e.pointerId) { this.lever = null; lever.classList.remove('on'); } }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lever.addEventListener(t, drop);
    document.querySelectorAll('[data-tb]').forEach(b => { const k = b.dataset.tb, off = () => { this.tb[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { e.preventDefault(); this.tb[k] = true; this.once.add('t-' + k); b.classList.add('on'); buzz(10); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) b.addEventListener(t, off); });
    document.getElementById('pad').addEventListener('touchstart', e => e.preventDefault(), { passive: false });      // keeps the iPhone text magnifier away from a tap-and-hold
    lieFlat(); TURNED.mq.addEventListener('change', () => { this.release(); lieFlat(); });      // the finger is somewhere else once the screen turns
    if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', lieFlat); addEventListener('resize', lieFlat);
    if (coarse) mark(true); addEventListener('touchstart', () => mark(true), { passive: true });
  },
  dropStick() { this.stick = null; if (this.knob) { this.knob.style.cssText = ''; this.knob.firstElementChild.style.transform = ''; } },
  release() {                                   // let go of everything: a finger lifted on another screen is never reported here
    this.keys.clear(); this.once.clear(); this.gun = false; this.tb = {}; this.lever = null; this.dropStick(); document.querySelectorAll('#pad .on').forEach(b => b.classList.remove('on'));
  },
  hit(...c) { return c.some(k => this.once.has(k)); }, held(...c) { return c.some(k => this.keys.has(k)); },
  read(opt, dt = 1 / 60) {
    let x = 0, y = 0, pad = null; const curve = v => { const a = Math.max(0, Math.abs(v) - .07) / .93; return Math.sign(v) * a * (.45 + .55 * a); };
    try { pad = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(p => p && p.connected && p.buttons.length > 7); } catch (_) {}
    const pb = i => pad && pad.buttons[i] && pad.buttons[i].pressed, pn = i => { const now = !!pb(i), was = this.padPrev[i]; this.padPrev[i] = now; return now && !was; };
    if (pad && Math.hypot(pad.axes[0], pad.axes[1]) > .15) this.src = 'pad';
    const kx = (this.held('ArrowRight', 'KeyD') ? 1 : 0) - (this.held('ArrowLeft', 'KeyA') ? 1 : 0), ky = (this.held('ArrowUp', 'KeyW') ? 1 : 0) - (this.held('ArrowDown', 'KeyS') ? 1 : 0);
    if (kx || ky || this.src === 'keys') { x = kx; y = ky; } else if (this.src === 'mouse') { x = curve(this.mx); y = -curve(this.my); } else if (this.src === 'touch') { x = curve(this.stick?.dx || 0); y = -curve(this.stick?.dy || 0); } else if (pad) { x = curve(pad.axes[0]); y = -curve(pad.axes[1]); }
    if (opt.invert) y = -y;
    const step = (this.held('KeyX', 'Equal', 'NumpadAdd') || pb(12) ? 1 : 0) - (this.held('KeyZ', 'Minus', 'NumpadSubtract') || pb(13) ? 1 : 0); if (step && G.screen === 'play') this.thr = clamp(this.thr + step * dt * .8, 0, 1);
    const o = { x, y, thr: this.thr, gun: this.gun || this.held('Space') || this.tb.gun || pb(7), boost: this.held('ShiftLeft', 'ShiftRight') || this.tb.boost || pb(5), brake: this.held('KeyQ', 'KeyB') || this.tb.brake || pb(4) || pb(6),
      missile: this.hit('KeyE', 'Enter', 'fire2', 't-missile') | pn(0), flare: this.hit('KeyF', 't-flare') | pn(1), repair: this.hit('Digit1', 'Numpad1', 't-repair') | pn(14), shield: this.hit('Digit2', 'Numpad2', 't-shield') | pn(15), next: this.hit('KeyR', 'Tab', 't-next') | pn(3), view: this.hit('KeyV', 't-view') | pn(2), pause: this.hit('KeyP', 'Escape') | pn(9) };
    this.once.clear(); return o;
  }
};
// A short tick under the thumb, on phones that can.
function buzz(ms) { if (Input.touch && OPT.buzz) try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} }
