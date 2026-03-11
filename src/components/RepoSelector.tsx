import { useState } from 'react';
import { Folder, Check, AlertCircle } from 'lucide-react';
import type { ConfigResponse } from '@/lib/api';
import { updateConfig } from '@/lib/api';

interface RepoSelectorProps {
  config: ConfigResponse;
  onConfigChange: (config: ConfigResponse) => void;
}

export function RepoSelector({ config, onConfigChange }: RepoSelectorProps) {
  const [editing, setEditing] = useState(false);
  const [inputValue, setInputValue] = useState(config.repoPath);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await updateConfig(inputValue);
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
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Folder className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            className="flex-1 rounded border border-border bg-secondary px-3 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none"
            autoFocus
          />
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
          <p className="flex items-center gap-1 text-xs text-destructive">
            <AlertCircle className="h-3 w-3" /> {error}
          </p>
        )}
      </form>
    );
  }

  return (
    <button
      onClick={() => { setInputValue(config.repoPath); setEditing(true); }}
      className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
    >
      <Folder className="h-4 w-4" />
      <span className="truncate max-w-md">{config.repoPath || '(not configured)'}</span>
      {config.valid ? (
        <Check className="h-3.5 w-3.5 text-changes" />
      ) : (
        <AlertCircle className="h-3.5 w-3.5 text-destructive" />
      )}
    </button>
  );
}
