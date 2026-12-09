import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  generateMultiFormatComparison,
  generateProductionPlan,
  refineProductionPlan,
  scrubRoughCutTranscript,
} from './src/server/geminiAgent.ts';
import {
  handleMcpJsonRpc,
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_TOOLS,
  type JsonRpcRequest,
} from './src/server/mcpCore.ts';
import type {
  AspectRatio,
  LicenseScope,
  PlannerMode,
  ProductionPlan,
  VectorPackId,
  VisualEngineId,
} from './src/types/studio.ts';
import {
  isAllowedImageProxyUrl,
  searchWikimediaBroll,
  STUDIO_ARTWORK,
} from './src/server/brollSearch.ts';
import {
  getVectorPacksSummary,
  loadVectorSvg,
  searchVectorIcons,
} from './src/server/vectorPacks.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function handleGeminiError(err: unknown, res: express.Response) {
  const message = err instanceof Error ? err.message : 'Unknown server error';
  const lower = message.toLowerCase();
  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand')) {
    return res.status(503).json({
      error:
        'Upstream Gemini models are temporarily experiencing high demand (503). You can retry or switch to Local Thinking (No AI) for instant offline planning.',
      code: 'UNAVAILABLE',
      details: message,
    });
  }
  if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
    return res.status(403).json({
      error: 'API key rejected or missing. Please verify GEMINI_API_KEY in Settings > Secrets.',
      details: message,
    });
  }
  if (lower.includes('429') || lower.includes('resource_exhausted')) {
    return res.status(429).json({
      error: 'Gemini API rate limit reached. Please retry or switch to Local Thinking (No AI).',
      details: message,
    });
  }
  return res.status(500).json({
    error: message,
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ── MCP Streamable HTTP / JSON-RPC 2.0 Endpoint ───────────────────────────
  app.options('/mcp', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Mcp-Session-Id, Authorization');
    res.status(204).end();
  });

  app.get('/mcp', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({
      name: 'cutline-studio-mcp',
      version: '1.0.0',
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: 'streamable-http',
      endpoint: '/mcp',
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
      resources: MCP_RESOURCES.map((r) => ({ uri: r.uri, name: r.name })),
      prompts: MCP_PROMPTS.map((p) => ({ name: p.name, description: p.description })),
    });
  });

  app.post('/mcp', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
    const sessionId = (req.headers['mcp-session-id'] as string) || crypto.randomUUID();
    res.setHeader('Mcp-Session-Id', sessionId);

    const body = req.body as JsonRpcRequest | JsonRpcRequest[];
    if (Array.isArray(body)) {
      const results = (await Promise.all(body.map((item) => handleMcpJsonRpc(item)))).filter(
        Boolean
      );
      if (results.length === 0) {
        return res.status(202).end();
      }
      return res.json(results);
    }

    if (!body || typeof body !== 'object' || typeof body.method !== 'string') {
      return res.status(400).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' },
      });
    }

    const response = await handleMcpJsonRpc(body);
    if (!response) {
      return res.status(202).end();
    }
    return res.json(response);
  });

  // ── REST Workbench & Tool Endpoints ───────────────────────────────────────
  app.post('/api/agent/plan', async (req, res) => {
    try {
      const {
        brief,
        aspectRatio = '16:9',
        licenseScope = 'personal',
        enabledSkillIds = [],
        preferredEngine = 'auto',
        rawTranscript = '',
        plannerMode = 'local_thinking',
      } = req.body as {
        brief: string;
        aspectRatio?: AspectRatio;
        licenseScope?: LicenseScope;
        enabledSkillIds?: string[];
        preferredEngine?: string;
        rawTranscript?: string;
        plannerMode?: PlannerMode;
      };

      if (!brief || typeof brief !== 'string' || !brief.trim()) {
        return res.status(400).json({ error: 'Please enter a video brief before running the planner.' });
      }

      const plan = await generateProductionPlan({
        brief,
        aspectRatio,
        licenseScope,
        enabledSkillIds,
        preferredEngine,
        rawTranscript,
        plannerMode,
      });

      res.json({ plan });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  app.post('/api/agent/refine', async (req, res) => {
    try {
      const {
        plan,
        feedback = '',
        runMotionMaxx = false,
        plannerMode = 'local_thinking',
      } = req.body as {
        plan: ProductionPlan;
        feedback?: string;
        runMotionMaxx?: boolean;
        plannerMode?: PlannerMode;
      };

      if (!plan || !Array.isArray(plan.beats)) {
        return res.status(400).json({ error: 'Valid production plan is required.' });
      }

      const updated = await refineProductionPlan({ plan, feedback, runMotionMaxx, plannerMode });
      res.json({ plan: updated });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  app.post('/api/agent/compare', async (req, res) => {
    try {
      const {
        topic,
        audience = '10th and 12th grade students',
        licenseScope = 'commercial',
        formats,
        plannerMode = 'local_thinking',
        includeSkippedModels = false,
      } = req.body as {
        topic: string;
        audience?: string;
        licenseScope?: LicenseScope;
        formats?: { engine: VisualEngineId; aspectRatio: AspectRatio; label: string }[];
        plannerMode?: PlannerMode;
        includeSkippedModels?: boolean;
      };

      if (!topic || typeof topic !== 'string' || !topic.trim()) {
        return res.status(400).json({ error: 'Topic is required for multi-format comparison.' });
      }

      const variants = await generateMultiFormatComparison({
        topic,
        audience,
        licenseScope,
        formats,
        plannerMode,
        includeSkippedModels,
      });

      res.json({ variants });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  app.post('/api/tools/rough-cut', async (req, res) => {
    try {
      const { transcript, plannerMode = 'local_thinking' } = req.body as {
        transcript: string;
        plannerMode?: PlannerMode;
      };
      if (!transcript || typeof transcript !== 'string' || !transcript.trim()) {
        return res.status(400).json({ error: 'Paste a transcript to run Rough Cut.' });
      }

      const result = await scrubRoughCutTranscript(transcript, plannerMode);
      res.json({ result });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // ── GitHub SVG Vector Pack Endpoints ──────────────────────────────────────
  app.get('/api/vectors/packs', (_req, res) => {
    res.json({ packs: getVectorPacksSummary() });
  });

  app.get('/api/vectors/search', (req, res) => {
    const pack = String(req.query.pack ?? 'all') as VectorPackId | 'all';
    const q = String(req.query.q ?? '');
    const limit = Math.min(120, Math.max(1, parseInt(String(req.query.limit ?? '48'), 10) || 48));
    res.json({ icons: searchVectorIcons(pack, q, limit) });
  });

  app.get('/api/vectors/svg', (req, res) => {
    const pack = String(req.query.pack ?? 'tabler') as VectorPackId;
    const name = String(req.query.name ?? '');
    const color = String(req.query.color ?? '#F8FAFC');
    const svg = loadVectorSvg(pack, name, color);
    if (!svg) {
      return res.status(404).json({ error: 'Vector icon not found.' });
    }
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(svg);
  });

  // ── Free B-Roll Photo Search & Same-Origin Canvas Image Proxy ─────────────
  app.get('/api/media/studio-art', (_req, res) => {
    res.json({
      studioArt: STUDIO_ARTWORK.map(({ id, label, url }) => ({
        id,
        title: label,
        imageUrl: url,
        tags: [],
      })),
    });
  });

  app.get('/api/media/broll', async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const limit = Math.min(20, Math.max(1, parseInt(String(req.query.limit ?? '8'), 10) || 8));
    if (!q) {
      return res.json({ photos: [] });
    }
    const photos = await searchWikimediaBroll(q, limit);
    return res.json({ photos });
  });

  app.get('/api/media/proxy', async (req, res) => {
    const rawUrl = String(req.query.url ?? '');
    if (!isAllowedImageProxyUrl(rawUrl)) {
      return res.status(400).json({ error: 'Invalid or disallowed image proxy host.' });
    }
    try {
      const upstream = await fetch(rawUrl, {
        headers: { 'User-Agent': 'CutlineStudio/1.0 (https://localhost)' },
      });
      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: 'Upstream image fetch failed.' });
      }
      const ct = upstream.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(buf);
    } catch {
      return res.status(502).json({ error: 'Failed to proxy image.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cutline Studio + MCP listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
