'use strict';
// Accounts: "Continue with Google", and a copy of the player's progress in the cloud, through Firebase (free plan).
// Paste the firebaseConfig of your Firebase project here to switch accounts on. It is meant to be public: firestore.rules
// protects the data. While it is empty the game shows no account button, and progress stays in the browser as before.
const ACCOUNT_CONFIG = null;                     // { apiKey: '...', authDomain: '...', projectId: '...', appId: '...' }
const FIREBASE = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';

const ACC = {
  config: ACCOUNT_CONFIG, user: null, sdk: null, lib: null, changes: 0, working: null,

  // ---------------------------------------------------------------- the two sides of a save
  local() { return { v: 1, player: SHOP.player, orders: SHOP.orders, purse: JSON.parse(JSON.stringify(PURSE)), best: { ...BEST } }; },
  clean(c) {                                   // a save from the cloud is checked like any other input
    const s = c && typeof c === 'object' ? c : {}, best = {}, b = s.best && typeof s.best === 'object' ? s.best : {};
    for (const S of SORTIES) { const q = b[S.id]; if (q && Number.isFinite(q.score) && Number.isFinite(q.wings)) best[S.id] = { score: Math.max(0, Math.round(q.score)), wings: clamp(Math.floor(q.wings), 0, 3) }; }
    return { player: Codes.isPlayer(s.player) ? s.player : null, orders: Array.isArray(s.orders) ? s.orders : [], purse: s.purse && typeof s.purse === 'object' ? s.purse : {}, best, rev: Number.isInteger(s.rev) ? s.rev : 0 };
  },
  // Both sides moved on. base is the part of mine that theirs already counts, so only the difference is added; there is none on a first visit.
  join(mine, theirs, base) {
    const a = mine.purse, b = theirs.purse, z = base || {}, list = v => Array.isArray(v) ? v : [], both = (x, y) => [...new Set([...list(x), ...list(y)])], num = v => Number.isFinite(v) ? v : 0, up = {}, kits = {}, best = { ...theirs.best };
    const twice = list(a.paid).filter(t => list(b.paid).includes(t) && !list(z.paid).includes(t)).map(t => Codes.pack(t[0])).filter(Boolean), money = k => Math.max(0, num(a[k]) + num(b[k]) - num(z[k]) - twice.reduce((s, p) => s + p[k], 0));      // twice: one code used on both sides
    for (const u of UPGRADES) up[u.id] = Math.max(num(a.up && a.up[u.id]), num(b.up && b.up[u.id])); for (const k of KITS) { const x = num(a.kits && a.kits[k.id]), y = num(b.kits && b.kits[k.id]); kits[k.id] = z.kits ? clamp(x + y - num(z.kits[k.id]), 0, MAXKITS) : Math.max(x, y); }
    for (const [id, q] of Object.entries(mine.best)) best[id] = { score: Math.max(q.score, best[id] ? best[id].score : 0), wings: Math.max(q.wings, best[id] ? best[id].wings : 0) };
    const seen = new Set(), paid = both(a.paid, b.paid), orders = [...theirs.orders, ...mine.orders].filter(o => o && !seen.has(o.trx) && seen.add(o.trx) && !paid.some(t => t.slice(1) === o.trx));
    return { player: theirs.player || mine.player, orders, best, purse: { ...a, coins: money('coins'), gems: money('gems'), up, kits, own: both(a.own, b.own), jets: both(a.jets, b.jets), paid } };
  },
  // For every device, the id of the last save the cloud took in from it: { device: [id, rev] }. A save can arrive although its answer is lost.
  marks(c) { const m = c && c.purse && c.purse.marks, o = {}; if (m && typeof m === 'object' && !Array.isArray(m)) for (const [d, v] of Object.entries(m)) if (Codes.isPlayer(d) && Array.isArray(v) && typeof v[0] === 'string' && Number.isInteger(v[1])) o[d] = [v[0], v[1]]; return o; },
  mark(c, dev, id, rev) { const l = Object.entries({ ...this.marks(c), [dev]: [id, rev] }).sort((a, b) => b[1][1] - a[1][1]).slice(0, 25); return Object.fromEntries(l); },
  choose(mine, cloud, note, uid) {             // note: what this browser last agreed with the cloud
    if (!cloud) return mine; const c = this.clean(cloud); if (!note || note.uid !== uid) return this.join(mine, c);      // first time here: what was won as a guest comes along
    if (note.rev === c.rev) return mine; const last = this.marks(cloud)[note.dev], done = last && (note.tries || []).find(t => t.id === last[0]);
    return note.dirty ? this.join(mine, c, done ? done.base : note.base) : c;
  },
  put(s) {
    this.quiet = true; store.set('player', s.player || SHOP.player); store.set('orders', s.orders); store.set('purse', s.purse); store.set('best', s.best); this.quiet = false;
    for (const k in BEST) delete BEST[k]; Object.assign(BEST, s.best); SHOP.load(); loadPurse(); store.set('purse', PURSE); setJet(PURSE.jet); this.redraw();
  },
  reread() {                                   // another tab of this browser may have changed the save
    const was = JSON.stringify(this.local()), jet = PURSE.jet, look = jet + PURSE.paint, air = this.flying(); this.quiet = true; for (const k in BEST) delete BEST[k]; Object.assign(BEST, store.get('best')); SHOP.load(); loadPurse(); if (air) PURSE.jet = jet; this.quiet = false;
    if (JSON.stringify(this.local()) === was) return; this.changes++; if (air) return; if (look !== PURSE.jet + PURSE.paint) setJet(PURSE.jet); this.redraw();
  },
  redraw() { const s = G.screen; if (s === 'menu') drawModes(); if (s === 'chapters') drawChapters(); if (s === 'free') drawMenu(); if (s === 'hangar') drawHangar(); if (s === 'shop') SHOP.page(); if (s === 'account') this.page(); },
  flying: () => G.screen === 'play' || G.paused || G.busy || G.screen === 'load',

  // ---------------------------------------------------------------- talking to Firebase
  load() { return this.lib || (this.lib = Promise.all(['app', 'auth', 'firestore-lite'].map(n => import(`${FIREBASE}${n}.js`))).then(([a, u, f]) => { const app = a.initializeApp(this.config), auth = u.getAuth(app); return this.sdk = { u, f, auth, db: f.getFirestore(app), google: new u.GoogleAuthProvider() }; }).then(k => { k.u.onAuthStateChanged(k.auth, user => this.changed(user)); return k; }).catch(e => { this.lib = null; throw e; })); },
  changed(user) { this.user = user || null; if (this.user) this.sync(); else this.page(); this.button(); },
  touch() { if (this.quiet || !this.config) return; this.changes++; const n = store.get('sync'); if (n && !n.dirty) store.set('sync', { ...n, dirty: true }); if (!this.user) return; clearTimeout(this.later); this.later = setTimeout(() => this.sync(), 6000); },
  sync() { return this.working || (this.working = this.meet().finally(() => { this.working = null; })); },
  async meet() {                               // one step: read the cloud, settle on one save, write it back. True when it worked
    const k = this.sdk, user = this.user; if (!k || !user || this.gone) return false;
    if (this.flying()) { clearTimeout(this.later); this.later = setTimeout(() => this.sync(), 3000); return false; }      // never swap a jet in the air
    if (store.get('player')) this.reread(); this.page('Saving…'); const at = this.changes, ref = k.f.doc(k.db, 'saves', user.uid), mine = this.local(), part = p => ({ coins: p.coins, gems: p.gems, kits: { ...p.kits }, paid: [...(p.paid || [])] }), base = part(mine.purse); let note = store.get('sync'), out, rev;
    if (!note || note.uid !== user.uid) note = { uid: user.uid, rev: 0, dirty: true }; const dev = Codes.isPlayer(note.dev) ? note.dev : code8(8), tries = note.tries || [], same = tries.find(t => JSON.stringify(t.base) === JSON.stringify(base)), id = same ? same.id : code8(10);
    store.set('sync', note = { ...note, dev, tries: [...tries.filter(t => t !== same), { id, base }].slice(-60) });       // written down first, so that a lost answer is never counted twice
    try { await k.f.runTransaction(k.db, async t => { const d = await t.get(ref), cloud = d.exists() ? d.data() : null; out = this.choose(mine, cloud, note, user.uid); rev = (cloud && Number.isInteger(cloud.rev) ? cloud.rev : 0) + 1; t.set(ref, { v: 1, rev, player: out.player || mine.player, orders: out.orders.slice(-10), purse: { ...out.purse, marks: this.mark(cloud, dev, id, rev) }, best: out.best, updatedAt: k.f.serverTimestamp() }); }); }
    catch (e) { console.warn(e); this.page('Your progress could not be saved online. It is safe in this browser, and the game will try again.'); clearTimeout(this.later); this.later = setTimeout(() => this.sync(), 60000); return false; }
    if (this.user !== user) return false; const news = out !== mine, behind = at !== this.changes || news && this.flying(); if (news && !behind) this.put(out);      // behind: this browser still has to take in what the cloud now holds
    store.set('sync', { uid: user.uid, dev, rev: behind && news ? rev - 1 : rev, dirty: behind, base: part(news && !behind ? out.purse : mine.purse) }); if (behind) { clearTimeout(this.later); this.later = setTimeout(() => this.sync(), 3000); } this.page('Saved.'); this.button(); return true;
  },

  // ---------------------------------------------------------------- the account page
  enter() {                                    // straight from the tap to the window, or the browser blocks it
    if (!this.sdk) { this.page('One moment…'); this.load().then(() => this.page('Ready. Press the button again.'), () => this.page('Google sign-in could not be reached. Check your connection.')); return; }
    this.page('Choose your Google account in the new window.');
    this.sdk.u.signInWithPopup(this.sdk.auth, this.sdk.google).catch(e => { const c = e && e.code; if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return this.page(''); console.warn(e); this.page(c === 'auth/popup-blocked' ? 'Your browser blocked the window. Allow pop-ups for this page and press the button again.' : 'Google sign-in did not work. If you opened the game inside another app, open it in Chrome or Safari instead.'); });
  },
  async leave() {
    let ok = await this.sync(); for (let i = 0; i < 3 && ok && (store.get('sync') || {}).dirty; i++) ok = await this.sync(); if (!ok || (store.get('sync') || {}).dirty) return this.page('Your progress must be saved before you sign out. Check your connection and try again.'); const k = this.sdk; await k.u.signOut(k.auth); this.quiet = true; for (const n of ['purse', 'best', 'orders', 'player', 'sync']) try { localStorage.removeItem('kestrel-' + n); } catch (_) {} this.quiet = false;
    for (const n in BEST) delete BEST[n]; SHOP.load(); loadPurse(); setJet(PURSE.jet); this.page('You are signed out. Your progress is waiting in your account.');
  },
  async remove(b) {
    if (!b.sure) { b.sure = true; b.textContent = 'Press again to delete it for good'; setTimeout(() => { b.sure = false; b.textContent = 'Delete my account'; }, 5000); return; }
    if (this.gone) return; const k = this.sdk, user = this.user, at = Date.parse(user.metadata && user.metadata.lastSignInTime); this.gone = true; this.page('Deleting…');      // gone: no save may start until this is over
    try { if (!(Date.now() - at < 240000)) await k.u.reauthenticateWithPopup(user, k.google); await this.working; clearTimeout(this.later); await k.f.deleteDoc(k.f.doc(k.db, 'saves', user.uid)); try { await k.u.deleteUser(user); } catch (e) { if (e.code !== 'auth/requires-recent-login') throw e; await k.u.reauthenticateWithPopup(user, k.google); await k.u.deleteUser(user); } this.user = null; try { localStorage.removeItem('kestrel-sync'); } catch (_) {} this.page('Your account and its online save are deleted. Your progress stays in this browser.'); this.button(); }
    catch (e) { console.warn(e); this.page('The account could not be deleted. Sign out, sign in again and try once more.'); } finally { this.gone = false; }
  },
  page(t) {
    if (t !== undefined) $('a-msg').textContent = t; const u = this.user; $('a-in').hidden = !!u; $('a-out').hidden = !u; $('a-who').textContent = u ? `Signed in as ${u.displayName || u.email || 'a Google user'}.` : 'You are playing as a guest. Your progress is only in this browser.';
  },
  button() { const b = $('acct'), u = this.user; b.hidden = !this.config; b.textContent = ''; const s = document.createElement('span'); s.textContent = u ? (u.displayName || 'Account').split(' ')[0] : 'Sign in'; b.append(s); },
  init() {
    const set = store.set; store.set = (k, v) => { set.call(store, k, v); if (k === 'purse' || k === 'best' || k === 'orders') this.touch(); }; this.button(); this.page();
    $('acct').onclick = () => { Snd.init(); Snd.click(); this.page(''); show('account'); $('a-back').focus({ preventScroll: true }); this.load().catch(() => {}); }; $('a-google').onclick = () => this.enter(); $('a-save').onclick = () => this.sync(); $('a-leave').onclick = () => this.leave(); $('a-delete').onclick = e => this.remove(e.currentTarget); $('a-back').onclick = () => { Snd.click(); show('menu'); };
    if (this.config && store.get('sync')) this.load().catch(() => {});                                 // only for players who have signed in here before
    addEventListener('storage', e => { if (!e.key || /^kestrel-(purse|best|orders|player)$/.test(e.key)) this.reread(); });      // guests too: an old tab must not write over a pack added in a new one
    document.addEventListener('visibilitychange', () => { if (!document.hidden && store.get('player')) this.reread(); if (document.hidden && this.user && this.changes && !this.flying()) this.sync(); });
  }
};
