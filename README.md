# AI Club Studio

A sleek, dark-neon **multi-agent control room** that connects a team of AI agents — **Manager AI**, **VFX AI**, **UI AI** and **Sound AI** — to Roblox Studio through your own API keys and a small local bridge.

![stack](https://img.shields.io/badge/stack-React%2019%20%2B%20Vite%208%20%2B%20TypeScript-0ea5e9) ![keys](https://img.shields.io/badge/API%20keys-localStorage%20only-22c55e)

## What it does

- **Left sidebar — The AI Team & Controls**
  - Prominent **Roblox Sync: ON / OFF** master toggle with a pulsing green/red indicator.
  - Customizable agent cards (double-click a name to rename, toggle each agent on/off) with live status pills: `Idle`, `Thinking…`, `Building in Studio`, `Done`, `Paused`.
  - **Settings / API Keys** modal: paste your own OpenAI / Anthropic / DeepSeek / Google Gemini keys (stored **only** in `localStorage`), pick the provider/model, and set the **Local Bridge URL** (default `http://localhost:3000`).
- **Center — Live AI Group Chat**
  - Streaming, Slack-style group chat where the agents plan, talk to each other and report back.
  - Typing indicators + color-coded speaker tags, and a **Pause / Resume conversation** toggle.
  - Prompt bar ("Tell your AI Club what to build in Roblox…") with quick-action preset chips.
  - **Simulate Live Build** demo mode toggle — watch the whole crew work with zero API keys or Studio connection.
- **Right sidebar — Live Roblox Action Feed**
  - Every action sent to the Studio plugin, with a **View Luau Code** expander and a `Queued / Sent / Undone / Failed` indicator plus an **Undo** button.
  - **Plugin Setup Guide** modal with the exact, copy-ready Luau toggle plugin.

## Quick start (demo mode, no setup)

```bash
npm install
npm run build
npm start          # → http://localhost:8080
```

Open the app, flip **Simulate Live Build** on, and click a preset chip (or just send a prompt). The agents will chat, flip status pills and push Luau actions into the right-hand feed.

For development with hot reload: `npm run dev` (Vite on :5173, proxying `/api` to :8080).

## Connecting real AI providers

1. Click **Settings / API Keys**.
2. Paste an OpenAI, Anthropic, DeepSeek, or Gemini key and choose the provider (`Auto` prefers OpenAI → Anthropic → DeepSeek → Gemini). Saved keys stay in `localStorage` across page reloads and browser restarts on the same browser/profile — enter a key once and click **Save keys**.
3. Turn **Simulate Live Build** off.

Provider requests are made **browser-direct** to the provider's official endpoint using the key you pasted. Keys live only in your browser's `localStorage` (`aics.settings.v1`) — nothing is sent to this app's server, and no key is ever hardcoded in source. Clearing browser data (or the "Clear keys" button) removes them.

> Real-mode flow: **Manager AI** returns a JSON plan → each enabled specialist agent returns a short message + Luau script(s) → the scripts are queued to the bridge as Studio actions.
>
> Note: OpenAI and DeepSeek allow browser-direct calls using an OpenAI-compatible chat completions API (`deepseek-chat` default, `deepseek-reasoner` supported). Anthropic and Gemini may block browser-direct requests depending on your account/project settings; if a call fails with a CORS/401 error the chat shows the provider's error.

## Connecting Roblox Studio (local bridge + plugin)

```
[Web app] ──▶ local bridge (node bridge/server.js, :3000) ◀── Roblox Studio plugin (polls)
```

1. Run the bridge on your machine:
   ```bash
   npm run bridge        # listens on http://localhost:3000
   ```
   (`PORT` and `HOST` env vars are respected if you want to change them.)
2. In the app, open **Plugin Setup Guide**, copy the Luau snippet.
3. In Roblox Studio: **Plugins → Plugins Folder**, create a new file `AIClubSync.lua` and paste the snippet. Restart Studio. A toolbar button **AI Club Sync** appears; click it to open the sync widget with the same **Roblox Sync: ON/OFF** toggle.
4. **Roblox Studio → Game Settings → Security → Allow HTTP Requests** must be enabled for the plugin to reach the local bridge.

How it works:

- The app pushes the **Roblox Sync** state to `POST /bridge/sync` on your bridge. While it is **OFF**, the plugin receives nothing and the feed marks new actions as `Queued`.
- When you turn sync **ON**, queued actions are delivered to the plugin on its next poll (`GET /bridge/poll`), which executes each Luau script with `loadstring` inside the currently open place and reports back (`POST /bridge/result`).
- **Undo** asks the plugin to roll back that action's changes and marks it `Undone`.
- If the app is served over `https` and cannot reach `http://localhost` directly (mixed content), the browser automatically falls back to this app's `/api/bridge` proxy, which relays to the bridge URL you configured. The proxy only allows plain `http(s)` origins, refuses credentials in the URL and keeps paths on the configured origin.

Plugin scripts are executed locally in your own Studio session; only run actions you asked for.

## Configuration

No environment variables are required. Optional:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | App server port (`server/index.js`) |
| `HOST` | `0.0.0.0` | App server bind address |
| `PORT` / `HOST` | `3000` / `127.0.0.1` | Local bridge (`bridge/server.js`) |

## Tests & checks

```bash
npm run typecheck      # tsc --noEmit
npm test               # simulator routing + bridge relay end-to-end (node:test via tsx)
npm run build          # typecheck + production bundle
```

`tests/simulator.test.ts` covers demo routing (UI / VFX / Sound / multi-domain fallback) and Luau payload integrity; `tests/bridge.test.ts` boots the real bridge server and verifies sync on/off gating, command delivery, results and undo round-trips.

## Project layout

```
index.html
src/
  main.tsx, App.tsx, styles.css
  components/  AgentPanel, ChatPanel, FeedPanel, SettingsModal, PluginModal, Modal, Toggle
  lib/         agents, types, storage, providers, orchestrator, simulator, bridge, luauPlugin
bridge/
  server.js    local Roblox bridge relay (zero dependencies)
  server.d.ts
server/
  index.js     serves dist/ + /api/health + /api/bridge proxy
tests/
  simulator.test.ts, bridge.test.ts, providers.test.ts
```
