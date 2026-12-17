#!/usr/bin/env node
/**
 * AI Club Studio — local Roblox bridge.
 *
 * Tiny zero-dependency relay the user runs on their own machine:
 *   node bridge/server.js            (default port 3000)
 * It stores the Roblox Sync state, queues Luau commands from the web app,
 * and lets the Roblox Studio plugin poll for them and report results.
 */
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const MAX_COMMANDS = 300;
const MAX_BODY = 512 * 1024;

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,x-bridge-url');
  res.setHeader('Access-Control-Max-Age', '600');
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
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
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function createBridgeServer(options = {}) {
  const startedAt = Date.now();
  const state = {
    enabled: options.enabled ?? true,
    syncedByApp: false,
    commands: []
  };

  const findCommand = (id) => state.commands.find((c) => c.id === id);
  const pendingUndo = () => state.commands.filter((c) => c.status === 'undone' && !c.undoDelivered);

  const server = createServer(async (req, res) => {
    cors(res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      if (req.method === 'GET' && (path === '/health' || path === '/')) {
        send(res, 200, {
          ok: true,
          service: 'ai-club-studio-bridge',
          enabled: state.enabled,
          queued: state.commands.filter((c) => c.status === 'queued').length,
          uptime: Math.round((Date.now() - startedAt) / 1000)
        });
        return;
      }

      if (req.method === 'GET' && path === '/bridge/state') {
        send(res, 200, {
          enabled: state.enabled,
          syncedByApp: state.syncedByApp,
          queued: state.commands.filter((c) => c.status === 'queued').length,
          results: state.commands.slice(-25).map((c) => ({
            id: c.id,
            agent: c.agent,
            action: c.action,
            status: c.status,
            error: c.error ?? null
          }))
        });
        return;
      }

      if (req.method === 'POST' && path === '/bridge/sync') {
        const body = JSON.parse((await readBody(req)) || '{}');
        if (typeof body.enabled !== 'boolean') {
          send(res, 400, { error: 'enabled must be a boolean' });
          return;
        }
        state.enabled = body.enabled;
        state.syncedByApp = true;
        send(res, 200, { enabled: state.enabled });
        return;
      }

      if (req.method === 'POST' && path === '/bridge/command') {
        const body = JSON.parse((await readBody(req)) || '{}');
        const luau = typeof body.luau === 'string' ? body.luau : '';
        if (!luau.trim()) {
          send(res, 400, { error: 'luau is required' });
          return;
        }
        const command = {
          id: typeof body.id === 'string' && body.id ? body.id.slice(0, 80) : randomUUID(),
          agent: typeof body.agent === 'string' ? body.agent.slice(0, 40) : 'agent',
          action: typeof body.action === 'string' ? body.action.slice(0, 200) : 'Studio action',
          luau: luau.slice(0, MAX_BODY),
          status: 'queued',
          error: null,
          undoDelivered: false,
          createdAt: Date.now()
        };
        state.commands.push(command);
        if (state.commands.length > MAX_COMMANDS) {
          state.commands.splice(0, state.commands.length - MAX_COMMANDS);
        }
        send(res, 201, { id: command.id, status: command.status, enabled: state.enabled });
        return;
      }

      if (req.method === 'GET' && path === '/bridge/poll') {
        if (!state.enabled) {
          send(res, 200, { enabled: false, commands: [], undo: [] });
          return;
        }
        const batch = state.commands.filter((c) => c.status === 'queued').slice(0, 5);
        for (const c of batch) {
          c.status = 'delivered';
          c.deliveredAt = Date.now();
        }
        const undo = pendingUndo();
        for (const c of undo) c.undoDelivered = true;
        send(res, 200, {
          enabled: state.enabled,
          commands: batch.map((c) => ({ id: c.id, agent: c.agent, action: c.action, luau: c.luau })),
          undo: undo.map((c) => c.id)
        });
        return;
      }

      if (req.method === 'POST' && path === '/bridge/result') {
        const body = JSON.parse((await readBody(req)) || '{}');
        const command = findCommand(String(body.id ?? ''));
        if (!command) {
          send(res, 404, { error: 'unknown command id' });
          return;
        }
        if (command.status === 'undone') {
          send(res, 200, { id: command.id, status: command.status });
          return;
        }
        command.status = body.ok ? 'done' : 'failed';
        command.error = body.ok ? null : String(body.error ?? 'execution failed').slice(0, 300);
        send(res, 200, { id: command.id, status: command.status });
        return;
      }

      if (req.method === 'POST' && path === '/bridge/undo') {
        const body = JSON.parse((await readBody(req)) || '{}');
        const command = findCommand(String(body.id ?? ''));
        if (!command) {
          send(res, 404, { error: 'unknown command id' });
          return;
        }
        command.status = 'undone';
        command.undoDelivered = false;
        send(res, 200, { id: command.id, status: 'undone' });
        return;
      }

      send(res, 404, { error: 'Not found' });
    } catch (err) {
      send(res, 400, { error: err instanceof Error ? err.message : 'Bad request' });
    }
  });

  return server;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const port = Number(process.env.BRIDGE_PORT ?? process.env.PORT ?? 3000);
  const host = process.env.HOST ?? '0.0.0.0';
  const server = createBridgeServer();
  server.listen(port, host, () => {
    console.log(`AI Club Studio bridge listening on http://localhost:${port}`);
    console.log('Keep this running, then open the app and turn Roblox Sync ON.');
  });
}
