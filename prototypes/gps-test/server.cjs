// Local-only static server. No request logging or data endpoints.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/geo.js', ['geo.js', 'text/javascript; charset=utf-8']],
  ['/lab.js', ['lab.js', 'text/javascript; charset=utf-8']]
]);
http.createServer((req, res) => {
  const file = files.get(req.url);
  if (req.method !== 'GET' || !file) { res.writeHead(404); res.end(); return; }
  fs.readFile(path.join(__dirname, file[0]), (err, data) => {
    if (err) { res.writeHead(500); res.end(); return; }
    res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Permissions-Policy': 'geolocation=(self)' });
    res.end(data);
  });
}).listen(8080, '127.0.0.1', () => console.log('Campus Location Lab: http://localhost:8080'));
