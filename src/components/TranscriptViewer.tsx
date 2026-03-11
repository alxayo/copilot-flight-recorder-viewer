import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronDown, ChevronRight, User, Bot, Wrench } from 'lucide-react';
import type { TranscriptEvent } from '@/lib/api';

interface TranscriptViewerProps {
  events: TranscriptEvent[];
}

interface ToolBlockProps {
  startEvent: TranscriptEvent;
  endEvent?: TranscriptEvent;
}

function ToolBlock({ startEvent, endEvent }: ToolBlockProps) {
  const [open, setOpen] = useState(false);
  const toolName = (startEvent.data as Record<string, unknown>).toolName as string || 'tool';
  const success = endEvent ? (endEvent.data as Record<string, unknown>).success : undefined;

  return (
    <div className="my-2 rounded border border-border bg-secondary/30">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <Wrench className="h-3 w-3" />
        <span className="font-mono">{toolName}</span>
        {success !== undefined && (
          <span className={success ? 'text-changes' : 'text-destructive'}>
            {success ? '✓' : '✗'}
          </span>
        )}
      </button>
      {open && (
        <div className="border-t border-border px-3 py-2">
          <pre className="text-xs text-muted-foreground whitespace-pre-wrap overflow-x-auto max-h-60 overflow-y-auto">
            {JSON.stringify(startEvent.data, null, 2)}
          </pre>
          {endEvent && (
            <>
              <hr className="my-2 border-border" />
              <pre className="text-xs text-muted-foreground whitespace-pre-wrap overflow-x-auto max-h-60 overflow-y-auto">
                {JSON.stringify(endEvent.data, null, 2)}
              </pre>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function TranscriptViewer({ events }: TranscriptViewerProps) {
  // Group tool start/end events
  const toolEndMap = new Map<string, TranscriptEvent>();
  for (const ev of events) {
    if (ev.type === 'tool.execution_complete' && ev.parentId) {
      toolEndMap.set(ev.parentId, ev);
    }
  }

  // Filter out turn boundaries and tool completions (shown inline with starts)
  const displayEvents = events.filter(ev =>
    ev.type === 'user.message' ||
    ev.type === 'assistant.message' ||
    ev.type === 'tool.execution_start'
  );

  if (displayEvents.length === 0) {
    return <p className="text-sm text-muted-foreground">No conversation content in transcript.</p>;
  }

  return (
    <div className="space-y-4">
      {displayEvents.map(ev => {
        if (ev.type === 'user.message') {
          const content = (ev.data as Record<string, unknown>).content as string || '';
          return (
            <div key={ev.id} className="flex gap-3">
              <div className="shrink-0 mt-1">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-prompt/20">
                  <User className="h-4 w-4 text-prompt" />
                </div>
              </div>
              <div className="min-w-0 flex-1 rounded-lg bg-prompt/10 border border-prompt/20 px-4 py-3">
                <p className="text-sm text-foreground/90 whitespace-pre-wrap">{content}</p>
              </div>
            </div>
          );
        }

        if (ev.type === 'assistant.message') {
          const content = (ev.data as Record<string, unknown>).content as string || '';
          return (
            <div key={ev.id} className="flex gap-3">
              <div className="shrink-0 mt-1">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary">
                  <Bot className="h-4 w-4 text-muted-foreground" />
                </div>
              </div>
              <div className="min-w-0 flex-1 rounded-lg bg-secondary/50 border border-border px-4 py-3">
                <div className="prose dark:prose-invert prose-sm max-w-none prose-p:text-foreground/80 prose-headings:text-foreground prose-code:text-primary prose-pre:bg-background prose-pre:border prose-pre:border-border">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                </div>
              </div>
            </div>
          );
        }

        if (ev.type === 'tool.execution_start') {
          return (
            <div key={ev.id} className="ml-10">
              <ToolBlock startEvent={ev} endEvent={toolEndMap.get(ev.id)} />
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
