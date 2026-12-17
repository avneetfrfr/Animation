export type AgentId = 'manager' | 'vfx' | 'ui' | 'sound';

export type AgentStatus = 'idle' | 'thinking' | 'building' | 'done' | 'paused' | 'error';

export interface AgentDef {
  id: AgentId;
  name: string;
  short: string;
  role: string;
  icon: string;
  color: string;
  glow: string;
  blurb: string;
}

export const AGENTS: AgentDef[] = [
  {
    id: 'manager',
    name: 'Manager AI',
    short: 'Manager',
    role: 'Orchestrator',
    icon: '🧠',
    color: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.45)',
    blurb: 'Breaks down prompts and delegates tasks to the crew.'
  },
  {
    id: 'vfx',
    name: 'VFX AI',
    short: 'VFX',
    role: 'Visual Effects',
    icon: '🔥',
    color: '#fb923c',
    glow: 'rgba(251, 146, 60, 0.45)',
    blurb: 'ParticleEmitters, Beams, Trails and Lighting.'
  },
  {
    id: 'ui',
    name: 'UI AI',
    short: 'UI',
    role: 'Interface Design',
    icon: '🎨',
    color: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.45)',
    blurb: 'ScreenGuis, Frames, Buttons and Tween animations.'
  },
  {
    id: 'sound',
    name: 'Sound AI',
    short: 'Sound',
    role: 'Audio Design',
    icon: '🔊',
    color: '#34d399',
    glow: 'rgba(52, 211, 153, 0.45)',
    blurb: 'SoundService, SoundGroups and SFX triggers.'
  }
];

export const AGENT_IDS: AgentId[] = AGENTS.map((a) => a.id);

export function getAgent(id: AgentId): AgentDef {
  return AGENTS.find((a) => a.id === id) ?? AGENTS[0];
}

export function statusLabel(status: AgentStatus): string {
  switch (status) {
    case 'idle':
      return 'Idle';
    case 'thinking':
      return 'Thinking…';
    case 'building':
      return 'Building in Studio';
    case 'done':
      return 'Done';
    case 'paused':
      return 'Paused';
    case 'error':
      return 'Needs attention';
  }
}

export function isAgentId(value: unknown): value is AgentId {
  return typeof value === 'string' && (AGENT_IDS as string[]).includes(value);
}
