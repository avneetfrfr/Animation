import type { AgentId } from './agents';

export type ScenarioStep =
  | { type: 'say'; agent: AgentId; text: string }
  | { type: 'act'; agent: AgentId; title: string; detail: string; luau: string };

export interface Scenario {
  prompt: string;
  label: string;
  steps: ScenarioStep[];
}

/** Rotating prompts for the "Simulate Live Build" demo mode. */
export const DEMO_PROMPTS: string[] = [
  'Make a glowing health bar UI with a fire aura and coin pickup sound',
  'Create a fireball VFX with a launcher button and whoosh sound',
  'Build a lava arena with a shop UI and ambient fire sounds',
  'Open a glowing portal with lightning VFX, a warp button and a hum sound'
];

export const QUICK_PROMPTS: string[] = [
  'Make a glowing health bar UI',
  'Create a fireball VFX',
  'Add coin pickup sound'
];

const UI_LUAU = `-- UI AI :: glowing health bar HUD
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")

local gui = Instance.new("ScreenGui")
gui.Name = "AIClubHUD"
gui.IgnoreGuiInset = true
gui.ResetOnSpawn = false
gui.Parent = game:GetService("CoreGui")

local bar = Instance.new("Frame")
bar.Name = "HealthBar"
bar.Size = UDim2.fromOffset(280, 36)
bar.Position = UDim2.new(0, 24, 1, -68)
bar.BackgroundColor3 = Color3.fromRGB(14, 16, 28)
bar.BorderSizePixel = 0
bar.Parent = gui

local barCorner = Instance.new("UICorner")
barCorner.CornerRadius = UDim.new(1, 0)
barCorner.Parent = bar

local fill = Instance.new("Frame")
fill.Name = "Fill"
fill.Size = UDim2.fromScale(0.85, 1)
fill.BackgroundColor3 = Color3.fromRGB(52, 211, 153)
fill.BorderSizePixel = 0
fill.Parent = bar

local fillCorner = Instance.new("UICorner")
fillCorner.CornerRadius = UDim.new(1, 0)
fillCorner.Parent = fill

local glow = Instance.new("UIStroke")
glow.Color = Color3.fromRGB(52, 211, 153)
glow.Thickness = 2
glow.Transparency = 0.3
glow.Parent = fill

local label = Instance.new("TextLabel")
label.Name = "Amount"
label.Size = UDim2.fromScale(1, 1)
label.BackgroundTransparency = 1
label.Font = Enum.Font.GothamBold
label.TextSize = 18
label.TextColor3 = Color3.fromRGB(236, 253, 245)
label.Text = "85 / 100"
label.Parent = bar

local tween = TweenService:Create(
  fill,
  TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
  { Size = UDim2.fromScale(0.42, 1) }
)
tween:Play()

return bar`;

const UI_BUTTON_LUAU = `-- UI AI :: neon action button with hover tween
local button = Instance.new("TextButton")
button.Name = "LaunchButton"
button.Size = UDim2.fromOffset(200, 56)
button.Position = UDim2.new(0.5, -100, 1, -120)
button.BackgroundColor3 = Color3.fromRGB(34, 211, 238)
button.Text = "LAUNCH FIREBALL"
button.Font = Enum.Font.GothamBlack
button.TextSize = 16
button.TextColor3 = Color3.fromRGB(8, 10, 20)
button.BorderSizePixel = 0
button.Parent = game:GetService("CoreGui"):FindFirstChild("AIClubHUD")

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 14)
corner.Parent = button

local stroke = Instance.new("UIStroke")
stroke.Color = Color3.fromRGB(165, 243, 252)
stroke.Thickness = 2
stroke.Parent = button

local TweenService = game:GetService("TweenService")
local grow = TweenInfo.new(0.15, Enum.EasingStyle.Back, Enum.EasingDirection.Out)
button.MouseEnter:Connect(function()
  TweenService:Create(button, grow, { Size = UDim2.fromOffset(216, 60) }):Play()
end)
button.MouseLeave:Connect(function()
  TweenService:Create(button, grow, { Size = UDim2.fromOffset(200, 56) }):Play()
end)

return button`;

const VFX_FIRE_LUAU = `-- VFX AI :: fireball core, ParticleEmitter, Trail and dynamic light
local root = Instance.new("Part")
root.Name = "FireballCore"
root.Shape = Enum.PartType.Ball
root.Size = Vector3.new(3, 3, 3)
root.Anchored = true
root.CanCollide = false
root.Material = Enum.Material.Neon
root.Color = Color3.fromRGB(255, 122, 40)
root.Position = Vector3.new(0, 12, 0)

local fire = Instance.new("ParticleEmitter")
fire.Name = "FireEmitter"
fire.Color = ColorSequence.new({
  ColorSequenceKeypoint.new(0, Color3.fromRGB(255, 240, 180)),
  ColorSequenceKeypoint.new(0.5, Color3.fromRGB(255, 120, 30)),
  ColorSequenceKeypoint.new(1, Color3.fromRGB(90, 20, 10))
})
fire.Size = NumberSequence.new({
  NumberSequenceKeypoint.new(0, 2.2),
  NumberSequenceKeypoint.new(1, 0)
})
fire.Lifetime = NumberRange.new(0.4, 0.9)
fire.Rate = 90
fire.Speed = NumberRange.new(4, 9)
fire.SpreadAngle = Vector2.new(25, 25)
fire.LightEmission = 1
fire.Parent = root

local trail = Instance.new("Trail")
trail.Name = "FireTrail"
trail.Lifetime = 0.45
trail.MinLength = 0.1
trail.Color = ColorSequence.new(Color3.fromRGB(255, 170, 60))
trail.Transparency = NumberSequence.new({
  NumberSequenceKeypoint.new(0, 0.1),
  NumberSequenceKeypoint.new(1, 1)
})
trail.Attachment0 = Instance.new("Attachment", root)
trail.Attachment1 = Instance.new("Attachment", root)
trail.Parent = root

local light = Instance.new("PointLight")
light.Color = Color3.fromRGB(255, 140, 50)
light.Brightness = 3
light.Range = 18
light.Parent = root

root.Parent = workspace
return root`;

const VFX_ATMOS_LUAU = `-- VFX AI :: arena lighting mood
local Lighting = game:GetService("Lighting")
Lighting.Ambient = Color3.fromRGB(24, 12, 8)
Lighting.OutdoorAmbient = Color3.fromRGB(38, 18, 10)
Lighting.Brightness = 2
Lighting.Technology = Enum.Technology.Future

local bloom = Lighting:FindFirstChild("NeonBloom") or Instance.new("BloomEffect")
bloom.Name = "NeonBloom"
bloom.Intensity = 0.9
bloom.Size = 24
bloom.Threshold = 0.85
bloom.Parent = Lighting

local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
atmosphere.Name = "EmberHaze"
atmosphere.Density = 0.32
atmosphere.Color = Color3.fromRGB(120, 60, 40)
atmosphere.Haze = 1.6
atmosphere.Parent = Lighting

return Lighting`;

const SOUND_COIN_LUAU = `-- Sound AI :: coin pickup SFX with spatial trigger
local SoundService = game:GetService("SoundService")

local sfxGroup = SoundService:FindFirstChild("SFXGroup") or Instance.new("SoundGroup")
sfxGroup.Name = "SFXGroup"
sfxGroup.Volume = 1
sfxGroup.Parent = SoundService

local coin = Instance.new("Sound")
coin.Name = "PickupSFX"
coin.SoundId = "rbxassetid://9114661005"
coin.Volume = 0.7
coin.PlaybackSpeed = 1.15
coin.SoundGroup = sfxGroup
coin.Parent = SoundService

local trigger = Instance.new("Part")
trigger.Name = "CoinPickupTrigger"
trigger.Size = Vector3.new(4, 4, 4)
trigger.Anchored = true
trigger.CanCollide = false
trigger.Transparency = 1
trigger.Parent = workspace

local prompt = Instance.new("ProximityPrompt")
prompt.ActionText = "Collect"
prompt.ObjectText = "Coin"
prompt.HoldDuration = 0
prompt.Parent = trigger

prompt.Triggered:Connect(function(player)
  coin.Parent = trigger
  coin:Play()
  task.delay(2, function()
    if coin.Parent == trigger then
      coin.Parent = SoundService
    end
  end)
  print(player.Name .. " collected a coin")
end)

return coin`;

const SOUND_AMBIENT_LUAU = `-- Sound AI :: looping ambient bed
local SoundService = game:GetService("SoundService")

local ambient = Instance.new("Sound")
ambient.Name = "AmbientBed"
ambient.SoundId = "rbxassetid://9046862245"
ambient.Volume = 0.45
ambient.Looped = true
ambient.PlayOnRemove = false
ambient.Parent = SoundService
ambient:Play()

return ambient`;

const SOUND_LAUNCH_LUAU = `-- Sound AI :: fireball whoosh one-shot
local SoundService = game:GetService("SoundService")

local whoosh = Instance.new("Sound")
whoosh.Name = "FireballWhoosh"
whoosh.SoundId = "rbxassetid://9075447433"
whoosh.Volume = 0.85
whoosh.PlaybackSpeed = 1.05
whoosh.RollOffMode = Enum.RollOffMode.InverseTapered
whoosh.Parent = SoundService

whoosh:Play()
task.delay(3, function()
  if whoosh.Parent then
    whoosh:Destroy()
  end
end)

return whoosh`;

interface DomainSpec {
  agents: AgentId[];
  intro: string;
  lines: { agent: AgentId; text: string }[];
  actions: { agent: AgentId; title: string; detail: string; luau: string }[];
}

function uiSpec(prompt: string): DomainSpec {
  if (/button|menu|shop|inventory|launch/i.test(prompt)) {
    return {
      agents: ['ui'],
      intro: 'Interface stream online.',
      lines: [
        {
          agent: 'ui',
          text: 'Building the interactive layer first — neon button with a hover tween and UFOCUS states so it feels alive in Studio.'
        },
        {
          agent: 'ui',
          text: 'Button is in. If you want it wired to an action later, Manager can hand me a Gameplay brief.'
        }
      ],
      actions: [
        {
          agent: 'ui',
          title: 'Added LaunchButton with hover tween',
          detail: 'TextButton + UICorner + UIStroke → TweenService grow on hover',
          luau: UI_BUTTON_LUAU
        }
      ]
    };
  }
  return {
    agents: ['ui'],
    intro: 'Interface stream online.',
    lines: [
      {
        agent: 'ui',
        text: 'Building a ScreenGui with a rounded health bar, glowing stroke and a TweenService fill so damage eases down smooth.'
      },
      {
        agent: 'ui',
        text: 'Health bar is live in CoreGui. I left a tween hook on Fill so your damage script only has to call :Play().'
      }
    ],
    actions: [
      {
        agent: 'ui',
        title: 'Added HealthBar Frame with tween fill',
        detail: 'ScreenGui "AIClubHUD" → HealthBar → Fill + UIStroke + TweenService',
        luau: UI_LUAU
      }
    ]
  };
}

function vfxSpec(prompt: string): DomainSpec {
  const arena = /arena|lava|map|world|environment|mood|lighting/i.test(prompt);
  const lines: DomainSpec['lines'] = [
    {
      agent: 'vfx',
      text: 'Painting with particles — glowing core part, ParticleEmitter for embers and a Trail so the motion reads in motion.'
    },
    {
      agent: 'vfx',
      text: 'Emitter rates are tuned for 60fps and the trail fades to transparent, so no overdraw fog on lower-end devices.'
    }
  ];
  const actions: DomainSpec['actions'] = [
    {
      agent: 'vfx',
      title: 'Spawned FireEmitter + FireTrail on FireballCore',
      detail: 'Part (Neon) → ParticleEmitter + Trail + PointLight in workspace',
      luau: VFX_FIRE_LUAU
    }
  ];
  if (arena) {
    lines.push({
      agent: 'vfx',
      text: 'Also setting the arena mood: dim ambient, Bloom for the neon and a thin ember haze via Atmosphere.'
    });
    actions.push({
      agent: 'vfx',
      title: 'Tuned Lighting: Bloom + EmberHaze Atmosphere',
      detail: 'Lighting.BloomEffect + Atmosphere → Future technology, brightness 2',
      luau: VFX_ATMOS_LUAU
    });
  }
  return { agents: ['vfx'], intro: 'Effects stream online.', lines, actions };
}

function soundSpec(prompt: string): DomainSpec {
  const launch = /fireball|launch|explode|explosion|whoosh/i.test(prompt);
  if (launch) {
    return {
      agents: ['sound'],
      intro: 'Audio stream online.',
      lines: [
        {
          agent: 'sound',
          text: 'I will layer a one-shot whoosh on launch and route it through the shared SFX group so volume stays consistent.'
        },
        {
          agent: 'sound',
          text: 'Whoosh is wired as a one-shot with an inverse tapered rolloff — audible up close, never harsh across the map.'
        }
      ],
      actions: [
        {
          agent: 'sound',
          title: 'Created FireballWhoosh one-shot',
          detail: 'Sound in SoundService → Volume 0.85, RollOffMode InverseTapered',
          luau: SOUND_LAUNCH_LUAU
        }
      ]
    };
  }
  if (/ambient|music|loop|wind/i.test(prompt)) {
    return {
      agents: ['sound'],
      intro: 'Audio stream online.',
      lines: [
        {
          agent: 'sound',
          text: 'Starting a looping ambient bed under the SFX so the space has a pulse. Volume kept low at 0.45.'
        },
        {
          agent: 'sound',
          text: 'Ambient bed is looping. Next time ask me for a SoundGroup and I will route it through the mixer.'
        }
      ],
      actions: [
        {
          agent: 'sound',
          title: 'Created AmbientBed loop in SoundService',
          detail: 'Sound (Looped) → SoundService, Volume 0.45, autoplay on insert',
          luau: SOUND_AMBIENT_LUAU
        }
      ]
    };
  }
  return {
    agents: ['sound'],
    intro: 'Audio stream online.',
    lines: [
      {
        agent: 'sound',
        text: 'Setting up SoundService with a shared SFXGroup, then a coin pickup sound on a ProximityPrompt trigger.'
      },
      {
        agent: 'sound',
        text: 'PickupSFX is in with a slight pitch lift and a delayed cleanup so rapid pickups never stack loudly.'
      }
    ],
    actions: [
      {
        agent: 'sound',
        title: 'Created PickupSFX + SFXGroup trigger',
        detail: 'SoundService → SFXGroup, Sound "PickupSFX" on ProximityPrompt trigger',
        luau: SOUND_COIN_LUAU
      }
    ]
  };
}

function trimPrompt(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 58) return cleaned;
  return cleaned.slice(0, 55).trimEnd() + '…';
}

/** Pure, deterministic scenario builder used by demo mode. */
export function buildScenario(prompt: string): Scenario {
  const text = prompt.trim() || 'Make a glowing health bar UI';
  const p = text.toLowerCase();

  const wantsUI = /health|bar|hud|\bui\b|gui|button|menu|shop|inventory|screen|interface|frame|animer/.test(p);
  // Strong VFX intent always routes to VFX AI. Weak "glow/lighting" words count
  // only when no UI intent is present, so "glowing health bar UI" stays UI work.
  const strongVFX = /fire|flame|vfx|particle|beam|trail|lava|explosion|spark|smoke|lightning|magic|portal|laser|aura|effect/.test(p);
  const weakVFX = /glow|lighting/.test(p);
  const wantsVFX = strongVFX || (!wantsUI && weakVFX);
  const wantsSound = /sound|sfx|audio|music|coin|pickup|ambient|whoosh|hum|loop|noise|click/.test(p);

  const domains: DomainSpec[] = [];
  if (wantsVFX) domains.push(vfxSpec(text));
  if (wantsUI) domains.push(uiSpec(text));
  if (wantsSound) domains.push(soundSpec(text));
  if (domains.length === 0) {
    domains.push(uiSpec(text), vfxSpec(text), soundSpec(text));
  }

  const agentSet = domains.flatMap((d) => d.agents);
  const streamNames = agentSet.map((a) => `${a === 'ui' ? 'UI' : a === 'vfx' ? 'VFX' : a === 'sound' ? 'Sound' : 'Manager'} AI`);

  const steps: ScenarioStep[] = [];

  steps.push({
    type: 'say',
    agent: 'manager',
    text:
      `Plan locked. Breaking “${trimPrompt(text)}” into ${domains.length} stream${domains.length > 1 ? 's' : ''}: ` +
      `${streamNames.join(', ')}. ` +
      `${agentSet[0] === 'vfx' ? 'VFX first for the visual anchor' : agentSet[0] === 'ui' ? 'UI first so the player sees state' : 'Audio first to set tone'} — go.`
  });

  for (const domain of domains) {
    for (const line of domain.lines) {
      steps.push({ type: 'say', agent: line.agent, text: line.text });
    }
    for (const action of domain.actions) {
      steps.push({ type: 'act', agent: action.agent, title: action.title, detail: action.detail, luau: action.luau });
    }
  }

  steps.push({
    type: 'say',
    agent: 'manager',
    text:
      'All scripts are queued to Studio. Flip Roblox Sync off any time and I will freeze the queue — turn it back on and the crew keeps building.'
  });

  return {
    prompt: text,
    label: domains.length === 1 ? `${streamNames[0]} stream` : `${domains.length}-stream build`,
    steps
  };
}
