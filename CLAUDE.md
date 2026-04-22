# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Deep Agents UI is a Next.js web application that provides a chat interface for interacting with LangGraph-based AI agents. It connects to a LangGraph API deployment and supports real-time streaming, tool execution visualization, sub-agent delegation, task tracking, and file management.

## Commands

```bash
yarn install          # Install dependencies
yarn dev              # Dev server with Turbopack (http://localhost:3000)
yarn build            # Production build
yarn lint             # ESLint check
yarn lint:fix         # ESLint auto-fix
yarn format:check     # Prettier check
yarn format           # Prettier auto-fix
```

There are no tests in this project.

## Tech Stack

- **Framework**: Next.js 16 (App Router) with React 19, TypeScript 5.9
- **Package manager**: Yarn 1.22 (Node 20, see `.nvmrc`)
- **Styling**: Tailwind CSS 3 + Radix UI primitives + shadcn/ui components
- **Agent SDK**: `@langchain/langgraph-sdk` (Client, `useStream` hook)
- **Data fetching**: SWR (thread history with infinite scroll)
- **URL state**: `nuqs` for query params (`threadId`, `assistantId`, `sidebar`)
- **Config storage**: `localStorage` via `src/lib/config.ts`

## Architecture

### Single-page app with two context providers

The app is a single route (`/`) using the Next.js App Router. All components are client-side (`"use client"`).

**Provider hierarchy** (see `src/app/page.tsx`):
```
HomePage → ClientProvider → ChatProvider → ChatInterface
```

- **`ClientProvider`** (`src/providers/ClientProvider.tsx`): Creates and provides a `@langchain/langgraph-sdk` `Client` instance configured with the deployment URL and API key.
- **`ChatProvider`** (`src/providers/ChatProvider.tsx`): Wraps the `useChat` hook and provides chat state (messages, todos, files, stream controls) to all child components.

### Core data flow

1. User configures deployment URL + assistant ID via `ConfigDialog` (persisted to localStorage)
2. `ClientProvider` initializes the LangGraph SDK client
3. `useChat` hook (`src/app/hooks/useChat.ts`) calls `useStream` from `@langchain/langgraph-sdk/react` to manage streaming state
4. The stream state type (`StateType`) includes: `messages`, `todos`, `files`, `email`, `ui`
5. `useChat` exposes: `sendMessage`, `runSingleStep` (debug mode), `continueStream`, `resumeInterrupt`, `stopStream`, `markCurrentThreadAsResolved`

### Key components (`src/app/components/`)

- **`ChatInterface`**: Main chat area with message list, input box, and tasks/files sidebar
- **`ChatMessage`**: Renders individual messages including tool call results and sub-agent indicators
- **`ToolApprovalInterrupt`**: Handles interrupt-based tool approval flow (approve/deny/edit)
- **`ThreadList`**: Thread history sidebar with infinite scroll via `useThreads` hook
- **`TasksFilesSidebar`**: Side panel showing todos and files from agent state
- **`ConfigDialog`**: Settings dialog for deployment URL, assistant ID, and API key

### UI component library (`src/components/ui/`)

Shadcn/ui components built on Radix UI primitives. Configuration in `components.json`. Add new components using the shadcn CLI pattern.

### Thread and interrupt model

- Threads are managed via URL query param `threadId` (using `nuqs`)
- The agent can be interrupted before/after tool execution for approval
- Debug mode uses `interruptBefore: ["tools"]` for step-by-step execution
- Interrupts are resumed via `stream.submit(null, { command: { resume: value } })`

## Environment Variables

```
NEXT_PUBLIC_DEPLOYMENT_URL  # LangGraph API endpoint (default: http://localhost:2024)
NEXT_PUBLIC_AGENT_ID        # Graph name or assistant UUID (default: deepagent)
NEXT_PUBLIC_LANGSMITH_API_KEY  # Optional LangSmith API key (lsv2_* format)
```

These serve as defaults; users can override them in the UI settings dialog.

## Inspecting Store Files

The LangGraph API (default `http://localhost:2024`) stores case artifacts in a namespaced store. To inspect a file:

1. Find a thread and extract its namespace from state metadata:
   ```bash
   curl -s -X POST "http://localhost:2024/threads/search" -H "Content-Type: application/json" -d '{"limit": 1}' | python3 -m json.tool
   curl -s "http://localhost:2024/threads/<THREAD_ID>/state" | python3 -c "import sys,json; d=json.load(sys.stdin); m=d.get('values',{}).get('metadata',{}); print(m.get('xdr_tenant_uid'), m.get('xdr_chain_id'))"
   ```

2. List all store items in the namespace:
   ```bash
   curl -s -X POST "http://localhost:2024/store/items/search" -H "Content-Type: application/json" \
     -d '{"namespace_prefix": ["<TENANT_UID>", "<CHAIN_ID>", "filesystem"], "filter": {}, "limit": 200}' \
     | python3 -c "import sys,json; [print(i['key']) for i in json.load(sys.stdin).get('items',[])]"
   ```

3. Get a specific item's content from search results:
   ```bash
   curl -s -X POST "http://localhost:2024/store/items/search" -H "Content-Type: application/json" \
     -d '{"namespace_prefix": ["<TENANT_UID>", "<CHAIN_ID>", "filesystem"], "filter": {}, "limit": 200}' \
     | python3 -c "import sys,json; [print(json.dumps(i,indent=2)) for i in json.load(sys.stdin).get('items',[]) if i['key']=='/case/summary.json']"
   ```

Store items have `value.content` as a JSON string array. Files live under `/case/` with sub-paths like `metadata.json`, `summary.json`, `evidences/`, `worklog/`.

## ESLint Configuration

- Unused variables prefixed with `_` are allowed
- `@typescript-eslint/no-explicit-any` is disabled
- React hooks rules and react-refresh plugin are active
