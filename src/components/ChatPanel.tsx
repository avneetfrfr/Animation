import { useEffect, useRef } from 'react';
import { getAgent, type AgentId } from '../lib/agents';
import type { ChatMessage } from '../lib/types';
import { QUICK_PROMPTS } from '../lib/simulator';

interface ChatPanelProps {
  messages: ChatMessage[];
  typing: AgentId | null;
  conversationPaused: boolean;
  onTogglePause: () => void;
  demoMode: boolean;
  onToggleDemo: (next: boolean) => void;
  input: string;
  onInputChange: (value: string) => void;
  onSend: (prompt?: string) => void;
  busy: boolean;
  agentNames: Record<AgentId, string>;
  hasKeys: boolean;
}

function timeLabel(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatPanel({
  messages,
  typing,
  conversationPaused,
  onTogglePause,
  demoMode,
  onToggleDemo,
  input,
  onInputChange,
  onSend,
  busy,
  agentNames,
  hasKeys
}: ChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' });
  }, [messages, typing]);

  return (
    <main className="panel panel--center" aria-label="Live AI group chat">
      <header className="chat-head">
        <div className="chat-head__title">
          <span className="live-dot" aria-hidden="true" />
          <h1>Live AI Group Chat</h1>
          <span className={`mode-chip ${demoMode ? 'mode-chip--demo' : 'mode-chip--live'}`} data-testid="mode-chip">
            {demoMode ? 'Demo simulation' : hasKeys ? 'Live API mode' : 'Demo (no keys yet)'}
          </span>
        </div>
        <div className="chat-head__actions">
          <label className="inline-toggle" title="Watch the AIs collaborate with simulated responses — no API keys needed">
            <span>Simulate Live Build</span>
            <button
              type="button"
              role="switch"
              aria-checked={demoMode}
              aria-label="Simulate Live Build"
              className={`toggle toggle--sm ${demoMode ? 'is-on' : 'is-off'}`}
              onClick={() => onToggleDemo(!demoMode)}
            >
              <span className="toggle__thumb" />
            </button>
          </label>
          <button
            type="button"
            className={`btn btn--sm ${conversationPaused ? 'btn--resume' : 'btn--pause'}`}
            onClick={onTogglePause}
            data-testid="pause-conversation"
          >
            {conversationPaused ? '▶ Resume chat' : '⏸ Pause chat'}
          </button>
        </div>
      </header>

      <div className="chat-scroll" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="chat-empty">
            <p className="chat-empty__title">The club is warming up…</p>
            <p className="chat-empty__text">
              Flip <strong>Simulate Live Build</strong> on, or add an API key in Settings and send a prompt. The crew will plan, split the work and stream Luau into your Studio.
            </p>
          </div>
        ) : null}

        {messages.map((message) => {
          if (message.kind === 'system') {
            return (
              <div key={message.id} className="chat-system">
                <span>{message.text}</span>
              </div>
            );
          }
          if (message.kind === 'user') {
            return (
              <div key={message.id} className="chat-row chat-row--user">
                <div className="bubble bubble--user">
                  <div className="bubble__meta">
                    <span className="speaker speaker--user">You</span>
                    <span className="bubble__time">{timeLabel(message.time)}</span>
                  </div>
                  <p className="bubble__text">{message.text}</p>
                </div>
              </div>
            );
          }
          const agentId = message.agent ?? 'manager';
          const def = getAgent(agentId);
          const name = agentNames[agentId] ?? def.name;
          return (
            <div
              key={message.id}
              className="chat-row"
              style={{ '--agent-color': def.color, '--agent-glow': def.glow } as React.CSSProperties}
            >
              <div className="bubble__avatar" aria-hidden="true">{def.icon}</div>
              <div className="bubble">
                <div className="bubble__meta">
                  <span className="speaker">{name}</span>
                  <span className="speaker__role">{def.role}</span>
                  <span className="bubble__time">{timeLabel(message.time)}</span>
                </div>
                <p className="bubble__text">
                  {message.text}
                  {message.streaming ? <span className="caret" aria-hidden="true" /> : null}
                </p>
              </div>
            </div>
          );
        })}

        {typing ? (
          <div
            className="chat-row chat-row--typing"
            style={
              {
                '--agent-color': getAgent(typing).color,
                '--agent-glow': getAgent(typing).glow
              } as React.CSSProperties
            }
            data-testid="typing-indicator"
          >
            <div className="bubble__avatar" aria-hidden="true">{getAgent(typing).icon}</div>
            <div className="bubble bubble--typing">
              <span className="speaker">{agentNames[typing] ?? getAgent(typing).name}</span>
              <span className="typing-dots" aria-label="typing">
                <i /><i /><i />
              </span>
            </div>
          </div>
        ) : null}
      </div>

      <footer className="composer">
        <div className="composer__chips" role="group" aria-label="Quick actions">
          {QUICK_PROMPTS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="chip"
              onClick={() => onSend(preset)}
              disabled={conversationPaused}
            >
              {preset}
            </button>
          ))}
        </div>
        <form
          className="composer__form"
          onSubmit={(event) => {
            event.preventDefault();
            onSend();
          }}
        >
          <input
            className="composer__input"
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            placeholder="Tell your AI Club what to build in Roblox..."
            aria-label="Prompt the AI club"
          />
          <button type="submit" className="btn btn--primary" disabled={!input.trim() || conversationPaused || busy}>
            {busy ? 'Building…' : 'Send'}
          </button>
        </form>
        <p className="composer__note">
          Keys stay in this browser only · {demoMode ? 'Demo mode mocks the conversation' : 'Live mode calls your chosen provider'}
        </p>
      </footer>
    </main>
  );
}
