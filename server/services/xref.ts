import fs from 'node:fs';
import path from 'node:path';

// ── Types ──────────────────────────────────────────────────────────────

export interface MetaEntry {
  sessionId: string;
  filePath: string;
  workspaceHead: string;
  fileContentHash: string | null;
  timestamp: string;
  toolName: string;
  patchFile: string;
  isEmptyChange: boolean;
}

export interface XRefEntry extends MetaEntry {
  promptPreview: string | null;
}

export interface XRefIndex {
  byFile: Record<string, XRefEntry[]>;
  byCommit: Record<string, XRefEntry[]>;
  bySession: Record<string, XRefEntry[]>;
}

// ── Cache ──────────────────────────────────────────────────────────────

let cachedIndex: XRefIndex | null = null;
let cachedRepoPath: string | null = null;

export function invalidateXRefCache(): void {
  cachedIndex = null;
  cachedRepoPath = null;
}

// ── Helpers ────────────────────────────────────────────────────────────

function isMetaFile(filename: string): boolean {
  return filename.endsWith('-changes.meta.json');
}

function extractOrder(filename: string): number {
  const match = filename.match(/^(\d+)-/);
  return match ? parseInt(match[1], 10) : 999;
}

/**
 * Find the prompt file that precedes a given meta file's order number.
 * E.g. for 003-changes.meta.json, look for 002-prompt.md or the nearest prior prompt.
 */
function findPrecedingPrompt(sessionDir: string, metaOrder: number): string | null {
  const files = fs.readdirSync(sessionDir).sort();
  let bestPrompt: string | null = null;
  for (const f of files) {
    if (!f.endsWith('-prompt.md')) continue;
    const order = extractOrder(f);
    if (order < metaOrder) {
      bestPrompt = f;
    }
  }
  if (!bestPrompt) return null;
  const content = fs.readFileSync(path.join(sessionDir, bestPrompt), 'utf-8');
  const text = content.replace(/^\uFEFF?#\s+User Prompt\s*[\r\n]+/, '').trim();
  return text.length > 120 ? text.slice(0, 120).trimEnd() + '…' : text;
}

function isPatchEmpty(content: string): boolean {
  let hasMetaOnlyChange = false;
  for (const line of content.split(/\r?\n/)) {
    if (line.startsWith('@@ ')) return false;
    if (line.startsWith('+') && !line.startsWith('+++')) return false;
    if (line.startsWith('-') && !line.startsWith('---')) return false;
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
  return !hasMetaOnlyChange;
}

// ── Public API ─────────────────────────────────────────────────────────

/**
 * Read all .meta.json files across every session in the audit repo.
 */
export function readAllMeta(repoPath: string): MetaEntry[] {
  const sessionsDir = path.join(repoPath, 'sessions');
  if (!fs.existsSync(sessionsDir)) return [];

  const entries: MetaEntry[] = [];
  const sessionDirs = fs.readdirSync(sessionsDir, { withFileTypes: true })
    .filter(e => e.isDirectory());

  for (const dir of sessionDirs) {
    const sessionPath = path.join(sessionsDir, dir.name);
    const files = fs.readdirSync(sessionPath);

    for (const file of files) {
      if (!isMetaFile(file)) continue;
      try {
        const raw = fs.readFileSync(path.join(sessionPath, file), 'utf-8');
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        entries.push({
          sessionId: String(parsed.sessionId ?? dir.name),
          filePath: String(parsed.filePath ?? ''),
          workspaceHead: String(parsed.workspaceHead ?? ''),
          fileContentHash: parsed.fileContentHash != null ? String(parsed.fileContentHash) : null,
          timestamp: String(parsed.timestamp ?? ''),
          toolName: String(parsed.toolName ?? ''),
          patchFile: String(parsed.patchFile ?? ''),
          isEmptyChange: (() => {
            const patchFile = String(parsed.patchFile ?? '').trim();
            if (!patchFile) return true;
            const patchPath = path.join(sessionPath, patchFile);
            if (!fs.existsSync(patchPath)) return true;
            try {
              const patchContent = fs.readFileSync(patchPath, 'utf-8');
              return isPatchEmpty(patchContent);
            } catch {
              return true;
            }
          })(),
        });
      } catch {
        // skip malformed meta files
      }
    }
  }

  return entries;
}

/**
 * Build the cross-reference index from all meta entries.
 */
export function buildXRefIndex(repoPath: string): XRefIndex {
  if (cachedIndex && cachedRepoPath === repoPath) {
    return cachedIndex;
  }

  const rawEntries = readAllMeta(repoPath);

  const byFile: Record<string, XRefEntry[]> = {};
  const byCommit: Record<string, XRefEntry[]> = {};
  const bySession: Record<string, XRefEntry[]> = {};

  for (const entry of rawEntries) {
    const sessionDir = path.join(repoPath, 'sessions', entry.sessionId);
    const metaOrder = extractOrder(entry.patchFile);
    const promptPreview = fs.existsSync(sessionDir)
      ? findPrecedingPrompt(sessionDir, metaOrder)
      : null;

    const xref: XRefEntry = { ...entry, promptPreview };

    // Index by file path (normalized forward slashes)
    const normalizedPath = entry.filePath.replace(/\\/g, '/');
    if (!byFile[normalizedPath]) byFile[normalizedPath] = [];
    byFile[normalizedPath].push(xref);

    // Index by workspaceHead commit
    if (entry.workspaceHead) {
      if (!byCommit[entry.workspaceHead]) byCommit[entry.workspaceHead] = [];
      byCommit[entry.workspaceHead].push(xref);
    }

    // Index by session
    if (!bySession[entry.sessionId]) bySession[entry.sessionId] = [];
    bySession[entry.sessionId].push(xref);
  }

  // Sort entries within each group by timestamp
  const sortByTimestamp = (a: XRefEntry, b: XRefEntry) =>
    new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();

  for (const entries of Object.values(byFile)) entries.sort(sortByTimestamp);
  for (const entries of Object.values(byCommit)) entries.sort(sortByTimestamp);
  for (const entries of Object.values(bySession)) entries.sort(sortByTimestamp);

  cachedIndex = { byFile, byCommit, bySession };
  cachedRepoPath = repoPath;
  return cachedIndex;
}

export function getXRefByFile(repoPath: string, filePath: string): XRefEntry[] {
  const index = buildXRefIndex(repoPath);
  const normalized = filePath.replace(/\\/g, '/');
  return index.byFile[normalized] ?? [];
}

export function getXRefByCommit(repoPath: string, oid: string): XRefEntry[] {
  const index = buildXRefIndex(repoPath);
  // Support both full and short (7+ char) commit hashes
  if (index.byCommit[oid]) return index.byCommit[oid];
  if (oid.length >= 7) {
    for (const [key, entries] of Object.entries(index.byCommit)) {
      if (key.startsWith(oid)) return entries;
    }
  }
  return [];
}

export function getXRefBySession(repoPath: string, sessionId: string): XRefEntry[] {
  const index = buildXRefIndex(repoPath);
  return index.bySession[sessionId] ?? [];
}
