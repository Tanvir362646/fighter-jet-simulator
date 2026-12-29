// Local preview: node serve.js, then open http://localhost:5201
const http = require('http'), fs = require('fs'), path = require('path');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
http.createServer((q, r) => {
  const n = new URL(q.url, 'http://x').pathname, f = n === '/' ? 'index.html' : n.slice(1);
  if (!/^(js\/)?[\w-]+\.(html|js|css)$/.test(f) || f === 'serve.js') { r.writeHead(404); return r.end(); }
  fs.readFile(path.join(__dirname, f), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)], 'Cache-Control': 'no-store' }); r.end(d); });
}).listen(5201, '127.0.0.1', () => console.log('Fighter jet simulator on http://localhost:5201'));
