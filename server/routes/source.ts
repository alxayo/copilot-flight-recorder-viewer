import { Router, type Request, type Response } from 'express';
import {
  listSourceCommits,
  getSourceCommitDetail,
  getSourceTree,
  getSourceFileContent,
} from '../services/source.js';

export function createSourceRouter(getSourceRepoPath: () => string) {
  const router = Router();

  // GET /api/source/commits?depth=100&ref=HEAD
  router.get('/commits', async (req: Request, res: Response) => {
    const repoPath = getSourceRepoPath();
    if (!repoPath) {
      res.status(400).json({ error: 'Source repo not configured' });
      return;
    }

    const depth = parseInt(String(req.query.depth ?? '100'), 10);
    const ref = typeof req.query.ref === 'string' ? req.query.ref : 'HEAD';

    try {
      const commits = await listSourceCommits(repoPath, { depth, ref });
      res.json(commits);
    } catch (err) {
      console.error('Error listing source commits:', err);
      res.status(500).json({ error: 'Failed to list source commits' });
    }
  });

  // GET /api/source/commits/:oid
  router.get('/commits/:oid', async (req: Request, res: Response) => {
    const repoPath = getSourceRepoPath();
    if (!repoPath) {
      res.status(400).json({ error: 'Source repo not configured' });
      return;
    }

    try {
      const detail = await getSourceCommitDetail(repoPath, req.params.oid as string);
      if (!detail) {
        res.status(404).json({ error: 'Commit not found' });
        return;
      }
      res.json(detail);
    } catch (err) {
      console.error('Error getting source commit:', err);
      res.status(500).json({ error: 'Failed to get source commit' });
    }
  });

  // GET /api/source/tree?ref=HEAD&path=src
  router.get('/tree', async (req: Request, res: Response) => {
    const repoPath = getSourceRepoPath();
    if (!repoPath) {
      res.status(400).json({ error: 'Source repo not configured' });
      return;
    }

    const ref = typeof req.query.ref === 'string' ? req.query.ref : 'HEAD';
    const dirPath = typeof req.query.path === 'string' ? req.query.path : '';

    // Prevent path traversal
    if (dirPath.includes('..')) {
      res.status(400).json({ error: 'Invalid path' });
      return;
    }

    try {
      const entries = await getSourceTree(repoPath, ref, dirPath);
      res.json(entries);
    } catch (err) {
      console.error('Error listing source tree:', err);
      res.status(500).json({ error: 'Failed to list source tree' });
    }
  });

  // GET /api/source/file?ref=HEAD&path=src/index.ts
  router.get('/file', async (req: Request, res: Response) => {
    const repoPath = getSourceRepoPath();
    if (!repoPath) {
      res.status(400).json({ error: 'Source repo not configured' });
      return;
    }

    const ref = typeof req.query.ref === 'string' ? req.query.ref : 'HEAD';
    const filePath = typeof req.query.path === 'string' ? req.query.path : '';

    if (!filePath || filePath.includes('..')) {
      res.status(400).json({ error: 'Invalid or missing file path' });
      return;
    }

    try {
      const content = await getSourceFileContent(repoPath, ref, filePath);
      if (content === null) {
        res.status(404).json({ error: 'File not found' });
        return;
      }
      res.type('text/plain').send(content);
    } catch (err) {
      console.error('Error reading source file:', err);
      res.status(500).json({ error: 'Failed to read source file' });
    }
  });

  return router;
}
