import { useState } from 'react';
import { getAgent, statusLabel, type AgentId, type AgentStatus } from '../lib/agents';
import type { AgentRuntime } from '../lib/types';
import { Toggle } from './Toggle';

interface AgentPanelProps {
  agents: AgentRuntime[];
  conversationPaused: boolean;
  syncEnabled: boolean;
  onToggleSync: (next: boolean) => void;
  onToggleAgent: (id: AgentId, enabled: boolean) => void;
  onRenameAgent: (id: AgentId, name: string) => void;
  onOpenSettings: () => void;
  bridgeStatus: 'unknown' | 'connected' | 'offline';
  bridgeUrl: string;
}

function displayStatus(agent: AgentRuntime, conversationPaused: boolean): AgentStatus {
  if (!agent.enabled) return 'paused';
  if (conversationPaused && (agent.status === 'thinking' || agent.status === 'building')) return 'paused';
  return agent.status;
}

export function AgentPanel({
  agents,
  conversationPaused,
  syncEnabled,
  onToggleSync,
  onToggleAgent,
  onRenameAgent,
  onOpenSettings,
  bridgeStatus,
  bridgeUrl
}: AgentPanelProps) {
  const [editing, setEditing] = useState<AgentId | null>(null);
  const [draft, setDraft] = useState('');

  const startEdit = (agent: AgentRuntime) => {
    setEditing(agent.id);
    setDraft(agent.name);
  };

  const commitEdit = (id: AgentId) => {
    const next = draft.trim();
    if (next) onRenameAgent(id, next.slice(0, 28));
    setEditing(null);
  };

  return (
    <aside className="panel panel--left" aria-label="AI team and controls">
      <section className={`sync-card ${syncEnabled ? 'is-on' : 'is-off'}`} aria-label="Roblox sync master control">
        <div className="sync-card__top">
          <span className="eyebrow">Master control</span>
          <span className="sync-card__indicator" aria-hidden="true" />
        </div>
        <div className="sync-card__row">
          <div>
            <h2 className="sync-card__title">Roblox Sync</h2>
            <p className="sync-card__state" data-testid="sync-state">
              {syncEnabled ? 'ON — agents can build' : 'OFF — actions frozen'}
            </p>
          </div>
          <Toggle
            id="roblox-sync-toggle"
            checked={syncEnabled}
            onChange={onToggleSync}
            label="Roblox Sync"
            size="lg"
            accent={syncEnabled ? '#34d399' : '#f87171'}
          />
        </div>
        <p className="sync-card__hint">
          {syncEnabled
            ? 'Luau scripts flow straight into Roblox Studio through your local bridge.'
            : 'Every AI action is held in the queue. Flip back on to release it.'}
        </p>
      </section>

      <div className="panel__section-head">
        <span className="eyebrow">The AI team</span>
        <span className="counter">{agents.filter((a) => a.enabled).length}/{agents.length} online</span>
      </div>

      <ul className="agent-list">
        {agents.map((agent) => {
          const def = getAgent(agent.id);
          const status = displayStatus(agent, conversationPaused);
          const isTyping = !conversationPaused && agent.enabled && status === 'thinking';
          return (
            <li
              key={agent.id}
              className={`agent-card ${agent.enabled ? '' : 'is-disabled'} agent-card--${status}`}
              style={{ '--agent-color': def.color, '--agent-glow': def.glow } as React.CSSProperties}
            >
              <div className="agent-card__avatar" aria-hidden="true">
                <span>{def.icon}</span>
              </div>
              <div className="agent-card__body">
                <div className="agent-card__name-row">
                  {editing === agent.id ? (
                    <input
                      className="agent-card__rename"
                      autoFocus
                      value={draft}
                      maxLength={28}
                      onChange={(event) => setDraft(event.target.value)}
                      onBlur={() => commitEdit(agent.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') commitEdit(agent.id);
                        if (event.key === 'Escape') setEditing(null);
                      }}
                      aria-label={`Rename ${def.name}`}
                    />
                  ) : (
                    <button
                      type="button"
                      className="agent-card__name"
                      onDoubleClick={() => startEdit(agent)}
                      title="Double-click to rename"
                    >
                      {agent.name}
                    </button>
                  )}
                  <span className={`status-pill status-pill--${status}`} data-testid={`status-${agent.id}`}>
                    {isTyping ? <span className="status-pill__dots" aria-hidden="true"><i /><i /><i /></span> : null}
                    {statusLabel(status)}
                  </span>
                </div>
                <p className="agent-card__blurb">{def.blurb}</p>
                <div className="agent-card__meta">
                  <span className="agent-card__role">{def.role}</span>
                  <Toggle
                    checked={agent.enabled}
                    onChange={(next) => onToggleAgent(agent.id, next)}
                    label={`Enable ${agent.name}`}
                    accent={def.color}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="panel__footer">
        <button type="button" className="btn btn--ghost btn--block" onClick={onOpenSettings}>
          <span aria-hidden="true">🔑</span> Settings / API Keys
        </button>
        <p className={`bridge-note bridge-note--${bridgeStatus}`}>
          <span className="dot" aria-hidden="true" />
          {bridgeStatus === 'connected' ? 'Local bridge connected' : bridgeStatus === 'offline' ? 'Local bridge offline' : 'Checking local bridge…'}
          <code>{bridgeUrl}</code>
        </p>
      </div>
    </aside>
  );
}
