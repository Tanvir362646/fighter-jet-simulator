'use strict';
// Jets the player can buy. Each has its own shape (see JETS in models.js for the format) and its own way of flying.
Object.assign(JETS, {
  swift: {                                     // slim interceptor: canards, big delta, one tall tail
    S: 5.8, L: 10.8, seed: 61, m: 26,
    paint: { base: '#e6e4da', camo: ['#d2d3cc', '#c3c9c6'], stripe: '#1f7fa3', round: ['#0d4452', '#f3efe4'], roundZ: .42, tail: '#d2d3cc', bird: true, rough: 90, metal: 80 },
    body: [[-11.4, 0, -.05, .03, .03], [-10, 0, 0, .28, .26], [-8, 0, .05, .56, .52], [-5.4, 0, .12, .84, .78, 2.2], [-2.6, 0, .08, 1.1, .8, 2.6], [1, 0, 0, 1.4, .76, 3], [5, 0, 0, 1.42, .68, 3.2], [8.2, 0, 0, 1.2, .54, 3]],
    canopy: [[-7.9, 0, .5, .04, .03], [-7.2, 0, .62, .32, .26], [-6, 0, .78, .45, .42], [-4.7, 0, .8, .42, .4], [-2.6, 0, .76, .08, .07]],
    pods: [[[-3.2, 1.2, -.3, .44, .48, 4], [0, 1.25, -.3, .5, .5, 4], [5, .9, -.1, .5, .44, 3]]],
    fins: [{ a: [1.2, 0, -3.0], b: [5.5, -.15, 5.2], c: [5.5, -.15, 6.1], d: [1.3, 0, 6.8], n: [0, 1, 0], t: [.18, .04] }, { a: [.8, .3, -6.4], b: [2.9, .42, -4.7], c: [2.9, .42, -4.0], d: [.95, .28, -4.2], n: [0, 1, 0], t: [.08, .03] }],
    mid: [{ a: [0, .6, 3.2], b: [0, 3.9, 7.4], c: [0, 3.9, 8.8], d: [0, .5, 8.3], n: [1, 0, 0], t: [.14, .04], tail: 1 }],
    nozzles: [[.62, 0, 8.4, .54], [-.62, 0, 8.4, .54]], stores: [[2.3, -.42, 2.6], [-2.3, -.42, 2.6], [3.2, -.44, 3.7], [-3.2, -.44, 3.7], [4.1, -.46, 4.8], [-4.1, -.46, 4.8]], tips: [[5.5, -.15, 5.9], [-5.5, -.15, 5.9]]
  },
  manta: {                                     // stealth: wide blended body, small canted fins
    S: 8.2, L: 8.8, seed: 72, m: 30,
    paint: { base: '#4a535c', camo: ['#3e4750', '#57616b'], stripe: '#8fd3d6', bands: [[.9, .03]], tail: '#3e4750', rough: 150, metal: 60 },
    body: [[-9, 0, 0, .04, .03, 2], [-7.6, 0, .02, .7, .3, 2], [-5.4, 0, .08, 1.5, .6, 2], [-2.6, 0, .1, 2.5, .82, 2], [1, 0, .06, 3.1, .82, 2.1], [4, 0, 0, 2.9, .62, 2.3], [6.6, 0, 0, 2.3, .34, 3]],
    canopy: [[-6.6, 0, .42, .05, .03], [-5.8, 0, .56, .42, .26], [-4.6, 0, .76, .56, .4], [-3.2, 0, .86, .46, .34], [-1.4, 0, .88, .08, .06]],
    fins: [{ a: [1.6, 0, -4.6], b: [8, -.05, 4.4], c: [8, -.05, 5.4], d: [2.2, 0, 6.2], n: [0, 1, 0], t: [.34, .05] }, { a: [1.7, .45, 3.6], b: [3.2, 2.1, 6.2], c: [3.25, 2.1, 7.2], d: [1.8, .35, 6.8], n: [1, -.9, 0], t: [.1, .03], tail: 1 }],
    nozzles: [[.95, .05, 6.6, .46], [-.95, .05, 6.6, .46]], stores: [[3.4, -.4, 1.6], [-3.4, -.4, 1.6], [4.4, -.38, 2.5], [-4.4, -.38, 2.5], [5.4, -.36, 3.4], [-5.4, -.36, 3.4], [6.4, -.34, 4.2], [-6.4, -.34, 4.2]], tips: [[8, -.05, 5.2], [-8, -.05, 5.2]]
  },
  titan: {                                     // heavy strike jet: four engines, twelve missiles
    S: 8.6, L: 11.6, seed: 83, m: 26,
    paint: { base: '#77806a', camo: ['#5f6a55', '#8b9379', '#687258'], stripe: '#f1c98a', bands: [[.88, .05]], round: ['#0d4452', '#f3efe4'], tail: '#5f6a55', rough: 140, metal: 55 },
    body: [[-11.6, 0, -.05, .04, .04], [-10.4, 0, 0, .5, .46], [-8, 0, .1, .98, .92, 2.3], [-5, 0, .18, 1.35, 1.12, 2.6], [-2, 0, .12, 2.2, 1.08, 3.4], [3, 0, .05, 2.75, 1.0, 4], [7, 0, 0, 2.6, .86, 4], [9.4, 0, 0, 2.3, .66, 3.6]],
    canopy: [[-9, 0, .78, .05, .04], [-8.2, 0, .92, .44, .36], [-6.6, 0, 1.16, .6, .54], [-4.8, 0, 1.24, .54, .48], [-2.6, 0, 1.14, .1, .08]],
    pods: [[[-4.2, 2.05, -.1, .62, .74, 5], [-1, 2.15, -.12, .7, .8, 5], [4, 2, -.05, .66, .68, 4]]],
    fins: [{ a: [2.4, .2, -2.6], b: [8.4, .05, 3.6], c: [8.4, .05, 5.4], d: [2.5, .2, 6.2], n: [0, 1, 0], t: [.3, .07] }, { a: [2.2, 0, 7], b: [5.4, -.05, 9.6], c: [5.4, -.05, 11], d: [2.1, 0, 10.4], n: [0, 1, 0], t: [.16, .05] }, { a: [2, .8, 4.6], b: [2.7, 4, 8.2], c: [2.75, 4, 9.9], d: [2.05, .7, 9.7], n: [1, -.2, 0], t: [.17, .05], tail: 1 }],
    nozzles: [[.6, 0, 9.6, .5], [-.6, 0, 9.6, .5], [1.72, 0, 9.6, .5], [-1.72, 0, 9.6, .5]],
    stores: [3.3, 4.25, 5.2, 6.15, 7.1, 8.0].flatMap(x => [[x, -.42, 1.2 + (x - 3.3) * .85], [-x, -.42, 1.2 + (x - 3.3) * .85]]), tips: [[8.4, .05, 5], [-8.4, .05, 5]]
  },
  zero: {                                      // hypersonic: needle nose, cranked wing, V tail, ramjets
    S: 6.2, L: 12.4, seed: 94, m: 30,
    paint: { base: '#1d2026', camo: ['#15171c', '#292d35'], stripe: '#f05a36', bands: [[.84, .1]], round: ['#f05a36', '#1d2026'], roundZ: .5, tail: '#15171c', bird: true, rough: 60, metal: 140 },
    body: [[-13.4, 0, -.1, .03, .03], [-11, 0, -.04, .34, .26], [-8, 0, .05, .74, .52, 2.2], [-4.6, 0, .12, 1.15, .72, 2.4], [-1, 0, .06, 1.7, .74, 2.8], [4, 0, 0, 1.95, .66, 3.2], [8.6, 0, 0, 1.6, .5, 3.2]],
    canopy: [[-8.4, 0, .44, .05, .03], [-7.6, 0, .56, .34, .24], [-6.2, 0, .74, .48, .38], [-4.6, 0, .8, .44, .34], [-2, 0, .76, .08, .06]],
    pods: [[[-1.5, 2.5, -.55, .5, .5, 2], [1, 2.5, -.55, .62, .62, 2], [6, 2.5, -.5, .5, .5, 2]]],
    fins: [{ a: [.9, .05, -8], b: [2.6, .02, -.6], c: [2.6, .02, 5], d: [1.4, .05, 5], n: [0, 1, 0], t: [.14, .1] }, { a: [2.4, .02, -.8], b: [6.1, -.2, 5.4], c: [6.1, -.2, 6.6], d: [2.4, .02, 7.4], n: [0, 1, 0], t: [.18, .04] }, { a: [1.2, .45, 4.8], b: [3.2, 2.9, 8.8], c: [3.25, 2.9, 9.9], d: [1.3, .35, 9.2], n: [1, -.8, 0], t: [.12, .04], tail: 1 }],
    nozzles: [[.72, 0, 8.8, .56], [-.72, 0, 8.8, .56], [2.5, -.5, 5.9, .42], [-2.5, -.5, 5.9, .42]],
    stores: [3.35, 4.1, 4.85, 5.6].flatMap((x, i) => [[x, -.5, 3.2 + i * .9], [-x, -.5, 3.2 + i * .9]]).concat([[1.0, -.95, 1], [-1.0, -.95, 1]]), tips: [[6.1, -.2, 6.3], [-6.1, -.2, 6.3]]
  }
});
// cruise and boost in metres per second; turn multiplies turning; hit multiplies damage taken
const CRAFT = [
  { id: 'kestrel', name: 'Kestrel', cost: 0, about: 'The squadron all-rounder.', cruise: 192, boost: 345, turn: 1, hit: 1, tubes: 8 },
  { id: 'swift', name: 'Swift', cost: 600, about: 'Fast and nimble, but thin-skinned.', cruise: 212, boost: 390, turn: 1.12, hit: 1.15, tubes: 6 },
  { id: 'manta', name: 'Manta', cost: 1500, about: 'Stealth jet. Raiders aim and lock on less often.', cruise: 196, boost: 350, turn: 1.16, hit: .95, tubes: 8, stealth: true },
  { id: 'titan', name: 'Titan', cost: 3000, about: 'Heavy hitter with twelve missiles and thick armour.', cruise: 178, boost: 315, turn: .92, hit: .62, tubes: 12 },
  { id: 'zero', name: 'Zero', cost: 6000, about: 'Hypersonic prototype. The best jet in the strait.', cruise: 218, boost: 450, turn: 1.2, hit: .8, tubes: 10 }
];
const craft = () => { const c = CRAFT.find(c => c.id === PURSE.jet) || CRAFT[0]; return G.net ? NET.fair(c) : c; };
function setJet(id) {                          // swap the model; the wingtip trails carry over
  if (my.kind !== id) { const old = my; scene.remove(old.g); fxScene.remove(old.flames); old.fm.dispose(); old.hot.material.dispose(); my = Models.jet(id, fxScene, true); my.kind = id; my.vap = old.vap; my.vap.forEach(t => t.cut()); my.g.position.copy(P.pos); my.g.quaternion.copy(P.q); scene.add(my.g); }
  wearPaint(id); const box = $('msl'), n = craft().tubes; if (box.children.length !== n) { box.innerHTML = '<i></i>'.repeat(n); box.classList.toggle('many', n > 8); }
}
