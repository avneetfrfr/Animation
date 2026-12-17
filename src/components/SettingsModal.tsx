import { useState } from 'react';
import { DEFAULT_SETTINGS, type ProviderId, type Settings } from '../lib/types';
import { bridgeHealth } from '../lib/bridge';
import { PROVIDER_LABEL } from '../lib/providers';
import { Modal } from './Modal';

interface SettingsModalProps {
  settings: Settings;
  onClose: () => void;
  onSave: (next: Settings) => void;
}

type TestState = { state: 'idle' | 'testing' | 'ok' | 'fail'; message: string };

const KEY_FIELDS: { id: ProviderId; label: string; placeholder: string; keyField: keyof Settings; modelField: keyof Settings }[] = [
  { id: 'openai', label: 'OpenAI', placeholder: 'sk-…', keyField: 'openaiKey', modelField: 'openaiModel' },
  { id: 'anthropic', label: 'Anthropic', placeholder: 'sk-ant-…', keyField: 'anthropicKey', modelField: 'anthropicModel' },
  { id: 'deepseek', label: 'DeepSeek', placeholder: 'sk-…', keyField: 'deepseekKey', modelField: 'deepseekModel' },
  { id: 'gemini', label: 'Google Gemini', placeholder: 'AIza…', keyField: 'geminiKey', modelField: 'geminiModel' }
];

const PROVIDER_OPTIONS: ('auto' | ProviderId)[] = ['auto', 'openai', 'anthropic', 'deepseek', 'gemini'];

export function SettingsModal({ settings, onClose, onSave }: SettingsModalProps) {
  const [draft, setDraft] = useState<Settings>({ ...settings });
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [test, setTest] = useState<TestState>({ state: 'idle', message: '' });
  const [saved, setSaved] = useState(false);

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const runTest = async () => {
    setTest({ state: 'testing', message: 'Pinging the bridge…' });
    const res = await bridgeHealth(draft.bridgeUrl);
    if (res.ok) {
      setTest({
        state: 'ok',
        message: `Bridge reachable · sync currently ${res.data?.enabled ? 'ON' : 'OFF'} · ${res.data?.queued ?? 0} queued`
      });
    } else {
      setTest({
        state: 'fail',
        message: res.error ?? 'Bridge not reachable — is `node bridge/server.js` running?'
      });
    }
  };

  const save = () => {
    onSave(draft);
    setSaved(true);
  };

  const close = () => {
    if (JSON.stringify(draft) !== JSON.stringify(settings)) onSave(draft);
    onClose();
  };

  return (
    <Modal
      title="Settings / API Keys"
      subtitle="Stored only in this browser's localStorage. Keys are sent straight to the provider you pick — never to this app's server."
      onClose={close}
      wide
    >
      <section className="settings-block">
        <h3 className="settings-block__title">Active provider</h3>
        <div className="provider-row">
          {PROVIDER_OPTIONS.map((option) => (
            <label key={option} className={`provider-pill ${draft.provider === option ? 'is-active' : ''}`}>
              <input
                type="radio"
                name="provider"
                value={option}
                checked={draft.provider === option}
                onChange={() => update('provider', option)}
              />
              {option === 'auto' ? 'Auto' : PROVIDER_LABEL[option]}
            </label>
          ))}
        </div>
        <p className="settings-hint">
          Auto uses the first key you have filled in (OpenAI → Anthropic → DeepSeek → Gemini).
        </p>
      </section>

      {KEY_FIELDS.map((field) => {
        const keyValue = String(draft[field.keyField] ?? '');
        const isVisible = Boolean(visible[field.id]);
        return (
          <section key={field.id} className="settings-block">
            <h3 className="settings-block__title">{field.label}</h3>
            <div className="field-row">
              <label className="field">
                <span>API key</span>
                <div className="field__input-wrap">
                  <input
                    type={isVisible ? 'text' : 'password'}
                    value={keyValue}
                    data-testid={`${field.id}-key-input`}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={field.placeholder}
                    onChange={(event) => update(field.keyField, event.target.value.trim())}
                  />
                  <button
                    type="button"
                    className="btn btn--tiny"
                    onClick={() => setVisible((prev) => ({ ...prev, [field.id]: !prev[field.id] }))}
                    aria-label={`${isVisible ? 'Hide' : 'Show'} ${field.label} key`}
                  >
                    {isVisible ? 'Hide' : 'Show'}
                  </button>
                </div>
              </label>
              <label className="field field--narrow">
                <span>Model</span>
                <input
                  type="text"
                  value={String(draft[field.modelField] ?? '')}
                  data-testid={`${field.id}-model-input`}
                  spellCheck={false}
                  onChange={(event) => update(field.modelField, event.target.value.trim())}
                />
              </label>
            </div>
          </section>
        );
      })}

      <section className="settings-block">
        <h3 className="settings-block__title">Local bridge</h3>
        <div className="field-row">
          <label className="field">
            <span>Local Bridge URL</span>
            <input
              type="url"
              value={draft.bridgeUrl}
              spellCheck={false}
              placeholder={DEFAULT_SETTINGS.bridgeUrl}
              onChange={(event) => update('bridgeUrl', event.target.value.trim())}
            />
          </label>
          <div className="field field--narrow field--align-end">
            <button type="button" className="btn btn--ghost" onClick={() => void runTest()} disabled={test.state === 'testing'}>
              {test.state === 'testing' ? 'Testing…' : 'Test connection'}
            </button>
          </div>
        </div>
        {test.state !== 'idle' ? (
          <p className={`test-result test-result--${test.state}`}>{test.message}</p>
        ) : null}
        <p className="settings-hint">
          Run <code>node bridge/server.js</code> on the machine with Roblox Studio, then install the plugin from
          “Plugin Setup Guide”. Sync state and Luau commands flow through this URL.
        </p>
      </section>

      <footer className="modal__footer">
        {saved ? <span className="saved-note">Saved to localStorage ✓</span> : <span className="saved-note saved-note--muted">Saved in this browser when you click Save keys or close</span>}
        <div className="modal__footer-actions">
          <button type="button" className="btn btn--ghost" onClick={() => setDraft({ ...DEFAULT_SETTINGS })}>
            Reset fields
          </button>
          <button type="button" className="btn btn--primary" onClick={save} data-testid="save-settings">
            Save keys
          </button>
        </div>
      </footer>
    </Modal>
  );
}
