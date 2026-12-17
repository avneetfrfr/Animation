import { useState } from 'react';
import { getAgent } from '../lib/agents';
import type { ActionStatus, StudioAction } from '../lib/types';

interface FeedPanelProps {
  actions: StudioAction[];
  onUndo: (action: StudioAction) => void;
  onOpenPlugin: () => void;
  bridgeStatus: 'unknown' | 'connected' | 'offline';
  syncEnabled: boolean;
  agentNames: Record<string, string>;
}

function statusText(status: ActionStatus, syncEnabled: boolean, bridgeConnected: boolean): string {
  if (status === 'sent') return 'Sent';
  if (status === 'undone') return 'Undone';
  if (status === 'failed') return 'Failed';
  return syncEnabled ? (bridgeConnected ? 'Queued' : 'Queued · bridge offline') : 'Queued · sync off';
}

function timeLabel(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function FeedPanel({ actions, onUndo, onOpenPlugin, bridgeStatus, syncEnabled, agentNames }: FeedPanelProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<string | null>(null);

  const ordered = [...actions].reverse();
  const sent = actions.filter((a) => a.status === 'sent').length;
  const queued = actions.filter((a) => a.status === 'queued').length;
  const bridgeConnected = bridgeStatus === 'connected';

  const toggle = (id: string) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  const copy = async (action: StudioAction) => {
    try {
      await navigator.clipboard.writeText(action.luau);
      setCopied(action.id);
      setTimeout(() => setCopied((current) => (current === action.id ? null : current)), 1500);
    } catch {
      /* clipboard blocked — the code stays visible to copy manually */
    }
  };

  return (
    <aside className="panel panel--right" aria-label="Live Roblox action feed">
      <header className="feed-head">
        <div>
          <span className="eyebrow">Live Roblox action feed</span>
          <div className="feed-stats">
            <span className="feed-stat feed-stat--sent">{sent} sent</span>
            <span className="feed-stat feed-stat--queued">{queued} queued</span>
            <span className="feed-stat feed-stat--undone">{actions.filter((a) => a.status === 'undone').length} undone</span>
          </div>
        </div>
        <button type="button" className="btn btn--sm btn--ghost" onClick={onOpenPlugin} data-testid="open-plugin-guide">
          Plugin Setup Guide
        </button>
      </header>

      {!syncEnabled ? (
        <div className="feed-banner feed-banner--paused">
          Roblox Sync is OFF — new actions wait in the queue until you flip it back on.
        </div>
      ) : !bridgeConnected && actions.length > 0 ? (
        <div className="feed-banner feed-banner--offline">
          Bridge offline — run <code>node bridge/server.js</code> on your machine to execute scripts in Studio.
        </div>
      ) : null}

      <div className="feed-list" data-testid="action-feed">
        {ordered.length === 0 ? (
          <div className="feed-empty">
            <p className="feed-empty__title">No Studio actions yet</p>
            <p className="feed-empty__text">
              Every Luau script your agents send lands here with its code and a queue / undo indicator.
            </p>
          </div>
        ) : null}

        {ordered.map((action) => {
          const def = getAgent(action.agent);
          const isOpen = Boolean(expanded[action.id]);
          const name = agentNames[action.agent] ?? def.name;
          return (
            <article
              key={action.id}
              className={`feed-item feed-item--${action.status}`}
              style={{ '--agent-color': def.color, '--agent-glow': def.glow } as React.CSSProperties}
              data-testid="feed-item"
            >
              <div className="feed-item__top">
                <span className="feed-item__icon" aria-hidden="true">{def.icon}</span>
                <div className="feed-item__text">
                  <p className="feed-item__title">
                    <span className="feed-item__agent">{name}</span>
                    <span className="feed-item__sep">·</span>
                    {action.title}
                  </p>
                  <p className="feed-item__detail">{action.detail}</p>
                </div>
                <span className={`feed-badge feed-badge--${action.status}`}>
                  {statusText(action.status, syncEnabled, bridgeConnected)}
                </span>
              </div>
              <div className="feed-item__actions">
                <span className="feed-item__time">{timeLabel(action.time)}</span>
                <button type="button" className="btn btn--tiny" onClick={() => toggle(action.id)} aria-expanded={isOpen}>
                  {isOpen ? 'Hide Luau Code' : 'View Luau Code'}
                </button>
                {action.status === 'sent' ? (
                  <button type="button" className="btn btn--tiny btn--danger" onClick={() => onUndo(action)}>
                    Undo
                  </button>
                ) : null}
              </div>
              {isOpen ? (
                <div className="code-block">
                  <div className="code-block__head">
                    <span>Luau</span>
                    <button type="button" className="btn btn--tiny" onClick={() => void copy(action)}>
                      {copied === action.id ? 'Copied ✓' : 'Copy'}
                    </button>
                  </div>
                  <pre>
                    <code>{action.luau}</code>
                  </pre>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </aside>
  );
}
