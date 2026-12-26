import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const INDEX_FILE = path.join(DIST_DIR, 'index.html');
const PORT = Number(process.env.PORT) || 8080;
const HOST = '0.0.0.0';
const CANONICAL_ORIGIN = 'https://coronaphuquocresort.com';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

function sendFile(res, filePath, isHead, cacheControl) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
    });
    if (isHead) {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });
}

let cachedIndexHtml = '';
try {
  cachedIndexHtml = fs.readFileSync(INDEX_FILE, 'utf8');
} catch {
  cachedIndexHtml = '';
}

function sendIndexHtml(req, res, isHead) {
  let html = cachedIndexHtml;
  if (!html) {
    try {
      html = fs.readFileSync(INDEX_FILE, 'utf8');
      cachedIndexHtml = html;
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
  }

  const forwardedHost = req.headers['x-forwarded-host'] || req.headers.host;
  const forwardedProto = req.headers['x-forwarded-proto'] || 'https';
  if (typeof forwardedHost === 'string' && forwardedHost && !forwardedHost.startsWith('localhost')) {
    const reqOrigin = `${String(forwardedProto).split(',')[0].trim()}://${forwardedHost.split(',')[0].trim()}`;
    if (reqOrigin !== CANONICAL_ORIGIN) {
      html = html.split(CANONICAL_ORIGIN).join(reqOrigin);
    }
  }

  const buf = Buffer.from(html, 'utf8');
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': buf.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  if (isHead) {
    res.end();
    return;
  }
  res.end(buf);
}

const server = http.createServer((req, res) => {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  let pathname = '/';
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }

  const normalized = path.posix.normalize(pathname).replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, normalized);

  if (
    normalized &&
    candidate.startsWith(DIST_DIR + path.sep) &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    const ext = path.extname(candidate).toLowerCase();
    if (candidate === INDEX_FILE) {
      sendIndexHtml(req, res, method === 'HEAD');
      return;
    }
    const cache =
      ext === '.html'
        ? 'no-cache'
        : ext === '.webmanifest'
          ? 'public, max-age=3600'
          : 'public, max-age=31536000, immutable';
    sendFile(res, candidate, method === 'HEAD', cache);
    return;
  }

  sendIndexHtml(req, res, method === 'HEAD');
});

server.listen(PORT, HOST, () => {
  console.log(`VinClub server listening on http://${HOST}:${PORT}`);
});
