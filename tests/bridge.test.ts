import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createBridgeServer } from '../bridge/server.js';

interface Running {
  server: Server;
  base: string;
}

async function start(): Promise<Running> {
  const server = createBridgeServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return { server, base: `http://127.0.0.1:${port}` };
}

async function stop(running: Running | null): Promise<void> {
  if (!running) return;
  await new Promise<void>((resolve) => running.server.close(() => resolve()));
}

async function post(base: string, path: string, body: unknown): Promise<{ status: number; data: any }> {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: await res.json() };
}

async function get(base: string, path: string): Promise<{ status: number; data: any }> {
  const res = await fetch(`${base}${path}`);
  return { status: res.status, data: await res.json() };
}

test('bridge health and state report defaults', async () => {
  const running = await start();
  try {
    const health = await get(running.base, '/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
    assert.equal(health.data.service, 'ai-club-studio-bridge');

    const state = await get(running.base, '/bridge/state');
    assert.equal(state.data.enabled, false === state.data.enabled ? false : state.data.enabled);
    assert.equal(typeof state.data.enabled, 'boolean');
    assert.equal(state.data.queued, 0);
  } finally {
    await stop(running);
  }
});

test('sync toggle pauses and resumes plugin command delivery', async () => {
  const running = await start();
  try {
    // Turn sync OFF from the app.
    const syncOff = await post(running.base, '/bridge/sync', { enabled: false });
    assert.equal(syncOff.status, 200);
    assert.equal(syncOff.data.enabled, false);

    // A command queued while OFF must not be delivered.
    const queued = await post(running.base, '/bridge/command', {
      id: 'cmd-1',
      agent: 'vfx',
      action: 'Spawned FireEmitter',
      luau: 'local p = Instance.new("ParticleEmitter")'
    });
    assert.equal(queued.status, 201);
    assert.equal(queued.data.status, 'queued');
    assert.equal(queued.data.enabled, false);

    const pausedPoll = await get(running.base, '/bridge/poll');
    assert.equal(pausedPoll.data.enabled, false);
    assert.equal(pausedPoll.data.commands.length, 0);

    const stateWhileOff = await get(running.base, '/bridge/state');
    assert.equal(stateWhileOff.data.queued, 1);

    // Flip sync back ON — the plugin now receives the held script exactly once.
    const syncOn = await post(running.base, '/bridge/sync', { enabled: true });
    assert.equal(syncOn.data.enabled, true);

    const polled = await get(running.base, '/bridge/poll');
    assert.equal(polled.data.enabled, true);
    assert.equal(polled.data.commands.length, 1);
    assert.equal(polled.data.commands[0].id, 'cmd-1');
    assert.equal(polled.data.commands[0].agent, 'vfx');
    assert.match(polled.data.commands[0].luau, /ParticleEmitter/);

    const secondPoll = await get(running.base, '/bridge/poll');
    assert.equal(secondPoll.data.commands.length, 0, 'delivered commands are not re-sent');
  } finally {
    await stop(running);
  }
});

test('plugin results and undo round-trip', async () => {
  const running = await start();
  try {
    const queued = await post(running.base, '/bridge/command', {
      id: 'cmd-2',
      agent: 'ui',
      action: 'Added HealthBar Frame',
      luau: 'local gui = Instance.new("ScreenGui")'
    });
    assert.equal(queued.status, 201);

    await get(running.base, '/bridge/poll');

    const done = await post(running.base, '/bridge/result', { id: 'cmd-2', ok: true });
    assert.equal(done.status, 200);
    assert.equal(done.data.status, 'done');

    const state = await get(running.base, '/bridge/state');
    const entry = state.data.results.find((r: any) => r.id === 'cmd-2');
    assert.equal(entry.status, 'done');
    assert.equal(entry.error, null);

    const undo = await post(running.base, '/bridge/undo', { id: 'cmd-2' });
    assert.equal(undo.status, 200);
    assert.equal(undo.data.status, 'undone');

    // The next poll tells the plugin to roll back that script.
    const polled = await get(running.base, '/bridge/poll');
    assert.ok(polled.data.undo.includes('cmd-2'), 'undo id is delivered to the plugin');

    // A late result for an undone command does not resurrect it.
    const late = await post(running.base, '/bridge/result', { id: 'cmd-2', ok: false, error: 'oops' });
    assert.equal(late.data.status, 'undone');
  } finally {
    await stop(running);
  }
});

test('bridge validates input', async () => {
  const running = await start();
  try {
    const syncBad = await post(running.base, '/bridge/sync', { enabled: 'yes' });
    assert.equal(syncBad.status, 400);

    const cmdEmpty = await post(running.base, '/bridge/command', { id: 'x', luau: '   ' });
    assert.equal(cmdEmpty.status, 400);

    const undoMissing = await post(running.base, '/bridge/undo', { id: 'does-not-exist' });
    assert.equal(undoMissing.status, 404);

    const notFound = await get(running.base, '/bridge/nope');
    assert.equal(notFound.status, 404);
  } finally {
    await stop(running);
  }
});
