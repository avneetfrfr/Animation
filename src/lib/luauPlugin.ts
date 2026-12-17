export const BRIDGE_DEFAULT_URL = 'http://localhost:3000';

/**
 * Exact Luau snippet the user pastes into a Roblox Studio plugin.
 * Kept in sync with bridge/server.js (routes: /bridge/state, /bridge/sync, /bridge/poll, /bridge/result).
 */
export const LUAU_PLUGIN_SOURCE = `--!nocheck
-- ════════════════════════════════════════════════════════════════════
--  AI CLUB STUDIO · ROBLOX STUDIO SYNC PLUGIN
--  Talks to your local AI Club Studio bridge and runs the Luau that
--  your AI agents send. Includes the ON/OFF sync toggle widget.
-- ════════════════════════════════════════════════════════════════════
--  HOW TO INSTALL
--   1. Open Roblox Studio → create a new Script (Explorer → + → Script),
--      paste this whole file into it.
--   2. Right-click that Script in Explorer → "Save as Local Plugin" → Save.
--   3. Game Settings → Security → turn ON "Allow HTTP Requests".
--   4. Run the bridge on your PC:   node bridge/server.js   (default
--      http://localhost:3000). Keep it running while you build.
-- ════════════════════════════════════════════════════════════════════

local BRIDGE_URL = "http://localhost:3000" -- must match Settings → Local Bridge URL

local HttpService = game:GetService("HttpService")
local ServerScriptService = game:GetService("ServerScriptService")
local Lighting = game:GetService("Lighting")
local SoundService = game:GetService("SoundService")
local StarterGui = game:GetService("StarterGui")

-- ── Bridge helpers ──────────────────────────────────────────────────
local function request(method, path, body)
  local ok, res = pcall(function()
    return HttpService:RequestAsync({
      Url = BRIDGE_URL .. path,
      Method = method,
      Headers = { ["Content-Type"] = "application/json" },
      Body = body and HttpService:JSONEncode(body) or nil,
    })
  end)
  if not ok or not res.Success then
    return nil
  end
  local decoded
  pcall(function()
    decoded = HttpService:JSONDecode(res.Body)
  end)
  return decoded
end

-- ── Widget UI (the Master Toggle mirror) ────────────────────────────
local toolbar = plugin:CreateToolbar("AI Club Studio")
local openButton = toolbar:CreateButton("AI Club", "Open the AI Club Studio sync panel", "rbxassetid://4458901886")

local widgetInfo = DockWidgetPluginGuiInfo.new(
  Enum.DockWidgetArea.RightDockWidget,
  false, false,
  270, 200, 270, 200
)
local widget = plugin:CreateDockWidgetPluginGui("AIClubStudioSyncPanel", widgetInfo)
widget.Title = "AI Club Studio"
widget.Name = "AI Club Studio"

local panel = Instance.new("Frame")
panel.Size = UDim2.fromScale(1, 1)
panel.BackgroundColor3 = Color3.fromRGB(12, 14, 24)
panel.BorderSizePixel = 0
panel.Parent = widget

local title = Instance.new("TextLabel")
title.Size = UDim2.new(1, -24, 0, 28)
title.Position = UDim2.new(0, 12, 0, 12)
title.BackgroundTransparency = 1
title.Font = Enum.Font.GothamBold
title.TextSize = 14
title.TextColor3 = Color3.fromRGB(226, 232, 240)
title.TextXAlignment = Enum.TextXAlignment.Left
title.Text = "Roblox Sync"
title.Parent = panel

local toggle = Instance.new("TextButton")
toggle.Size = UDim2.new(1, -24, 0, 54)
toggle.Position = UDim2.new(0, 12, 0, 46)
toggle.BackgroundColor3 = Color3.fromRGB(52, 211, 153)
toggle.AutoButtonColor = true
toggle.TextColor3 = Color3.fromRGB(8, 10, 20)
toggle.Font = Enum.Font.GothamBlack
toggle.TextSize = 16
toggle.Text = "SYNC: ON"
toggle.BorderSizePixel = 0
toggle.Parent = panel

local toggleCorner = Instance.new("UICorner")
toggleCorner.CornerRadius = UDim.new(0, 10)
toggleCorner.Parent = toggle

local status = Instance.new("TextLabel")
status.Size = UDim2.new(1, -24, 0, 44)
status.Position = UDim2.new(0, 12, 0, 108)
status.BackgroundTransparency = 1
status.Font = Enum.Font.Gotham
status.TextSize = 12
status.TextWrapped = true
status.TextXAlignment = Enum.TextXAlignment.Left
status.TextColor3 = Color3.fromRGB(148, 163, 184)
status.Text = "Waiting for bridge…"
status.Parent = panel

local syncEnabled = true
local executed = {} -- [commandId] = { instances created by that command }

local function render(enabled)
  syncEnabled = enabled
  toggle.BackgroundColor3 = enabled and Color3.fromRGB(52, 211, 153) or Color3.fromRGB(248, 113, 113)
  toggle.Text = enabled and "SYNC: ON" or "SYNC: PAUSED — AI actions frozen"
end

-- ── Snapshot helpers so Undo can remove what an agent created ───────
local function snapshot()
  local roots = { workspace, Lighting, SoundService, game:GetService("CoreGui"), StarterGui }
  local seen = {}
  for _, root in ipairs(roots) do
    for _, descendant in ipairs(root:GetDescendants()) do
      seen[descendant] = true
    end
  end
  return seen
end

local function diff(before)
  local roots = { workspace, Lighting, SoundService, game:GetService("CoreGui"), StarterGui }
  local created = {}
  for _, root in ipairs(roots) do
    for _, descendant in ipairs(root:GetDescendants()) do
      if not before[descendant] then
        table.insert(created, descendant)
      end
    end
  end
  return created
end

local function undoCommand(id)
  local record = executed[id]
  if not record then
    return false
  end
  for _, instance in ipairs(record) do
    pcall(function()
      if instance.Parent then
        instance:Destroy()
      end
    end)
  end
  executed[id] = nil
  return true
end

-- ── Run one agent command on the main thread with RunContext.Plugin ─
local function executeCommand(command)
  if not syncEnabled then
    return false, "sync is off"
  end
  -- Studio asks once to allow script injection; click Allow.
  local scriptInstance = Instance.new("Script")
  scriptInstance.Name = "__AIClubCommand_" .. tostring(command.id)
  scriptInstance.RunContext = Enum.RunContext.Plugin
  local before = snapshot()
  local ok, err = pcall(function()
    scriptInstance.Source = command.luau
    scriptInstance.Parent = ServerScriptService
  end)
  task.wait(0.4)
  local created = diff(before)
  if ok then
    executed[tostring(command.id)] = created
  end
  pcall(function()
    scriptInstance:Destroy()
  end)
  return ok, err
end

-- ── Main loop: pull commands, push state ────────────────────────────
local lastMessage = "Connected"

toggle.MouseButton1Click:Connect(function()
  local nextState = not syncEnabled
  render(nextState)
  local res = request("POST", "/bridge/sync", { enabled = nextState })
  status.Text = res and (nextState and "Sync ON — agents can build." or "Sync OFF — queue frozen.") or "Bridge unreachable."
end)

openButton.Click:Connect(function()
  widget.Enabled = not widget.Enabled
end)

task.spawn(function()
  while true do
    local state = request("GET", "/bridge/state")
    if state then
      if typeof(state.enabled) == "boolean" and state.enabled ~= syncEnabled then
        render(state.enabled)
      end
      if state.syncedByApp then
        lastMessage = state.enabled and "Synced with AI Club Studio — ON" or "Synced with AI Club Studio — PAUSED"
      end
      local poll = request("GET", "/bridge/poll")
      if poll then
        for _, id in ipairs(poll.undo or {}) do
          undoCommand(tostring(id))
        end
        for _, command in ipairs(poll.commands or {}) do
          local ok, err = executeCommand(command)
          request("POST", "/bridge/result", {
            id = command.id,
            ok = ok,
            error = ok and nil or tostring(err),
          })
          lastMessage = ok and ("Applied: " .. tostring(command.action)) or ("Blocked: " .. tostring(err))
        end
      end
      status.Text = lastMessage .. "\\nQueue: " .. tostring(#(poll and poll.commands or {}))
    else
      status.Text = "Bridge offline — start it with: node bridge/server.js"
    end
    task.wait(1)
  end
end)

render(true)
status.Text = "Bridge: " .. BRIDGE_URL
`;
