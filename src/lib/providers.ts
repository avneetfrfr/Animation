import type { ProviderId, Settings } from './types';

export interface LLMConfig {
  provider: ProviderId;
  apiKey: string;
  model: string;
}

export const PROVIDER_LABEL: Record<ProviderId, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  deepseek: 'DeepSeek',
  gemini: 'Google Gemini'
};

/** Picks the configured provider. `auto` prefers OpenAI → Anthropic → DeepSeek → Gemini. */
export function resolveProvider(settings: Settings): LLMConfig | null {
  const candidates: ProviderId[] = ['openai', 'anthropic', 'deepseek', 'gemini'];
  const ordered = settings.provider === 'auto' ? candidates : [settings.provider, ...candidates.filter((c) => c !== settings.provider)];
  for (const id of ordered) {
    const key = keyFor(settings, id).trim();
    if (key) {
      return { provider: id, apiKey: key, model: modelFor(settings, id) };
    }
  }
  return null;
}

export function keyFor(settings: Settings, id: ProviderId): string {
  if (id === 'openai') return settings.openaiKey;
  if (id === 'anthropic') return settings.anthropicKey;
  if (id === 'deepseek') return settings.deepseekKey;
  return settings.geminiKey;
}

export function modelFor(settings: Settings, id: ProviderId): string {
  if (id === 'openai') return settings.openaiModel.trim() || 'gpt-4o-mini';
  if (id === 'anthropic') return settings.anthropicModel.trim() || 'claude-sonnet-4-5';
  if (id === 'deepseek') return settings.deepseekModel.trim() || 'deepseek-chat';
  return settings.geminiModel.trim() || 'gemini-2.5-flash';
}

async function readError(res: Response): Promise<string> {
  let detail = '';
  try {
    const text = await res.text();
    try {
      const json = JSON.parse(text) as Record<string, unknown>;
      const err = (json.error ?? json) as Record<string, unknown>;
      detail = typeof err.message === 'string' ? err.message : text.slice(0, 240);
    } catch {
      detail = text.slice(0, 240);
    }
  } catch {
    /* ignore body read failure */
  }
  return `${res.status}${detail ? `: ${detail}` : ''}`;
}

/**
 * Calls the selected provider directly from the browser with the user's own key.
 * Keys are never sent to this app's server.
 */
export async function callLLM(cfg: LLMConfig, system: string, user: string, signal?: AbortSignal): Promise<string> {
  if (cfg.provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.4,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      }),
      signal
    });
    if (!res.ok) throw new Error(`OpenAI request failed (${await readError(res)})`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content?.trim() ?? '';
  }

  if (cfg.provider === 'deepseek') {
    const isReasoner = cfg.model.toLowerCase().includes('reasoner');
    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        ...(isReasoner ? {} : { temperature: 0.4 }),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      }),
      signal
    });
    if (!res.ok) throw new Error(`DeepSeek request failed (${await readError(res)})`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content?.trim() ?? '';
  }

  if (cfg.provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: 1400,
        system,
        messages: [{ role: 'user', content: user }]
      }),
      signal
    });
    if (!res.ok) throw new Error(`Anthropic request failed (${await readError(res)})`);
    const data = (await res.json()) as { content?: { type?: string; text?: string }[] };
    return (data.content ?? [])
      .filter((part) => part.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('\n')
      .trim();
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }]
      }),
      signal
    }
  );
  if (!res.ok) throw new Error(`Gemini request failed (${await readError(res)})`);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  return (data.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? '')
    .join('')
    .trim();
}
