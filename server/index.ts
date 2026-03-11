import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { createSessionsRouter } from './routes/sessions.js';
import { createSearchRouter } from './routes/search.js';
import { createSourceRouter } from './routes/source.js';
import { createXRefRouter } from './routes/xref.js';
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
let sourceRepoPath = process.env.SOURCE_REPO || '';
const getRepoPath = () => repoPath;
const getSourceRepoPath = () => sourceRepoPath;

// ── Config endpoints ───────────────────────────────────────────────────
app.get('/api/config', (_req, res) => {
  res.json({
    repoPath,
    valid: repoPath ? isValidRepo(repoPath) : false,
    sourceRepoPath,
    sourceValid: sourceRepoPath ? isValidRepo(sourceRepoPath) : false,
  });
});

app.post('/api/config', (req, res) => {
  const { repoPath: newPath, sourceRepoPath: newSourcePath } = req.body;

  // Update audit repo path if provided
  if (newPath !== undefined) {
    if (typeof newPath !== 'string' || !newPath.trim()) {
      res.status(400).json({ error: 'repoPath is required' });
      return;
    }
    if (!path.isAbsolute(newPath)) {
      res.status(400).json({ error: 'repoPath must be an absolute path' });
      return;
    }
    const normalized = path.resolve(newPath);
    if (!isValidRepo(normalized)) {
      res.status(400).json({ error: 'Audit path is not a valid git repository' });
      return;
    }
    repoPath = normalized;
  }

  // Update source repo path if provided
  if (newSourcePath !== undefined) {
    if (typeof newSourcePath !== 'string') {
      res.status(400).json({ error: 'sourceRepoPath must be a string' });
      return;
    }
    if (newSourcePath.trim()) {
      if (!path.isAbsolute(newSourcePath)) {
        res.status(400).json({ error: 'sourceRepoPath must be an absolute path' });
        return;
      }
      const normalizedSource = path.resolve(newSourcePath);
      if (!isValidRepo(normalizedSource)) {
        res.status(400).json({ error: 'Source path is not a valid git repository' });
        return;
      }
      sourceRepoPath = normalizedSource;
    } else {
      sourceRepoPath = '';
    }
  }

  res.json({
    repoPath,
    valid: repoPath ? isValidRepo(repoPath) : false,
    sourceRepoPath,
    sourceValid: sourceRepoPath ? isValidRepo(sourceRepoPath) : false,
  });
});

// ── API routes ─────────────────────────────────────────────────────────
app.use('/api/sessions', createSessionsRouter(getRepoPath));
app.use('/api/search', createSearchRouter(getRepoPath));
app.use('/api/source', createSourceRouter(getSourceRepoPath));
app.use('/api/xref', createXRefRouter(getRepoPath));

// ── Start ──────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Audit viewer API running on http://localhost:${PORT}`);
  console.log(`Audit repo: ${repoPath || '(not configured)'}`);
  console.log(`Source repo: ${sourceRepoPath || '(not configured)'}`);
  if (repoPath && !isValidRepo(repoPath)) {
    console.warn(`Warning: ${repoPath} is not a valid git repository`);
  }
});
