'use strict';
// npm test       Starts the server on a spare port and plays against it with real web sockets.
const test = require('node:test'), assert = require('node:assert/strict');
const { createServer } = require('./server.js'), { Room, RULES, cleanName } = require('../js/room.js');
const wait = ms => new Promise(r => setTimeout(r, ms)), uid = n => `PILOT${n}AA`, key = n => `secret-key-${n}`;
const state = (u, n, x = 0, up = 1) => ['s', u, n, x, 500, 0, 0, 0, 0, 1, 190, 0, 100, up];
let server, port; test.before(async () => { server = createServer(); await new Promise(r => server.listen(0, '127.0.0.1', r)); port = server.address().port; }); test.after(() => server.stop());
async function dial(find) { const w = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { origin: 'http://localhost:5201' } }), got = []; let shut = false; w.onmessage = e => got.push(JSON.parse(e.data)); w.onclose = () => { shut = true; }; await new Promise((ok, no) => { w.onopen = ok; w.onerror = () => no(new Error('refused')); }); const c = { got, w, send: m => w.send(JSON.stringify(m)), of: t => got.filter(m => m[0] === t), get shut() { return shut; }, async until(t, n = 1) { for (let k = 0; k < 60; k++) { if (c.of(t).length >= n) return c.of(t).at(-1); await wait(20); } throw new Error(`no ${t}: ${JSON.stringify(got).slice(0, 300)}`); } }; if (find) c.send(find); return c; }
async function pilot(n, find) { const c = await dial(find); await c.until('hi'); c.send(['join', uid(n), key(n), `Pilot ${n}`, 'swift', 'gold']); c.code = (await c.until('in'))[1]; return c; }

test('a room: join by code, see each other, hits reach only the pilot who was hit, and kills are credited', async () => {
  const a = await pilot(1, ['find', 'room', '', RULES.v]), b = await pilot(2, ['find', 'code', a.code.toLowerCase(), RULES.v]), c = await pilot(3, ['find', 'code', a.code, RULES.v]);
  await a.until('p', 3); assert.deepEqual(a.of('p').at(-1)[1].map(r => r[1]), ['Pilot 1', 'Pilot 2', 'Pilot 3']);
  a.send(state(uid(1), 1, 0)); b.send(state(uid(2), 1, 600)); c.send(state(uid(3), 1, -600)); await b.until('s', 2); assert.equal(a.of('s').some(m => m[1] === uid(1)), false, 'nobody gets their own state back');
  a.send(['h', uid(1), uid(2), 20]); assert.deepEqual(await b.until('h'), ['h', uid(1), uid(2), 20]); await wait(60); assert.equal(c.of('h').length, 0);
  b.send(['d', uid(2), uid(1), 5]); await c.until('d'); assert.deepEqual(c.of('d')[0].slice(0, 3), ['d', uid(2), uid(1)]); await wait(40); const row = u => c.of('p').at(-1)[1].find(r => r[0] === u).slice(4); assert.deepEqual([row(uid(1)), row(uid(2))], [[1, 0], [0, 1]]);
  c.send(['d', uid(3), uid(1), 5]); await a.until('d', 2); assert.equal(a.of('d').at(-1)[2], '', 'no credit for someone who never hit');
  for (const x of [a, b, c]) x.w.close();
});
test('a pilot cannot speak for another, take a name tag in use, or shoot across the map', async () => {
  const a = await pilot(4, ['find', 'room', '', RULES.v]), b = await pilot(5, ['find', 'code', a.code, RULES.v]); a.send(state(uid(4), 1, 0)); b.send(state(uid(5), 1, 6000)); await wait(60);
  b.send(state(uid(4), 9)); b.send(['h', uid(5), uid(4), 50]); await wait(80); assert.equal(a.of('s').filter(m => m[1] === uid(4)).length + a.of('h').length, 0);
  const thief = await dial(['find', 'code', a.code, RULES.v]); await thief.until('hi'); thief.send(['join', uid(4), 'some-other-key', 'Thief', 'zero', 'gold']); await wait(150); assert.equal(thief.shut, true); assert.equal(a.shut, false);
  for (const x of [a, b]) x.w.close();
});
test('a dropped pilot gets the same seat and score back', async () => {
  const a = await pilot(6, ['find', 'room', '', RULES.v]), b = await pilot(7, ['find', 'code', a.code, RULES.v]); a.send(state(uid(6), 1)); b.send(state(uid(7), 1, 300)); await wait(40); a.send(['h', uid(6), uid(7), 10]); await b.until('h'); b.send(['d', uid(7), uid(6), 1]); await a.until('d');
  a.w.close(); await wait(80); const again = await pilot(6, ['find', 'code', a.code, RULES.v]); await again.until('p'); assert.equal(again.of('p').at(-1)[1].find(r => r[0] === uid(6))[4], 1); for (const x of [again, b]) x.w.close();
});
test('after a restart, pilots who come back meet under the same code', async () => {
  const a = await pilot(9, ['find', 'back', 'KEEPS', RULES.v, 0]), b = await pilot(0, ['find', 'back', 'KEEPS', RULES.v, 0]); assert.deepEqual([a.code, b.code], ['KEEPS', 'KEEPS']); await a.until('p', 2); assert.equal(a.of('p').at(-1)[1].length, 2); for (const x of [a, b]) x.w.close();
});
test('quick match puts pilots together; rooms fill up; wrong codes and old versions are told so', async () => {
  const q = []; for (let i = 0; i < 6; i++) q.push(await pilot('ABCDEF'[i], ['find', 'quick', '', RULES.v])); assert.equal(new Set(q.map(x => x.code)).size, 1);
  const late = await pilot('G', ['find', 'quick', '', RULES.v]); assert.notEqual(late.code, q[0].code); const over = await dial(['find', 'code', q[0].code, RULES.v]); await over.until('hi'); over.send(['join', uid('H'), key('H'), 'x', 'swift', 'gold']); await over.until('full');
  await (await dial(['find', 'code', 'ZZZZZ', RULES.v])).until('none'); await (await dial(['find', 'quick', '', 0])).until('old'); for (const x of [...q, late, over]) x.w.close();
});
test('nonsense does not hurt the server', async () => {
  const a = await pilot(8, ['find', 'room', '', RULES.v]); for (const m of [[], ['s'], ['s', uid(8), 1, 'x', 5, 5], ['s', uid(8), 1, null, 500, 0, 0, 0, 0, 1, 190, 0, 100, 1], ['h', uid(8), {}, 5], ['__proto__', 'x'], ['m', uid(8), 'constructor'], ['d', uid(8), '__proto__', 1]]) a.send(m); await wait(60); assert.equal(a.shut, false);
  a.w.send('not json'); await wait(120); assert.equal(a.shut, true); const big = await dial(); big.w.send('x'.repeat(5000)); await wait(120); assert.equal(big.shut, true); const r = await fetch(`http://127.0.0.1:${port}/health`); assert.equal((await r.json()).game, 'fighter-jet-simulator');
});
test('only the game itself is handed out, and only to known web addresses', async () => {
  const get = p => fetch(`http://127.0.0.1:${port}${p}`).then(r => r.status); assert.equal(await get('/'), 200); assert.equal(await get('/js/game.js'), 200); for (const p of ['/server/server.js', '/.git/config', '/js/../package.json', '/js/%2e%2e/README.md', '/README.md']) assert.equal(await get(p), 404, p);
  await assert.rejects(new Promise((ok, no) => { const w = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { origin: 'https://example.com' } }); w.onopen = ok; w.onerror = () => no(new Error('refused')); }));
});
test('only the pilot in the sight is told about a lock, and only from close enough', async () => {
  const a = await pilot('J', ['find', 'room', '', RULES.v]), b = await pilot('K', ['find', 'code', a.code, RULES.v]), c = await pilot('L', ['find', 'code', a.code, RULES.v]); a.send(state(uid('J'), 1, 0)); b.send(state(uid('K'), 1, 900)); c.send(state(uid('L'), 1, 7000)); await b.until('s', 2);
  a.send(['l', uid('J'), uid('K'), 2]); assert.deepEqual(await b.until('l'), ['l', uid('J'), uid('K'), 2]); a.send(['l', uid('J'), uid('L'), 2]); a.send(['l', uid('J'), uid('K'), 9]); a.send(['l', uid('K'), uid('L'), 1]); await wait(80); assert.equal(c.of('l').length, 0); assert.equal(b.of('l').length, 1); assert.equal(a.shut, false); for (const x of [a, b, c]) x.w.close();
});
test('a visitor cannot clog the server: unread pings, endless empty rooms, refused connections', async () => {
  const net = require('node:net'), raw = (origin = 'http://localhost') => new Promise(ok => { const s = net.connect(port, '127.0.0.1', () => { s.write(`GET / HTTP/1.1\r\nHost: x\r\nOrigin: ${origin}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n`); ok(s); }); s.on('error', () => {}); s.gone = new Promise(r => s.on('close', () => r(true))); });
  const bad = await raw('https://example.com'); assert.equal(await Promise.race([bad.gone, (bad.resume(), wait(3000))]), true, 'a refused connection is closed');
  const s = await raw(); await wait(100); s.pause(); const ping = Buffer.concat(Array.from({ length: 400 }, () => Buffer.concat([Buffer.from([0x89, 0xfd, 0, 0, 0, 0]), Buffer.alloc(125)]))), before = process.memoryUsage().rss; for (let k = 0; k < 1500 && !s.destroyed; k++) { if (!s.write(ping)) await wait(1); } assert.ok(process.memoryUsage().rss - before < 250e6); s.destroy();
  for (let k = 0; k < 30; k++) { const c = await dial(['find', 'room', '', RULES.v]); await wait(5); c.w.close(); } await wait(300); assert.ok((await (await fetch(`http://127.0.0.1:${port}/health`)).json()).battles < 12);
});
test('names keep their own script, and an invisible name is no name', () => {
  assert.equal(cleanName('তানভীর রহিম'), 'তানভীর রহিম'); assert.equal(cleanName('हिन्दी'), 'हिन्दी'); assert.equal(cleanName('\u3164'), ''); assert.equal(cleanName('<b>Ace</b>'), 'bAceb'); assert.ok(cleanName('a' + '\u0301'.repeat(40)).length < 6);
});
test('a pilot catching up after a stall still counts as shot down', () => {
  const r = new Room('TESTS'), got = [], a = { send() {}, close() {} }, b = { send: m => got.push(m), close() {} }; r.join(a, ['join', uid(1), key(1), 'A', 'swift', 'gold'], 0); r.join(b, ['join', uid(2), key(2), 'B', 'swift', 'gold'], 0); for (let k = 1; k <= 120; k++) r.hear(a, state(uid(1), k), 6); r.hear(a, ['d', uid(1), '', 120], 6); assert.ok(got.some(m => m[0] === 'd'));
});
test('the clock: waits for company, ends the round, rests, starts again with clean scores', () => {
  const r = new Room('TESTS'), box = {}, link = n => ({ send: m => (box[n] ||= []).push(m), close() {} }), l = [link(1), link(2)]; r.join(l[0], ['join', uid(1), key(1), 'A', 'swift', 'gold'], 0); let t = 0; const run = s => { for (const e = t + s; t < e; t += .5) { for (const p of r.pilots.values()) p.seen = t; r.pulse(t); } };
  run(60); assert.equal(r.left, RULES.round); r.join(l[1], ['join', uid(2), key(2), 'B', 'swift', 'gold'], t); r.pilots.get(uid(1)).k = 3; run(100); assert.ok(r.left < 205 && r.left > 195); run(220); assert.ok(box[1].some(m => m[0] === 'end')); assert.ok(box[2].some(m => m[0] === 'go')); assert.equal(r.pilots.get(uid(1)).k, 0); assert.equal(r.over, false);
  r.pilots.get(uid(2)).seen = t - 60; r.pulse(t); assert.equal(r.size, 1);
});
