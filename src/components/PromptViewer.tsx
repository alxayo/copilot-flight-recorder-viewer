import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface PromptViewerProps {
  content: string;
}

export function PromptViewer({ content }: PromptViewerProps) {
  // Strip "# User Prompt" header and BOM
  const text = content
    .replace(/^\uFEFF/, '')
    .replace(/^#\s+User Prompt\s*[\r\n]+/, '')
    .trim();

  return (
    <div className="prose dark:prose-invert prose-sm max-w-none prose-p:text-foreground/90 prose-headings:text-foreground prose-code:text-primary prose-pre:bg-secondary prose-pre:border prose-pre:border-border">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}
