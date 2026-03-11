import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, GitBranch, FileText, AlertCircle, ArrowLeft } from 'lucide-react';
import {
  fetchSourceCommits,
  fetchXRefByFile,
  fetchXRefByCommit,
  fetchConfig,
  type SourceCommit,
  type XRefEntry,
  type ConfigResponse,
} from '@/lib/api';
import { shortId, formatDate } from '@/lib/utils';
import { SourceCommitCard } from '@/components/SourceCommitCard';
import { FileTree } from '@/components/FileTree';

type View = 'commits' | 'files';

export function SourcePage() {
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [view, setView] = useState<View>('commits');

  // Commits view state
  const [commits, setCommits] = useState<SourceCommit[]>([]);
  const [commitXRefs, setCommitXRefs] = useState<Map<string, XRefEntry[]>>(new Map());
  const [loadingCommits, setLoadingCommits] = useState(true);

  // File view state
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileXRefs, setFileXRefs] = useState<XRefEntry[]>([]);
  const [loadingFileXRefs, setLoadingFileXRefs] = useState(false);

  const [error, setError] = useState<string | null>(null);

  // Load config
  useEffect(() => {
    fetchConfig().then(setConfig).catch(() => {});
  }, []);

  // Load commits and their cross-references
  const loadCommits = useCallback(async () => {
    setLoadingCommits(true);
    setError(null);
    try {
      const data = await fetchSourceCommits({ depth: 50 });
      setCommits(data);

      // Batch fetch xrefs for each commit
      const xrefMap = new Map<string, XRefEntry[]>();
      // Fetch all xrefs for all commits in parallel (limited batch)
      const results = await Promise.all(
        data.map(async (c) => {
          try {
            const entries = await fetchXRefByCommit(c.oid);
            return { oid: c.oid, entries };
          } catch {
            return { oid: c.oid, entries: [] as XRefEntry[] };
          }
        })
      );
      for (const { oid, entries } of results) {
        if (entries.length > 0) xrefMap.set(oid, entries);
      }

      // Also check: commits whose parent matches a workspaceHead
      for (const c of data) {
        for (const parent of c.parents) {
          if (!xrefMap.has(c.oid)) {
            try {
              const parentEntries = await fetchXRefByCommit(parent);
              if (parentEntries.length > 0) {
                xrefMap.set(c.oid, [
                  ...(xrefMap.get(c.oid) ?? []),
                  ...parentEntries,
                ]);
              }
            } catch {
              // ignore
            }
          }
        }
      }

      setCommitXRefs(xrefMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load source commits');
    } finally {
      setLoadingCommits(false);
    }
  }, []);

  useEffect(() => {
    if (view === 'commits') loadCommits();
  }, [view, loadCommits]);

  // Load xrefs when a file is selected
  const handleSelectFile = useCallback(async (filePath: string) => {
    setSelectedFile(filePath);
    setLoadingFileXRefs(true);
    try {
      const entries = await fetchXRefByFile(filePath);
      setFileXRefs(entries);
    } catch {
      setFileXRefs([]);
    } finally {
      setLoadingFileXRefs(false);
    }
  }, []);

  if (!config?.sourceValid) {
    return (
      <div className="space-y-4">
        <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <AlertCircle className="h-12 w-12 mb-3" />
          <p className="text-lg font-medium">Source repo not configured</p>
          <p className="text-sm mt-1">
            Set the <code className="text-primary">SOURCE_REPO</code> environment variable or configure it in the dashboard.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" /> Back to dashboard
      </Link>

      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-foreground">Source Repo Explorer</h1>
        <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-0.5">
          <button
            onClick={() => setView('commits')}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              view === 'commits' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            Commits
          </button>
          <button
            onClick={() => setView('files')}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              view === 'files' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Files
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Commits view */}
      {view === 'commits' && (
        <div className="space-y-3">
          {loadingCommits ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : commits.length === 0 ? (
            <p className="text-center py-10 text-muted-foreground">No commits found</p>
          ) : (
            commits.map(commit => (
              <SourceCommitCard
                key={commit.oid}
                commit={commit}
                linkedEntries={commitXRefs.get(commit.oid) ?? []}
              />
            ))
          )}
        </div>
      )}

      {/* Files view */}
      {view === 'files' && (
        <div className="grid grid-cols-[280px_1fr] gap-6">
          {/* File tree sidebar */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-3 py-2">
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Files</h3>
            </div>
            <FileTree onSelectFile={handleSelectFile} selectedFile={selectedFile} />
          </div>

          {/* File detail panel */}
          <div className="min-w-0">
            {selectedFile ? (
              <div className="space-y-4">
                <h2 className="text-sm font-mono text-foreground">{selectedFile}</h2>
                {loadingFileXRefs ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading cross-references…
                  </div>
                ) : fileXRefs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No audit sessions have edited this file.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      {fileXRefs.length} edit{fileXRefs.length !== 1 ? 's' : ''} across{' '}
                      {new Set(fileXRefs.map(e => e.sessionId)).size} session
                      {new Set(fileXRefs.map(e => e.sessionId)).size !== 1 ? 's' : ''}
                    </p>
                    {fileXRefs.map((entry) => (
                      <Link
                        key={entry.sessionId + entry.patchFile}
                        to={`/sessions/${encodeURIComponent(entry.sessionId)}`}
                        className={`block rounded-lg border bg-card p-4 transition-colors ${
                          entry.isEmptyChange
                            ? 'border-border/60 opacity-80 hover:border-border'
                            : 'border-border hover:border-primary/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <code className="text-xs text-primary">{shortId(entry.sessionId)}</code>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(entry.timestamp)}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                          <span
                            className={`inline-flex items-center rounded px-1.5 py-0.5 ${
                              entry.isEmptyChange
                                ? 'bg-secondary text-muted-foreground'
                                : 'bg-primary/15 text-primary'
                            }`}
                          >
                            {entry.isEmptyChange ? 'Empty' : 'Has Data'}
                          </span>
                          <span className="inline-flex items-center rounded bg-secondary px-1.5 py-0.5">
                            {entry.toolName.replace(/_/g, ' ')}
                          </span>
                          <span>{entry.patchFile}</span>
                        </div>
                        {entry.promptPreview && (
                          <p className="mt-2 text-xs text-muted-foreground line-clamp-2">
                            {entry.promptPreview}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                <FileText className="h-8 w-8 mb-2" />
                <p className="text-sm">Select a file to view its audit history</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
