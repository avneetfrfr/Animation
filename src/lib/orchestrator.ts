import type { AgentId } from './agents';
import { isAgentId } from './agents';
import { callLLM, type LLMConfig } from './providers';

export interface PlannedTask {
  agent: AgentId;
  instruction: string;
}

export interface ManagerPlan {
  plan: string;
  tasks: PlannedTask[];
}

export interface AgentReply {
  message: string;
  blocks: string[];
}

const WORKER_AGENTS: AgentId[] = ['vfx', 'ui', 'sound'];

const AGENT_SYSTEM: Record<AgentId, string> = {
  manager:
    'You are Manager AI in AI Club Studio, an orchestrator that delegates Roblox Studio work to three specialist agents: ' +
    'vfx (VFX AI — ParticleEmitters, Beams, Trails, Lighting), ui (UI AI — ScreenGuis, Frames, Buttons, Tweens) and ' +
    'sound (Sound AI — SoundService, SoundGroups, SFX triggers). ' +
    'Respond with STRICT JSON only, no markdown fences: ' +
    '{"plan":"one or two short sentences to the team","tasks":[{"agent":"vfx|ui|sound","instruction":"specific task"}]}. ' +
    'Include only agents that are genuinely needed and keep it to at most 3 tasks.',
  vfx:
    'You are VFX AI from AI Club Studio. You create Roblox Studio visual effects with Luau that runs in Studio edit mode '
    + "(RunContext.Plugin): ParticleEmitters, Beams, Trails, PointLights and Lighting effects. "
    + 'Reply with one or two short chat sentences to your team first, then exactly one ```lua code block with a complete, '
    + 'self-contained script (under 60 lines) that creates the instances and sets their Parent explicitly. Never mention API keys.',
  ui:
    'You are UI AI from AI Club Studio. You build Roblox interfaces with Luau that runs in Studio edit mode '
    + '(RunContext.Plugin): ScreenGuis, Frames, TextLabels, TextButtons, UICorner, UIStroke and TweenService animations. '
    + 'Reply with one or two short chat sentences to your team first, then exactly one ```lua code block with a complete, '
    + 'self-contained script (under 60 lines) that creates the instances and sets their Parent explicitly. Never mention API keys.',
  sound:
    'You are Sound AI from AI Club Studio. You set up Roblox audio with Luau that runs in Studio edit mode '
    + '(RunContext.Plugin): SoundService, SoundGroups, Sounds and SFX triggers. '
    + 'Reply with one or two short chat sentences to your team first, then exactly one ```lua code block with a complete, '
    + 'self-contained script (under 60 lines) that creates the instances and sets their Parent explicitly. Never mention API keys.'
};

function stripFences(text: string): string {
  return text.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, '').trim();
}

/** Extracts Luau code blocks and returns the chat text without them. */
export function extractCodeBlocks(text: string): AgentReply {
  const blocks: string[] = [];
  const re = /```(?:lua|luau)?\s*\n([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const code = match[1].trim();
    if (code) blocks.push(code);
  }
  const message = stripFences(text).replace(/\n{3,}/g, '\n\n').trim();
  return { message, blocks };
}

function sanitizeTasks(raw: unknown): PlannedTask[] {
  const tasks: PlannedTask[] = [];
  if (!Array.isArray(raw)) return tasks;
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const agentValue = typeof record.agent === 'string' ? record.agent.toLowerCase().trim() : '';
    const instruction = typeof record.instruction === 'string' ? record.instruction.trim() : '';
    if (!instruction) continue;
    if (isAgentId(agentValue) && agentValue !== 'manager') {
      tasks.push({ agent: agentValue, instruction });
    } else if (agentValue === 'manager') {
      // manager tasks are folded into each worker as context
      for (const worker of WORKER_AGENTS) tasks.push({ agent: worker, instruction });
      break;
    }
  }
  const seen = new Set<string>();
  return tasks.filter((t) => {
    const key = `${t.agent}:${t.instruction}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Tolerant parser for the Manager's JSON plan with a keyword fallback. */
export function parseManagerPlan(raw: string, prompt: string): ManagerPlan {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      const parsed = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
      const tasks = sanitizeTasks(parsed.tasks);
      const plan = typeof parsed.plan === 'string' && parsed.plan.trim() ? parsed.plan.trim() : '';
      if (tasks.length > 0) {
        return { plan: plan || 'Plan ready — assigning work now.', tasks };
      }
    } catch {
      /* fall through to keyword routing */
    }
  }

  const p = prompt.toLowerCase();
  const tasks: PlannedTask[] = [];
  if (/health|bar|hud|\bui\b|gui|button|menu|shop|inventory|screen|interface/.test(p)) {
    tasks.push({ agent: 'ui', instruction: `Build the interface for: ${prompt}` });
  }
  if (/fire|flame|vfx|particle|beam|trail|glow|lava|explosion|spark|smoke|light|aura|effect/.test(p)) {
    tasks.push({ agent: 'vfx', instruction: `Create the visual effects for: ${prompt}` });
  }
  if (/sound|sfx|audio|music|coin|pickup|ambient|whoosh|loop|click/.test(p)) {
    tasks.push({ agent: 'sound', instruction: `Set up the audio for: ${prompt}` });
  }
  if (tasks.length === 0) {
    for (const worker of WORKER_AGENTS) {
      tasks.push({ agent: worker, instruction: `Handle the ${worker} part of: ${prompt}` });
    }
  }
  const cleaned = stripFences(raw).slice(0, 400);
  return { plan: cleaned || 'Plan ready — splitting the work across the crew.', tasks };
}

export async function planWithManager(cfg: LLMConfig, prompt: string, signal?: AbortSignal): Promise<ManagerPlan> {
  const raw = await callLLM(cfg, AGENT_SYSTEM.manager, prompt, signal);
  return parseManagerPlan(raw, prompt);
}

export async function assignWithAgent(
  cfg: LLMConfig,
  agent: AgentId,
  instruction: string,
  plan: string,
  prompt: string,
  signal?: AbortSignal
): Promise<AgentReply> {
  const user = `Original request: ${prompt}\nManager plan: ${plan}\nYour task: ${instruction}\n\nRespond with your chat line and one Luau code block.`;
  const raw = await callLLM(cfg, AGENT_SYSTEM[agent], user, signal);
  const reply = extractCodeBlocks(raw);
  return { message: reply.message || 'On it — building now.', blocks: reply.blocks };
}
