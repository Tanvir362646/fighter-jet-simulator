'use strict';
// Coins, diamonds, the pickups that float over the strait, and the hangar where they are spent.
const UPGRADES = [
  { id: 'armour', name: 'Armour plating', what: 'Hits do 10% less damage per level' },
  { id: 'reload', name: 'Missile loader', what: 'Missiles reload 12% faster per level' },
  { id: 'burner', name: 'Afterburner tank', what: 'Afterburner lasts 20% longer per level' },
  { id: 'power', name: 'Stronger weapons', what: 'Guns and missiles do 10% more damage per level' },
  { id: 'guns', name: 'Gun cooling', what: 'Guns heat up 12% slower per level' }
];
const PRICES = [150, 350, 700];            // coins for levels one, two and three
// Kits are carried and used in flight. A fallen raider sometimes drops the same thing, to be used on the spot.
const KITS = [
  { id: 'repair', name: 'Repair kit', what: 'Restores 50 armour', cost: 60, icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>' },
  { id: 'shield', name: 'Shield', what: 'Takes the next 60 damage for you', cost: 80, icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l8 3v6c0 5.500-3.400 9.300-8 11-4.600-1.700-8-5.500-8-11V5z"/></svg>' }
], MAXKITS = 20;
const PAINTS = [
  { id: 'kestrel', name: 'Factory paint', gems: 0, swatch: ['#c9cfcd', '#e8452a'], paint: {} },
  { id: 'desert', name: 'Desert', gems: 5, swatch: ['#c79a63', '#5a3a22'], paint: { base: '#cfa873', camo: ['#a87b4b', '#b98c58', '#dcbd8c'], stripe: '#5a3a22', tail: '#b98c58' } },
  { id: 'ocean', name: 'Deep ocean', gems: 5, swatch: ['#2f6f8f', '#f1c98a'], paint: { base: '#3b7d9c', camo: ['#23536d', '#2f6f8f', '#5b9ab3'], stripe: '#f1c98a', tail: '#23536d' } },
  { id: 'night', name: 'Night raid', gems: 10, swatch: ['#23262c', '#e8452a'], paint: { base: '#2b2f36', camo: ['#1c1f24', '#363b44', '#23262c'], stripe: '#e8452a', tail: '#1c1f24', rough: 85, metal: 110 } },
  { id: 'gold', name: 'Gold ace', gems: 20, swatch: ['#d6a531', '#3a1512'], paint: { base: '#d9a62e', camo: ['#c08f22', '#e5bb52', '#cf9c28'], stripe: '#3a1512', tail: '#c08f22', rough: 62, metal: 215 } }
];
const whole = (v, max) => Number.isFinite(v) ? clamp(Math.floor(v), 0, max) : 0;
const PURSE = { coins: 0, gems: 0, up: {}, own: ['kestrel'], paint: 'kestrel', jets: ['kestrel'], jet: 'kestrel', kits: { repair: 2, shield: 2 }, paid: [] };
function loadPurse() {                     // trust nothing in storage: a damaged save must not break the game
  const s = store.get('purse') || {}; PURSE.coins = whole(s.coins, 1e7); PURSE.gems = whole(s.gems, 1e6);
  for (const u of UPGRADES) PURSE.up[u.id] = whole(s.up && s.up[u.id], PRICES.length);
  for (const k of KITS) PURSE.kits[k.id] = s.kits ? whole(s.kits[k.id], MAXKITS) : 2;                 // two of each to begin with
  PURSE.paid = (Array.isArray(s.paid) ? s.paid : []).filter(t => typeof t === 'string' && Codes.pack(t[0]) && Codes.isTrx(t.slice(1))).slice(-200);
  PURSE.own = PAINTS.map(p => p.id).filter(id => id === 'kestrel' || Array.isArray(s.own) && s.own.includes(id)); PURSE.paint = PURSE.own.includes(s.paint) ? s.paint : 'kestrel';
  PURSE.jets = CRAFT.map(c => c.id).filter(id => id === 'kestrel' || Array.isArray(s.jets) && s.jets.includes(id)); PURSE.jet = PURSE.jets.includes(s.jet) ? s.jet : 'kestrel';
}
const level = id => G.net ? 0 : PURSE.up[id] || 0, reloadTime = () => RELOAD * (1 - .12 * level('reload'));
function earn(coins, gems = 0) { PURSE.coins += coins; PURSE.gems += gems; G.gotCoins = (G.gotCoins || 0) + coins; G.gotGems = (G.gotGems || 0) + gems; store.set('purse', PURSE); }
function wearPaint(id) {
  const p = PAINTS.find(p => p.id === PURSE.paint), J = JETS[id], t = paint({ ...J, paint: { ...J.paint, ...p.paint } }), m = Models.kind(id).mat;
  for (const k of ['map', 'roughnessMap', 'bumpMap']) if (m[k]) m[k].dispose(); m.map = t.map; m.roughnessMap = m.metalnessMap = t.rm; m.bumpMap = t.bump; m.needsUpdate = true;
}

function useKit(id) {
  if (!P.alive || G.over || P.kitT > 0 && P.kitL === id) return; const say = t => { Snd.deny(); HUD.toast(t, 1); };
  if (!(P.kits[id] > 0)) return say(id === 'repair' ? 'No repair kits' : 'No shields'); if (id === 'repair' && P.hp + P.mend >= 99) return say('Armour is full'); if (id === 'shield' && P.shield >= 60) return say('Shield is full');
  P.kits[id]--; P.kitT = 1; P.kitL = id; if (!G.net) store.set('purse', PURSE); boost(id, id === 'repair' ? 50 : 60);
}
function boost(id, n) { if (id === 'repair') { P.mend += n; HUD.toast('Repairing'); Snd.mend(); } else { P.shield = Math.min(100, P.shield + n); P.glow = 1; HUD.toast('Shield up'); Snd.shieldUp(); } buzz(25); }

// ---------------------------------------------------------------- pickups
const LOOT = {
  repair: merge([new THREE.BoxGeometry(22, 7, 6), new THREE.BoxGeometry(7, 22, 6)]), repairMat: aired(new THREE.MeshStandardMaterial({ color: 0x2fbf62, metalness: .2, roughness: .35, emissive: 0x18c050, emissiveIntensity: 1.5 })),
  shield: merge([new THREE.CylinderGeometry(11, 11, 4, 6).rotateX(Math.PI / 2), new THREE.TorusGeometry(14, 1.4, 8, 6)]), shieldMat: aired(new THREE.MeshStandardMaterial({ color: 0x2f6fd0, metalness: .3, roughness: .3, emissive: 0x2a7cff, emissiveIntensity: 1.7 })),
  coin: new THREE.CylinderGeometry(9, 9, 2, 28).rotateX(Math.PI / 2), gem: new THREE.OctahedronGeometry(9).scale(.85, 1.25, .85),
  coinMat: aired(new THREE.MeshStandardMaterial({ color: 0xffbf3a, metalness: .85, roughness: .28, emissive: 0xff9a10, emissiveIntensity: .7 })),
  gemMat: aired(new THREE.MeshPhysicalMaterial({ color: 0x3fd8ff, metalness: .1, roughness: .05, clearcoat: 1, flatShading: true, emissive: 0x12a8e8, emissiveIntensity: 1.3 }))
};
const TINT = { coin: '#ffc94d', gem: '#7fe6ff', repair: '#7dff9a', shield: '#7fb2ff' }, isMoney = l => l.kind === 'coin' || l.kind === 'gem';
function dropItem(e) { if (G.net || !e.T.big && !e.T.boss && Math.random() > .34) return; addLoot(P.hp < 60 || Math.random() < .5 ? 'repair' : 'shield', e.pos.x, Math.max(e.pos.y, 90), e.pos.z); }
function addLoot(kind, x, y, z) { const g = new THREE.Mesh(LOOT[kind], LOOT[kind + 'Mat']), pos = new V3(x, Math.max(y, World.ground(x, z) + 60), z); g.position.copy(pos); scene.add(g); G.loot.push({ kind, g, pos }); }
function dropTrail() {                     // a curving line of coins ahead of the jet; every second one ends in a diamond
  G.trailsLeft--; G.trailN = (G.trailN || 0) + 1; let a = P.yaw + rand(-.45, .45), x = P.pos.x - Math.sin(a) * 1150, z = P.pos.z - Math.cos(a) * 1150, y = clamp(P.pos.y + rand(-160, 120), 130, 1200); const bend = rand(-.09, .09), climb = rand(-9, 12);
  for (let i = 0; i < 8; i++) { addLoot('coin', x, y, z); a += bend; x -= Math.sin(a) * 78; z -= Math.cos(a) * 78; y = Math.max(110, y + climb); } if (G.trailN % 2 === 0) addLoot('gem', x, y + 12, z); else if (G.trailN % 3 === 0 && !G.net) addLoot(Math.random() < .5 ? 'repair' : 'shield', x, y + 12, z);
}
function clearLoot() { for (const l of G.loot || []) scene.remove(l.g); G.loot = []; }
function flyLoot(dt) {
  if (!G.loot.some(isMoney) && G.trailsLeft > 0 && !G.over && P.alive && (G.lootT -= dt) <= 0) { G.lootT = 6; dropTrail(); }
  for (const l of G.loot) {
    l.g.rotation.y += dt * 2.6; const d = l.pos.distanceTo(P.pos), money = isMoney(l); l.age = (l.age || 0) + dt; if (!money && l.age > 45) l.gone = true;
    if (P.alive && d < (money ? 150 : 280)) l.pos.lerp(P.pos, damp(d < 80 ? 14 : 5, dt));                         // near misses still count
    if (P.alive && d < 34) { l.gone = true; const gem = l.kind === 'gem'; if (!money) boost(l.kind, 40); else if (gem) { earn(0, 1); Snd.gem(); HUD.toast('Diamond +1', 1); } else { earn(5); Snd.coin(); } for (let i = 0; i < 7; i++) FX.glow.add(l.pos, P.vel.clone().multiplyScalar(.9).add(new V3(rand(-28, 28), rand(-28, 28), rand(-28, 28))), rand(.25, .5), 2.4, .6, gem || l.kind === 'shield' ? [3, 14, 22] : money ? [20, 12, 3] : [4, 20, 7], [1, 1, 1], 1, 1, 0, 1); }
    else if (d > 3400) l.gone = true;
    l.g.position.copy(l.pos); if (l.gone) scene.remove(l.g);
  }
  G.loot = G.loot.filter(l => !l.gone);
}

// ---------------------------------------------------------------- the hangar page
const COIN = '<i class="coin" aria-hidden="true"></i>', GEM = '<i class="gem" aria-hidden="true"></i>';
const affords = c => c.gems ? PURSE.gems >= c.gems : PURSE.coins >= c.cost;
const purseHTML = () => `<span>${COIN}${PURSE.coins.toLocaleString()}<b class="sr"> coins</b></span><span>${GEM}${PURSE.gems.toLocaleString()}<b class="sr"> diamonds</b></span>`;
function drawHangar(focus) {
  $('hPurse').innerHTML = purseHTML();
  const bar = (n, v) => `<span class="st"><small>${n}</small><i class="bar"><u style="width:${Math.round(v * 100)}%"></u></i></span>`;
  $('jets').innerHTML = CRAFT.map(c => { const own = PURSE.jets.includes(c.id), on = PURSE.jet === c.id; return `<li class="${my.kind === c.id ? 'seen' : ''}"><div><b>${c.name}</b><small>${c.about}</small><div class="sts">${bar('Speed', c.boost / 480)}${bar('Turning', (c.turn - .6) / .65)}${bar('Armour', .55 / c.hit)}<span class="st"><small>Missiles</small><b>${c.tubes}</b></span></div></div><div class="two"><button id="v-${c.id}" class="ghost" aria-label="View ${c.name}">View</button><button id="j-${c.id}" ${on || !own && !affords(c) ? 'disabled' : ''} aria-label="${on ? c.name + ', in use' : own ? 'Fly ' + c.name : `Buy ${c.name} for ${c.gems ? c.gems + ' diamonds' : c.cost + ' coins'}`}">${on ? 'In use' : own ? 'Fly' : c.gems ? GEM + c.gems : COIN + c.cost.toLocaleString()}</button></div></li>`; }).join('');
  for (const c of CRAFT) { $('v-' + c.id).onclick = () => { setJet(c.id); Snd.click(); drawHangar('v-' + c.id); }; $('j-' + c.id).onclick = () => { if (!PURSE.jets.includes(c.id)) { if (!affords(c)) return; if (c.gems) PURSE.gems -= c.gems; else PURSE.coins -= c.cost; PURSE.jets.push(c.id); } PURSE.jet = c.id; setJet(c.id); bought('j-' + c.id); }; }
  $('ups').innerHTML = UPGRADES.map(u => { const n = level(u.id), cost = PRICES[n], full = n >= PRICES.length; return `<li><div><b>${u.name}</b><small>${u.what}</small><span class="lv" role="img" aria-label="Level ${n} of 3">${PRICES.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span></div><button id="u-${u.id}" ${full || PURSE.coins < cost ? 'disabled' : ''} aria-label="${full ? u.name + ', fully upgraded' : `Upgrade ${u.name} for ${cost} coins`}">${full ? 'Full' : COIN + cost}</button></li>`; }).join('');
  $('paints').innerHTML = PAINTS.map(p => { const own = PURSE.own.includes(p.id), on = PURSE.paint === p.id; return `<li><div class="sw"><i style="background:linear-gradient(135deg,${p.swatch[0]} 62%,${p.swatch[1]} 62%)"></i><b>${p.name}</b></div><button id="p-${p.id}" ${on || !own && PURSE.gems < p.gems ? 'disabled' : ''} aria-label="${on ? p.name + ', in use' : own ? 'Use ' + p.name : `Buy ${p.name} for ${p.gems} diamonds`}">${on ? 'In use' : own ? 'Use' : GEM + p.gems}</button></li>`; }).join('');
  $('kitL').innerHTML = KITS.map(k => { const n = PURSE.kits[k.id]; return `<li><div><b>${k.name}</b><small>${k.what}. You have ${n}.</small></div><button id="k-${k.id}" ${n >= MAXKITS || PURSE.coins < k.cost ? 'disabled' : ''} aria-label="Buy a ${k.name.toLowerCase()} for ${k.cost} coins">${n >= MAXKITS ? 'Full' : COIN + k.cost}</button></li>`; }).join('');
  for (const k of KITS) $('k-' + k.id).onclick = () => { if (PURSE.kits[k.id] >= MAXKITS || PURSE.coins < k.cost) return; PURSE.coins -= k.cost; PURSE.kits[k.id]++; bought('k-' + k.id); };
  for (const u of UPGRADES) $('u-' + u.id).onclick = () => { const n = level(u.id), cost = PRICES[n]; if (n >= PRICES.length || PURSE.coins < cost) return; PURSE.coins -= cost; PURSE.up[u.id] = n + 1; bought('u-' + u.id); };
  for (const p of PAINTS) $('p-' + p.id).onclick = () => { if (!PURSE.own.includes(p.id)) { if (PURSE.gems < p.gems) return; PURSE.gems -= p.gems; PURSE.own.push(p.id); } PURSE.paint = p.id; setJet(my.kind); bought('p-' + p.id); };
  if (focus) ($(focus).disabled ? $('h-back') : $(focus)).focus({ preventScroll: true });
}
function bought(id) { store.set('purse', PURSE); Snd.gem(); drawHangar(id); }
function closeHangar() { if (my.kind !== PURSE.jet) setJet(PURSE.jet); show('menu'); }      // a jet that was only viewed goes back on the shelf
function openHangar() { Snd.init(); Snd.click(); drawHangar(); show('hangar'); $('h-back').focus({ preventScroll: true }); }
