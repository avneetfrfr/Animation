#!/usr/bin/env node
/**
 * AI Club Studio — app server.
 *
 * Serves the built client from ./dist and exposes a narrow proxy so the web app
 * can talk to the user's local Roblox bridge (which usually lives on localhost
 * of the user's own machine and cannot be reached directly from https builds).
 *
 * No API keys ever reach this server: LLM calls are made browser-direct with
 * keys kept in the user's localStorage.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST_DIR = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const PROXY_TIMEOUT_MS = 6000;
const MAX_BODY = 512 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
};

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function allowedBridgeTarget(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  return url;
}

async function handleBridgeProxy(req, res) {
  const target = allowedBridgeTarget(req.headers['x-bridge-url']);
  if (!target) {
    json(res, 400, { error: 'Invalid x-bridge-url header' });
    return;
  }
  const suffix = (req.url ?? '').replace(/^\/api\/bridge/, '') || '/';
  const upstreamUrl = new URL(suffix, target.origin);
  if (upstreamUrl.origin !== target.origin) {
    json(res, 400, { error: 'Bridge path must stay on the configured origin' });
    return;
  }

  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    try {
      body = await readBody(req);
    } catch {
      json(res, 413, { error: 'Request body too large' });
      return;
    }
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers: { 'Content-Type': 'application/json' },
      body: body && body.length > 0 ? body : undefined,
      signal: AbortSignal.timeout(PROXY_TIMEOUT_MS)
    });
    const text = await upstream.text();
    res.writeHead(upstream.status, {
      'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
      'Content-Length': Buffer.byteLength(text)
    });
    res.end(text);
  } catch {
    json(res, 502, { error: 'Bridge unreachable from the app server' });
  }
}

async function serveStatic(req, res) {
  const rawPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  const relative = rawPath === '/' ? 'index.html' : rawPath.replace(/^\/+/, '');
  const filePath = resolve(join(DIST_DIR, relative));
  const insideDist = filePath === DIST_DIR || filePath.startsWith(DIST_DIR + sep);
  if (!insideDist) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  try {
    const info = await stat(filePath);
    if (info.isDirectory()) throw new Error('directory');
    const data = await readFile(filePath);
    const type = MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
    const cache = filePath.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length, 'Cache-Control': cache });
    res.end(data);
  } catch {
    if (relative.includes('.')) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }
    try {
      const index = await readFile(join(DIST_DIR, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': index.length, 'Cache-Control': 'no-cache' });
      res.end(index);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain' }).end('Client build missing — run npm run build');
    }
  }
}

const server = createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];

  if (path === '/api/health') {
    json(res, 200, { ok: true, service: 'ai-club-studio', time: new Date().toISOString() });
    return;
  }
  if (path === '/api/bridge' || path.startsWith('/api/bridge/')) {
    handleBridgeProxy(req, res);
    return;
  }
  if (path.startsWith('/api/')) {
    json(res, 404, { error: 'Unknown API route' });
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`AI Club Studio app server listening on http://${HOST}:${PORT}`);
});
