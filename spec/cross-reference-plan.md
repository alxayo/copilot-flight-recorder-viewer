# Plan: Cross-Reference Views — Source ↔ Audit Repo

## TL;DR
Extend the Copilot Audit Viewer with two new views that leverage `.meta.json` sidecar files to cross-reference between the **source repo** (where code lives) and the **audit repo** (where sessions/patches live). The system supports two deployment modes: (a) separate repos (source + audit), or (b) a single repo with an `audit` branch (accessed via git worktree). A new `/api/source` API surface reads the source repo's git history, and new UI pages let users explore from either direction.

## Deployment Modes

### Mode A: Two Separate Repos
- **Source repo**: e.g. `c:\code\MyProject` (the workspace being audited)
- **Audit repo**: e.g. `c:\code\MyProject-audit` (where hooks commit sessions)
- Config: `COPILOT_AUDIT_REPO` points to audit repo, new `SOURCE_REPO` points to source

### Mode B: Single Repo + Audit Branch (Worktree)
- **Source repo**: `c:\code\MyProject` (main/dev branches)
- **Audit branch**: `audit` branch, checked out via `git worktree add ../MyProject-audit audit`
- The worktree path is what `COPILOT_AUDIT_REPO` points to
- Config auto-detects: if the audit repo is a worktree of the source repo, treat as same-repo mode

Both modes are transparent to the UI — the backend resolves paths and serves unified data.

## Data Foundation: `.meta.json` Files

Each `NNN-changes.patch` now has a companion `NNN-changes.meta.json`:
```json
{
  "sessionId": "8b8d73bc-...",
  "filePath": "src/handler.ts",
  "workspaceHead": "a1b2c3d4...",    // git rev-parse HEAD of source at edit time
  "fileContentHash": "e5f6g7h8...",  // git hash-object of file after edit (null for deletes)
  "timestamp": "2026-03-11T08:33:48.202Z",
  "toolName": "replace_string_in_file",
  "patchFile": "003-changes.patch"
}
```

**Key insight**: `workspaceHead` is the commit the edit is *relative to*. When the user later commits, that commit's parent matches `workspaceHead`, linking audit session → source commit.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│  React Frontend                                         │
│  ┌───────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │ Dashboard  │  │ Source View  │  │  Audit View      │  │
│  │ (existing) │  │ (NEW)        │  │  (existing+NEW)  │  │
│  └───────────┘  └──────────────┘  └──────────────────┘  │
├─────────────────────────────────────────────────────────┤
│  REST API (Express)                                     │
│  /api/sessions  (existing)                              │
│  /api/search    (existing)                              │
│  /api/config    (extended)                              │
│  /api/source/*  (NEW — source repo endpoints)           │
│  /api/xref/*    (NEW — cross-reference queries)         │
├─────────────────────────────────────────────────────────┤
│  Services                                               │
│  git.ts         (existing audit repo service)           │
│  source.ts      (NEW — source repo git service)         │
│  xref.ts        (NEW — cross-reference index builder)   │
└─────────────────────────────────────────────────────────┘
```

## View 1: Source Repo Explorer (`/source`)

**Focus**: The source code repository. For each file or commit, show which audit sessions touched it.

### UI Layout
```
┌──────────────────────────────────────────────────────────┐
│  Source Repo Explorer                                     │
│  [Repo: c:\code\MyProject]  [Branch: main ▾]  [Refresh]  │
├──────────────┬───────────────────────────────────────────┤
│ File Tree    │  Commit History / File Detail              │
│              │                                            │
│ ▸ src/       │  ┌─ Commit a1b2c3d ──────────────────┐    │
│   handler.ts │  │ "fix: resolve handler bug"         │    │
│   index.ts   │  │ 2026-03-11 08:45                   │    │
│ ▸ tests/     │  │ ⚡ Audit Sessions:                  │    │
│   ...        │  │   Session 8b8d73bc (3 edits)       │    │
│              │  │   Session f2a1e9d0 (1 edit)        │    │
│              │  └────────────────────────────────────┘    │
│              │  ┌─ Commit d4e5f6g ──────────────────┐    │
│              │  │ "feat: add caching layer"          │    │
│              │  │ No linked audit sessions            │    │
│              │  └────────────────────────────────────┘    │
├──────────────┴───────────────────────────────────────────┤
│  Selected: src/handler.ts                                 │
│  ┌─ Session 8b8d73bc ──────────────────────────────────┐ │
│  │ Prompt: "Fix the null check in handler.ts line 42"  │ │
│  │ Tool: replace_string_in_file                         │ │
│  │ Diff: [View Patch]  Transcript: [View]               │ │
│  └──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────┘
```

### Sub-views

#### 1a. Commit History View (default)
- List source repo commits (with pagination)
- Each commit shows: hash, message, author, timestamp
- **Cross-reference badge**: If `workspaceHead` from any `.meta.json` matches this commit's hash (or its parent), show linked audit sessions
- Click a session link → navigate to audit session detail page

#### 1b. File-Focused View
- File tree sidebar showing source repo file structure
- Select a file → show all audit sessions that edited it (from `filePath` in `.meta.json`)
- For each session: prompt preview, tool name, patch preview, timestamp
- Click any session → navigate to `/sessions/:id` with the relevant event highlighted

### How Cross-Referencing Works (Source → Audit)
1. Backend scans all `*-changes.meta.json` files across sessions
2. Builds an index: `{ filePath → [{ sessionId, workspaceHead, toolName, patchFile, timestamp }] }`
3. For each source commit: find meta entries where `workspaceHead === commit.parents[0]` (the edit was based on the commit before this one) or `workspaceHead === commit.oid` (edit made on top of this commit, but not yet committed)
4. Return linked sessions per commit or per file

## View 2: Audit Repo Explorer (Enhanced Session View) (`/sessions/:id` + `/audit`)

**Focus**: The audit repo. Enrich existing session detail with source repo context from `.meta.json`.

### Enhancements to Existing Session Page

#### 2a. Enhanced Timeline Events (changes type)
Currently, `changes` events show only the patch. With `.meta.json`:

```
┌─ 003 Changes ─────────────────────────────────────────┐
│  📄 src/handler.ts                                     │  ← filePath from meta
│  🔧 replace_string_in_file                             │  ← toolName from meta
│  🔗 Based on commit: a1b2c3d "fix: resolve bug"       │  ← workspaceHead linked
│                                                         │
│  [Diff Viewer - existing]                               │
│                                                         │
│  Source Context:                                        │
│  ├── Pre-edit commit: a1b2c3d (click to view)          │
│  ├── Post-edit commit: e5f6g7h (if found)              │
│  └── File hash: e5f6g7h8 (verified ✓ / modified ✗)    │
└─────────────────────────────────────────────────────────┘
```

#### 2b. Session Source Summary Panel
New panel at the top of session detail showing aggregate source context:

```
┌─ Source Context ──────────────────────────────────────┐
│  Workspace: c:\code\MyProject                         │
│  Files Modified: 3 (src/handler.ts, src/utils.ts,     │
│                     tests/handler.test.ts)             │
│  Base Commit: a1b2c3d "fix: resolve handler bug"      │
│  Resulting Commit: e5f6g7h "feat: add caching" (?)    │
│                                                        │
│  File Impact:                                          │
│  ├── src/handler.ts — 2 edits (prompt #2, #4)         │
│  ├── src/utils.ts — 1 edit (prompt #3)                │
│  └── tests/handler.test.ts — 1 edit (prompt #5)       │
└────────────────────────────────────────────────────────┘
```

#### 2c. Audit Browse Page (`/audit`)
A new top-level page that provides an alternative entry point to browse sessions, organized by source file impact:

```
┌──────────────────────────────────────────────────────────┐
│  Audit Explorer                                           │
│  Group by: [Files ▾]  [Timeline ▾]  [Commits ▾]          │
├──────────────────────────────────────────────────────────┤
│                                                            │
│  📄 src/handler.ts (touched by 5 sessions)                │
│  ├── Session 8b8d73bc — Mar 11, 08:33 — "Fix null check" │
│  ├── Session f2a1e9d0 — Mar 10, 14:22 — "Add validation" │
│  └── ...                                                   │
│                                                            │
│  📄 src/utils.ts (touched by 2 sessions)                  │
│  ├── Session 8b8d73bc — Mar 11, 08:33 — "Fix null check" │
│  └── Session a3b4c5d6 — Mar 09, 10:15 — "Refactor utils" │
│                                                            │
│  📄 tests/handler.test.ts (touched by 3 sessions)         │
│  └── ...                                                   │
└──────────────────────────────────────────────────────────┘
```

## New API Endpoints

### Config Extension
| Endpoint | Method | Body/Params | Returns |
|---|---|---|---|
| `GET /api/config` | GET | — | Extended: `{ repoPath, valid, sourceRepoPath, sourceValid }` |
| `POST /api/config` | POST | `{ repoPath?, sourceRepoPath? }` | Updated config |

### Source Repo Endpoints (`/api/source`)
| Endpoint | Method | Returns | Purpose |
|---|---|---|---|
| `GET /api/source/commits` | GET | `SourceCommit[]` | Paginated commit log from source repo |
| `GET /api/source/commits/:oid` | GET | `SourceCommitDetail` | Single commit with diff + linked sessions |
| `GET /api/source/tree?ref=HEAD&path=/` | GET | `TreeEntry[]` | Directory listing at a ref |
| `GET /api/source/file?ref=HEAD&path=src/x.ts` | GET | `string` | File content at a ref |

### Cross-Reference Endpoints (`/api/xref`)
| Endpoint | Method | Returns | Purpose |
|---|---|---|---|
| `GET /api/xref/index` | GET | `XRefIndex` | Full cross-reference index (cached) |
| `GET /api/xref/by-file?path=src/handler.ts` | GET | `XRefEntry[]` | Sessions that touched a file |
| `GET /api/xref/by-commit?oid=a1b2c3d` | GET | `XRefEntry[]` | Sessions linked to a source commit |
| `GET /api/xref/by-session/:id` | GET | `XRefEntry[]` | Source context for a session |

## New Types

```typescript
// ── Source Repo Types ──────────────────────────────────

interface SourceCommit {
  oid: string;
  message: string;
  author: string;
  timestamp: number;
  parents: string[];
  linkedSessions: LinkedSession[];  // from xref
}

interface LinkedSession {
  sessionId: string;
  edits: number;           // count of meta entries matching
  firstPrompt: string;     // preview text
  timestamp: string;
}

interface SourceCommitDetail extends SourceCommit {
  diff: string;            // full diff text
  filesChanged: string[];  // list of files in the diff
}

interface TreeEntry {
  name: string;
  type: 'blob' | 'tree';
  oid: string;
  path: string;            // full path from root
}

// ── Cross-Reference Types ──────────────────────────────

interface MetaEntry {
  sessionId: string;
  filePath: string;
  workspaceHead: string;
  fileContentHash: string | null;
  timestamp: string;
  toolName: string;
  patchFile: string;
}

interface XRefEntry extends MetaEntry {
  // Enriched with audit context
  promptPreview: string | null;    // from the preceding prompt file
  sourceCommitOid: string | null;  // the source commit this became part of (resolved)
}

interface XRefIndex {
  byFile: Record<string, XRefEntry[]>;
  byCommit: Record<string, XRefEntry[]>;   // keyed by workspaceHead
  bySession: Record<string, XRefEntry[]>;
}

// ── Enhanced Session Types ─────────────────────────────

// Extend existing SessionEvent for changes type
interface ChangesMeta {
  filePath: string;
  workspaceHead: string;
  fileContentHash: string | null;
  toolName: string;
  sourceCommitMessage: string | null;  // resolved from source repo
}

// New: source context summary for a session
interface SessionSourceContext {
  filesModified: string[];
  baseCommits: Array<{ oid: string; message: string }>;
  resultingCommits: Array<{ oid: string; message: string }>;  // commits whose parent = workspaceHead
  editsByFile: Record<string, number>;
}
```

## New / Modified Files

### Backend
| File | Status | Purpose |
|---|---|---|
| `server/services/git.ts` | **MODIFY** | Add `classifyFile` support for `.meta.json`; add `getMetaForEvent()` |
| `server/services/source.ts` | **NEW** | Source repo git operations (commit log, tree, file content) |
| `server/services/xref.ts` | **NEW** | Cross-reference index: scan all `.meta.json`, build indexes, resolve source commits |
| `server/routes/source.ts` | **NEW** | Express routes for `/api/source/*` |
| `server/routes/xref.ts` | **NEW** | Express routes for `/api/xref/*` |
| `server/routes/sessions.ts` | **MODIFY** | Extend session detail response with meta enrichment |
| `server/index.ts` | **MODIFY** | Register new routes, add `sourceRepoPath` state |

### Frontend
| File | Status | Purpose |
|---|---|---|
| `src/lib/api.ts` | **MODIFY** | Add new types + fetch functions for source/xref endpoints |
| `src/lib/utils.ts` | **MODIFY** | Add `shortHash()` helper |
| `src/App.tsx` | **MODIFY** | Add routes: `/source`, `/audit` |
| `src/pages/SourcePage.tsx` | **NEW** | Source repo explorer (View 1) |
| `src/pages/AuditPage.tsx` | **NEW** | Audit browser grouped by file/commit (View 2c) |
| `src/pages/SessionPage.tsx` | **MODIFY** | Add source context panel + meta-enriched timeline events |
| `src/pages/DashboardPage.tsx` | **MODIFY** | Add navigation links to new views |
| `src/components/Layout.tsx` | **MODIFY** | Add nav links: Dashboard / Source / Audit |
| `src/components/SourceCommitCard.tsx` | **NEW** | Commit card with linked sessions badges |
| `src/components/FileTree.tsx` | **NEW** | File tree sidebar for source view |
| `src/components/SourceContextPanel.tsx` | **NEW** | Session source summary panel (View 2b) |
| `src/components/XRefBadge.tsx` | **NEW** | Small badge linking to cross-referenced entity |
| `src/components/TimelineEvent.tsx` | **MODIFY** | Show `.meta.json` context inline for changes events |
| `src/components/RepoSelector.tsx` | **MODIFY** | Add source repo path input |

## Implementation Phases

### Phase 1: Backend Foundation — Meta Parsing + XRef Index
**Files**: `server/services/xref.ts`, `server/services/git.ts` (modify)

1. **Extend `classifyFile()`** to recognize `*-changes.meta.json` → new type `'changes-meta'`
2. **Add `readAllMeta(repoPath)`** in `xref.ts`: scan all sessions, read all `*.meta.json`, parse into `MetaEntry[]`
3. **Build `buildXRefIndex(entries)`**: create `XRefIndex` with `byFile`, `byCommit`, `bySession` maps
4. **Add in-memory cache** with TTL (or file watcher invalidation) to avoid re-scanning on every request
5. **Export query functions**: `getXRefByFile(path)`, `getXRefByCommit(oid)`, `getXRefBySession(id)`

### Phase 2: Source Repo Service
**Files**: `server/services/source.ts`

6. **`listSourceCommits(repoPath, opts)`**: paginated git log via isomorphic-git (depth, since, ref)
7. **`getSourceCommit(repoPath, oid)`**: single commit detail with parent diff
8. **`getSourceTree(repoPath, ref, dirPath)`**: directory listing at a ref
9. **`getSourceFileContent(repoPath, ref, filePath)`**: file content at ref
10. **`resolveResultingCommit(repoPath, workspaceHead)`**: find commits whose parent is `workspaceHead` — this is the commit that includes the Copilot edits

### Phase 3: API Routes
**Files**: `server/routes/source.ts`, `server/routes/xref.ts`, `server/index.ts` (modify)

11. **Create `/api/source/*` routes** wiring to source.ts service
12. **Create `/api/xref/*` routes** wiring to xref.ts service
13. **Extend `/api/config`** to support `sourceRepoPath` (GET + POST)
14. **Register routes** in `server/index.ts`
15. **Extend session detail** endpoint to include meta data when `.meta.json` files exist

### Phase 4: Frontend — Source View (View 1)
**Files**: `src/pages/SourcePage.tsx`, `src/components/SourceCommitCard.tsx`, `src/components/FileTree.tsx`, `src/components/XRefBadge.tsx`

16. **Add new types** to `api.ts` (SourceCommit, XRefEntry, etc.)
17. **Add fetch functions** (`fetchSourceCommits`, `fetchXRefByFile`, etc.)
18. **Build `SourcePage`**: dual-pane with commit history (default) and file tree sidebar
19. **Build `SourceCommitCard`**: shows commit info + linked sessions with click-through
20. **Build `FileTree`**: collapsible tree from source repo tree endpoint
21. **File detail sub-view**: when a file is selected, show all sessions that touched it

### Phase 5: Frontend — Enhanced Session View (View 2a, 2b)
**Files**: `src/pages/SessionPage.tsx`, `src/components/SourceContextPanel.tsx`, `src/components/TimelineEvent.tsx`

22. **Build `SourceContextPanel`**: fetch xref by session, display file impact summary
23. **Enhance `TimelineEvent`** for `changes` type: if meta data exists, show file path, tool name, workspace head link
24. **Add "View in Source" link**: deep-link from change event to source commit view

### Phase 6: Frontend — Audit Browse View (View 2c)
**Files**: `src/pages/AuditPage.tsx`

25. **Build `AuditPage`**: fetches full xref index, groups by file (default), by commit, or by timeline
26. **Grouping controls**: tabs or dropdown for organizing entries
27. **Each entry**: links to session page + shows prompt preview

### Phase 7: Navigation + Config
**Files**: `src/App.tsx`, `src/components/Layout.tsx`, `src/components/RepoSelector.tsx`, `src/pages/DashboardPage.tsx`

28. **Add routes** in App.tsx: `/source`, `/audit`
29. **Add nav links** in Layout.tsx header
30. **Extend RepoSelector** to show/edit source repo path
31. **Add "Explore Source" / "Audit View" buttons** on DashboardPage

## Cross-Reference Resolution Algorithm

```
For Source → Audit (View 1):
  For each source commit C:
    Find meta entries where:
      meta.workspaceHead == C.oid          → edits made ON this commit
      meta.workspaceHead == C.parents[0]   → edits made BEFORE this commit (rare)
    Also check: does any commit D exist where D.parents includes meta.workspaceHead
      and D.oid == C.oid? → This means the edits in the session became part of commit C

For Audit → Source (View 2):
  For each session S:
    Collect all meta entries for S
    Group by workspaceHead → shows which source commits the edits were based on
    For each unique workspaceHead H:
      Find source commit C where C.parents includes H → the resulting commit
      Provide link: "These edits became part of commit C"
```

## Caching Strategy

- **XRef Index**: Built once on first request, cached in memory. Invalidated on:
  - Config change (repo path change)
  - Manual refresh (button in UI)
  - File system watch on `sessions/` dir (optional, deferred)
- **Source commit list**: Cached for 30 seconds (source repo may be actively developed)
- **Source tree/file**: Not cached (small, fast reads)

## Verification

1. **Meta parsing**: Create test `.meta.json`, verify `readAllMeta()` returns correct entries
2. **XRef index**: Verify `byFile`, `byCommit`, `bySession` maps are correctly populated
3. **Source → Audit**: View source commit → verify linked sessions appear
4. **Audit → Source**: View session → verify source context panel shows correct commit info
5. **File focus**: Click file in source tree → verify all sessions that touched it appear
6. **Navigation**: Click session link in source view → lands on session page with correct event highlighted
7. **Worktree mode**: Test with audit branch as worktree — source resolution should still work (worktree shares `.git` with main repo — need to resolve via `git worktree list` or config)
8. **No meta files**: Legacy sessions without `.meta.json` should still render correctly (graceful degradation)
9. **Performance**: With 100+ sessions and 1000+ meta entries, index build should be < 1 second

## Edge Cases & Decisions

- **No source repo configured**: Source View shows "Configure source repo path to enable cross-referencing" prompt. Session page meta shows raw hashes without resolution.
- **Multiple workspaceHead values per session**: Common when a session spans across the user making manual commits. Group by distinct workspaceHead.
- **Orphaned metas**: Sessions where `workspaceHead` doesn't match any source commit (user rebased, force-pushed, etc.). Show with ⚠️ "commit not found in source repo" warning.
- **Large repos**: Use `depth` parameter in isomorphic-git log to limit commit history. Default: 500 commits. Paginate.
- **File renames**: `filePath` in meta is the path at edit time. If file was renamed in source, cross-ref by path won't match later commits. Noted as limitation.
- **Worktree detection**: If audit repo's `.git` file (not dir) contains `gitdir: <path>`, it's a worktree. Parse to find main repo. Or let user configure explicitly.
