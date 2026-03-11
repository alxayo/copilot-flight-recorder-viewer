import { Router, type Request, type Response } from 'express';
import { searchSessions } from '../services/git.js';

export function createSearchRouter(getRepoPath: () => string) {
  const router = Router();

  // GET /api/search?q=<term>
  router.get('/', async (req: Request, res: Response) => {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    if (!query.trim()) {
      res.json([]);
      return;
    }

    try {
      const results = await searchSessions(getRepoPath(), query);
      res.json(results);
    } catch (err) {
      console.error('Error searching:', err);
      res.status(500).json({ error: 'Search failed' });
    }
  });

  return router;
}
