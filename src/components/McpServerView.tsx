import { useMemo, useState } from 'react';
import { Check, Copy, Download, Loader2, Play, Server } from 'lucide-react';
import { MCP_PROMPTS, MCP_RESOURCES, MCP_TOOLS } from '../server/mcpMetadata';

const SAMPLE_RPC_PRESETS: { label: string; payload: string }[] = [
  {
    label: 'tools/list',
    payload: JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/list',
        params: {},
      },
      null,
      2
    ),
  },
  {
    label: 'get_bms_samples (10th & 12th)',
    payload: JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'get_bms_samples',
          arguments: {
            grade: 'all',
            includeHyperFramesHtml: true,
          },
        },
      },
      null,
      2
    ),
  },
  {
    label: 'plan_video (Local Thinking · No AI)',
    payload: JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'plan_video',
          arguments: {
            brief:
              'Explain how passive vs active balancing works in a Battery Management System for 12th grade physics students.',
            aspectRatio: '16:9',
            licenseScope: 'commercial',
            preferredEngine: 'vox_collage',
            plannerMode: 'local_thinking',
            includeHyperFramesHtml: true,
          },
        },
      },
      null,
      2
    ),
  },
  {
    label: 'compare_formats (Multi-Format)',
    payload: JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'compare_formats',
          arguments: {
            topic: 'Battery Management Systems (Thermal & Voltage Protection)',
            audience: '10th grade science students',
            licenseScope: 'commercial',
            plannerMode: 'local_thinking',
          },
        },
      },
      null,
      2
    ),
  },
  {
    label: 'search_vector_icons (GitHub Packs)',
    payload: JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: {
          name: 'search_vector_icons',
          arguments: {
            pack: 'all',
            query: 'battery',
            limit: 12,
            includeSvg: false,
          },
        },
      },
      null,
      2
    ),
  },
  {
    label: 'search_broll_photos (Wikimedia + Art)',
    payload: JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: {
          name: 'search_broll_photos',
          arguments: {
            query: 'lithium battery pack',
            limit: 4,
          },
        },
      },
      null,
      2
    ),
  },
  {
    label: 'export_manim_python (BMS Math)',
    payload: JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: {
          name: 'export_manim_python',
          arguments: {
            brief:
              'Explain V_term = OCV - I*R_int and EKF State of Charge convergence for 12th grade students.',
            plannerMode: 'local_thinking',
          },
        },
      },
      null,
      2
    ),
  },
  {
    label: 'resources/read (Skills Catalog)',
    payload: JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 7,
        method: 'resources/read',
        params: {
          uri: 'cutline://skills/catalog',
        },
      },
      null,
      2
    ),
  },
];

export function McpServerView() {
  const [rpcInput, setRpcInput] = useState(SAMPLE_RPC_PRESETS[0].payload);
  const [rpcResponse, setRpcResponse] = useState<string>('');
  const [returnedHtml, setReturnedHtml] = useState<string | null>(null);
  const [returnedManimPy, setReturnedManimPy] = useState<string | null>(null);
  const [isCalling, setIsCalling] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const httpEndpoint = `${origin}/mcp`;

  const clientConfigJson = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            'cutline-studio-http': {
              url: httpEndpoint,
              transport: 'streamable-http',
            },
            'cutline-studio-local-stdio': {
              command: 'npx',
              args: ['tsx', 'mcp-server.ts'],
              env: {
                GEMINI_API_KEY: 'YOUR_GEMINI_API_KEY',
              },
            },
          },
        },
        null,
        2
      ),
    [httpEndpoint]
  );

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSendRpc = async () => {
    setIsCalling(true);
    setReturnedHtml(null);
    setReturnedManimPy(null);
    try {
      const parsed = JSON.parse(rpcInput);
      const res = await fetch('/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const json = await res.json();
      setRpcResponse(JSON.stringify(json, null, 2));

      // Extract HyperFrames HTML or Manim Python if returned in structuredContent
      const sc = json?.result?.structuredContent;
      if (sc?.manimPython && typeof sc.manimPython === 'string') {
        setReturnedManimPy(sc.manimPython);
      }
      if (sc?.hyperframesHtml && typeof sc.hyperframesHtml === 'string') {
        setReturnedHtml(sc.hyperframesHtml);
      } else if (Array.isArray(sc?.samples) && sc.samples[0]?.hyperframesHtml) {
        setReturnedHtml(sc.samples[0].hyperframesHtml);
      } else if (Array.isArray(sc?.variants) && sc.variants[0]?.hyperframesHtml) {
        setReturnedHtml(sc.variants[0].hyperframesHtml);
      }
    } catch (err) {
      setRpcResponse(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Invalid JSON-RPC payload' },
          null,
          2
        )
      );
    } finally {
      setIsCalling(false);
    }
  };

  const handleDownloadReturnedHtml = () => {
    if (!returnedHtml) return;
    const blob = new Blob([returnedHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mcp-output-hyperframes.html';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadReturnedManim = () => {
    if (!returnedManimPy) return;
    const blob = new Blob([returnedManimPy], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mcp-cutline-scene.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            MCP Server & Agent Interface
          </h1>
          <p className="text-sm text-slate-400">
            Connect any external AI agent via Streamable HTTP JSON-RPC (<span className="font-mono">/mcp</span>)
            or local stdio (<span className="font-mono">npm run mcp</span>) to orchestrate video
            plans, BMS multi-format comparisons, and runnable HyperFrames HTML outputs.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
          <Server className="w-4 h-4 text-blue-400" />
          <span>MCP 2025-03-26 · HTTP + Stdio</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Connection & Registered Capabilities */}
        <div className="lg:col-span-5 space-y-5">
          <div className="border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-100">01. Agent Connection Endpoints</h2>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Streamable HTTP Endpoint</span>
                <button
                  type="button"
                  onClick={() => copyText('http', httpEndpoint)}
                  className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                >
                  {copiedKey === 'http' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === 'http' ? 'Copied' : 'Copy URL'}
                </button>
              </div>
              <div className="p-2.5 rounded-md bg-[#0B0D11] border border-slate-800 font-mono text-xs text-slate-200 break-all">
                {httpEndpoint}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>MCP Client Config (Claude Desktop / Cursor)</span>
                <button
                  type="button"
                  onClick={() => copyText('cfg', clientConfigJson)}
                  className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                >
                  {copiedKey === 'cfg' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === 'cfg' ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
              <pre className="p-3 rounded-md bg-[#0B0D11] border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto">
                {clientConfigJson}
              </pre>
            </div>
          </div>

          <div className="border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-100">
              02. Exposed Tools, Resources & Prompts
            </h2>
            <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg">
              {MCP_TOOLS.map((tool) => (
                <div key={tool.name} className="p-3 space-y-1">
                  <div className="font-mono text-xs font-semibold text-blue-400">{tool.name}</div>
                  <p className="text-xs text-slate-400">{tool.description}</p>
                </div>
              ))}
            </div>
            <div className="text-xs text-slate-400 space-y-1">
              <div className="font-medium text-slate-200">Resources</div>
              {MCP_RESOURCES.map((r) => (
                <div key={r.uri} className="font-mono text-[11px] text-slate-400">
                  {r.uri} · {r.name}
                </div>
              ))}
            </div>
            <div className="text-xs text-slate-400 space-y-1">
              <div className="font-medium text-slate-200">Prompts</div>
              {MCP_PROMPTS.map((p) => (
                <div key={p.name} className="font-mono text-[11px] text-slate-400">
                  {p.name} · {p.description}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live JSON-RPC Playground */}
        <div className="lg:col-span-7 border border-slate-800 bg-[#13161C] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                03. Live MCP JSON-RPC Playground
              </h2>
              <p className="text-xs text-slate-400">
                Invoke the live <span className="font-mono">/mcp</span> server and inspect the exact
                payload returned to an external agent.
              </p>
            </div>
            <button
              type="button"
              disabled={isCalling}
              onClick={handleSendRpc}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {isCalling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {isCalling ? 'Calling /mcp...' : 'Send JSON-RPC Request'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_RPC_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setRpcInput(preset.payload)}
                className="px-2.5 py-1 text-xs font-medium text-slate-300 bg-[#0B0D11] border border-slate-800 rounded-md hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Request JSON-RPC Body</label>
            <textarea
              rows={11}
              value={rpcInput}
              onChange={(e) => setRpcInput(e.target.value)}
              className="w-full rounded-lg bg-[#0B0D11] border border-slate-800 p-3 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-400">Agent Response Output</label>
              <div className="flex items-center gap-2">
                {returnedManimPy && (
                  <button
                    type="button"
                    onClick={handleDownloadReturnedManim}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-cyan-300 bg-cyan-500/15 border border-cyan-500/40 rounded-md"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Manim scene.py
                  </button>
                )}
                {returnedHtml && (
                  <button
                    type="button"
                    onClick={handleDownloadReturnedHtml}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-500/40 rounded-md"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Returned HyperFrames HTML
                  </button>
                )}
              </div>
            </div>
            <pre className="h-80 overflow-auto rounded-lg bg-[#0B0D11] border border-slate-800 p-3 font-mono text-[11px] text-slate-300">
              {rpcResponse || 'Click "Send JSON-RPC Request" to inspect the live MCP response.'}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
