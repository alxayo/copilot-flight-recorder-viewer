import { Router, type Request, type Response } from 'express';
import {
  listSessions,
  getSessionDetail,
  getFileContent,
  getSessionCommits,
} from '../services/git.js';

export function createSessionsRouter(getRepoPath: () => string) {
  const router = Router();

  // GET /api/sessions — list all sessions
  router.get('/', async (_req: Request, res: Response) => {
    try {
      const sessions = await listSessions(getRepoPath());
      res.json(sessions);
    } catch (err) {
      console.error('Error listing sessions:', err);
      res.status(500).json({ error: 'Failed to list sessions' });
    }
  });

  // GET /api/sessions/:id — session detail
  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const detail = await getSessionDetail(getRepoPath(), req.params.id as string);
      if (!detail) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }
      res.json(detail);
    } catch (err) {
      console.error('Error getting session:', err);
      res.status(500).json({ error: 'Failed to get session' });
    }
  });

  // GET /api/sessions/:id/files/:filename — raw file content
  router.get('/:id/files/:filename', (req: Request, res: Response) => {
    try {
      const content = getFileContent(getRepoPath(), req.params.id as string, req.params.filename as string);
      if (content === null) {
        res.status(404).json({ error: 'File not found' });
        return;
      }
      res.type('text/plain').send(content);
    } catch (err) {
      console.error('Error reading file:', err);
      res.status(500).json({ error: 'Failed to read file' });
    }
  });

  // GET /api/sessions/:id/commits — commits for a session
  router.get('/:id/commits', async (req: Request, res: Response) => {
    try {
      const commits = await getSessionCommits(getRepoPath(), req.params.id as string);
      res.json(commits);
    } catch (err) {
      console.error('Error getting commits:', err);
      res.status(500).json({ error: 'Failed to get commits' });
    }
  });

  return router;
}
