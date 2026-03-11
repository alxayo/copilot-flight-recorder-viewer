import fs from 'node:fs';
import path from 'node:path';
import git from 'isomorphic-git';

// ── Types ──────────────────────────────────────────────────────────────

export interface SourceCommit {
  oid: string;
  message: string;
  author: string;
  timestamp: number;
  parents: string[];
}

export interface SourceCommitDetail extends SourceCommit {
  filesChanged: string[];
}

export interface TreeEntry {
  name: string;
  type: 'blob' | 'tree';
  oid: string;
  path: string;
}

// ── Helpers ────────────────────────────────────────────────────────────

function isValidSourceRepo(repoPath: string): boolean {
  try {
    // Support both regular repos (.git dir) and worktrees (.git file)
    const gitPath = path.join(repoPath, '.git');
    return fs.existsSync(gitPath);
  } catch {
    return false;
  }
}

// ── Public API ─────────────────────────────────────────────────────────

/**
 * List commits from the source repo with pagination.
 */
export async function listSourceCommits(
  repoPath: string,
  opts: { depth?: number; ref?: string } = {},
): Promise<SourceCommit[]> {
  if (!isValidSourceRepo(repoPath)) return [];

  const depth = opts.depth ?? 100;
  const ref = opts.ref ?? 'HEAD';

  try {
    const log = await git.log({ fs, dir: repoPath, depth, ref });
    return log.map(entry => ({
      oid: entry.oid,
      message: entry.commit.message.trim(),
      author: entry.commit.author.name,
      timestamp: entry.commit.author.timestamp,
      parents: entry.commit.parent,
    }));
  } catch {
    return [];
  }
}

/**
 * Get a single commit's detail including the list of files changed.
 */
export async function getSourceCommitDetail(
  repoPath: string,
  oid: string,
): Promise<SourceCommitDetail | null> {
  if (!isValidSourceRepo(repoPath)) return null;

  try {
    const [entry] = await git.log({ fs, dir: repoPath, depth: 1, ref: oid });
    if (!entry) return null;

    // Walk the commit tree to find changed files
    const filesChanged = await getCommitChangedFiles(repoPath, entry.oid, entry.commit.parent[0]);

    return {
      oid: entry.oid,
      message: entry.commit.message.trim(),
      author: entry.commit.author.name,
      timestamp: entry.commit.author.timestamp,
      parents: entry.commit.parent,
      filesChanged,
    };
  } catch {
    return null;
  }
}

/**
 * Compare two trees to find changed files between a commit and its parent.
 */
async function getCommitChangedFiles(
  repoPath: string,
  commitOid: string,
  parentOid?: string,
): Promise<string[]> {
  try {
    const commitTree = await getTreeRecursive(repoPath, commitOid);
    if (!parentOid) return Object.keys(commitTree);

    const parentTree = await getTreeRecursive(repoPath, parentOid);

    const changedFiles: string[] = [];
    const allPaths = new Set([...Object.keys(commitTree), ...Object.keys(parentTree)]);
    for (const p of allPaths) {
      if (commitTree[p] !== parentTree[p]) {
        changedFiles.push(p);
      }
    }
    return changedFiles.sort();
  } catch {
    return [];
  }
}

/**
 * Get a flat map of { path → oid } for all blobs in a commit's tree.
 */
async function getTreeRecursive(
  repoPath: string,
  commitRef: string,
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};

  try {
    const { oid: commitOid } = await git.resolveRef({ fs, dir: repoPath, ref: commitRef });
    const { object: commitObj } = await git.readObject({ fs, dir: repoPath, oid: commitOid });
    // @ts-expect-error isomorphic-git internal object structure
    const treeOid = commitObj.tree ?? '';
    if (!treeOid) return result;

    async function walk(treeOid: string, prefix: string) {
      const { object } = await git.readObject({ fs, dir: repoPath, oid: treeOid });
      // @ts-expect-error isomorphic-git readObject returns mixed types
      const entries = object.entries ?? object;
      if (!Array.isArray(entries)) return;

      for (const entry of entries) {
        const fullPath = prefix ? `${prefix}/${entry.path}` : entry.path;
        if (entry.type === 'blob') {
          result[fullPath] = entry.oid;
        } else if (entry.type === 'tree') {
          await walk(entry.oid, fullPath);
        }
      }
    }

    await walk(treeOid, '');
  } catch {
    // fallback: empty
  }

  return result;
}

/**
 * List directory entries at a given ref and path using WALK.
 */
export async function getSourceTree(
  repoPath: string,
  ref: string = 'HEAD',
  dirPath: string = '',
): Promise<TreeEntry[]> {
  if (!isValidSourceRepo(repoPath)) return [];

  try {
    const entries: TreeEntry[] = [];
    // Use readTree via resolveRef + readObject
    const resolvedOid = await git.resolveRef({ fs, dir: repoPath, ref });

    // Walk using git.walk for simplicity
    await git.walk({
      fs,
      dir: repoPath,
      trees: [git.TREE({ ref: resolvedOid })],
      map: async (filepath, [entry]) => {
        if (!entry) return undefined;
        // Skip root
        if (filepath === '.') return undefined;

        const entryType = await entry.type();
        if (!entryType) return undefined;

        // Determine if this entry is a direct child of dirPath
        const normalizedDir = dirPath ? dirPath.replace(/\/$/, '') : '';
        const parentDir = filepath.includes('/')
          ? filepath.slice(0, filepath.lastIndexOf('/'))
          : '';

        if (parentDir !== normalizedDir) {
          // If entry is under dirPath, continue walking (return for trees)
          if (entryType === 'tree' && filepath.startsWith(normalizedDir ? normalizedDir + '/' : '')) {
            return undefined; // continue walking
          }
          return undefined;
        }

        const name = filepath.includes('/')
          ? filepath.slice(filepath.lastIndexOf('/') + 1)
          : filepath;
        const oid = await entry.oid() ?? '';

        entries.push({
          name,
          type: entryType === 'tree' ? 'tree' : 'blob',
          oid,
          path: filepath,
        });

        // Don't descend further for direct listing
        return entryType === 'tree' ? undefined : filepath;
      },
    });

    // Sort: directories first, then alphabetically
    entries.sort((a, b) => {
      if (a.type === 'tree' && b.type !== 'tree') return -1;
      if (a.type !== 'tree' && b.type === 'tree') return 1;
      return a.name.localeCompare(b.name);
    });

    return entries;
  } catch {
    return [];
  }
}

/**
 * Read a file's content at a given ref.
 */
export async function getSourceFileContent(
  repoPath: string,
  ref: string = 'HEAD',
  filePath: string = '',
): Promise<string | null> {
  if (!isValidSourceRepo(repoPath)) return null;
  // Prevent path traversal
  if (filePath.includes('..')) return null;

  try {
    const resolvedOid = await git.resolveRef({ fs, dir: repoPath, ref });
    const { blob } = await git.readBlob({
      fs,
      dir: repoPath,
      oid: resolvedOid,
      filepath: filePath,
    });
    return new TextDecoder().decode(blob);
  } catch {
    return null;
  }
}

/**
 * Given a workspaceHead, find the commit in the source repo whose parent
 * matches it — i.e. the commit that includes the Copilot edits.
 */
export async function resolveResultingCommit(
  repoPath: string,
  workspaceHead: string,
): Promise<SourceCommit | null> {
  if (!isValidSourceRepo(repoPath)) return null;

  try {
    const log = await git.log({ fs, dir: repoPath, depth: 200 });
    for (const entry of log) {
      if (entry.commit.parent.some(p => p === workspaceHead || p.startsWith(workspaceHead))) {
        return {
          oid: entry.oid,
          message: entry.commit.message.trim(),
          author: entry.commit.author.name,
          timestamp: entry.commit.author.timestamp,
          parents: entry.commit.parent,
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}
