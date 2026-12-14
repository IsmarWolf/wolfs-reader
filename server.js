#!/usr/bin/env node
// Wolf's Reader server: serves the app plus a library folder, reachable from any device on your network.
// Run: node server.js [library-dir]    (PORT and WOLF_LIBRARY env vars also work)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = +process.env.PORT || 8000;
const LIBRARY = path.resolve(process.argv[2] || process.env.WOLF_LIBRARY || path.join(ROOT, 'library'));
const BOOK = /\.(cbz|zip)$/i;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const APP = /^\/(index\.html|(css|js)\/[\w./-]+)$/; // the only app files ever served

fs.mkdirSync(LIBRARY, { recursive: true });

const send = (res, code, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(body);
};
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json');

// Maps a client-supplied relative path to a file inside LIBRARY, or null if it escapes or is not a book.
function resolveBook(rel) {
  if (!rel || rel.includes('\0') || rel.includes('\\')) return null;
  const parts = rel.split('/').filter(Boolean);
  if (!parts.length || parts.some(p => p === '..' || p === '.' || p.startsWith('.'))) return null;
  const full = path.join(LIBRARY, ...parts);
  return full.startsWith(LIBRARY + path.sep) && BOOK.test(full) ? full : null;
}

async function list(dir, base = '') {
  const out = [];
  for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...await list(path.join(dir, e.name), rel));
    else if (e.isFile() && BOOK.test(e.name)) {
      const st = await fs.promises.stat(path.join(dir, e.name));
      out.push({ path: rel, name: e.name, size: st.size, mtime: st.mtimeMs });
    }
  }
  return out;
}

// Serves a file with Range support: the reader fetches only the zip directory and the pages it shows.
function serveFile(req, res, full, type = 'application/octet-stream') {
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    const head = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let start = 0, end = st.size - 1, code = 200;
    if (m && (m[1] || m[2])) {
      if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], end); }
      else { start = Math.max(0, st.size - +m[2]); }
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      code = 206;
      head['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    head['Content-Length'] = end - start + 1;
    res.writeHead(code, head);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(full, { start, end }).on('error', () => res.destroy()).pipe(res);
  });
}

async function upload(req, res, url) {
  // The custom header forces a CORS preflight, so other websites cannot upload through a visitor's browser.
  if (req.headers['x-wolf'] !== '1') return send(res, 403, 'Forbidden');
  const full = resolveBook(url.searchParams.get('path'));
  if (!full) return send(res, 400, 'Only .cbz/.zip files with a plain relative path are accepted');
  await fs.promises.mkdir(path.dirname(full), { recursive: true });
  const tmp = `${full}.${process.pid}.part`;
  try {
    await pipeline(req, fs.createWriteStream(tmp));
    await fs.promises.rename(tmp, full);
    json(res, 201, { ok: true });
  } catch (e) {
    fs.promises.rm(tmp, { force: true }).catch(() => {});
    if (!res.headersSent) send(res, 500, 'Upload failed');
  }
}

const serveIndex = (req, res) => serveFile(req, res, path.join(ROOT, 'index.html'), 'text/html; charset=utf-8');

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = decodeURIComponent(url.pathname);
    const get = req.method === 'GET' || req.method === 'HEAD';
    if (get && p === '/') return serveIndex(req, res);
    if (get && p === '/api/files') return json(res, 200, (await list(LIBRARY)).sort((a, b) => a.path.localeCompare(b.path)));
    if (get && p.startsWith('/files/')) { const f = resolveBook(p.slice(7)); return f ? serveFile(req, res, f) : send(res, 404, 'Not found'); }
    if (req.method === 'POST' && p === '/api/upload') return await upload(req, res, url);
    if (get && APP.test(p) && !p.includes('..')) {
      const full = path.join(ROOT, p);
      return fs.stat(full, (err, st) => {
        if (err || !st.isFile()) return send(res, 404, 'Not found');
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(full).pipe(res);
      });
    }
    send(res, 404, 'Not found');
  } catch (e) {
    if (!res.headersSent) send(res, 400, 'Bad request'); else res.destroy();
  }
});

server.listen(PORT, '0.0.0.0', () => {
  const lan = Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal);
  console.log(`Wolf's Reader serving ${LIBRARY}\n`);
  console.log(`  This computer:  http://localhost:${PORT}/`);
  for (const a of lan) console.log(`  Phone / LAN:    http://${a.address}:${PORT}/`);
  console.log('\nOpen the LAN address on a phone connected to the same Wi-Fi. No login: only run this on a network you trust.');
});
