import { BMS_SAMPLES } from '../data/bmsSamples.ts';
import { SKILLS_CATALOG } from '../data/skillsCatalog.ts';
import type {
  AspectRatio,
  LicenseScope,
  PlannerMode,
  ProductionPlan,
  VectorPackId,
} from '../types/studio.ts';
import { buildHyperFramesHtml } from '../utils/hyperframesExport.ts';
import { buildManimPythonScript } from '../utils/manimExporter.ts';
import {
  generateMultiFormatComparison,
  generateProductionPlan,
  refineProductionPlan,
  scrubRoughCutTranscript,
} from './geminiAgent.ts';
import {
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_TOOLS,
} from './mcpMetadata.ts';
import { searchWikimediaBroll, STUDIO_ARTWORK } from './brollSearch.ts';
import { getVectorPacksSummary, loadVectorSvg, searchVectorIcons } from './vectorPacks.ts';

export { MCP_PROMPTS, MCP_PROTOCOL_VERSION, MCP_RESOURCES, MCP_TOOLS };

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export async function handleMcpJsonRpc(req: JsonRpcRequest): Promise<JsonRpcResponse | null> {
  const id = req.id ?? null;

  // Notifications without id do not require a response
  if (req.method === 'notifications/initialized' || req.method === 'notifications/cancelled') {
    if (req.id === undefined) return null;
    return { jsonrpc: '2.0', id, result: {} };
  }

  try {
    if (req.method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (req.method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
          },
          serverInfo: {
            name: 'cutline-studio-mcp',
            version: '1.0.0',
          },
        },
      };
    }

    if (req.method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: MCP_TOOLS },
      };
    }

    if (req.method === 'resources/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: { resources: MCP_RESOURCES },
      };
    }

    if (req.method === 'resources/read') {
      const uri = String(req.params?.uri ?? '');
      if (uri === 'cutline://skills/catalog') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(SKILLS_CATALOG, null, 2),
              },
            ],
          },
        };
      }
      if (uri === 'cutline://samples/bms-10th-12th') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(BMS_SAMPLES, null, 2),
              },
            ],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Unknown resource URI: ${uri}` },
      };
    }

    if (req.method === 'prompts/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: { prompts: MCP_PROMPTS },
      };
    }

    if (req.method === 'prompts/get') {
      const name = String(req.params?.name ?? '');
      const args = (req.params?.arguments ?? {}) as Record<string, string>;
      if (name === 'bms-lesson-plan') {
        const grade = args.grade || '10th';
        const focus = args.focus || 'cell safety, voltage thresholds, and balancing';
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description: `BMS lesson video prompt for ${grade} grade`,
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Use compare_formats with topic="Battery Management Systems (${focus})" and audience="${grade} grade students" to generate side-by-side formats and return the best HyperFrames composition.`,
                },
              },
            ],
          },
        };
      }
      if (name === 'unslop-polish') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description: 'MotionMaxxing un-slop polish instruction',
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Run refine_video with runMotionMaxx=true on "${args.projectTitle || 'current video'}" to enforce one carried-through visual motif and concise on-screen headlines.`,
                },
              },
            ],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Unknown prompt: ${name}` },
      };
    }

    if (req.method === 'tools/call') {
      const toolName = String(req.params?.name ?? '');
      const args = (req.params?.arguments ?? {}) as Record<string, unknown>;
      return await executeMcpTool(id, toolName, args);
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${req.method}` },
    };
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32000,
        message: err instanceof Error ? err.message : 'Internal MCP execution error',
      },
    };
  }
}

async function executeMcpTool(
  id: string | number | null,
  toolName: string,
  args: Record<string, unknown>
): Promise<JsonRpcResponse> {
  if (toolName === 'list_curated_skills') {
    const category = String(args.category ?? 'all');
    const items =
      category === 'all'
        ? SKILLS_CATALOG
        : SKILLS_CATALOG.filter((s) => s.category === category);
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(items, null, 2) }],
        structuredContent: { count: items.length, skills: items },
      },
    };
  }

  if (toolName === 'get_bms_samples') {
    const grade = String(args.grade ?? 'all');
    const includeHtml = Boolean(args.includeHyperFramesHtml);
    const items = BMS_SAMPLES.filter((s) => grade === 'all' || s.grade === grade).map((s) => ({
      ...s,
      ...(includeHtml ? { hyperframesHtml: buildHyperFramesHtml(s.plan) } : {}),
    }));
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(items, null, 2) }],
        structuredContent: { count: items.length, samples: items },
      },
    };
  }

  if (toolName === 'plan_video') {
    const brief = String(args.brief ?? '').trim();
    if (!brief) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: 'Argument "brief" is required.' },
      };
    }
    const aspectRatio = (args.aspectRatio as AspectRatio) || '16:9';
    const licenseScope = (args.licenseScope as LicenseScope) || 'commercial';
    const preferredEngine = String(args.preferredEngine ?? 'auto');
    const includeHtml = args.includeHyperFramesHtml !== false;
    const plannerMode = (args.plannerMode as PlannerMode) || 'local_thinking';

    const plan = await generateProductionPlan({
      brief,
      aspectRatio,
      licenseScope,
      preferredEngine,
      plannerMode,
    });
    const payload = {
      plan,
      ...(includeHtml ? { hyperframesHtml: buildHyperFramesHtml(plan) } : {}),
    };
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        structuredContent: payload,
      },
    };
  }

  if (toolName === 'refine_video') {
    const plan = args.plan as ProductionPlan | undefined;
    if (!plan || !Array.isArray(plan.beats)) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: 'Argument "plan" with beats array is required.' },
      };
    }
    const feedback = String(args.feedback ?? '');
    const runMotionMaxx = args.runMotionMaxx !== false;
    const includeHtml = args.includeHyperFramesHtml !== false;
    const plannerMode = (args.plannerMode as PlannerMode) || 'local_thinking';

    const updated = await refineProductionPlan({
      plan,
      feedback,
      runMotionMaxx,
      plannerMode,
    });
    const payload = {
      plan: updated,
      ...(includeHtml ? { hyperframesHtml: buildHyperFramesHtml(updated) } : {}),
    };
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        structuredContent: payload,
      },
    };
  }

  if (toolName === 'compare_formats') {
    const topic = String(args.topic ?? '').trim();
    const audience = String(args.audience ?? 'general learners').trim();
    if (!topic) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: 'Argument "topic" is required.' },
      };
    }
    const licenseScope = (args.licenseScope as LicenseScope) || 'commercial';
    const plannerMode = (args.plannerMode as PlannerMode) || 'local_thinking';
    const includeSkippedModels = Boolean(args.includeSkippedModels);
    const variants = await generateMultiFormatComparison({
      topic,
      audience,
      licenseScope,
      plannerMode,
      includeSkippedModels,
    });
    const payload = {
      topic,
      audience,
      variants: variants.map((v) => ({
        ...v,
        hyperframesHtml: buildHyperFramesHtml(v.plan),
      })),
    };
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        structuredContent: payload,
      },
    };
  }

  if (toolName === 'rough_cut_transcript') {
    const transcript = String(args.transcript ?? '').trim();
    if (!transcript) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: 'Argument "transcript" is required.' },
      };
    }
    const plannerMode = (args.plannerMode as PlannerMode) || 'local_thinking';
    const result = await scrubRoughCutTranscript(transcript, plannerMode);
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      },
    };
  }

  if (toolName === 'search_vector_icons') {
    const pack = String(args.pack ?? 'all') as VectorPackId | 'all';
    const query = String(args.query ?? '');
    const limit = Math.min(80, Math.max(1, Number(args.limit ?? 20)));
    const includeSvg = Boolean(args.includeSvg);
    const matches = searchVectorIcons(pack, query, limit);
    const icons = includeSvg
      ? matches.slice(0, 20).map((m) => ({
          ...m,
          svg: loadVectorSvg(m.pack, m.name, '#F8FAFC') ?? '',
        }))
      : matches;
    const packs = getVectorPacksSummary();
    const payload = { packs, icons };
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        structuredContent: payload,
      },
    };
  }

  if (toolName === 'export_manim_python') {
    let plan = args.plan as ProductionPlan | undefined;
    const brief = String(args.brief ?? '').trim();
    const plannerMode = (args.plannerMode as PlannerMode) || 'local_thinking';

    if ((!plan || !Array.isArray(plan.beats)) && brief) {
      plan = await generateProductionPlan({
        brief,
        aspectRatio: '16:9',
        licenseScope: 'commercial',
        preferredEngine: 'manim_math',
        plannerMode,
      });
    }

    if (!plan || !Array.isArray(plan.beats)) {
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32602,
          message: 'Provide either a "plan" (with beats array) or a "brief" string.',
        },
      };
    }
    const manimPython = buildManimPythonScript(plan);
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: manimPython }],
        structuredContent: {
          manimPython,
          projectTitle: plan.projectTitle,
          runCommand: 'manim -pqh scene.py CutlineScene',
        },
      },
    };
  }

  if (toolName === 'search_broll_photos') {
    const query = String(args.query ?? '').trim();
    const limit = Math.min(16, Math.max(1, Number(args.limit ?? 6)));
    const photos = query ? await searchWikimediaBroll(query, limit) : [];
    const studioArt = STUDIO_ARTWORK.map(({ id: artId, label, url }) => ({
      id: artId,
      label,
      url,
    }));
    const payload = { query, photos, studioArt };
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        structuredContent: payload,
      },
    };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32602, message: `Unknown tool: ${toolName}` },
  };
}
