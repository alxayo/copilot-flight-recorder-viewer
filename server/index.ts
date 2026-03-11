import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { createSessionsRouter } from './routes/sessions.js';
import { createSearchRouter } from './routes/search.js';
import { isValidRepo } from './services/git.js';

// Load .env from workspace root
const __dirname = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.resolve(__dirname, '..', '.env') });

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

app.use(cors());
app.use(express.json());

// ── Repo path state ────────────────────────────────────────────────────
let repoPath = process.env.COPILOT_AUDIT_REPO || '';
const getRepoPath = () => repoPath;

// ── Config endpoints ───────────────────────────────────────────────────
app.get('/api/config', (_req, res) => {
  res.json({
    repoPath,
    valid: repoPath ? isValidRepo(repoPath) : false,
  });
});

app.post('/api/config', (req, res) => {
  const { repoPath: newPath } = req.body;
  if (typeof newPath !== 'string' || !newPath.trim()) {
    res.status(400).json({ error: 'repoPath is required' });
    return;
  }

  // Must be absolute path
  if (!path.isAbsolute(newPath)) {
    res.status(400).json({ error: 'repoPath must be an absolute path' });
    return;
  }

  // Reject path traversal
  const normalized = path.resolve(newPath);
  if (normalized !== path.resolve(newPath)) {
    res.status(400).json({ error: 'Invalid path' });
    return;
  }

  if (!isValidRepo(normalized)) {
    res.status(400).json({ error: 'Path is not a valid git repository' });
    return;
  }

  repoPath = normalized;
  res.json({ repoPath, valid: true });
});

// ── API routes ─────────────────────────────────────────────────────────
app.use('/api/sessions', createSessionsRouter(getRepoPath));
app.use('/api/search', createSearchRouter(getRepoPath));

// ── Start ──────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Audit viewer API running on http://localhost:${PORT}`);
  console.log(`Audit repo: ${repoPath || '(not configured)'}`);
  if (repoPath && !isValidRepo(repoPath)) {
    console.warn(`Warning: ${repoPath} is not a valid git repository`);
  }
});
