# Claude GUI

A local web GUI for the Claude Agent SDK, providing real-time streaming chat, subagent monitoring, and interactive permission handling.

## Why

The Claude Code CLI lacks a graphical interface for monitoring subagents in real-time. `Ctrl+O` in the terminal is limited, and Agent Teams doesn't support split panes on Windows Terminal. This project creates a local web GUI that wraps the Claude Agent SDK with focus on:

- Friendly input with markdown rendering
- Real-time streaming of assistant responses
- Live subagent monitoring with streaming previews
- Interactive permission and question dialogs
- Activity log for tool calls and system events

## Screenshots

*Coming soon — run `pnpm dev:backend` and `pnpm dev:frontend` to see it in action.*

## Quick Start

### Prerequisites

- Node.js 22+
- pnpm 10+ (via `corepack enable`)
- An Anthropic API key configured for Claude Code

### Install & Run

```bash
git clone <repo-url> && cd claude-gui
pnpm install

# Terminal 1
pnpm dev:backend

# Terminal 2
pnpm dev:frontend
```

Open **http://localhost:4300**. Create a session, type a prompt, and watch the magic happen.

## Architecture

```
┌─────────────────────────────────────────────┐
│              Angular Frontend                │
│  ┌──────────┐ ┌───────────┐ ┌─────────────┐ │
│  │  Chat    │ │  Agent    │ │  Activity   │ │
│  │  Panel   │ │  Monitor  │ │  Log        │ │
│  └────┬─────┘ └─────┬─────┘ └──────┬──────┘ │
│       │ REST (POST)  │              │        │
│       │              │ SSE ◄────────┘        │
└───────┼──────────────┼───────────────────────┘
        │              │
        ▼              ▼
┌───────────────────────────────────────────────┐
│              Fastify Backend                   │
│  ┌──────────────┐  ┌──────────────────────┐   │
│  │ REST Routes  │  │   SSE Emitter        │   │
│  └──────┬───────┘  └──────────┬───────────┘   │
│         │                     │               │
│  ┌──────┴─────────────────────┴───────────┐   │
│  │         Session Manager                │   │
│  │  ┌─────────────────────────────────┐   │   │
│  │  │       SDK Bridge                │   │   │
│  │  │  query() + streaming input      │   │   │
│  │  │  + hooks + canUseTool           │   │   │
│  │  └─────────────────────────────────┘   │   │
│  └────────────────────────────────────────┘   │
└───────────────────────────────────────────────┘
```

### Three-Panel Layout

| Panel | Position | Purpose |
|---|---|---|
| **Chat** | Left (55%) | Message input, streaming responses, markdown rendering |
| **Agent Monitor** | Top-right (45% × 60%) | Live subagent cards with streaming previews, filter tabs |
| **Activity Log** | Bottom-right (45% × 40%) | Chronological tool calls, agent events, permissions, errors |

All panel dividers are draggable for custom sizing.

### Communication

- **Frontend → Backend**: REST POST for user actions (send message, create session, respond to permissions, interrupt)
- **Backend → Frontend**: Server-Sent Events (SSE) for real-time streaming (11 event types)
- **Backend → SDK**: `query()` with `AsyncGenerator<SDKUserMessage>` for multi-turn streaming input

### Subagent Tracking

1. **Detection**: `tool_use` with `name === 'Task'` registers a new subagent
2. **Streaming**: Messages with `parent_tool_use_id !== null` route to `agent:stream`
3. **Completion**: `tool_result` matching a tracked subagent emits `agent:complete`

### Permission Flow

```
Frontend                  Backend                    SDK
   │                        │     canUseTool fires ──▶│
   │                        │◀── Promise pending ─────│
   │  SSE: permission:request│                        │
   │◀───────────────────────│                         │
   │ [User Allow/Deny]      │                         │
   │ POST /permission ─────▶│                         │
   │                        │── resolve Promise ─────▶│
   │                        │     SDK continues ─────▶│
```

## Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm workspaces |
| Backend | TypeScript + Fastify 5 |
| Frontend | Angular 19 (standalone components, Vite) |
| Styling | Tailwind CSS (dark theme) |
| Validation | Zod |
| SDK | `@anthropic-ai/claude-code` |
| Communication | REST + SSE |

## Project Structure

```
claude-gui/
├── packages/
│   └── shared/                    # @claude-gui/shared
│       └── src/
│           ├── schemas/           # Zod schemas (session, message, permission)
│           ├── types/             # SSE event discriminated union
│           └── constants.ts       # API paths, event names
│
├── apps/
│   ├── backend/                   # @claude-gui/backend
│   │   └── src/
│   │       ├── services/          # SDK bridge, session manager, SSE emitter
│   │       └── routes/            # REST endpoints
│   │
│   └── frontend/                  # @claude-gui/frontend
│       └── src/app/
│           ├── core/services/     # SSE service, session service
│           ├── features/          # chat, agent-monitor, activity-log, permission-dialog
│           ├── layout/            # workspace (3-panel)
│           └── shared/            # pipes, components, utils
│
├── CLAUDE.md                      # Guide for Claude Code
└── README.md
```

## API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/sessions` | Create a new session |
| `GET` | `/api/sessions` | List all sessions |
| `GET` | `/api/sessions/:id` | Get session info |
| `DELETE` | `/api/sessions/:id` | Destroy session |
| `POST` | `/api/sessions/:id/interrupt` | Interrupt running session |
| `POST` | `/api/message` | Send user message |
| `POST` | `/api/permission` | Respond to permission request |
| `GET` | `/api/sse/:sessionId` | SSE stream connection |

## License

Private project.
