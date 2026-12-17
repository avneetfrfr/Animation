import type { AgentId, AgentStatus } from './agents';

export type ChatMessage = {
  id: string;
  kind: 'user' | 'agent' | 'system';
  agent?: AgentId;
  text: string;
  streaming?: boolean;
  time: number;
};

export type ActionStatus = 'queued' | 'sent' | 'undone' | 'failed';

export type StudioAction = {
  id: string;
  agent: AgentId;
  title: string;
  detail: string;
  luau: string;
  status: ActionStatus;
  time: number;
};

export type AgentRuntime = {
  id: AgentId;
  name: string;
  enabled: boolean;
  status: AgentStatus;
};

export type ProviderId = 'openai' | 'anthropic' | 'deepseek' | 'gemini';

export type Settings = {
  openaiKey: string;
  openaiModel: string;
  anthropicKey: string;
  anthropicModel: string;
  deepseekKey: string;
  deepseekModel: string;
  geminiKey: string;
  geminiModel: string;
  provider: 'auto' | ProviderId;
  bridgeUrl: string;
};

export const DEFAULT_SETTINGS: Settings = {
  openaiKey: '',
  openaiModel: 'gpt-4o-mini',
  anthropicKey: '',
  anthropicModel: 'claude-sonnet-4-5',
  deepseekKey: '',
  deepseekModel: 'deepseek-chat',
  geminiKey: '',
  geminiModel: 'gemini-2.5-flash',
  provider: 'auto',
  bridgeUrl: 'http://localhost:3000'
};
