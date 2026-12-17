import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AGENTS, getAgent, type AgentId, type AgentStatus } from './lib/agents';
import type { ActionStatus, AgentRuntime, ChatMessage, Settings, StudioAction } from './lib/types';
import {
  loadAgentNames,
  loadDemo,
  loadSettings,
  loadSync,
  saveAgentNames,
  saveDemo,
  saveSettings,
  saveSync
} from './lib/storage';
import { DEMO_PROMPTS, buildScenario } from './lib/simulator';
import { PROVIDER_LABEL, resolveProvider, type LLMConfig } from './lib/providers';
import { assignWithAgent, planWithManager, type AgentReply } from './lib/orchestrator';
import { bridgeCommand, bridgeHealth, bridgeSync, bridgeUndo } from './lib/bridge';
import { AgentPanel } from './components/AgentPanel';
import { ChatPanel } from './components/ChatPanel';
import { FeedPanel } from './components/FeedPanel';
import { SettingsModal } from './components/SettingsModal';
import { PluginModal } from './components/PluginModal';

type BridgeStatus = 'unknown' | 'connected' | 'offline';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function chunkText(text: string, size = 14): string[] {
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    chunks.push(text.slice(i, i + size));
    i += size;
  }
  return chunks;
}

function errorText(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.slice(0, 220);
}

function summarize(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 58 ? `${clean.slice(0, 55).trimEnd()}…` : clean;
}

function buildRuntime(names: Record<string, string>): AgentRuntime[] {
  return AGENTS.map((agent) => ({
    id: agent.id,
    name: names[agent.id] || agent.name,
    enabled: true,
    status: 'idle' as AgentStatus
  }));
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [syncEnabled, setSyncEnabled] = useState<boolean>(() => loadSync());
  const [demoMode, setDemoMode] = useState<boolean>(() => loadDemo());
  const [agents, setAgents] = useState<AgentRuntime[]>(() => buildRuntime(loadAgentNames()));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [actions, setActions] = useState<StudioAction[]>([]);
  const [typing, setTyping] = useState<AgentId | null>(null);
  const [conversationPaused, setConversationPaused] = useState(false);
  const [input, setInput] = useState('');
  const [modal, setModal] = useState<'settings' | 'plugin' | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>('unknown');
  const [busy, setBusy] = useState(false);

  const syncRef = useRef(syncEnabled);
  const pausedRef = useRef(conversationPaused);
  const settingsRef = useRef(settings);
  const agentsRef = useRef(agents);
  const bridgeRef = useRef<BridgeStatus>(bridgeStatus);
  const demoRef = useRef(demoMode);
  const actionsRef = useRef(actions);
  const runTokenRef = useRef(0);
  const demoIndexRef = useRef(0);
  const startedRef = useRef(false);

  syncRef.current = syncEnabled;
  pausedRef.current = conversationPaused;
  settingsRef.current = settings;
  agentsRef.current = agents;
  bridgeRef.current = bridgeStatus;
  demoRef.current = demoMode;
  actionsRef.current = actions;

  const hasKeys = useMemo(() => resolveProvider(settings) !== null, [settings]);
  const agentNames = useMemo(
    () => Object.fromEntries(agents.map((a) => [a.id, a.name])) as Record<AgentId, string>,
    [agents]
  );

  const appendSystem = useCallback((text: string) => {
    setMessages((prev) => [...prev, { id: uid('sys'), kind: 'system', text, time: Date.now() }]);
  }, []);

  const updateMessage = useCallback((id: string, text: string, streaming: boolean) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, text, streaming } : m)));
  }, []);

  const setAgentStatus = useCallback((id: AgentId, status: AgentStatus) => {
    setAgents((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
  }, []);

  const updateAction = useCallback((id: string, status: ActionStatus) => {
    setActions((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
  }, []);

  const awaitTurn = useCallback(async (token: number): Promise<boolean> => {
    while (pausedRef.current) {
      await sleep(150);
      if (runTokenRef.current !== token) return false;
    }
    return runTokenRef.current === token;
  }, []);

  const streamAgentMessage = useCallback(
    async (token: number, agent: AgentId, text: string): Promise<boolean> => {
      const id = uid('msg');
      setMessages((prev) => [...prev, { id, kind: 'agent', agent, text: '', streaming: true, time: Date.now() }]);
      let acc = '';
      for (const chunk of chunkText(text)) {
        if (runTokenRef.current !== token) return false;
        if (!(await awaitTurn(token))) return false;
        acc += chunk;
        updateMessage(id, acc, true);
        await sleep(32);
      }
      updateMessage(id, acc, false);
      return runTokenRef.current === token;
    },
    [awaitTurn, updateMessage]
  );

  const pushAction = useCallback(
    async (agent: AgentId, title: string, detail: string, luau: string) => {
      const id = uid('act');
      setActions((prev) => [...prev, { id, agent, title, detail, luau, status: 'queued', time: Date.now() }]);
      if (!syncRef.current || bridgeRef.current !== 'connected') return;
      const res = await bridgeCommand(settingsRef.current.bridgeUrl, { id, agent, action: title, luau });
      if (res.ok) {
        updateAction(id, 'sent');
      } else if (!res.connected) {
        bridgeRef.current = 'offline';
        setBridgeStatus('offline');
      } else {
        updateAction(id, 'failed');
      }
    },
    [updateAction]
  );

  const flushQueued = useCallback(async () => {
    if (!syncRef.current || bridgeRef.current !== 'connected') return;
    const pending = actionsRef.current.filter((a) => a.status === 'queued');
    for (const action of pending) {
      if (!syncRef.current) break;
      const res = await bridgeCommand(settingsRef.current.bridgeUrl, {
        id: action.id,
        agent: action.agent,
        action: action.title,
        luau: action.luau
      });
      if (res.ok) {
        updateAction(action.id, 'sent');
      } else if (!res.connected) {
        bridgeRef.current = 'offline';
        setBridgeStatus('offline');
        break;
      }
    }
  }, [updateAction]);

  const runDemo = useCallback(
    async (prompt: string, token: number) => {
      const scenario = buildScenario(prompt);
      for (const step of scenario.steps) {
        const isEnabled = agentsRef.current.some((a) => a.id === step.agent && a.enabled);
        if (!isEnabled) continue;
        if (!(await awaitTurn(token))) return;

        if (step.type === 'say') {
          setAgentStatus(step.agent, 'thinking');
          setTyping(step.agent);
          await sleep(460);
          if (runTokenRef.current !== token) return;
          if (!(await awaitTurn(token))) return;
          setTyping(null);
          const ok = await streamAgentMessage(token, step.agent, step.text);
          if (!ok) return;
          setAgentStatus(step.agent, 'idle');
          await sleep(140);
        } else {
          setTyping(null);
          setAgentStatus(step.agent, 'building');
          await sleep(420);
          if (!(await awaitTurn(token))) return;
          await pushAction(step.agent, step.title, step.detail, step.luau);
          setAgentStatus(step.agent, 'done');
          await sleep(300);
        }
      }
    },
    [awaitTurn, pushAction, setAgentStatus, streamAgentMessage]
  );

  const runReal = useCallback(
    async (prompt: string, token: number, cfg: LLMConfig) => {
      const providerName = PROVIDER_LABEL[cfg.provider];
      setTyping('manager');
      setAgentStatus('manager', 'thinking');

      let plan;
      try {
        plan = await planWithManager(cfg, prompt);
      } catch (err) {
        if (runTokenRef.current !== token) return;
        setTyping(null);
        setAgentStatus('manager', 'error');
        appendSystem(
          `⚠ ${providerName} request failed: ${errorText(err)}. Check your key in Settings, or flip Simulate Live Build on to keep building.`
        );
        return;
      }
      if (runTokenRef.current !== token) return;
      setTyping(null);

      const planOk = await streamAgentMessage(token, 'manager', plan.plan);
      if (!planOk) return;
      setAgentStatus('manager', 'idle');

      for (const task of plan.tasks) {
        const enabled = agentsRef.current.some((a) => a.id === task.agent && a.enabled);
        if (!enabled) continue;
        if (!(await awaitTurn(token))) return;

        const def = getAgent(task.agent);
        setTyping(task.agent);
        setAgentStatus(task.agent, 'thinking');

        let reply: AgentReply;
        try {
          reply = await assignWithAgent(cfg, task.agent, task.instruction, plan.plan, prompt);
        } catch (err) {
          if (runTokenRef.current !== token) return;
          setTyping(null);
          setAgentStatus(task.agent, 'error');
          appendSystem(`⚠ ${providerName} call failed for ${def.name}: ${errorText(err)}. Skipping that stream.`);
          continue;
        }
        if (runTokenRef.current !== token) return;
        setTyping(null);

        const msgOk = await streamAgentMessage(token, task.agent, reply.message);
        if (!msgOk) return;

        if (reply.blocks.length === 0) {
          appendSystem(`${def.name} replied without a Luau code block — nothing was queued to Studio.`);
          setAgentStatus(task.agent, 'idle');
          continue;
        }

        setAgentStatus(task.agent, 'building');
        for (const block of reply.blocks.slice(0, 2)) {
          if (!(await awaitTurn(token))) return;
          await pushAction(task.agent, summarize(task.instruction), `${providerName} · ${cfg.model}`, block);
          await sleep(240);
        }
        setAgentStatus(task.agent, 'done');
      }

      const endOk = await streamAgentMessage(
        token,
        'manager',
        'Scripts are queued to Studio. Flip Roblox Sync off whenever you want the crew to freeze, then back on to release the queue.'
      );
      if (endOk) setAgentStatus('manager', 'idle');
    },
    [appendSystem, awaitTurn, pushAction, setAgentStatus, streamAgentMessage]
  );

  const runPrompt = useCallback(
    async (promptText: string) => {
      const prompt = promptText.trim();
      if (!prompt) return;
      const token = ++runTokenRef.current;
      setBusy(true);
      setTyping(null);
      setMessages((prev) => [...prev, { id: uid('msg'), kind: 'user', text: prompt, time: Date.now() }]);
      setAgents((prev) => prev.map((a) => ({ ...a, status: 'idle' as AgentStatus })));

      try {
        const cfg = resolveProvider(settingsRef.current);
        if (demoRef.current || !cfg) {
          await runDemo(prompt, token);
        } else {
          await runReal(prompt, token, cfg);
        }
      } finally {
        if (runTokenRef.current === token) {
          setTyping(null);
          setBusy(false);
          setTimeout(() => {
            if (runTokenRef.current !== token) return;
            setAgents((prev) =>
              prev.map((a) => (a.status === 'error' ? a : { ...a, status: 'idle' as AgentStatus }))
            );
          }, 1500);
        }
      }
    },
    [runDemo, runReal]
  );

  const handleSend = useCallback(
    (preset?: string) => {
      const text = (preset ?? input).trim();
      if (!text || pausedRef.current) return;
      if (preset === undefined) setInput('');
      void runPrompt(text);
    },
    [input, runPrompt]
  );

  const handleToggleSync = useCallback(
    (next: boolean) => {
      setSyncEnabled(next);
      saveSync(next);
      syncRef.current = next;
      if (bridgeRef.current === 'connected') {
        void bridgeSync(settingsRef.current.bridgeUrl, next).then((res) => {
          if (next && res.ok) void flushQueued();
        });
      }
    },
    [flushQueued]
  );

  const handleToggleDemo = useCallback(
    (next: boolean) => {
      setDemoMode(next);
      demoRef.current = next;
      saveDemo(next);
      if (next) {
        const preset = DEMO_PROMPTS[demoIndexRef.current % DEMO_PROMPTS.length];
        demoIndexRef.current += 1;
        if (!pausedRef.current) void runPrompt(preset);
      } else {
        runTokenRef.current += 1;
        setTyping(null);
        setBusy(false);
        setAgents((prev) =>
          prev.map((a) =>
            a.status === 'thinking' || a.status === 'building' ? { ...a, status: 'idle' as AgentStatus } : a
          )
        );
      }
    },
    [runPrompt]
  );

  const handleToggleAgent = useCallback((id: AgentId, enabled: boolean) => {
    setAgents((prev) => prev.map((a) => (a.id === id ? { ...a, enabled } : a)));
  }, []);

  const handleRenameAgent = useCallback((id: AgentId, name: string) => {
    setAgents((prev) => prev.map((a) => (a.id === id ? { ...a, name } : a)));
  }, []);

  const handleSaveSettings = useCallback((next: Settings) => {
    setSettings(next);
    saveSettings(next);
    settingsRef.current = next;
    void bridgeHealth(next.bridgeUrl).then((res) => {
      const status: BridgeStatus = res.ok ? 'connected' : 'offline';
      bridgeRef.current = status;
      setBridgeStatus(status);
      if (res.ok) {
        void bridgeSync(next.bridgeUrl, syncRef.current).then((syncRes) => {
          if (syncRes.ok && syncRef.current) void flushQueued();
        });
      }
    });
  }, [flushQueued]);

  const handleUndo = useCallback(
    async (action: StudioAction) => {
      updateAction(action.id, 'undone');
      if (bridgeRef.current === 'connected') {
        await bridgeUndo(settingsRef.current.bridgeUrl, action.id);
      }
    },
    [updateAction]
  );

  // Persist agent names whenever they change.
  useEffect(() => {
    const names: Record<string, string> = {};
    for (const agent of agents) names[agent.id] = agent.name;
    saveAgentNames(names);
  }, [agents]);

  // Poll the local bridge and re-sync state whenever it becomes reachable.
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const res = await bridgeHealth(settings.bridgeUrl);
      if (!alive) return;
      const next: BridgeStatus = res.ok ? 'connected' : 'offline';
      const prev = bridgeRef.current;
      bridgeRef.current = next;
      setBridgeStatus(next);
      if (next === 'connected' && prev !== 'connected') {
        const syncRes = await bridgeSync(settings.bridgeUrl, syncRef.current);
        if (syncRes.ok && syncRef.current) void flushQueued();
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 7000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [settings.bridgeUrl, flushQueued]);

  // Auto-run a demo build on first load so the dashboard is alive immediately.
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (!demoRef.current) return;
    const preset = DEMO_PROMPTS[0];
    demoIndexRef.current = 1;
    const timer = window.setTimeout(() => void runPrompt(preset), 650);
    return () => window.clearTimeout(timer);
  }, [runPrompt]);

  const providerChip = hasKeys ? (settings.provider === 'auto' ? 'Auto provider' : PROVIDER_LABEL[settings.provider]) : 'No API keys';

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">◈</span>
          <div>
            <h1 className="brand__title">AI Club Studio</h1>
            <p className="brand__sub">Multi-agent control room for Roblox Studio</p>
          </div>
        </div>
        <div className="topbar__chips">
          <span className={`top-chip top-chip--${bridgeStatus}`}>
            <span className="dot" aria-hidden="true" />
            {bridgeStatus === 'connected' ? 'Bridge online' : bridgeStatus === 'offline' ? 'Bridge offline' : 'Bridge…'}
          </span>
          <span className={`top-chip ${hasKeys ? 'top-chip--keys' : 'top-chip--nokeys'}`}>
            {hasKeys ? `🔑 ${providerChip}` : '🔑 No API keys'}
          </span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setModal('plugin')}>
            Plugin Setup Guide
          </button>
        </div>
      </header>

      <div className="layout">
        <AgentPanel
          agents={agents}
          conversationPaused={conversationPaused}
          syncEnabled={syncEnabled}
          onToggleSync={handleToggleSync}
          onToggleAgent={handleToggleAgent}
          onRenameAgent={handleRenameAgent}
          onOpenSettings={() => setModal('settings')}
          bridgeStatus={bridgeStatus}
          bridgeUrl={settings.bridgeUrl}
        />
        <ChatPanel
          messages={messages}
          typing={typing}
          conversationPaused={conversationPaused}
          onTogglePause={() => setConversationPaused((prev) => !prev)}
          demoMode={demoMode}
          onToggleDemo={handleToggleDemo}
          input={input}
          onInputChange={setInput}
          onSend={handleSend}
          busy={busy}
          agentNames={agentNames}
          hasKeys={hasKeys}
        />
        <FeedPanel
          actions={actions}
          onUndo={(action) => void handleUndo(action)}
          onOpenPlugin={() => setModal('plugin')}
          bridgeStatus={bridgeStatus}
          syncEnabled={syncEnabled}
          agentNames={agentNames}
        />
      </div>

      {modal === 'settings' ? (
        <SettingsModal settings={settings} onClose={() => setModal(null)} onSave={handleSaveSettings} />
      ) : null}
      {modal === 'plugin' ? <PluginModal onClose={() => setModal(null)} bridgeUrl={settings.bridgeUrl} /> : null}
    </div>
  );
}
