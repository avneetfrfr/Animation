import assert from 'node:assert/strict';
import test from 'node:test';
import { callLLM, keyFor, modelFor, PROVIDER_LABEL, resolveProvider } from '../src/lib/providers';
import { DEFAULT_SETTINGS, type Settings } from '../src/lib/types';
import { loadSettings, saveSettings } from '../src/lib/storage';

const TEST_KEY = 'test-deepseek-key-not-real';

function settingsWith(overrides: Partial<Settings>): Settings {
  return { ...DEFAULT_SETTINGS, ...overrides };
}

test('DeepSeek is a labeled provider and resolves explicitly or via auto', () => {
  assert.equal(PROVIDER_LABEL.deepseek, 'DeepSeek');

  const explicit = settingsWith({ provider: 'deepseek', deepseekKey: TEST_KEY });
  assert.deepEqual(resolveProvider(explicit), {
    provider: 'deepseek',
    apiKey: TEST_KEY,
    model: 'deepseek-chat'
  });

  const auto = settingsWith({ provider: 'auto', deepseekKey: TEST_KEY });
  assert.equal(resolveProvider(auto)?.provider, 'deepseek');
  assert.equal(keyFor(auto, 'deepseek'), TEST_KEY);
  assert.equal(modelFor(settingsWith({ deepseekModel: '  deepseek-reasoner ' }), 'deepseek'), 'deepseek-reasoner');
});

test('saved DeepSeek key and provider round-trip through localStorage', () => {
  const store = new Map<string, string>();
  const previousWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      }
    }
  };

  try {
    const saved = settingsWith({
      provider: 'deepseek',
      deepseekKey: TEST_KEY,
      deepseekModel: 'deepseek-reasoner'
    });
    saveSettings(saved);
    const loaded = loadSettings();
    assert.equal(loaded.provider, 'deepseek');
    assert.equal(loaded.deepseekKey, TEST_KEY);
    assert.equal(loaded.deepseekModel, 'deepseek-reasoner');
    assert.equal(loaded.openaiKey, '');
  } finally {
    (globalThis as { window?: unknown }).window = previousWindow;
  }
});

test('DeepSeek calls use the OpenAI-compatible DeepSeek endpoint and bearer key', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedInit = init;
    return new Response(
      JSON.stringify({ choices: [{ message: { content: '  DeepSeek reply  ' } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const reply = await callLLM(
      { provider: 'deepseek', apiKey: TEST_KEY, model: 'deepseek-chat' },
      'system prompt',
      'user prompt'
    );
    assert.equal(reply, 'DeepSeek reply');
    assert.equal(capturedUrl, 'https://api.deepseek.com/v1/chat/completions');
    assert.equal(capturedInit?.method, 'POST');
    assert.equal(
      new Headers(capturedInit?.headers).get('Authorization'),
      `Bearer ${TEST_KEY}`
    );
    const body = JSON.parse(String(capturedInit?.body)) as {
      model: string;
      temperature?: number;
      messages: { role: string; content: string }[];
    };
    assert.equal(body.model, 'deepseek-chat');
    assert.equal(body.temperature, 0.4);
    assert.deepEqual(body.messages, [
      { role: 'system', content: 'system prompt' },
      { role: 'user', content: 'user prompt' }
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('DeepSeek reasoner omits the temperature parameter', async () => {
  const originalFetch = globalThis.fetch;
  let body: Record<string, unknown> = {};
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Reasoned reply' } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const reply = await callLLM(
      { provider: 'deepseek', apiKey: TEST_KEY, model: 'deepseek-reasoner' },
      'system prompt',
      'user prompt'
    );
    assert.equal(reply, 'Reasoned reply');
    assert.equal('temperature' in body, false);
    assert.equal(body.model, 'deepseek-reasoner');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
