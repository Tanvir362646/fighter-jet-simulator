'use strict';
// The game server for Fighter jet simulator. No packages to install:  node server/server.js
// It runs the online rooms over web sockets, and also hands out the game itself, so one address can do both.
//   PORT             port to listen on (default 8080)
//   ALLOWED_ORIGINS  extra web addresses that may use this server, separated by commas
//   TRUST_PROXY      how many proxies the hosting service puts in front (often 1), to read each visitor's own address
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { Room, RULES, cleanCode, newCode } = require('../js/room.js');
const LIMIT = { sockets: 400, perAddress: 12, rooms: 120, roomsPerMinute: 12, message: 2048, backlog: 65536 };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const now = () => performance.now() / 1000;

function createServer(o = {}) {
  const root = path.join(__dirname, '..'), rooms = new Map(), links = new Set(), at = new Map();
  const allowed = new Set(['https://tanvir362646.github.io', ...String(o.origins ?? process.env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean)]), proxy = Number(o.proxy ?? process.env.TRUST_PROXY ?? 0) || 0, made = new Map();
  const from = q => { const l = String(q.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean); return proxy && l.length ? l[Math.max(0, l.length - proxy)] : q.socket.remoteAddress; };      // counted from the right, because a visitor can invent the left end
  const welcome = q => { try { const u = new URL(q.headers.origin); return allowed.has(u.origin) || u.host === q.headers.host || /^(localhost|127\.0\.0\.1)$/.test(u.hostname); } catch (_) { return false; } };

  const server = http.createServer((q, r) => {
    const send = (code, type, body, extra) => { r.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', ...extra }); r.end(q.method === 'HEAD' ? undefined : body); };
    if (q.method !== 'GET' && q.method !== 'HEAD') return send(405, 'text/plain', 'GET only');
    let name; try { name = new URL(q.url, 'http://x').pathname; } catch (_) { return send(400, 'text/plain', 'bad address'); }
    if (name === '/health') return send(200, 'application/json', JSON.stringify({ game: 'fighter-jet-simulator', v: RULES.v, battles: rooms.size, pilots: [...rooms.values()].reduce((n, m) => n + m.size, 0) }), { 'Access-Control-Allow-Origin': '*' });
    if (name === '/') name = '/index.html'; if (!/^\/(index\.html|style\.css|js\/[\w-]+\.js)$/.test(name)) return send(404, 'text/plain', 'not here');      // only the game's own files
    fs.readFile(path.join(root, name), (e, d) => e ? send(404, 'text/plain', 'not here') : send(200, TYPES[path.extname(name)], d));
  });

  server.on('upgrade', (q, s) => {
    const no = (code, why) => s.once('finish', () => s.destroy()).setTimeout(2000, () => s.destroy()).end(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`), key = q.headers['sec-websocket-key'], who = from(q); s.on('error', () => s.destroy());
    if (String(q.headers.upgrade).toLowerCase() !== 'websocket' || q.headers['sec-websocket-version'] !== '13' || !/^[\w+/]{22}==$/.test(key || '')) return no(400, 'Bad Request');
    if (!welcome(q)) return no(403, 'Forbidden'); if (links.size >= LIMIT.sockets || (at.get(who) || 0) >= LIMIT.perAddress) return no(503, 'Busy');
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`); s.setNoDelay(true); s.setTimeout(0);
    at.set(who, (at.get(who) || 0) + 1); const link = talk(s); links.add(link); link.who = who; link.born = link.alive = now();
    link.onmessage = m => hear(link, m); s.on('close', () => { links.delete(link); const n = at.get(who) - 1, r = link.room; n > 0 ? at.set(who, n) : at.delete(who); if (r) { r.drop(link, now()); if (!r.size && !r.used && ![...links].some(l => l.room === r)) rooms.delete(r.code); } });
  });

  function hear(link, m) {
    if (link.room) return link.room.hear(link, m, now());
    if (!Array.isArray(m) || m[0] !== 'find') return link.close(); if (m[3] !== RULES.v) { link.send(['old']); return link.close(); }
    let room = null, code = cleanCode(m[2]); const how = m[1];
    if (how === 'code') { room = rooms.get(code); if (!room) { link.send(['none']); return link.close(); } }
    else if (how === 'quick') room = [...rooms.values()].filter(r => r.pub && !r.full).sort((a, b) => b.size - a.size)[0]; else if (how === 'back' && code.length === 5) room = rooms.get(code);      // after a restart the room is gone, and the first pilot back opens it again
    else if (how !== 'room') return link.close();
    if (!room) { const t = now(), mine = (made.get(link.who) || []).filter(x => t - x < 60); if (rooms.size >= LIMIT.rooms || mine.length >= LIMIT.roomsPerMinute) { link.send(['full']); return link.close(); } mine.push(t); made.set(link.who, mine); if (how !== 'back') do code = newCode(); while (rooms.has(code)); room = new Room(code, { pub: how === 'quick' || how === 'back' && m[4] === 1, light: RULES.lights[Math.floor(Math.random() * RULES.lights.length)] }); room.empty = now(); rooms.set(code, room); }
    link.room = room; room.greet(link);
  }
  const beat = setInterval(() => {
    const t = now(); for (const r of rooms.values()) { r.pulse(t); if (r.size) { r.empty = t; r.used = true; } else if (t - r.empty > 30) rooms.delete(r.code); }
    for (const [k, v] of made) if (t - v[v.length - 1] > 60) made.delete(k);
    for (const l of links) { if (t - l.alive > 45 || !l.pilot && t - l.born > 15) l.kill(); else if (t - (l.pinged || 0) > 15) { l.pinged = t; l.ping(); } }
  }, 500);
  server.stop = () => new Promise(done => { clearInterval(beat); for (const l of links) l.close(1001); setTimeout(() => { for (const l of links) l.kill(); server.close(done); server.closeAllConnections(); }, 200); });
  return server;
}

// The small part of the web socket protocol (RFC 6455) that the game needs: short text messages, ping and close.
function talk(s) {
  let buf = Buffer.alloc(0), parts = '', open = true, closing = false; const text = new TextDecoder('utf-8', { fatal: true });
  const frame = (op, body) => { const n = body.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : Buffer.from([0x80 | op, 126, n >> 8, n & 255]); if (open && s.writable) s.write(Buffer.concat([h, body])); };
  const link = {
    send(m) { if (!open || closing) return; if (s.writableLength > LIMIT.backlog) { if (s.writableLength > LIMIT.backlog * 8) s.destroy(); if (m[0] === 's') return; } const b = Buffer.from(JSON.stringify(m)); if (b.length < 65536) frame(1, b); },
    ping() { frame(9, Buffer.alloc(0)); }, kill() { open = false; s.destroy(); },
    close(code = 1000) { if (closing) return; closing = true; frame(8, Buffer.from([code >> 8, code & 255])); setTimeout(() => link.kill(), 1000).unref(); }
  };
  s.on('close', () => { open = false; }); s.on('end', () => s.destroy());
  s.on('data', d => {
    if (closing) { s.end(); return; }               // whatever still comes in is of no interest
    buf = buf.length ? Buffer.concat([buf, d]) : d;
    while (open && buf.length >= 2) {
      const fin = buf[0] & 0x80, op = buf[0] & 15; let n = buf[1] & 127, i = 2; if (buf[0] & 0x70 || !(buf[1] & 0x80)) return link.close(1002);      // browsers always mask what they send
      if (n === 127) return link.close(1009); if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); i = 4; } if (n > LIMIT.message || op > 7 && (n > 125 || !fin)) return link.close(1009); if (buf.length < i + 4 + n) return;
      const mask = buf.subarray(i, i + 4), body = Buffer.from(buf.subarray(i + 4, i + 4 + n)); for (let k = 0; k < n; k++) body[k] ^= mask[k & 3]; buf = buf.subarray(i + 4 + n); link.alive = now();
      if (op === 8) { link.close(); s.end(); return; } if (op === 9) { if (s.writableLength > LIMIT.backlog) return link.kill(); frame(10, body); continue; } if (op === 10) continue; if (op !== 1 && op !== 0) return link.close(1003);
      try { parts += text.decode(body); } catch (_) { return link.close(1007); } if (parts.length > LIMIT.message) return link.close(1009); if (!fin) continue;
      let m; try { m = JSON.parse(parts); } catch (_) { return link.close(1007); } parts = ''; try { link.onmessage(m); } catch (e) { console.error(e); return link.close(1011); } if (closing) return;
    }
  });
  return link;
}

module.exports = { createServer, LIMIT };
if (require.main === module) {
  const port = +process.env.PORT || 8080, server = createServer(); server.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`Fighter jet simulator: game and online rooms on port ${port}`));
  for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => { setTimeout(() => process.exit(0), 2000).unref(); server.stop().then(() => process.exit(0)); });
}
