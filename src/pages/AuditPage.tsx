import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, FileCode, GitCommit, Clock, Inbox } from 'lucide-react';
import { fetchXRefIndex, type XRefIndex, type XRefEntry } from '@/lib/api';
import { shortId, shortHash, formatDate } from '@/lib/utils';

type GroupMode = 'files' | 'commits' | 'timeline';

export function AuditPage() {
  const [index, setIndex] = useState<XRefIndex | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [groupMode, setGroupMode] = useState<GroupMode>('files');

  useEffect(() => {
    setLoading(true);
    fetchXRefIndex()
      .then(setIndex)
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      </div>
    );
  }

  const isEmpty = !index ||
    (Object.keys(index.byFile).length === 0 &&
     Object.keys(index.byCommit).length === 0 &&
     Object.keys(index.bySession).length === 0);

  return (
    <div className="space-y-6">
      <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" /> Back to dashboard
      </Link>

      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-foreground">Audit Explorer</h1>
        <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-0.5">
          {(['files', 'commits', 'timeline'] as const).map(mode => (
            <button
              key={mode}
              onClick={() => setGroupMode(mode)}
              className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors capitalize ${
                groupMode === mode ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {mode === 'files' && <FileCode className="h-3.5 w-3.5" />}
              {mode === 'commits' && <GitCommit className="h-3.5 w-3.5" />}
              {mode === 'timeline' && <Clock className="h-3.5 w-3.5" />}
              {mode}
            </button>
          ))}
        </div>
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <Inbox className="mb-3 h-12 w-12" />
          <p className="text-lg font-medium">No cross-reference data</p>
          <p className="text-sm">No .meta.json sidecar files found in the audit repo.</p>
        </div>
      ) : (
        <>
          {groupMode === 'files' && index && <GroupByFiles data={index.byFile} />}
          {groupMode === 'commits' && index && <GroupByCommits data={index.byCommit} />}
          {groupMode === 'timeline' && index && <GroupByTimeline data={index.bySession} />}
        </>
      )}
    </div>
  );
}

function GroupByFiles({ data }: { data: Record<string, XRefEntry[]> }) {
  const sorted = Object.entries(data).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="space-y-4">
      {sorted.map(([filePath, entries]) => {
        const uniqueSessions = new Set(entries.map(e => e.sessionId));
        return (
          <div key={filePath} className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center gap-2 mb-3">
              <FileCode className="h-4 w-4 text-changes" />
              <span className="text-sm font-mono font-medium text-foreground">{filePath}</span>
              <span className="ml-auto text-xs text-muted-foreground">
                {uniqueSessions.size} session{uniqueSessions.size !== 1 ? 's' : ''}
              </span>
            </div>
            <div className="space-y-2 ml-6">
              {entries.map(e => (
                <SessionEntryRow key={e.sessionId + e.patchFile} entry={e} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function GroupByCommits({ data }: { data: Record<string, XRefEntry[]> }) {
  const sorted = Object.entries(data).sort(([, a], [, b]) => {
    const ta = new Date(a[0]?.timestamp ?? 0).getTime();
    const tb = new Date(b[0]?.timestamp ?? 0).getTime();
    return tb - ta;
  });

  return (
    <div className="space-y-4">
      {sorted.map(([commitOid, entries]) => {
        const uniqueSessions = new Set(entries.map(e => e.sessionId));
        return (
          <div key={commitOid} className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center gap-2 mb-3">
              <GitCommit className="h-4 w-4 text-primary" />
              <code className="text-sm font-mono text-primary">{shortHash(commitOid)}</code>
              <span className="text-xs text-muted-foreground" title={commitOid}>
                workspace HEAD at time of edit
              </span>
              <span className="ml-auto text-xs text-muted-foreground">
                {uniqueSessions.size} session{uniqueSessions.size !== 1 ? 's' : ''}
              </span>
            </div>
            <div className="space-y-2 ml-6">
              {entries.map(e => (
                <SessionEntryRow key={e.sessionId + e.patchFile} entry={e} showFilePath />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function GroupByTimeline({ data }: { data: Record<string, XRefEntry[]> }) {
  // Sort sessions by first entry's timestamp descending
  const sorted = Object.entries(data).sort(([, a], [, b]) => {
    const ta = new Date(a[0]?.timestamp ?? 0).getTime();
    const tb = new Date(b[0]?.timestamp ?? 0).getTime();
    return tb - ta;
  });

  return (
    <div className="space-y-4">
      {sorted.map(([sessionId, entries]) => (
        <div key={sessionId} className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-2 mb-3">
            <Link
              to={`/sessions/${encodeURIComponent(sessionId)}`}
              className="text-sm font-mono text-primary hover:underline"
            >
              {shortId(sessionId)}
            </Link>
            {entries[0]?.timestamp && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                {formatDate(entries[0].timestamp)}
              </span>
            )}
            <span className="ml-auto text-xs text-muted-foreground">
              {entries.length} edit{entries.length !== 1 ? 's' : ''}
            </span>
          </div>
          <div className="space-y-2 ml-6">
            {entries.map(e => (
              <SessionEntryRow key={e.patchFile} entry={e} showFilePath />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SessionEntryRow({ entry, showFilePath }: { entry: XRefEntry; showFilePath?: boolean }) {
  return (
    <Link
      to={`/sessions/${encodeURIComponent(entry.sessionId)}`}
      className={`flex items-center gap-3 rounded border bg-background/50 px-3 py-2 transition-colors ${
        entry.isEmptyChange
          ? 'border-border/40 opacity-75 hover:border-border/70'
          : 'border-border/50 hover:border-primary/50'
      }`}
    >
      <code className="text-xs text-primary shrink-0">{shortId(entry.sessionId)}</code>
      {showFilePath && (
        <span className="text-xs font-mono text-muted-foreground truncate" title={entry.filePath}>
          {entry.filePath}
        </span>
      )}
      <span
        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium shrink-0 ${
          entry.isEmptyChange
            ? 'bg-secondary text-muted-foreground border border-border/70'
            : 'bg-primary/15 text-primary border border-primary/30'
        }`}
      >
        {entry.isEmptyChange ? 'Empty' : 'Has Data'}
      </span>
      <span className="inline-flex items-center rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground shrink-0">
        {entry.toolName.replace(/_/g, ' ')}
      </span>
      {entry.timestamp && (
        <span className="ml-auto text-[10px] text-muted-foreground shrink-0">
          {formatDate(entry.timestamp)}
        </span>
      )}
      {entry.promptPreview && (
        <span className="hidden lg:block text-xs text-muted-foreground truncate max-w-xs">
          {entry.promptPreview}
        </span>
      )}
    </Link>
  );
}
