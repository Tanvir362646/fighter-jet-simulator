'use strict';
// The shop page: choose a pack, pay in your own bKash app, send the transaction ID to the owner, get a code back.
// The game never asks for a bKash PIN or a one-time code, and never sees them.
const SHOP = {
  pack: '2', orders: [], note: '', from: 'hangar',
  load() {
    const id = store.get('player'); this.player = Codes.isPlayer(id) ? id : code8(8); store.set('player', this.player);
    const l = store.get('orders'); this.orders = (Array.isArray(l) ? l : []).filter(o => o && Codes.isTrx(o.trx) && Codes.pack(o.pack)).slice(-10).map(o => ({ trx: o.trx, pack: o.pack, player: Codes.isPlayer(o.player) ? o.player : this.player }));
  },
  text(o) { const p = Codes.pack(o.pack); return `Fighter jet simulator order: ${p.name}, ${p.taka} taka. TrxID ${o.trx}. Player ${o.player}. ${GAME_URL}owner.html#${o.pack}.${o.trx}.${o.player}`; },
  lost() { return store.get('player') === this.player ? '' : 'This browser is not keeping data, so a code could not be added later. Open the game in a normal window and order there instead.'; },
  open(from) { this.from = from || (PAGES.includes(G.screen) && G.screen !== 'shop' ? G.screen : 'menu'); this.note = this.lost(); Snd.init(); Snd.click(); show('shop'); this.page(); $('s-back').focus({ preventScroll: true }); },
  say(t, good) { this.note = t; $('s-msg').textContent = t; $('s-msg').classList.toggle('good', !!good); if (t && G.screen === 'shop') $('s-msg').scrollIntoView({ block: 'center' }); },
  page() {
    const p = Codes.pack(this.pack), o = this.orders[this.orders.length - 1]; $('sPurse').innerHTML = purseHTML(); $('s-msg').textContent = this.note; if (!this.note) $('s-msg').classList.remove('good');
    $('packs').innerHTML = PACKS.map(q => `<button role="radio" aria-checked="${q.id === this.pack}" data-id="${q.id}"><b>${q.name}</b><span>${COIN}${q.coins.toLocaleString()}<i class="sr"> coins</i></span><span>${GEM}${q.gems}<i class="sr"> diamonds</i></span><em>৳${q.taka}</em></button>`).join('');
    $('packs').querySelectorAll('button').forEach((b, i) => { b.onclick = () => { this.pack = b.dataset.id; store.set('pack', this.pack); Snd.click(); this.page(); $('packs').children[i].focus({ preventScroll: true }); }; });
    $('s-pay').textContent = `৳${p.taka}`; $('s-num').textContent = BKASH; $('s-way').textContent = BKASH_WAY; $('s-wait').hidden = !o; if (o) { const q = Codes.pack(o.pack); $('s-order').textContent = `Your order: ${q.name}, ৳${q.taka}, TrxID ${o.trx}. Send it to ${BKASH} by SMS, then wait for the reply. A person checks every payment, so this can take a few hours. The code works only in this browser, so do not clear its data before then.`; $('s-sms').href = `sms:${BKASH}?&body=${encodeURIComponent(this.text(o))}`; }
  },
  order() {
    const trx = Codes.trx($('s-trx').value); if (!Codes.isTrx(trx)) return this.say('Copy the TrxID from the bKash message. It has about ten letters and numbers.'); if (PURSE.paid.some(t => t.slice(1) === trx)) return this.say('You have already received the pack for that TrxID.');
    this.orders = [...this.orders.filter(o => o.trx !== trx), { trx, pack: this.pack, player: this.player }].slice(-10); store.set('orders', this.orders); $('s-trx').value = ''; Snd.click(); this.say(this.lost()); this.page(); $('s-wait').scrollIntoView({ block: 'nearest' }); $('s-sms').focus({ preventScroll: true });
  },
  async copy(b, t) { const was = b.dataset.t || (b.dataset.t = b.textContent); let ok = true; try { await navigator.clipboard.writeText(t); } catch (_) { ok = NET.copy(t); } b.textContent = ok ? 'Copied' : 'Could not copy'; clearTimeout(b.tm); b.tm = setTimeout(() => { b.textContent = was; }, 1800); },
  async redeem(s) {                             // true when a pack was added
    const c = Codes.pull(s); if (!c) return this.say('That is not a complete code. Copy the whole reply and paste it here.'), false;
    if (!(window.crypto && crypto.subtle)) return this.say(`This page is not secure, so codes cannot be checked here. Open ${GAME_URL}`), false;
    if (this.checking) return false; this.checking = true;
    try {
      const tried = [...this.orders, ...PURSE.paid.map(t => ({ trx: t.slice(1), player: this.player, done: true }))]; let hit = null; for (const o of tried) if (await Codes.check({ player: o.player, pack: c.pack, trx: o.trx }, c.sig)) { hit = o; break; }
      if (!hit) return this.say('This code does not match an order made in this browser. Open the game where you placed the order and paste the code there.'), false;
      if (hit.done || PURSE.paid.some(t => t.slice(1) === hit.trx)) return this.say('This code has already been used.'), false;
      const p = Codes.pack(c.pack); PURSE.paid.push(c.pack + hit.trx); PURSE.coins += p.coins; PURSE.gems += p.gems; store.set('purse', PURSE); this.orders = this.orders.filter(o => o.trx !== hit.trx); store.set('orders', this.orders); $('s-code').value = '';
      Snd.gem(); Snd.fanfare(true); this.say(`Thank you! ${p.coins.toLocaleString()} coins and ${p.gems} diamonds were added.`, true); return true;
    } catch (_) { this.say('The code could not be checked. Try again.'); return false; } finally { this.checking = false; if (G.screen === 'shop') this.page(); }
  },
  fromLink() { const m = /^#code=/.test(location.hash) && location.hash; if (!m) return false; try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {} this.from = 'menu'; this.redeem(m); return true; },
  init() {
    const q = store.get('pack'); if (Codes.pack(q)) this.pack = q;      // phones often reload the page while the player is in the bKash app
    this.load(); $('s-copy').onclick = e => this.copy(e.currentTarget, BKASH); $('s-send').onclick = () => this.order(); $('s-text').onclick = e => this.copy(e.currentTarget, this.text(this.orders[this.orders.length - 1])); $('s-add').onclick = () => this.redeem($('s-code').value); $('s-back').onclick = () => closeShop(); $('h-shop').onclick = () => this.open('hangar');
    $('s-drop').onclick = e => { const b = e.currentTarget, off = () => { clearTimeout(b.tm); b.sure = false; b.textContent = 'Remove this order'; }; if (!b.sure) { b.sure = true; b.textContent = 'Press again. A code for this order will not work after that'; b.tm = setTimeout(off, 5000); return; } off(); this.orders = this.orders.slice(0, -1); store.set('orders', this.orders); Snd.click(); this.say(''); this.page(); $('s-back').focus({ preventScroll: true }); };
    $('s-trx').onkeydown = e => { if (e.key === 'Enter') this.order(); }; $('s-code').onkeydown = e => { if (e.key === 'Enter') this.redeem(e.currentTarget.value); };
    addEventListener('hashchange', () => { if (/^#code=/.test(location.hash) && G.screen !== 'play' && !G.paused && !G.busy) { this.fromLink(); show('shop'); this.page(); } });
  }
};
function closeShop() { Snd.click(); if (SHOP.from === 'hangar') openHangar(); else show(SHOP.from); }
