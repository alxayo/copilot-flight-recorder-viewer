import type { SessionEvent } from '@/lib/api';
import { TimelineEvent } from './TimelineEvent';

interface TimelineProps {
  events: SessionEvent[];
}

export function Timeline({ events }: TimelineProps) {
  return (
    <div className="relative pl-8">
      {/* Vertical line */}
      <div className="absolute left-3 top-2 bottom-2 w-px bg-border" />

      <div className="space-y-6">
        {events.map((event, i) => (
          <TimelineEvent key={`${event.filename}-${i}`} event={event} />
        ))}
      </div>
    </div>
  );
}
