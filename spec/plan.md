# Plan: Copilot Audit Viewer Web App

## TL;DR
Build a standalone React + TypeScript web app that reads a Copilot audit git repository (using isomorphic-git) and presents a visually pleasing, navigable dashboard of all coding sessions — showing prompts, file changes (diffs), tool usage, and full transcripts in chronological order. The app uses Express.js as a backend API server, Tailwind CSS + shadcn/ui for styling, and performs search entirely via git data (no external database). Runs locally via `npm run dev`.

## Tech Stack
- **Frontend**: React 19 + TypeScript, Vite, React Router
- **Backend**: Express.js + TypeScript (ts-node or tsx)
- **Git Integration**: isomorphic-git (pure JS, no git CLI dependency)
- **UI**: Tailwind CSS v4 + shadcn/ui
- **Diff Rendering**: diff2html (for .patch file visualization)
- **Markdown**: react-markdown (for prompt.md rendering)
- **Dev Tooling**: concurrently (run frontend + backend together), Vite proxy for API

## Data Model (from Audit Repo)

The audit repo at the configured path contains:
```
sessions/
└── <sessionId>/           # UUID-based session ID
    ├── .counter           # Monotonic counter (internal)
    ├── 001-session-start.md   # Markdown: session ID, timestamp, workspace, source, mode
    ├── 002-prompt.md          # Markdown: "# User Prompt\n\n<text>"
    ├── 003-changes.patch      # Diff output from workspace git diff
    ├── 004-prompt.md          # Additional prompts
    ├── 005-changes.patch      # Additional diffs
    └── transcript.json        # JSONL: one JSON object per line (NOT array)
```

**Transcript event types** (JSONL format, each line is `{type, data, id, timestamp, parentId}`):
- `session.start` — `data.sessionId`, `data.startTime`, `data.copilotVersion`
- `user.message` — `data.content` (prompt text), `data.attachments`
- `assistant.turn_start` / `assistant.turn_end` — turn boundaries
- `assistant.message` — `data.content` (response markdown), `data.toolRequests`
- `tool.execution_start` / `tool.execution_complete` — tool name, input, output

**Git commit messages** follow: `[<sessionId>] <type>: <description>`

## Architecture

```
┌─────────────────────────────┐
│  React Frontend (Vite)      │
│  - SessionList page         │
│  - SessionDetail page       │
│  - Search across sessions   │
├─────────────────────────────┤
│  REST API (Express)         │
│  GET /api/sessions          │
│  GET /api/sessions/:id      │
│  GET /api/sessions/:id/file │
│  GET /api/search            │
│  POST /api/config           │
├─────────────────────────────┤
│  isomorphic-git             │
│  Reads audit repo from disk │
└─────────────────────────────┘
```

Vite dev server proxies `/api/*` to Express on a separate port.

## API Design

### `GET /api/config`
Returns current audit repo path and status (valid git repo or not).

### `POST /api/config`
Body: `{ repoPath: string }` — point app to a different audit repo at runtime.

### `GET /api/sessions`
Returns list of all sessions with summary metadata:
```json
[{
  "id": "8b8d73bc-0f46-4057-9093-97c6d2f0f5b4",
  "timestamp": "2026-03-11T08:33:48.202Z",
  "workspace": "c:\\code\\AgentAudit",
  "fileCount": 5,
  "promptCount": 2,
  "changeCount": 2,
  "hasTranscript": true,
  "firstPromptPreview": "How can I check..."
}]
```
Sorted by timestamp descending (newest first).

### `GET /api/sessions/:id`
Returns full session detail with all files:
```json
{
  "id": "8b8d73bc-...",
  "metadata": { "timestamp": "...", "workspace": "...", "source": "new", "mode": "flat" },
  "events": [
    { "order": 1, "type": "session-start", "filename": "001-session-start.md", "content": "..." },
    { "order": 2, "type": "prompt", "filename": "002-prompt.md", "content": "..." },
    { "order": 3, "type": "changes", "filename": "003-changes.patch", "content": "..." }
  ],
  "transcript": { ... }
}
```

### `GET /api/sessions/:id/files/:filename`
Returns raw content of a specific file in a session.

### `GET /api/search?q=<term>&scope=prompts|changes|all`
Searches across all sessions. Implementation:
1. Walk all session directories via isomorphic-git `readdir`/`readBlob`
2. Search file contents in-memory (prompt text, patch content, commit messages)
3. Return matching sessions + highlighted snippets

### `GET /api/commits?session=<id>`
Returns git commits related to a session (filtered by commit message prefix `[<sessionId>]`).

## Frontend Pages & Components

### Page 1: Dashboard / Session List (`/`)
- **Header**: App name, audit repo path indicator, search bar
- **Session cards**: Grid or list of session cards sorted chronologically
  - Each card shows: session timestamp, session ID (abbreviated), workspace name, prompt count, change count, first prompt preview (truncated)
  - Click → navigates to session detail
- **Search bar**: Full-text search across prompts and changes, results update the list in real-time
- **Filters**: Filter by date range, has-transcript, has-changes

### Page 2: Session Detail (`/sessions/:id`)
- **Session header**: Full session ID, timestamp, workspace, duration (if transcript has end time)
- **Timeline view**: Vertical timeline showing all events in order:
  - **Session Start** node: metadata card
  - **Prompt** nodes: Rendered markdown of user prompt, with expand/collapse
  - **Changes** nodes: Syntax-highlighted diff viewer (diff2html), collapsible
  - **Transcript** node: Expandable conversation viewer at the bottom
- **Sidebar** (optional): Quick-jump navigation to each event in the timeline
- **Back button**: Return to session list

### Shared Components
- `Layout.tsx` — App shell with header, nav, content area
- `SessionCard.tsx` — Card component for session list
- `Timeline.tsx` — Vertical timeline container
- `TimelineEvent.tsx` — Single event node (prompt/change/start)
- `PromptViewer.tsx` — Markdown renderer for prompts
- `DiffViewer.tsx` — diff2html integration for .patch files
- `TranscriptViewer.tsx` — Conversation-style viewer for JSONL transcript
- `SearchBar.tsx` — Search input with debounce
- `SearchResults.tsx` — Results list with highlighted matches
- `RepoSelector.tsx` — Input to change audit repo path

### UI/UX Notes
- **Color scheme**: Dark mode default (matches VS Code aesthetic), light mode toggle
- **Session cards**: Use shadcn Card component, subtle hover effects
- **Timeline**: Left-aligned vertical line with colored dots per event type (blue=prompt, green=changes, gray=start, purple=transcript)
- **Diff viewer**: Side-by-side or unified view toggle, syntax highlighting
- **Responsive**: Works on standard desktop browsers, no mobile requirement

## Project Structure

```
c:\code\AgentAudit\
├── package.json                  # Scripts: dev, build, start
├── tsconfig.json                 # Frontend TS config
├── tsconfig.server.json          # Server TS config
├── vite.config.ts                # Vite + proxy config
├── tailwind.config.ts            # Tailwind config
├── postcss.config.js             # PostCSS for Tailwind
├── components.json               # shadcn/ui config
├── index.html                    # Vite entry HTML
├── spec/                         # Specification & plan
│   ├── plan.md                   # This file
│   └── audit-system.md           # How the audit hook system works
├── src/                          # Frontend source
│   ├── main.tsx                  # React entry point
│   ├── App.tsx                   # Router setup
│   ├── index.css                 # Tailwind imports + globals
│   ├── lib/
│   │   ├── api.ts                # Fetch wrapper for /api/*
│   │   └── utils.ts              # cn() helper, formatters
│   ├── pages/
│   │   ├── DashboardPage.tsx     # Session list + search
│   │   └── SessionPage.tsx       # Session detail timeline
│   └── components/
│       ├── ui/                   # shadcn/ui primitives (Button, Card, Input, etc.)
│       ├── Layout.tsx
│       ├── SessionCard.tsx
│       ├── Timeline.tsx
│       ├── TimelineEvent.tsx
│       ├── PromptViewer.tsx
│       ├── DiffViewer.tsx
│       ├── TranscriptViewer.tsx
│       ├── SearchBar.tsx
│       └── RepoSelector.tsx
├── server/                       # Backend source
│   ├── index.ts                  # Express app setup, listen on PORT
│   ├── routes/
│   │   ├── sessions.ts           # Session list + detail endpoints
│   │   └── search.ts             # Search endpoint
│   └── services/
│       └── git.ts                # isomorphic-git wrapper: list sessions, read files, search
├── .github/hooks/                # EXISTING — do not modify
├── .env                          # EXISTING — add PORT=3001
└── .gitignore                    # EXISTING — add node_modules, dist
```

## Implementation Steps

### Phase 1: Project Scaffolding (*no dependencies*)
1. Initialize `package.json` with dependencies: react, react-dom, react-router-dom, @types/react, typescript, vite, @vitejs/plugin-react, tailwindcss, postcss, autoprefixer, express, isomorphic-git, concurrently, tsx, diff2html, react-markdown, remark-gfm, clsx, tailwind-merge, lucide-react, class-variance-authority
2. Create `tsconfig.json` (frontend) and `tsconfig.server.json` (server, module: commonjs or ESNext depending on tsx)
3. Create `vite.config.ts` with React plugin and proxy `/api` → `http://localhost:3001`
4. Create `tailwind.config.ts` and `postcss.config.js`
5. Create `index.html` (Vite entrypoint)
6. Create `src/index.css` with Tailwind directives
7. Create `src/main.tsx` (React root render)
8. Create `components.json` for shadcn/ui and install base components (`button`, `card`, `input`, `badge`, `scroll-area`, `separator`, `collapsible`, `tooltip`)
9. Update `.gitignore` to add `node_modules/`, `dist/`
10. Add npm scripts: `"dev:client"`, `"dev:server"`, `"dev"` (concurrently), `"build"`, `"start"`

### Phase 2: Backend — Git Service (*depends on Phase 1*)
11. Create `server/services/git.ts` — isomorphic-git wrapper with functions:
    - `listSessions(repoPath)`: Walk `sessions/` directory in HEAD tree, return session IDs
    - `getSessionMetadata(repoPath, sessionId)`: Read `*-session-start.md`, parse metadata fields
    - `getSessionEvents(repoPath, sessionId)`: Read all files in session dir, sort by numeric prefix, classify type (prompt/changes/session-start), return ordered array
    - `getFileContent(repoPath, sessionId, filename)`: Read specific blob
    - `parseTranscript(content)`: Split JSONL by newlines, parse each line, return structured conversation
    - `getSessionCommits(repoPath, sessionId)`: Filter git log by commit message containing session ID
    - `searchSessions(repoPath, query)`: Walk all sessions, read prompt files, match query string, return matching sessions + snippets

### Phase 3: Backend — Express API (*depends on Phase 2*)
12. Create `server/index.ts` — Express app with CORS, JSON body parsing, routes, listen on `process.env.PORT || 3001`
13. Create `server/routes/sessions.ts` — Implement `GET /api/sessions`, `GET /api/sessions/:id`, `GET /api/sessions/:id/files/:filename`
14. Create `server/routes/search.ts` — Implement `GET /api/search?q=<term>`
15. Add `GET /api/config` and `POST /api/config` for repo path management (in-memory, initialized from .env)
16. Validate repo path input: must be absolute path, must be a valid git repo (check .git directory), reject path traversal

### Phase 4: Frontend — Shell & Routing (*parallel with Phase 3, depends on Phase 1*)
17. Create `src/App.tsx` with React Router: `/` → DashboardPage, `/sessions/:id` → SessionPage
18. Create `src/lib/api.ts` — typed fetch functions: `fetchSessions()`, `fetchSession(id)`, `searchSessions(query)`, `fetchConfig()`, `updateConfig(path)`
19. Create `src/lib/utils.ts` — `cn()` helper (clsx + tailwind-merge), date formatters, string truncation
20. Create `src/components/Layout.tsx` — App shell with dark header, main content area, footer

### Phase 5: Frontend — Dashboard Page (*depends on Phase 4*)
21. Create `src/pages/DashboardPage.tsx`:
    - Fetch sessions on mount, display loading state
    - Render `RepoSelector` at top (shows current path, allows changing)
    - Render `SearchBar` with debounced search
    - Render grid of `SessionCard` components
    - Sort by timestamp descending
22. Create `src/components/SessionCard.tsx` — shadcn Card with: timestamp (human-readable), abbreviated session ID, workspace name, prompt count badge, changes count badge, first prompt preview. Links to `/sessions/:id`.
23. Create `src/components/SearchBar.tsx` — shadcn Input with search icon, debounced onChange (300ms), calls search API
24. Create `src/components/RepoSelector.tsx` — Current path display + edit input, validates on submit

### Phase 6: Frontend — Session Detail Page (*depends on Phase 4*)
25. Create `src/pages/SessionPage.tsx`:
    - Fetch session detail on mount (by route param `:id`)
    - Render session header with metadata
    - Render vertical `Timeline` with all events
    - Render `TranscriptViewer` at the bottom (if transcript exists)
    - Back button to dashboard
26. Create `src/components/Timeline.tsx` — Vertical timeline container (left border line, event dots)
27. Create `src/components/TimelineEvent.tsx` — Dispatches to PromptViewer or DiffViewer based on event type. Shows timestamp, event type badge, collapsible content.
28. Create `src/components/PromptViewer.tsx` — react-markdown renderer for prompt text. Strips the `# User Prompt` header, renders remaining content.
29. Create `src/components/DiffViewer.tsx` — diff2html integration. Renders .patch content as syntax-highlighted unified or side-by-side diff. Toggle between views.
30. Create `src/components/TranscriptViewer.tsx` — Chat-style conversation view. User messages on right (blue), assistant messages on left (gray). Tool calls shown as collapsed detail blocks. Renders markdown in assistant messages.

### Phase 7: Polish & Dark Mode (*depends on Phase 5, 6*)
31. Add dark/light mode toggle using Tailwind `dark:` classes and a theme provider (class-based)
32. Add loading skeletons for session list and session detail
33. Add empty states (no sessions found, no search results, repo not configured)
34. Add error boundary and error states (repo not found, git read errors)
35. Style the diff viewer with dark-mode-compatible colors

## Relevant Files

### Existing (DO NOT MODIFY)
- `.github/hooks/` — All hook scripts and `copilot-audit.json`
- `.env` — Add `PORT=3001` but preserve existing vars

### New Files to Create
- `package.json` — Dependencies and scripts
- `vite.config.ts` — Vite + proxy
- `tsconfig.json`, `tsconfig.server.json` — TypeScript configs
- `tailwind.config.ts`, `postcss.config.js` — Styling config
- `components.json` — shadcn/ui config
- `index.html` — Vite entry
- `src/main.tsx`, `src/App.tsx`, `src/index.css` — React entry
- `src/lib/api.ts`, `src/lib/utils.ts` — Utilities
- `src/pages/DashboardPage.tsx`, `src/pages/SessionPage.tsx` — Pages
- `src/components/*.tsx` — All UI components (10+ files)
- `server/index.ts` — Express server
- `server/routes/sessions.ts`, `server/routes/search.ts` — API routes
- `server/services/git.ts` — isomorphic-git service

### Data Source (READ ONLY)
- `c:/code/AgentAuditGitLog/` — Audit repo, read via isomorphic-git

## Verification

1. **Scaffolding**: Run `npm install` — no errors. Run `npm run dev` — both Vite and Express start.
2. **API - Sessions list**: `curl http://localhost:3001/api/sessions` returns JSON array of 5 sessions with metadata.
3. **API - Session detail**: `curl http://localhost:3001/api/sessions/8b8d73bc-0f46-4057-9093-97c6d2f0f5b4` returns full event list with content.
4. **API - Search**: `curl http://localhost:3001/api/search?q=hooks` returns sessions containing "hooks" in prompts.
5. **Frontend - Dashboard**: Open `http://localhost:5173`, see 5 session cards sorted by date, each with prompt preview.
6. **Frontend - Session detail**: Click a session card, see timeline with prompts (rendered markdown), diffs (syntax-highlighted), and transcript (conversation view).
7. **Frontend - Search**: Type in search bar, see filtered results matching prompt content.
8. **Frontend - Repo selector**: Change repo path, dashboard refreshes with new data (or shows error if invalid).
9. **Dark mode**: Toggle works, all components render correctly in both themes.
10. **Error handling**: Point to non-existent repo path, see friendly error message.

## Decisions
- **isomorphic-git over git CLI**: Pure JS, no system dependency, works cross-platform without PATH issues. Trade-off: no native `git grep` — search implemented by reading blobs in-memory.
- **In-memory search**: For a typical audit repo (dozens to low hundreds of sessions), reading all prompt files on each search is fast enough. No index or cache needed for v1. Can add caching layer later if needed.
- **JSONL transcript parsing**: Split by newlines, JSON.parse each line. Handle malformed lines gracefully (skip and warn).
- **Separate Express server**: Keeps backend logic clean, Vite proxies in dev, in production Express serves the built static files too.
- **No database**: All data comes from git. Repo path is the only config, stored in-memory (seeded from .env).
- **Existing .github/hooks/ untouched**: The web app is additive, doesn't modify the audit hook system.
- **Scope includes**: Session list, session detail timeline, prompt rendering, diff rendering, transcript viewer, search, repo selector, dark mode.
- **Scope excludes**: User authentication, multi-user support, real-time updates (polling/websocket), editing/deleting sessions, per-session branching UI, deployment to cloud.

## Further Considerations
1. **Real-time updates**: Currently the app shows a snapshot. Could add a "Refresh" button or auto-poll every 30s to pick up new sessions/commits as they happen during active coding. Recommend: add a manual refresh button in v1, defer auto-polling.
2. **Commit-level detail**: The current plan shows file content but doesn't surface individual git commits (author, timestamp, hash). Could add a "Commits" tab in session detail showing the git log filtered to that session. Recommend: include in v1 as it's easy with isomorphic-git log filtering.
3. **Performance at scale**: If the audit repo grows to thousands of sessions, the in-memory search and full session listing will slow down. Could add pagination and a simple JSON index file. Recommend: defer until needed, v1 targets <500 sessions.
