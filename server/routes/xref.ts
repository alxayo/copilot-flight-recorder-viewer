import { Router, type Request, type Response } from 'express';
import {
  buildXRefIndex,
  getXRefByFile,
  getXRefByCommit,
  getXRefBySession,
  invalidateXRefCache,
} from '../services/xref.js';

export function createXRefRouter(getRepoPath: () => string) {
  const router = Router();

  // GET /api/xref/index — full cross-reference index
  router.get('/index', (_req: Request, res: Response) => {
    const repoPath = getRepoPath();
    if (!repoPath) {
      res.status(400).json({ error: 'Audit repo not configured' });
      return;
    }

    try {
      const index = buildXRefIndex(repoPath);
      res.json(index);
    } catch (err) {
      console.error('Error building xref index:', err);
      res.status(500).json({ error: 'Failed to build cross-reference index' });
    }
  });

  // GET /api/xref/by-file?path=src/handler.ts
  router.get('/by-file', (req: Request, res: Response) => {
    const repoPath = getRepoPath();
    if (!repoPath) {
      res.status(400).json({ error: 'Audit repo not configured' });
      return;
    }

    const filePath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!filePath) {
      res.status(400).json({ error: 'path query parameter is required' });
      return;
    }

    try {
      const entries = getXRefByFile(repoPath, filePath);
      res.json(entries);
    } catch (err) {
      console.error('Error querying xref by file:', err);
      res.status(500).json({ error: 'Failed to query cross-references' });
    }
  });

  // GET /api/xref/by-commit?oid=a1b2c3d
  router.get('/by-commit', (req: Request, res: Response) => {
    const repoPath = getRepoPath();
    if (!repoPath) {
      res.status(400).json({ error: 'Audit repo not configured' });
      return;
    }

    const oid = typeof req.query.oid === 'string' ? req.query.oid : '';
    if (!oid) {
      res.status(400).json({ error: 'oid query parameter is required' });
      return;
    }

    try {
      const entries = getXRefByCommit(repoPath, oid);
      res.json(entries);
    } catch (err) {
      console.error('Error querying xref by commit:', err);
      res.status(500).json({ error: 'Failed to query cross-references' });
    }
  });

  // GET /api/xref/by-session/:id
  router.get('/by-session/:id', (req: Request, res: Response) => {
    const repoPath = getRepoPath();
    if (!repoPath) {
      res.status(400).json({ error: 'Audit repo not configured' });
      return;
    }

    try {
      const entries = getXRefBySession(repoPath, req.params.id as string);
      res.json(entries);
    } catch (err) {
      console.error('Error querying xref by session:', err);
      res.status(500).json({ error: 'Failed to query cross-references' });
    }
  });

  // POST /api/xref/invalidate — force rebuild of the index
  router.post('/invalidate', (_req: Request, res: Response) => {
    invalidateXRefCache();
    res.json({ ok: true });
  });

  return router;
}
