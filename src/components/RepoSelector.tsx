import { useState } from 'react';
import { Folder, Check, AlertCircle, GitBranch } from 'lucide-react';
import type { ConfigResponse } from '@/lib/api';
import { updateConfig, updateFullConfig } from '@/lib/api';

interface RepoSelectorProps {
  config: ConfigResponse;
  onConfigChange: (config: ConfigResponse) => void;
}

export function RepoSelector({ config, onConfigChange }: RepoSelectorProps) {
  const [editing, setEditing] = useState(false);
  const [auditInput, setAuditInput] = useState(config.repoPath);
  const [sourceInput, setSourceInput] = useState(config.sourceRepoPath ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await updateFullConfig({
        repoPath: auditInput,
        sourceRepoPath: sourceInput,
      });
      onConfigChange(result);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update');
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Folder className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="text-xs text-muted-foreground shrink-0 w-12">Audit:</span>
          <input
            type="text"
            value={auditInput}
            onChange={e => setAuditInput(e.target.value)}
            className="flex-1 rounded border border-border bg-secondary px-3 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none"
            placeholder="Audit repo path"
            autoFocus
          />
        </div>
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="text-xs text-muted-foreground shrink-0 w-12">Source:</span>
          <input
            type="text"
            value={sourceInput}
            onChange={e => setSourceInput(e.target.value)}
            className="flex-1 rounded border border-border bg-secondary px-3 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none"
            placeholder="Source repo path (optional)"
          />
        </div>
        <div className="flex items-center gap-2 ml-[84px]">
          <button
            type="submit"
            disabled={saving}
            className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? '…' : 'Save'}
          </button>
          <button
            type="button"
            onClick={() => { setEditing(false); setError(null); }}
            className="rounded border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            Cancel
          </button>
        </div>
        {error && (
          <p className="flex items-center gap-1 text-xs text-destructive ml-[84px]">
            <AlertCircle className="h-3 w-3" /> {error}
          </p>
        )}
      </form>
    );
  }

  return (
    <button
      onClick={() => {
        setAuditInput(config.repoPath);
        setSourceInput(config.sourceRepoPath ?? '');
        setEditing(true);
      }}
      className="flex items-center gap-3 text-sm text-muted-foreground hover:text-foreground transition-colors"
    >
      <span className="flex items-center gap-1.5">
        <Folder className="h-4 w-4" />
        <span className="truncate max-w-xs">{config.repoPath || '(no audit repo)'}</span>
        {config.valid ? (
          <Check className="h-3.5 w-3.5 text-changes" />
        ) : (
          <AlertCircle className="h-3.5 w-3.5 text-destructive" />
        )}
      </span>
      {config.sourceRepoPath && (
        <span className="flex items-center gap-1.5">
          <GitBranch className="h-4 w-4" />
          <span className="truncate max-w-xs">{config.sourceRepoPath}</span>
          {config.sourceValid ? (
            <Check className="h-3.5 w-3.5 text-changes" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 text-destructive" />
          )}
        </span>
      )}
    </button>
  );
}
