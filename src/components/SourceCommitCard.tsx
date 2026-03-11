import { Link } from 'react-router-dom';
import { GitCommit, Clock, FileCode } from 'lucide-react';
import type { SourceCommit, XRefEntry } from '@/lib/api';
import { shortHash, formatDate, shortId } from '@/lib/utils';

interface SourceCommitCardProps {
  commit: SourceCommit;
  linkedEntries: XRefEntry[];
}

export function SourceCommitCard({ commit, linkedEntries }: SourceCommitCardProps) {
  // Group linked entries by session
  const sessionsMap = new Map<string, XRefEntry[]>();
  for (const entry of linkedEntries) {
    const list = sessionsMap.get(entry.sessionId) ?? [];
    list.push(entry);
    sessionsMap.set(entry.sessionId, list);
  }

  const hasLinks = sessionsMap.size > 0;
  const firstLine = commit.message.split('\n')[0];

  return (
    <div className={`rounded-lg border p-4 ${hasLinks ? 'border-primary/30 bg-primary/5' : 'border-border bg-card'}`}>
      <div className="flex items-start gap-3">
        <GitCommit className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          {/* Commit info */}
          <div className="flex items-baseline gap-2">
            <code className="text-xs font-mono text-primary">{shortHash(commit.oid)}</code>
            <span className="truncate text-sm font-medium text-foreground">{firstLine}</span>
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
            <span>{commit.author}</span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatDate(new Date(commit.timestamp * 1000).toISOString())}
            </span>
          </div>

          {/* Linked sessions */}
          {hasLinks && (
            <div className="mt-3 space-y-2">
              <p className="text-xs font-medium text-primary flex items-center gap-1">
                <FileCode className="h-3 w-3" />
                Linked Audit Sessions
              </p>
              {Array.from(sessionsMap.entries()).map(([sessionId, entries]) => (
                <Link
                  key={sessionId}
                  to={`/sessions/${encodeURIComponent(sessionId)}`}
                  className={`block rounded border bg-background/50 px-3 py-2 transition-colors ${
                    entries.some(e => !e.isEmptyChange)
                      ? 'border-border/50 hover:border-primary/50'
                      : 'border-border/40 opacity-80 hover:border-border/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <code className="text-xs text-primary">{shortId(sessionId)}</code>
                    <span className="text-xs text-muted-foreground">
                      {entries.length} edit{entries.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  {entries[0].promptPreview && (
                    <p className="mt-1 text-xs text-muted-foreground truncate">
                      {entries[0].promptPreview}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {entries.map(e => (
                      <span
                        key={e.patchFile}
                        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] ${
                          e.isEmptyChange
                            ? 'bg-secondary text-muted-foreground'
                            : 'bg-primary/15 text-primary'
                        }`}
                      >
                        {e.isEmptyChange ? 'Empty' : 'Has Data'} · {e.toolName.replace(/_/g, ' ')} → {e.filePath.split('/').pop()}
                      </span>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
