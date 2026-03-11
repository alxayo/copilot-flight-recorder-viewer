# Copilot Chat Audit Hooks — System Specification

## Overview

A set of VS Code Copilot agent hooks that capture every prompt, response, and file change from chat sessions and commit them linearly to a configurable external git repo. Supports two branching modes: **flat** (all commits on a single branch) and **per-session** (one branch per chat session).

## How It Works

Four [VS Code agent hooks](https://code.visualstudio.com/docs/copilot/customization/hooks) fire during a Copilot chat session:

| Hook Event | What It Does |
|---|---|
| **SessionStart** | Creates the session directory in the audit repo, commits a `001-session-start.md` with metadata |
| **UserPromptSubmit** | Writes the user's prompt to `NNN-prompt.md`, commits it |
| **PostToolUse** | After a file-editing tool runs, captures `git diff HEAD` from the workspace and commits a `NNN-changes.patch` |
| **Stop** | Copies the full transcript (via `transcript_path`) to `transcript.json`, commits it |

Each file gets its own commit with a descriptive message like `[<sessionId>] prompt: Fix the login bug…`.

## Branching Modes

- **Flat** (default): All commits go to a single branch (default `main`). Commit messages include the session ID for filtering.
- **Per-session**: Each chat session gets its own branch named `session/<sessionId>`.

## Audit Repo Structure

```
<audit-repo>/
└── sessions/
    └── <sessionId>/
        ├── .counter               # Internal monotonic counter
        ├── 001-session-start.md   # Session metadata
        ├── 002-prompt.md          # User prompt text
        ├── 003-changes.patch      # Git diff after tool use
        ├── 004-prompt.md          # Next prompt
        ├── 005-changes.patch      # Next changes
        └── transcript.json        # Full transcript (JSONL)
```

## File Formats

### session-start.md
```markdown
# Session Start

- **Session ID**: 54a7ae06-2d8c-4c15-bd66-079e148f9752
- **Timestamp**: 2026-03-11T08:33:48.202Z
- **Workspace**: c:\code\AgentAudit
- **Source**: new
- **Mode**: flat
```

### prompt.md
```markdown
# User Prompt

How can I check in Visual Studio Code whether the hooks for Github Copilot are working?
```

### changes.patch
Raw output of `git diff HEAD` from the workspace at the time the file-editing tool completed. For new files, contains the full file content.

### transcript.json (JSONL)
Line-delimited JSON — each line is a complete JSON object:
```json
{"type":"session.start","data":{"sessionId":"...","version":1,"producer":"copilot-agent","copilotVersion":"0.39.0","vscodeVersion":"1.111.0","startTime":"2026-03-11T08:22:48.529Z"},"id":"...","timestamp":"2026-03-11T08:22:48.529Z","parentId":null}
{"type":"user.message","data":{"content":"How can I check...","attachments":[]},"id":"...","timestamp":"...","parentId":"..."}
{"type":"assistant.turn_start","data":{"turnId":"0"},"id":"...","timestamp":"...","parentId":"..."}
{"type":"assistant.message","data":{"messageId":"...","content":"Based on your audit hooks plan...","toolRequests":[]},"id":"...","timestamp":"...","parentId":"..."}
{"type":"assistant.turn_end","data":{"turnId":"0"},"id":"...","timestamp":"...","parentId":"..."}
```

**Event types:**
| Type | Data Fields | Description |
|---|---|---|
| `session.start` | `sessionId`, `startTime`, `copilotVersion`, `vscodeVersion` | Session initialization |
| `user.message` | `content`, `attachments` | User query text |
| `assistant.turn_start` | `turnId` | Turn boundary start |
| `assistant.message` | `content`, `toolRequests`, `messageId` | Assistant response (markdown) |
| `tool.execution_start` | Tool name, input | Tool begins executing |
| `tool.execution_complete` | Success status, output | Tool completes |
| `assistant.turn_end` | `turnId` | Turn boundary end |

## Git Commit Messages

All commits follow this format:
```
[<sessionId>] <event-type>: <description>
```

Examples:
- `[8b8d73bc-0f46-4057-9093-97c6d2f0f5b4] session-start: New session initialized`
- `[8b8d73bc-0f46-4057-9093-97c6d2f0f5b4] prompt: How can I check in Visual Studio Code...`
- `[8b8d73bc-0f46-4057-9093-97c6d2f0f5b4] changes: create_file on c:\code\AgentAudit\.gitignore`
- `[8b8d73bc-0f46-4057-9093-97c6d2f0f5b4] transcript: session complete`

Commits are authored as `copilot-audit`.

## Configuration

All settings via environment variables or `.env` file at workspace root (env vars take priority):

| Variable | Description | Default |
|---|---|---|
| `COPILOT_AUDIT_REPO` | **Required.** Absolute path to the audit git repo | — |
| `COPILOT_AUDIT_MODE` | `flat` or `per-session` | `flat` |
| `COPILOT_AUDIT_BRANCH` | Branch name for flat mode | `main` |
| `COPILOT_AUDIT_PUSH` | Auto-push after session ends (`true`/`false`) | `false` |

## File-Editing Tools Tracked

The `PostToolUse` hook only captures diffs for these VS Code tools:
- `create_file`
- `replace_string_in_file`
- `multi_replace_string_in_file`
- `edit_notebook_file`
- `insert_text_in_file`
- `delete_file`

All other tools (terminal, search, etc.) are silently skipped.

## Hook Scripts

Cross-platform implementation:
- `.github/hooks/scripts/audit-common.sh` / `.ps1` — Shared utilities (config loading, git helpers)
- `.github/hooks/scripts/session-start.sh` / `.ps1` — SessionStart hook
- `.github/hooks/scripts/commit-prompt.sh` / `.ps1` — UserPromptSubmit hook
- `.github/hooks/scripts/commit-changes.sh` / `.ps1` — PostToolUse hook
- `.github/hooks/scripts/finalize-session.sh` / `.ps1` — Stop hook

Wired via `.github/hooks/copilot-audit.json` with OS-specific commands (Bash for Linux/macOS, PowerShell for Windows).

## Limitations

- `git diff HEAD` captures **cumulative** workspace changes, not per-tool incremental diffs
- Brand-new untracked files (from `create_file`) are captured as raw content rather than unified diff
- No file-locking: concurrent sessions targeting the same audit repo could interleave commits
