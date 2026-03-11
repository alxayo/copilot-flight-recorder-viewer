import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Clock, FolderOpen, GitBranch, AlertCircle } from 'lucide-react';
import { fetchSession, fetchXRefBySession, type SessionDetail, type XRefEntry } from '@/lib/api';
import { formatDate, shortId } from '@/lib/utils';
import { Timeline } from '@/components/Timeline';
import { TranscriptViewer } from '@/components/TranscriptViewer';
import { SourceContextPanel } from '@/components/SourceContextPanel';

export function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [xrefs, setXrefs] = useState<XRefEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [hideEmptyChanges, setHideEmptyChanges] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    Promise.all([
      fetchSession(id),
      fetchXRefBySession(id).catch(() => [] as XRefEntry[]),
    ])
      .then(([sess, xr]) => {
        setSession(sess);
        setXrefs(xr);
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load session'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="space-y-4">
        <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to sessions
        </Link>
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <AlertCircle className="h-12 w-12 mb-3" />
          <p className="text-lg font-medium">Session not found</p>
          <p className="text-sm">{error || 'The requested session does not exist.'}</p>
        </div>
      </div>
    );
  }

  const xrefByPatchFile = new Map(xrefs.map(x => [x.patchFile, x]));
  const isEventEmptyChange = (event: SessionDetail['events'][number]) => {
    if (event.type !== 'changes') return false;
    return event.changeStats?.isEmpty ?? xrefByPatchFile.get(event.filename)?.isEmptyChange ?? false;
  };
  const totalChangeEvents = session.events.filter(e => e.type === 'changes').length;
  const emptyChangeEvents = session.events.filter(isEventEmptyChange).length;
  const nonEmptyChangeEvents = totalChangeEvents - emptyChangeEvents;
  const visibleEvents = hideEmptyChanges
    ? session.events.filter(e => e.type !== 'changes' || !isEventEmptyChange(e))
    : session.events;

  return (
    <div className="space-y-6">
      {/* Back link */}
      <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" /> Back to sessions
      </Link>

      {/* Session header */}
      <div className="rounded-lg border border-border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-foreground">
              Session <code className="text-primary">{shortId(session.id)}</code>
            </h1>
            <p className="mt-1 text-xs text-muted-foreground font-mono">{session.id}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted-foreground">
          {session.metadata.timestamp && (
            <span className="flex items-center gap-1.5">
              <Clock className="h-4 w-4" />
              {formatDate(session.metadata.timestamp)}
            </span>
          )}
          {session.metadata.workspace && (
            <span className="flex items-center gap-1.5">
              <FolderOpen className="h-4 w-4" />
              {session.metadata.workspace}
            </span>
          )}
          {session.metadata.mode && (
            <span className="flex items-center gap-1.5">
              <GitBranch className="h-4 w-4" />
              {session.metadata.mode}
            </span>
          )}
        </div>
      </div>

      {/* Source Context Panel */}
      {id && <SourceContextPanel sessionId={id} />}

      {/* Timeline */}
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold text-foreground">Events</h2>
          <span className="rounded border border-border px-2 py-1 text-xs text-muted-foreground">
            Changes: {nonEmptyChangeEvents}/{totalChangeEvents} with data
          </span>
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={hideEmptyChanges}
              onChange={(e) => setHideEmptyChanges(e.target.checked)}
            />
            Hide empty changes
          </label>
        </div>
        <Timeline
          events={visibleEvents}
          metaByPatchFile={xrefByPatchFile}
        />
      </div>

      {/* Transcript */}
      {session.transcript && session.transcript.length > 0 && (
        <div>
          <button
            onClick={() => setShowTranscript(!showTranscript)}
            className="mb-4 flex items-center gap-2 text-lg font-semibold text-foreground hover:text-primary transition-colors"
          >
            {showTranscript ? '▾' : '▸'} Full Transcript
            <span className="text-xs font-normal text-muted-foreground">
              ({session.transcript.length} events)
            </span>
          </button>
          {showTranscript && (
            <div className="rounded-lg border border-border bg-card p-6">
              <TranscriptViewer events={session.transcript} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
