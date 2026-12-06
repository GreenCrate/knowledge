// Tiny static server for a built site (directory URLs -> index.html).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.md': 'text/markdown', '.txt': 'text/plain', '.xml': 'application/xml' };

export function serve({ dir, port = 4321 }) {
  const DIST = path.resolve(dir);
  return http.createServer((req, res) => {
    let p = path.join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(DIST)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }); fs.createReadStream(path.join(DIST, '404.html')).pipe(res); return; }
    res.writeHead(200, { 'content-type': `${TYPES[path.extname(p)] || 'application/octet-stream'}; charset=utf-8` });
    fs.createReadStream(p).pipe(res);
  }).listen(port, () => console.log(`Serving ${path.relative(process.cwd(), DIST) || '.'}/ at http://localhost:${port}/`));
}
