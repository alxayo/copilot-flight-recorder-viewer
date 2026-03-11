import { Link } from 'react-router-dom';
import { MessageSquare, FileCode, ScrollText, Clock } from 'lucide-react';
import { formatDate, truncate, shortId } from '@/lib/utils';
import type { SessionSummary } from '@/lib/api';

interface SessionCardProps {
  session: SessionSummary;
}

export function SessionCard({ session }: SessionCardProps) {
  return (
    <Link
      to={`/sessions/${session.id}`}
      className="group block rounded-lg border border-border bg-card p-5 transition-all hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5"
    >
      {/* Header row */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <code className="rounded bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
          {shortId(session.id)}
        </code>
        {session.timestamp && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {formatDate(session.timestamp)}
          </span>
        )}
      </div>

      {/* Prompt preview */}
      {session.firstPromptPreview && (
        <p className="mb-3 text-sm text-foreground/90 leading-relaxed">
          {truncate(session.firstPromptPreview, 150)}
        </p>
      )}

      {/* Stats row */}
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1" title="Prompts">
          <MessageSquare className="h-3.5 w-3.5 text-prompt" />
          {session.promptCount}
        </span>
        <span className="flex items-center gap-1" title="Changes">
          <FileCode className="h-3.5 w-3.5 text-changes" />
          {session.changeCount}
        </span>
        {session.hasTranscript && (
          <span className="flex items-center gap-1" title="Has transcript">
            <ScrollText className="h-3.5 w-3.5 text-transcript" />
            transcript
          </span>
        )}
        {session.workspace && (
          <span className="ml-auto truncate max-w-[200px]" title={session.workspace}>
            {session.workspace}
          </span>
        )}
      </div>
    </Link>
  );
}
