import { useState } from 'react';
import { LUAU_PLUGIN_SOURCE } from '../lib/luauPlugin';
import { Modal } from './Modal';

interface PluginModalProps {
  onClose: () => void;
  bridgeUrl: string;
}

export function PluginModal({ onClose, bridgeUrl }: PluginModalProps) {
  const [copied, setCopied] = useState(false);
  const source = LUAU_PLUGIN_SOURCE.replace('http://localhost:3000', bridgeUrl || 'http://localhost:3000');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked — select the code manually */
    }
  };

  return (
    <Modal
      title="Plugin Setup Guide"
      subtitle="Copy this Luau into a Roblox Studio local plugin — it mirrors your Roblox Sync toggle and runs the scripts your agents send."
      onClose={onClose}
      wide
    >
      <ol className="guide-steps">
        <li>
          Run the bridge on the machine that has Roblox Studio: <code>node bridge/server.js</code> (listening on <code>{bridgeUrl}</code>).
        </li>
        <li>
          In Studio: <strong>Explorer → + → Script</strong>, paste the code below into it, then right-click the script →
          <strong> Save as Local Plugin</strong>.
        </li>
        <li>
          <strong>Game Settings → Security → Allow HTTP Requests</strong> = ON, and click <strong>Allow</strong> the first time Studio asks about script injection.
        </li>
        <li>Open the <strong>AI Club</strong> toolbar button — the dock widget shows the same ON/OFF sync state as this dashboard.</li>
      </ol>

      <div className="code-block code-block--plugin">
        <div className="code-block__head">
          <span>Roblox Studio plugin · Luau</span>
          <button type="button" className="btn btn--tiny btn--primary" onClick={() => void copy()} data-testid="copy-plugin">
            {copied ? 'Copied ✓' : 'Copy snippet'}
          </button>
        </div>
        <pre>
          <code>{source}</code>
        </pre>
      </div>
    </Modal>
  );
}
