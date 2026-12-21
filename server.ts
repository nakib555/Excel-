import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const MAX_PROMPT_LENGTH = 8000;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, runtime: 'node-express' });
  });

  app.post('/api/ai', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      if (!prompt) {
        return res.status(400).json({ error: 'Prompt is required.' });
      }
      if (prompt.length > MAX_PROMPT_LENGTH) {
        return res.status(400).json({ error: `Prompt must be at most ${MAX_PROMPT_LENGTH} characters.` });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are an expert Excel assistant.
Task: ${prompt}

If the user asks for data (e.g. "create a table of 5 planets"), respond ONLY with a JSON array of arrays (rows).
Example: [["Name", "Type"], ["Earth", "Planet"]]

If the user asks for a formula (e.g. "sum of column A"), respond ONLY with the formula string.
Example: =SUM(A:A)

If the user asks a question, just answer text.

Do not include markdown formatting (like \`\`\`json). Just raw content.`,
      });

      const text = response.text ? response.text.trim() : '';
      return res.json({ text });
    } catch (error: unknown) {
      console.error('AI route error:', error);
      return res.status(500).json({ error: 'Failed to generate AI content. Please try again.' });
    }
  });

  app.use('/api', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({ error: 'API route not found.' });
  });

  const distPath = path.resolve('dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event !== 'dev' && fs.existsSync(path.join(distPath, 'index.html')));

  let vitePromise: Promise<any> | null = null;
  if (isProd) {
    app.use(express.static(distPath));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    vitePromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: { middlewareMode: true },
          appType: 'spa',
        })
      )
      .catch((err) => {
        console.error('Vite initialization error:', err);
        throw err;
      });

    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
