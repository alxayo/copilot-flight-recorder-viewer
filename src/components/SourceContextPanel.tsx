import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FileCode, GitCommit, Loader2, AlertCircle } from 'lucide-react';
import { fetchXRefBySession, fetchConfig, type XRefEntry, type ConfigResponse } from '@/lib/api';
import { shortHash, shortId } from '@/lib/utils';

interface SourceContextPanelProps {
  sessionId: string;
}

export function SourceContextPanel({ sessionId }: SourceContextPanelProps) {
  const [entries, setEntries] = useState<XRefEntry[]>([]);
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchXRefBySession(sessionId),
      fetchConfig(),
    ])
      .then(([xrefs, cfg]) => {
        setEntries(xrefs);
        setConfig(cfg);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [sessionId]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading source context…
      </div>
    );
  }

  if (entries.length === 0) return null;

  // Compute aggregates
  const filesModified = [...new Set(entries.map(e => e.filePath.replace(/\\/g, '/')))];
  const baseCommits = [...new Set(entries.map(e => e.workspaceHead).filter(Boolean))];
  const editsByFile: Record<string, number> = {};
  for (const e of entries) {
    const fp = e.filePath.replace(/\\/g, '/');
    editsByFile[fp] = (editsByFile[fp] ?? 0) + 1;
  }

  return (
    <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground mb-3">
        <GitCommit className="h-4 w-4 text-primary" />
        Source Context
      </h3>

      <div className="space-y-3 text-sm">
        {/* Base commits */}
        <div>
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
            Base Commit{baseCommits.length !== 1 ? 's' : ''}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {baseCommits.map(oid => (
              <span
                key={oid}
                className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 text-xs font-mono text-foreground"
                title={oid}
              >
                <GitCommit className="h-3 w-3 text-muted-foreground" />
                {shortHash(oid)}
              </span>
            ))}
          </div>
        </div>

        {/* Files modified */}
        <div>
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
            Files Modified ({filesModified.length})
          </p>
          <div className="space-y-1">
            {filesModified.map(fp => {
              const fileName = fp.split('/').pop() ?? fp;
              return (
                <div key={fp} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs text-foreground truncate" title={fp}>
                    <FileCode className="h-3 w-3 text-muted-foreground shrink-0" />
                    {fp}
                  </span>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {editsByFile[fp]} edit{editsByFile[fp] !== 1 ? 's' : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Link to source view */}
        {config?.sourceValid && (
          <Link
            to="/source"
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            View in Source Explorer →
          </Link>
        )}
      </div>
    </div>
  );
}
