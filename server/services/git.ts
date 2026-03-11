import fs from 'node:fs';
import path from 'node:path';
import git from 'isomorphic-git';

// ── Types ──────────────────────────────────────────────────────────────

export interface SessionSummary {
  id: string;
  timestamp: string | null;
  workspace: string | null;
  fileCount: number;
  promptCount: number;
  changeCount: number;
  hasTranscript: boolean;
  firstPromptPreview: string | null;
}

export interface SessionMetadata {
  sessionId: string;
  timestamp: string | null;
  workspace: string | null;
  source: string | null;
  mode: string | null;
}

export interface SessionEvent {
  order: number;
  type: 'session-start' | 'prompt' | 'changes' | 'transcript';
  filename: string;
  content: string;
  changeStats?: ChangeStats;
}

export interface ChangeStats {
  isEmpty: boolean;
  filesChanged: number;
  hunks: number;
  additions: number;
  deletions: number;
}

export interface SessionDetail {
  id: string;
  metadata: SessionMetadata;
  events: SessionEvent[];
  transcript: TranscriptEvent[] | null;
}

export interface TranscriptEvent {
  type: string;
  data: Record<string, unknown>;
  id: string;
  timestamp: string;
  parentId: string | null;
}

export interface SearchResult {
  sessionId: string;
  matches: Array<{
    filename: string;
    type: string;
    snippet: string;
  }>;
}

export interface CommitInfo {
  oid: string;
  message: string;
  timestamp: number;
  author: string;
}

// ── Helpers ────────────────────────────────────────────────────────────

function classifyFile(filename: string): SessionEvent['type'] | null {
  if (filename === '.counter') return null;
  if (filename === 'transcript.json') return 'transcript';
  if (filename.endsWith('-session-start.md')) return 'session-start';
  if (filename.endsWith('-prompt.md')) return 'prompt';
  if (filename.endsWith('-changes.patch')) return 'changes';
  // Skip meta sidecar files — they are consumed by the xref service
  if (filename.endsWith('-changes.meta.json')) return null;
  return null;
}

function extractOrder(filename: string): number {
  const match = filename.match(/^(\d+)-/);
  return match ? parseInt(match[1], 10) : 999;
}

function parseSessionStartMd(content: string): SessionMetadata {
  const meta: SessionMetadata = {
    sessionId: '',
    timestamp: null,
    workspace: null,
    source: null,
    mode: null,
  };
  // Strip BOM if present
  const clean = content.replace(/^\uFEFF/, '');
  for (const line of clean.split(/\r?\n/)) {
    const m = line.match(/^\s*-\s+\*\*(.+?)\*\*:\s*(.+)$/);
    if (!m) continue;
    const [, key, value] = m;
    switch (key.toLowerCase()) {
      case 'session id': meta.sessionId = value.trim(); break;
      case 'timestamp': meta.timestamp = value.trim(); break;
      case 'workspace': meta.workspace = value.trim(); break;
      case 'source': meta.source = value.trim(); break;
      case 'mode': meta.mode = value.trim(); break;
    }
  }
  return meta;
}

function parseTranscriptJsonl(content: string): TranscriptEvent[] {
  const events: TranscriptEvent[] = [];
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      events.push(JSON.parse(trimmed) as TranscriptEvent);
    } catch {
      // skip malformed lines
    }
  }
  return events;
}

function extractPromptText(content: string): string {
  // Strip BOM + "# User Prompt\n\n" header (handle \r\n)
  return content.replace(/^\uFEFF?#\s+User Prompt\s*[\r\n]+/, '').trim();
}

function analyzePatchContent(content: string): ChangeStats {
  let filesChanged = 0;
  let hunks = 0;
  let additions = 0;
  let deletions = 0;
  let hasMetaOnlyChange = false;

  for (const line of content.split(/\r?\n/)) {
    if (line.startsWith('diff --git ')) {
      filesChanged++;
      continue;
    }
    if (line.startsWith('@@ ')) {
      hunks++;
      continue;
    }
    if (line.startsWith('+') && !line.startsWith('+++')) {
      additions++;
      continue;
    }
    if (line.startsWith('-') && !line.startsWith('---')) {
      deletions++;
      continue;
    }
    if (
      line.startsWith('Binary files ') ||
      line.startsWith('rename from ') ||
      line.startsWith('rename to ') ||
      line.startsWith('new file mode ') ||
      line.startsWith('deleted file mode ')
    ) {
      hasMetaOnlyChange = true;
    }
  }

  const hasContentChange = additions > 0 || deletions > 0 || hunks > 0;
  const isEmpty = !hasContentChange && !hasMetaOnlyChange;

  return { isEmpty, filesChanged, hunks, additions, deletions };
}

// ── Public API ─────────────────────────────────────────────────────────

export async function listSessions(repoPath: string): Promise<SessionSummary[]> {
  const sessionsDir = path.join(repoPath, 'sessions');
  if (!fs.existsSync(sessionsDir)) return [];

  const entries = fs.readdirSync(sessionsDir, { withFileTypes: true });
  const sessionDirs = entries.filter(e => e.isDirectory());

  const summaries: SessionSummary[] = [];

  for (const dir of sessionDirs) {
    const sessionPath = path.join(sessionsDir, dir.name);
    const files = fs.readdirSync(sessionPath).filter(f => f !== '.counter');

    let timestamp: string | null = null;
    let workspace: string | null = null;
    let firstPromptPreview: string | null = null;
    let promptCount = 0;
    let changeCount = 0;
    let hasTranscript = false;

    for (const file of files.sort()) {
      const type = classifyFile(file);
      if (type === 'session-start') {
        const content = fs.readFileSync(path.join(sessionPath, file), 'utf-8');
        const meta = parseSessionStartMd(content);
        timestamp = meta.timestamp;
        workspace = meta.workspace;
      } else if (type === 'prompt') {
        promptCount++;
        if (!firstPromptPreview) {
          const raw = fs.readFileSync(path.join(sessionPath, file), 'utf-8');
          const text = extractPromptText(raw);
          firstPromptPreview = text.length > 100 ? text.slice(0, 100).trimEnd() + '…' : text;
        }
      } else if (type === 'changes') {
        changeCount++;
      } else if (type === 'transcript') {
        hasTranscript = true;
      }
    }

    // If no session-start.md, try to get timestamp from first commit for this session
    if (!timestamp) {
      const commits = await getSessionCommits(repoPath, dir.name);
      if (commits.length > 0) {
        timestamp = new Date(commits[commits.length - 1].timestamp * 1000).toISOString();
      }
    }

    summaries.push({
      id: dir.name,
      timestamp,
      workspace,
      fileCount: files.length,
      promptCount,
      changeCount,
      hasTranscript,
      firstPromptPreview,
    });
  }

  // Sort by timestamp descending (newest first)
  summaries.sort((a, b) => {
    if (!a.timestamp && !b.timestamp) return 0;
    if (!a.timestamp) return 1;
    if (!b.timestamp) return -1;
    return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
  });

  return summaries;
}

export async function getSessionDetail(repoPath: string, sessionId: string): Promise<SessionDetail | null> {
  const sessionPath = path.join(repoPath, 'sessions', sessionId);
  if (!fs.existsSync(sessionPath)) return null;

  const files = fs.readdirSync(sessionPath).filter(f => f !== '.counter');

  let metadata: SessionMetadata = {
    sessionId,
    timestamp: null,
    workspace: null,
    source: null,
    mode: null,
  };
  const events: SessionEvent[] = [];
  let transcript: TranscriptEvent[] | null = null;

  for (const file of files.sort()) {
    const type = classifyFile(file);
    if (!type) continue;

    const content = fs.readFileSync(path.join(sessionPath, file), 'utf-8');

    if (type === 'session-start') {
      metadata = parseSessionStartMd(content);
      if (!metadata.sessionId) metadata.sessionId = sessionId;
    }

    if (type === 'transcript') {
      transcript = parseTranscriptJsonl(content);
      // Don't add transcript to the timeline events — it's separate
      continue;
    }

    const changeStats = type === 'changes' ? analyzePatchContent(content) : undefined;

    events.push({
      order: extractOrder(file),
      type,
      filename: file,
      content,
      changeStats,
    });
  }

  events.sort((a, b) => a.order - b.order);

  return { id: sessionId, metadata, events, transcript };
}

export function getFileContent(repoPath: string, sessionId: string, filename: string): string | null {
  // Prevent path traversal
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return null;
  }
  const filePath = path.join(repoPath, 'sessions', sessionId, filename);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf-8');
}

export async function getSessionCommits(repoPath: string, sessionId: string): Promise<CommitInfo[]> {
  try {
    const commits = await git.log({ fs, dir: repoPath });
    const prefix = `[${sessionId}]`;
    return commits
      .filter(c => c.commit.message.startsWith(prefix))
      .map(c => ({
        oid: c.oid,
        message: c.commit.message.trim(),
        timestamp: c.commit.author.timestamp,
        author: c.commit.author.name,
      }));
  } catch {
    return [];
  }
}

export async function searchSessions(
  repoPath: string,
  query: string,
): Promise<SearchResult[]> {
  const sessionsDir = path.join(repoPath, 'sessions');
  if (!fs.existsSync(sessionsDir)) return [];
  if (!query.trim()) return [];

  const lowerQuery = query.toLowerCase();
  const entries = fs.readdirSync(sessionsDir, { withFileTypes: true });
  const results: SearchResult[] = [];

  for (const dir of entries.filter(e => e.isDirectory())) {
    const sessionPath = path.join(sessionsDir, dir.name);
    const files = fs.readdirSync(sessionPath).filter(f => f !== '.counter');
    const matches: SearchResult['matches'] = [];

    for (const file of files) {
      const type = classifyFile(file);
      if (!type) continue;

      const content = fs.readFileSync(path.join(sessionPath, file), 'utf-8');
      const lowerContent = content.toLowerCase();
      const idx = lowerContent.indexOf(lowerQuery);
      if (idx === -1) continue;

      // Extract a snippet around the match
      const start = Math.max(0, idx - 50);
      const end = Math.min(content.length, idx + query.length + 50);
      const snippet = (start > 0 ? '…' : '') +
        content.slice(start, end) +
        (end < content.length ? '…' : '');

      matches.push({ filename: file, type: type, snippet });
    }

    if (matches.length > 0) {
      results.push({ sessionId: dir.name, matches });
    }
  }

  return results;
}

export function isValidRepo(repoPath: string): boolean {
  try {
    return fs.existsSync(path.join(repoPath, '.git'));
  } catch {
    return false;
  }
}
