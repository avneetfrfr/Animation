import { DEFAULT_SETTINGS, type Settings } from './types';

const SETTINGS_KEY = 'aics.settings.v1';
const SYNC_KEY = 'aics.sync.v1';
const DEMO_KEY = 'aics.demo.v1';
const NAMES_KEY = 'aics.agentNames.v1';

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode) — state stays in memory */
  }
}

export function loadSettings(): Settings {
  const raw = safeGet(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  safeSet(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadSync(): boolean {
  return safeGet(SYNC_KEY) !== 'off';
}

export function saveSync(enabled: boolean): void {
  safeSet(SYNC_KEY, enabled ? 'on' : 'off');
}

export function loadDemo(): boolean {
  return safeGet(DEMO_KEY) !== 'off';
}

export function saveDemo(enabled: boolean): void {
  safeSet(DEMO_KEY, enabled ? 'on' : 'off');
}

export function loadAgentNames(): Record<string, string> {
  const raw = safeGet(NAMES_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    /* ignore malformed value */
  }
  return {};
}

export function saveAgentNames(names: Record<string, string>): void {
  safeSet(NAMES_KEY, JSON.stringify(names));
}
