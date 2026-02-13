# CLAUDE.md - Project Guide for Claude Code

## Project Overview

Claude GUI is a local web GUI that wraps the Claude Agent SDK (`@anthropic-ai/claude-code`), providing real-time streaming chat, subagent monitoring, and permission handling through a browser interface.

## Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm workspaces |
| Backend | TypeScript + Fastify 5 |
| Frontend | Angular 19 (standalone, Vite) |
| Styling | Tailwind CSS (dark theme, CSS variables) |
| Validation | Zod (shared schemas) |
| SDK | `@anthropic-ai/claude-code` v1.0.128 |
| Communication | REST (actions) + SSE (streaming) |
| Dev | tsx (backend watch) + ng serve (frontend) |

## Project Structure

```
D:\git\claude-gui\
├── packages/shared/        # @claude-gui/shared - Zod schemas, SSE event types, API constants
├── apps/backend/           # @claude-gui/backend - Fastify 5 + SDK bridge + SSE emitter
└── apps/frontend/          # @claude-gui/frontend - Angular 19 + Tailwind CSS
```

## Commands

```bash
# Install dependencies
pnpm install

# Development (run in separate terminals)
pnpm dev:backend          # Fastify on port 3333
pnpm dev:frontend         # Angular on port 4300 (proxy → backend)

# Build
pnpm build                # Build all packages
pnpm build:backend        # Build backend only (tsup)
pnpm build:frontend       # Build frontend only (ng build)

# Type-check
cd apps/backend && npx tsc --noEmit
cd apps/frontend && npx ng build --configuration development
```

## Architecture

### Communication Flow

- **Frontend → Backend**: REST POST for actions (send message, create session, respond permission, interrupt)
- **Backend → Frontend**: SSE (Server-Sent Events) for real-time streaming
- **Backend → SDK**: `query()` with AsyncGenerator streaming input + `canUseTool` callback + hooks

### Key Files

| File | Role |
|---|---|
| `apps/backend/src/services/sdk-bridge.ts` | Core: wraps `query()` with streaming input, hooks, canUseTool, message dispatch |
| `apps/backend/src/services/session-manager.ts` | Orchestrates sessions: message channel, pending permissions, active subagents |
| `apps/backend/src/services/sse-emitter.ts` | Manages SSE connections per session |
| `apps/frontend/src/app/core/services/sse.service.ts` | Central frontend: EventSource → Angular signals |
| `apps/frontend/src/app/core/services/session.service.ts` | REST client for all API calls |
| `apps/frontend/src/app/layout/workspace.component.ts` | 3-panel resizable layout |
| `packages/shared/src/types/sse-events.ts` | SSE event discriminated union (backend↔frontend contract) |

### SSE Events Protocol

| Event | Direction | Purpose |
|---|---|---|
| `session:init` | B→F | Model, tools, cwd from SDK init |
| `message:stream` | B→F | Text delta from main assistant |
| `message:complete` | B→F | Full content blocks from assistant |
| `agent:start` | B→F | Subagent (Task tool) detected |
| `agent:stream` | B→F | Text delta from subagent |
| `agent:complete` | B→F | Subagent finished |
| `tool:start` / `tool:complete` | B→F | Non-subagent tool use |
| `permission:request` | B→F | canUseTool / AskUserQuestion |
| `session:result` | B→F | Final cost, duration, usage |
| `session:error` | B→F | Error occurred |

## SDK Gotchas

- `SDKUserMessage` requires `{ type: 'user', message: { role: 'user', content: string }, parent_tool_use_id: null, session_id: string }`
- **`SubagentStart` hook does NOT exist** in the SDK — only `SubagentStop`. Subagents are tracked via `tool_use` blocks where `name === 'Task'`
- Hook structure: `{ hooks: HookCallback[] }` — the callback receives `HookInput` (union type)
- `HookCallback` signature: `(input: HookInput, toolUseID: string | undefined, options: { signal: AbortSignal }) => Promise<HookJSONOutput>`
- Permission modes: `'default' | 'acceptEdits' | 'bypassPermissions' | 'plan'`
- `includePartialMessages: true` enables `stream_event` messages with `RawMessageStreamEvent`

## Angular Gotchas

- `[class.bg-green-500/10]` **FAILS** — Angular template parser can't handle `/` in class binding dot notation
- Fix: use `[ngClass]="condition ? 'bg-green-500/10' : '...'"` and import `NgClass` from `@angular/common`
- All components are standalone with inline templates (no separate `.html` files)
- Uses Angular 19 signal-based patterns: `signal()`, `computed()`, `effect()`, `input()`, `output()`
- Uses Angular 19 control flow: `@if`, `@for`, `@else`

## Workspace TypeScript Config

- Backend `tsconfig.json` sets `rootDir: "../../"` (workspace root) to allow imports from `@claude-gui/shared`
- Backend `include` must list both `src` and `../../packages/shared/src`
- Frontend uses local model interfaces (in `models/index.ts`) mirroring shared types to avoid pulling Zod into the browser bundle

## Coding Conventions

- ESM throughout (`"type": "module"` in backend)
- Backend imports use `.js` extensions (required for ESM resolution with TypeScript)
- Frontend uses Angular `ChangeDetectionStrategy.OnPush` on all components
- Tailwind CSS with CSS custom properties for theming (see `styles.scss` for variable definitions)
- Dark theme only (no light mode toggle)
- No emojis in code — SVG icons with Tailwind classes
