import type { SessionEvent, XRefEntry } from '@/lib/api';
import { TimelineEvent } from './TimelineEvent';

interface TimelineProps {
  events: SessionEvent[];
  metaByPatchFile?: Map<string, XRefEntry>;
}

export function Timeline({ events, metaByPatchFile }: TimelineProps) {
  return (
    <div className="relative pl-8">
      {/* Vertical line */}
      <div className="absolute left-3 top-2 bottom-2 w-px bg-border" />

      <div className="space-y-6">
        {events.map((event, i) => {
          // Match meta entry by patch file name (e.g. 003-changes.patch → 003-changes.meta.json)
          const meta = metaByPatchFile?.get(event.filename);
          return (
            <TimelineEvent key={`${event.filename}-${i}`} event={event} meta={meta} />
          );
        })}
      </div>
    </div>
  );
}
