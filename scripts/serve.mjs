// Tiny static server that mimics Netlify: clean URLs, 404.html, _headers, and a stub for form POSTs.
import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { handle } from '../platform/lib/api.mjs';
import { makeStore } from '../platform/lib/store.mjs';

// Local dev for the platform API (production uses the Netlify Function + Netlify Blobs).
const DEV_ENV = { MOZANA_DATA_DIR: process.env.MOZANA_DATA_DIR || path.join(os.tmpdir(), 'mozana-dev-data'), SESSION_SECRET: process.env.SESSION_SECRET || 'dev-only-secret-dev-only-secret-12345', ADMIN_EMAIL: process.env.ADMIN_EMAIL || 'admin@mozana.local', ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || 'Admin-local-pass-123' };
const devStore = await makeStore(DEV_ENV);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT || 8888);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };

function parseHeaders(txt) {
  const rules = []; let cur = null;
  for (const line of txt.split('\n')) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) { cur = { pattern: line.trim(), headers: {} }; rules.push(cur); }
    else if (cur) { const i = line.indexOf(':'); cur.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  }
  return rules;
}
const toRe = (p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
let rules = [];
try { rules = parseHeaders(await fs.readFile(path.join(ROOT, '_headers'), 'utf8')); } catch { /* none */ }

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  if (url.pathname.startsWith('/api/')) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await handle(new Request('http://localhost:' + PORT + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), { env: DEV_ENV, store: devStore, ip: req.socket.remoteAddress });
    const headers = {}; r.headers.forEach((v, k) => { headers[k] = v; });
    res.writeHead(r.status, headers); res.end(Buffer.from(await r.arrayBuffer())); return;
  }
  const send = async (status, file) => {
    const h = {};
    for (const r of rules) if (toRe(r.pattern).test(p)) Object.assign(h, r.headers);
    try {
      const body = await fs.readFile(file);
      h['Content-Type'] = TYPES[path.extname(file)] || 'application/octet-stream';
      res.writeHead(status, h); res.end(body);
    } catch { res.writeHead(500); res.end('error'); }
  };
  if (req.method === 'POST') {
    let body = ''; req.on('data', (c) => (body += c));
    req.on('end', () => { console.log('[form]', body.slice(0, 300)); res.writeHead(process.env.FORM_FAIL ? 500 : 200, { 'Content-Type': 'text/html' }); res.end('<!doctype html><title>ok</title>ok'); });
    return;
  }
  const tryFiles = [p, p.replace(/\/$/, '') + '/index.html', p + '.html'];
  for (const t of tryFiles) {
    const f = path.join(ROOT, t);
    if (!f.startsWith(ROOT)) break;
    try { const st = await fs.stat(f); if (st.isFile()) return send(200, f); } catch { /* next */ }
  }
  send(404, path.join(ROOT, '404.html'));
}).listen(PORT, () => console.log(`Serving dist/ at http://localhost:${PORT}`));
