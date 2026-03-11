import { useState, useEffect, useCallback } from 'react';
import { ChevronRight, ChevronDown, Folder, FileText, Loader2 } from 'lucide-react';
import { fetchSourceTree, type TreeEntry } from '@/lib/api';

interface FileTreeProps {
  onSelectFile: (filePath: string) => void;
  selectedFile: string | null;
}

interface TreeNodeProps {
  entry: TreeEntry;
  onSelectFile: (filePath: string) => void;
  selectedFile: string | null;
  level: number;
}

function TreeNode({ entry, onSelectFile, selectedFile, level }: TreeNodeProps) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<TreeEntry[] | null>(null);
  const [loading, setLoading] = useState(false);

  const handleToggle = useCallback(async () => {
    if (entry.type !== 'tree') {
      onSelectFile(entry.path);
      return;
    }

    if (!expanded && !children) {
      setLoading(true);
      try {
        const entries = await fetchSourceTree('HEAD', entry.path);
        setChildren(entries);
      } catch {
        setChildren([]);
      } finally {
        setLoading(false);
      }
    }
    setExpanded(!expanded);
  }, [entry, expanded, children, onSelectFile]);

  const isSelected = entry.type === 'blob' && entry.path === selectedFile;
  const paddingLeft = `${level * 16 + 8}px`;

  return (
    <div>
      <button
        onClick={handleToggle}
        className={`flex w-full items-center gap-1.5 px-2 py-1 text-sm hover:bg-secondary/50 transition-colors ${
          isSelected ? 'bg-primary/10 text-primary' : 'text-foreground'
        }`}
        style={{ paddingLeft }}
      >
        {entry.type === 'tree' ? (
          <>
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
            ) : expanded ? (
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
            )}
            <Folder className="h-3.5 w-3.5 text-yellow-500" />
          </>
        ) : (
          <>
            <span className="w-3.5" />
            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
          </>
        )}
        <span className="truncate">{entry.name}</span>
      </button>

      {expanded && children && (
        <div>
          {children.map(child => (
            <TreeNode
              key={child.path}
              entry={child}
              onSelectFile={onSelectFile}
              selectedFile={selectedFile}
              level={level + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function FileTree({ onSelectFile, selectedFile }: FileTreeProps) {
  const [rootEntries, setRootEntries] = useState<TreeEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchSourceTree('HEAD', '')
      .then(setRootEntries)
      .catch(() => setRootEntries([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (rootEntries.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">
        No files found
      </p>
    );
  }

  return (
    <div className="overflow-y-auto">
      {rootEntries.map(entry => (
        <TreeNode
          key={entry.path}
          entry={entry}
          onSelectFile={onSelectFile}
          selectedFile={selectedFile}
          level={0}
        />
      ))}
    </div>
  );
}
