'use strict';
// What the shop sells, and the code that proves a pack was paid for. Used by the game and by owner.html.
// A player pays in their own bKash app and sends the transaction ID (TrxID) to the owner. The owner finds the
// money in bKash, and owner.html signs a code for that player, that pack and that TrxID with a private key only the owner has.
// The game checks the signature with the public key below, so nobody else can make a code.
const BKASH = '01836264771', BKASH_WAY = 'Send Money';      // for a bKash business account (such as a Personal Retail Account) put its number here and 'Payment'
const GAME_URL = 'https://tanvir362646.github.io/fighter-jet-simulator/';
const PACKS = [                                // price in taka
  { id: '1', name: 'Pilot pack', taka: 50, coins: 1500, gems: 10 },
  { id: '2', name: 'Wingman pack', taka: 100, coins: 3500, gems: 25 },
  { id: '3', name: 'Ace pack', taka: 200, coins: 8000, gems: 60 },
  { id: '4', name: 'Squadron pack', taka: 500, coins: 24000, gems: 180 }
];
const PUBLIC_KEY = { kty: 'EC', crv: 'P-256', x: 'aIFHqJVOiC-8byAYBTAJBR4fH5I7MVfL-g1Si2p6oXg', y: 'D56H8CBb148W_tA2Da9KLHIOe8Tc0xLXHnWyMFPrWIw' };
const Codes = {
  ec: { name: 'ECDSA', namedCurve: 'P-256' }, how: { name: 'ECDSA', hash: 'SHA-256' },
  trx: s => (typeof s === 'string' ? s : '').toUpperCase().replace(/[^A-Z0-9]/g, ''), isTrx: s => /^[A-Z0-9]{8,12}$/.test(s), isPlayer: s => /^[A-Z0-9]{8}$/.test(s), pack: id => PACKS.find(p => p.id === id),
  text: o => new TextEncoder().encode(`fighter-jet-simulator|${o.player}|${o.pack}|${o.trx}`),
  pull(s) { const m = /(?:code=|^|\s)([1-9])([A-Za-z0-9_-]{86})(?![A-Za-z0-9_-])/.exec(typeof s === 'string' ? s : ''); return m && { pack: m[1], sig: m[2] }; },      // finds a code in a link or a whole message
  async check(o, sig) { const k = await crypto.subtle.importKey('jwk', PUBLIC_KEY, this.ec, false, ['verify']), b = atob(sig.replace(/-/g, '+').replace(/_/g, '/')); return crypto.subtle.verify(this.how, k, Uint8Array.from(b, c => c.charCodeAt(0)), this.text(o)); },
  async sign(o, d) { const k = await crypto.subtle.importKey('jwk', { ...PUBLIC_KEY, d }, this.ec, false, ['sign']), s = new Uint8Array(await crypto.subtle.sign(this.how, k, this.text(o))); return o.pack + btoa(String.fromCharCode(...s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''); }
};
