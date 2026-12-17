/**
 * Client for the local Roblox Studio bridge (see bridge/server.js).
 *
 * The browser first tries the configured bridge URL directly (works when this app
 * is served from localhost). If that is blocked — e.g. mixed content from an https
 * deployment — it falls back to this app's own `/api/bridge` proxy, which only
 * reaches a bridge running on the user's machine or network.
 */

export type BridgeHealth = {
  ok: boolean;
  enabled: boolean;
  queued: number;
  uptime: number;
};

export type BridgeResponse<T> = {
  ok: boolean;
  connected: boolean;
  data: T | null;
  error?: string;
};

const DIRECT_TIMEOUT_MS = 2500;
const PROXY_TIMEOUT_MS = 5000;

function normalizeBase(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, mode: 'cors', cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

async function parse<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function bridgeCall<T>(
  baseUrl: string,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown
): Promise<BridgeResponse<T>> {
  const base = normalizeBase(baseUrl);
  if (!/^https?:\/\/[^\s/]+/i.test(base)) {
    return { ok: false, connected: false, data: null, error: 'Bridge URL must start with http:// or https://' };
  }
  const init: RequestInit = {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  };

  // 1) direct call to the local bridge
  try {
    const res = await fetchWithTimeout(`${base}${path}`, init, DIRECT_TIMEOUT_MS);
    const data = await parse<T>(res);
    if (res.ok) return { ok: true, connected: true, data };
    return { ok: false, connected: true, data, error: `Bridge returned ${res.status}` };
  } catch {
    /* fall through to the server-side proxy */
  }

  // 2) proxy through this app's server
  try {
    const res = await fetchWithTimeout(
      `/api/bridge${path}`,
      { ...init, headers: { ...(init.headers as Record<string, string>), 'x-bridge-url': base } },
      PROXY_TIMEOUT_MS
    );
    if (res.status === 502 || res.status === 504) {
      return { ok: false, connected: false, data: null, error: 'Bridge is not reachable' };
    }
    const data = await parse<T>(res);
    if (res.ok) return { ok: true, connected: true, data };
    return { ok: false, connected: true, data, error: `Bridge returned ${res.status}` };
  } catch {
    return { ok: false, connected: false, data: null, error: 'Bridge is not reachable' };
  }
}

export function bridgeHealth(baseUrl: string): Promise<BridgeResponse<BridgeHealth>> {
  return bridgeCall<BridgeHealth>(baseUrl, 'GET', '/health');
}

export function bridgeSync(baseUrl: string, enabled: boolean): Promise<BridgeResponse<{ enabled: boolean }>> {
  return bridgeCall<{ enabled: boolean }>(baseUrl, 'POST', '/bridge/sync', { enabled });
}

export function bridgeCommand(
  baseUrl: string,
  command: { id: string; agent: string; action: string; luau: string }
): Promise<BridgeResponse<{ id: string; status: string }>> {
  return bridgeCall<{ id: string; status: string }>(baseUrl, 'POST', '/bridge/command', command);
}

export function bridgeUndo(baseUrl: string, id: string): Promise<BridgeResponse<{ id: string; status: string }>> {
  return bridgeCall<{ id: string; status: string }>(baseUrl, 'POST', '/bridge/undo', { id });
}
