import { Link } from 'react-router-dom';
import { GitCommit } from 'lucide-react';
import type { XRefEntry } from '@/lib/api';
import { shortId } from '@/lib/utils';

interface XRefBadgeProps {
  entry: XRefEntry;
}

export function XRefBadge({ entry }: XRefBadgeProps) {
  return (
    <Link
      to={`/sessions/${encodeURIComponent(entry.sessionId)}`}
      className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/20 transition-colors"
      title={`Session ${entry.sessionId}\n${entry.toolName} on ${entry.filePath}`}
    >
      <GitCommit className="h-3 w-3" />
      {shortId(entry.sessionId)}
    </Link>
  );
}

interface XRefBadgeGroupProps {
  entries: XRefEntry[];
  maxVisible?: number;
}

export function XRefBadgeGroup({ entries, maxVisible = 3 }: XRefBadgeGroupProps) {
  // Deduplicate by sessionId
  const uniqueSessions = new Map<string, XRefEntry>();
  for (const e of entries) {
    if (!uniqueSessions.has(e.sessionId)) {
      uniqueSessions.set(e.sessionId, e);
    }
  }
  const unique = Array.from(uniqueSessions.values());

  if (unique.length === 0) return null;

  const visible = unique.slice(0, maxVisible);
  const remaining = unique.length - maxVisible;

  return (
    <div className="flex flex-wrap gap-1.5 items-center">
      {visible.map(e => (
        <XRefBadge key={e.sessionId + e.patchFile} entry={e} />
      ))}
      {remaining > 0 && (
        <span className="text-xs text-muted-foreground">
          +{remaining} more
        </span>
      )}
    </div>
  );
}
