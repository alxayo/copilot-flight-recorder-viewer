// ── Types matching backend responses ────────────────────────────────────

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
  changeStats?: {
    isEmpty: boolean;
    filesChanged: number;
    hunks: number;
    additions: number;
    deletions: number;
  };
}

export interface TranscriptEvent {
  type: string;
  data: Record<string, unknown>;
  id: string;
  timestamp: string;
  parentId: string | null;
}

export interface SessionDetail {
  id: string;
  metadata: SessionMetadata;
  events: SessionEvent[];
  transcript: TranscriptEvent[] | null;
}

export interface SearchMatch {
  filename: string;
  type: string;
  snippet: string;
}

export interface SearchResult {
  sessionId: string;
  matches: SearchMatch[];
}

export interface ConfigResponse {
  repoPath: string;
  valid: boolean;
  sourceRepoPath: string;
  sourceValid: boolean;
}

export interface CommitInfo {
  oid: string;
  message: string;
  timestamp: number;
  author: string;
}

// ── API functions ──────────────────────────────────────────────────────

const BASE = '/api';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API error ${res.status}: ${body}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchConfig(): Promise<ConfigResponse> {
  return fetchJson<ConfigResponse>(`${BASE}/config`);
}

export async function updateConfig(repoPath: string): Promise<ConfigResponse> {
  return fetchJson<ConfigResponse>(`${BASE}/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoPath }),
  });
}

export async function fetchSessions(): Promise<SessionSummary[]> {
  return fetchJson<SessionSummary[]>(`${BASE}/sessions`);
}

export async function fetchSession(id: string): Promise<SessionDetail> {
  return fetchJson<SessionDetail>(`${BASE}/sessions/${encodeURIComponent(id)}`);
}

export async function fetchSessionCommits(id: string): Promise<CommitInfo[]> {
  return fetchJson<CommitInfo[]>(`${BASE}/sessions/${encodeURIComponent(id)}/commits`);
}

export async function searchSessions(query: string): Promise<SearchResult[]> {
  return fetchJson<SearchResult[]>(`${BASE}/search?q=${encodeURIComponent(query)}`);
}

// ── Source repo types ──────────────────────────────────────────────────

export interface SourceCommit {
  oid: string;
  message: string;
  author: string;
  timestamp: number;
  parents: string[];
}

export interface SourceCommitDetail extends SourceCommit {
  filesChanged: string[];
}

export interface TreeEntry {
  name: string;
  type: 'blob' | 'tree';
  oid: string;
  path: string;
}

// ── Cross-reference types ──────────────────────────────────────────────

export interface XRefEntry {
  sessionId: string;
  filePath: string;
  workspaceHead: string;
  fileContentHash: string | null;
  timestamp: string;
  toolName: string;
  patchFile: string;
  promptPreview: string | null;
  isEmptyChange: boolean;
}

export interface XRefIndex {
  byFile: Record<string, XRefEntry[]>;
  byCommit: Record<string, XRefEntry[]>;
  bySession: Record<string, XRefEntry[]>;
}

// ── Source repo API functions ──────────────────────────────────────────

export async function fetchSourceCommits(opts?: { depth?: number; ref?: string }): Promise<SourceCommit[]> {
  const params = new URLSearchParams();
  if (opts?.depth) params.set('depth', String(opts.depth));
  if (opts?.ref) params.set('ref', opts.ref);
  const qs = params.toString();
  return fetchJson<SourceCommit[]>(`${BASE}/source/commits${qs ? '?' + qs : ''}`);
}

export async function fetchSourceCommitDetail(oid: string): Promise<SourceCommitDetail> {
  return fetchJson<SourceCommitDetail>(`${BASE}/source/commits/${encodeURIComponent(oid)}`);
}

export async function fetchSourceTree(ref?: string, dirPath?: string): Promise<TreeEntry[]> {
  const params = new URLSearchParams();
  if (ref) params.set('ref', ref);
  if (dirPath) params.set('path', dirPath);
  const qs = params.toString();
  return fetchJson<TreeEntry[]>(`${BASE}/source/tree${qs ? '?' + qs : ''}`);
}

export async function fetchSourceFile(filePath: string, ref?: string): Promise<string> {
  const params = new URLSearchParams({ path: filePath });
  if (ref) params.set('ref', ref);
  const res = await fetch(`${BASE}/source/file?${params.toString()}`);
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return res.text();
}

// ── Cross-reference API functions ──────────────────────────────────────

export async function fetchXRefIndex(): Promise<XRefIndex> {
  return fetchJson<XRefIndex>(`${BASE}/xref/index`);
}

export async function fetchXRefByFile(filePath: string): Promise<XRefEntry[]> {
  return fetchJson<XRefEntry[]>(`${BASE}/xref/by-file?path=${encodeURIComponent(filePath)}`);
}

export async function fetchXRefByCommit(oid: string): Promise<XRefEntry[]> {
  return fetchJson<XRefEntry[]>(`${BASE}/xref/by-commit?oid=${encodeURIComponent(oid)}`);
}

export async function fetchXRefBySession(sessionId: string): Promise<XRefEntry[]> {
  return fetchJson<XRefEntry[]>(`${BASE}/xref/by-session/${encodeURIComponent(sessionId)}`);
}

export async function invalidateXRef(): Promise<void> {
  await fetchJson<{ ok: boolean }>(`${BASE}/xref/invalidate`, { method: 'POST' });
}

export async function updateFullConfig(config: { repoPath?: string; sourceRepoPath?: string }): Promise<ConfigResponse> {
  return fetchJson<ConfigResponse>(`${BASE}/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
}
