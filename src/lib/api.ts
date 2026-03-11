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
