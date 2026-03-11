import { useState, useMemo } from 'react';
import { html as diffHtml } from 'diff2html';
import { Columns2, Rows3 } from 'lucide-react';

interface DiffViewerProps {
  content: string;
}

export function DiffViewer({ content }: DiffViewerProps) {
  const [outputFormat, setOutputFormat] = useState<'line-by-line' | 'side-by-side'>('line-by-line');

  const rendered = useMemo(() => {
    // If it's not a valid unified diff, show as raw text
    const isDiff = content.includes('diff --git') || content.includes('---') || content.includes('@@');
    if (!isDiff) {
      return null;
    }

    try {
      return diffHtml(content, {
        drawFileList: false,
        outputFormat,
        matching: 'lines',
      });
    } catch {
      return null;
    }
  }, [content, outputFormat]);

  if (!rendered) {
    return (
      <pre className="text-sm text-muted-foreground whitespace-pre-wrap overflow-x-auto font-mono">
        {content}
      </pre>
    );
  }

  return (
    <div>
      {/* View toggle */}
      <div className="mb-3 flex items-center gap-1">
        <button
          onClick={() => setOutputFormat('line-by-line')}
          className={`rounded px-2 py-1 text-xs flex items-center gap-1 ${
            outputFormat === 'line-by-line'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Rows3 className="h-3 w-3" /> Unified
        </button>
        <button
          onClick={() => setOutputFormat('side-by-side')}
          className={`rounded px-2 py-1 text-xs flex items-center gap-1 ${
            outputFormat === 'side-by-side'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Columns2 className="h-3 w-3" /> Split
        </button>
      </div>

      {/* Diff output */}
      <div
        className="diff-viewer overflow-x-auto rounded border border-border text-sm"
        dangerouslySetInnerHTML={{ __html: rendered }}
      />
    </div>
  );
}
