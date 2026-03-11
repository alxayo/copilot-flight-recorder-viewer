import { useState } from 'react';
import { ChevronDown, ChevronRight, MessageSquare, FileCode, PlayCircle, GitCommit, Wrench } from 'lucide-react';
import type { SessionEvent, XRefEntry } from '@/lib/api';
import { shortHash } from '@/lib/utils';
import { PromptViewer } from './PromptViewer';
import { DiffViewer } from './DiffViewer';

interface TimelineEventProps {
  event: SessionEvent;
  meta?: XRefEntry;
}

const typeConfig = {
  'session-start': {
    icon: PlayCircle,
    color: 'bg-session-start',
    label: 'Session Start',
    defaultOpen: false,
  },
  prompt: {
    icon: MessageSquare,
    color: 'bg-prompt',
    label: 'Prompt',
    defaultOpen: true,
  },
  changes: {
    icon: FileCode,
    color: 'bg-changes',
    label: 'Changes',
    defaultOpen: false,
  },
  transcript: {
    icon: PlayCircle,
    color: 'bg-transcript',
    label: 'Transcript',
    defaultOpen: false,
  },
};

export function TimelineEvent({ event, meta }: TimelineEventProps) {
  const cfg = typeConfig[event.type];
  const Icon = cfg.icon;
  const [open, setOpen] = useState(cfg.defaultOpen);
  const isEmptyChange =
    event.type === 'changes'
      ? (event.changeStats?.isEmpty ?? meta?.isEmptyChange ?? false)
      : false;
  const hasChangeStats = event.type === 'changes' && !!event.changeStats;

  return (
    <div className={`relative ${event.type === 'changes' && isEmptyChange ? 'opacity-80' : ''}`}>
      {/* Dot on the timeline */}
      <div className={`absolute -left-8 top-1 h-2.5 w-2.5 rounded-full ${cfg.color} ring-4 ring-background`} />

      {/* Header */}
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 text-left group"
      >
        {open ? (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        )}
        <Icon className={`h-4 w-4`} style={{ color: `var(--color-${event.type === 'session-start' ? 'session-start' : event.type})` }} />
        <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
          {cfg.label}
        </span>
        <span className="text-xs text-muted-foreground">{event.filename}</span>
        {event.type === 'changes' && (
          <span
            className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${
              isEmptyChange
                ? 'bg-secondary text-muted-foreground border border-border/70'
                : 'bg-primary/15 text-primary border border-primary/30'
            }`}
          >
            {isEmptyChange ? 'Empty' : 'Has Data'}
          </span>
        )}
        {/* Meta badges inline */}
        {meta && (
          <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5" title={meta.filePath}>
              <FileCode className="h-3 w-3" />
              {meta.filePath.split('/').pop()}
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5">
              <Wrench className="h-3 w-3" />
              {meta.toolName.replace(/_/g, ' ')}
            </span>
          </span>
        )}
      </button>

      {/* Content */}
      {open && (
        <div className="mt-3 ml-6 space-y-3">
          {/* Meta context bar for changes */}
          {meta && event.type === 'changes' && (
            <div className="rounded border border-border/50 bg-secondary/30 px-3 py-2 text-xs space-y-1">
              <div className="flex items-center gap-4 text-muted-foreground">
                <span className="flex items-center gap-1" title={meta.filePath}>
                  <FileCode className="h-3 w-3" />
                  <span className="font-mono">{meta.filePath}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Wrench className="h-3 w-3" />
                  {meta.toolName.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="flex items-center gap-4 text-muted-foreground">
                <span className="flex items-center gap-1" title={`Based on commit ${meta.workspaceHead}`}>
                  <GitCommit className="h-3 w-3" />
                  Base: <code className="text-primary">{shortHash(meta.workspaceHead)}</code>
                </span>
                {meta.fileContentHash && (
                  <span className="text-muted-foreground">
                    Content hash: <code>{shortHash(meta.fileContentHash)}</code>
                  </span>
                )}
                {hasChangeStats && event.changeStats && (
                  <span className="text-muted-foreground">
                    +{event.changeStats.additions} / -{event.changeStats.deletions}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="rounded-lg border border-border bg-card p-4">
            {event.type === 'prompt' && <PromptViewer content={event.content} />}
            {event.type === 'changes' && <DiffViewer content={event.content} isEmpty={isEmptyChange} />}
            {event.type === 'session-start' && (
              <pre className="text-sm text-muted-foreground whitespace-pre-wrap">{event.content}</pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
