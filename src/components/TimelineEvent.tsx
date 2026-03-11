import { useState } from 'react';
import { ChevronDown, ChevronRight, MessageSquare, FileCode, PlayCircle } from 'lucide-react';
import type { SessionEvent } from '@/lib/api';
import { PromptViewer } from './PromptViewer';
import { DiffViewer } from './DiffViewer';

interface TimelineEventProps {
  event: SessionEvent;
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

export function TimelineEvent({ event }: TimelineEventProps) {
  const cfg = typeConfig[event.type];
  const Icon = cfg.icon;
  const [open, setOpen] = useState(cfg.defaultOpen);

  return (
    <div className="relative">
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
      </button>

      {/* Content */}
      {open && (
        <div className="mt-3 ml-6 rounded-lg border border-border bg-card p-4">
          {event.type === 'prompt' && <PromptViewer content={event.content} />}
          {event.type === 'changes' && <DiffViewer content={event.content} />}
          {event.type === 'session-start' && (
            <pre className="text-sm text-muted-foreground whitespace-pre-wrap">{event.content}</pre>
          )}
        </div>
      )}
    </div>
  );
}
